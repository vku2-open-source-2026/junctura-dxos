// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { backupName, compose, sha256 } from "./backup.mjs";

const format = "junctura-app-backup/1";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const tenantPattern = /^[a-z][a-z0-9-]{0,62}$/;
const queueMessages = "app_private.queue_messages";
const dataTables = [
  ["app_private.record_collections", "owner_app_id"],
  ["core.app_records", "owner_app_id"],
  ["app_private.resource_objects", "owner_app_id"],
  ["app_private.object_quotas", "owner_app_id"],
  ["app_private.resource_shares", "owner_app_id"],
  ["app_private.record_read_grants", "owner_app_id"],
  ["app_private.app_audit_actions", "app_id"],
  ["app_private.audit_app_units", "app_id"],
  ["app_private.audit_app_delegates", "app_id"],
  ["app_private.message_queues", "owner_app_id"],
  [queueMessages, null],
];
const sqlQuote = value => "'" + String(value).replaceAll("'", "''") + "'";
const appWhere = (column, tenant, appId) => `tenant_id=${sqlQuote(tenant)} AND ${column}=${sqlQuote(appId)}`;
const objectFile = id => `object-${id}.bin`;
const tableNames = dataTables.map(([table]) => table);
const legacyTables = tableNames.slice(0, tableNames.indexOf("app_private.message_queues"));
const rowsOf = (snapshot, table) => Object.hasOwn(snapshot.rows, table) ? snapshot.rows[table] : [];

const appEnrollment = `app_private.applications enrolled_app JOIN app_private.enrollments e
  USING (tenant_id,issuer,oauth_client_id,owner_subject,provider_origin)`;

function workflowOwned(tenant, app) {
  // A disabled enrollment can still have an execution awaiting reconciliation.
  return `(r.delegated_app_id=${app} OR r.caller_scope IN (
    SELECT sha256(convert_to(jsonb_build_array(enrolled_app.issuer,e.resource_subject,enrolled_app.oauth_client_id,
      NULL::uuid,NULL::text)::text,'UTF8'))
    FROM ${appEnrollment}
    WHERE enrolled_app.tenant_id=${tenant} AND enrolled_app.app_id=${app} AND e.resource_subject IS NOT NULL))`;
}

function workflowCandidates(tenant, app) {
  return `(SELECT coalesce(jsonb_agg(r.execution_id),'[]'::jsonb) FROM app_private.workflow_executions r
    WHERE r.tenant_id=${tenant} AND ${workflowOwned(tenant, app)})`;
}

const count = (table, predicate) => (tenant, app, snapshot) =>
  `SELECT count(*) FROM ${table} WHERE tenant_id=${tenant} AND (${predicate(app, snapshot)})`;
const owned = column => app => `${column}=${app}`;
const sourceRows = (snapshot, table) =>
  `jsonb_populate_recordset(NULL::${table}, ${sqlQuote(JSON.stringify(rowsOf(snapshot, table)))}::jsonb)`;
const resourceOwner = (app, snapshot) => [["record", "core.app_records"], ["object", "app_private.resource_objects"]]
  .map(([kind, table]) => `(c.resource_type='${kind}' AND (EXISTS (SELECT FROM ${table} r
    WHERE r.tenant_id=c.tenant_id AND r.id=c.resource_id AND r.owner_app_id=${app})${snapshot ?
    ` OR EXISTS (SELECT FROM ${sourceRows(snapshot, table)} x WHERE x.id=c.resource_id)` : ""}))`).join(" OR ");

const unsupportedStates = [
  { kind: "app_approval", table: "app_private.approvals", owner: "app_id", reason: "application lifecycle approval",
    count: count("app_private.approvals", app => `app_id=${app} AND state='approved' AND expires_at>statement_timestamp()`) },
  { kind: "app_assignment", table: "app_private.app_assignments", owner: "app_id", reason: "directory-backed application assignment",
    count: count("app_private.app_assignments", owned("app_id")) },
  { kind: "app_group_membership", table: "app_private.app_group_memberships", owner: "app_id", reason: "application group membership",
    count: count("app_private.app_group_memberships", owned("app_id")) },
  { kind: "app_sync_lease", table: "app_private.app_sync_leases", owner: "app_id", reason: "live application sync lease",
    count: count("app_private.app_sync_leases", app => `app_id=${app} AND expires_at>statement_timestamp()`) },
  { kind: "app_oidc_rotation", table: "app_private.app_oidc_rotations", owner: "app_id", reason: "pending application identity rotation",
    count: count("app_private.app_oidc_rotations", app => `app_id=${app} AND applied_at IS NULL`) },
  { kind: "object_upload_staging", table: "app_private.object_upload_staging", owner: "owner_app_id", reason: "unresolved object upload",
    count: count("app_private.object_upload_staging", owned("owner_app_id")) },
  { kind: "capability_version", table: "app_private.capability_versions", owner: "provider_app_id", reason: "published capability state",
    count: count("app_private.capability_versions", owned("provider_app_id")) },
  { kind: "capability_publication_approval", table: "app_private.capability_publication_approvals", owner: "requester_app_id", reason: "capability publication approval",
    count: count("app_private.capability_publication_approvals", owned("requester_app_id")) },
  { kind: "capability_execution", table: "execution_private.executions", owner: "consumer_app_id, provider_app_id", reason: "capability or composition execution",
    count: count("execution_private.executions", app => `consumer_app_id=${app} OR provider_app_id=${app}`) },
  { kind: "capability_execution_consent", table: "execution_private.subject_consents", owner: "consumer_app_id", reason: "capability consent",
    count: count("execution_private.subject_consents", owned("consumer_app_id")) },
  { kind: "composition", table: "composition_private.compositions", owner: "owner_app_id", reason: "composition definition",
    count: count("composition_private.compositions", owned("owner_app_id")) },
  { kind: "composition_version", table: "composition_private.composition_versions", owner: "owner_app_id", reason: "composition version",
    count: count("composition_private.composition_versions", owned("owner_app_id")) },
  { kind: "composition_publication_approval", table: "composition_private.composition_publication_approvals", owner: "requester_app_id", reason: "composition publication approval",
    count: count("composition_private.composition_publication_approvals", owned("requester_app_id")) },
  { kind: "composition_execution", table: "composition_private.executions", owner: "consumer_app_id, provider_app_id", reason: "composition execution",
    count: count("composition_private.executions", app => `consumer_app_id=${app} OR EXISTS (
      SELECT FROM composition_private.execution_steps s WHERE s.tenant_id=composition_private.executions.tenant_id
        AND s.execution_id=composition_private.executions.execution_id AND s.provider_app_id=${app})`) },
  { kind: "trust_grant", table: "trust_private.grants", owner: "provider_app_id, consumer_app_id", reason: "trust grant",
    count: count("trust_private.grants", app => `provider_app_id=${app} OR consumer_app_id=${app}`) },
  { kind: "trust_approval", table: "trust_private.approvals", owner: "owning grant", reason: "trust grant approval",
    count: (tenant, app) => `SELECT count(*) FROM trust_private.approvals p JOIN trust_private.grants g USING (tenant_id,grant_id)
      WHERE p.tenant_id=${tenant} AND (g.provider_app_id=${app} OR g.consumer_app_id=${app})` },
  { kind: "trust_access_request", table: "trust_private.access_requests", owner: "consumer_app_id, provider_app_id", reason: "capability access request",
    count: count("trust_private.access_requests", app => `consumer_app_id=${app} OR provider_app_id=${app}`) },
  { kind: "resource_consent", table: "app_private.resource_consents", owner: "owned record or object", reason: "resource consent",
    count: count("app_private.resource_consents c", resourceOwner) },
  { kind: "resource_consent_request", table: "app_private.resource_consent_requests", owner: "owned record or object", reason: "resource consent request",
    count: count("app_private.resource_consent_requests c", resourceOwner) },
  { kind: "record_query_cursor", table: "app_private.record_query_cursors", owner: "owner_app_id", reason: "live record query cursor",
    count: (tenant, app) => `SELECT count(*) FROM app_private.record_query_cursors
      WHERE tenant_id=${tenant} AND owner_app_id=${app} AND expires_at>statement_timestamp()` },
  { kind: "record_lock", table: "app_private.record_locks", owner: "owner_app_id", reason: "live record lock",
    count: (tenant, app) => `SELECT count(*) FROM app_private.record_locks
      WHERE tenant_id=${tenant} AND owner_app_id=${app} AND locked_until>statement_timestamp()` },
  { kind: "record_export", table: "app_private.record_export_snapshots", owner: "owner_app_id", reason: "open record export",
    count: (tenant, app) => `SELECT count(*) FROM app_private.record_export_snapshots
      WHERE tenant_id=${tenant} AND owner_app_id=${app} AND expires_at>statement_timestamp()` },
  { kind: "audit_app_export", table: "app_private.audit_export_snapshots", owner: "app ID in view_scope", reason: "open audit export",
    count: (tenant, app) => `SELECT count(*) FROM app_private.audit_export_snapshots
      WHERE tenant_id=${tenant} AND view_scope->>'mode'='app' AND view_scope->>'appId'=(${app})::text
        AND expires_at>statement_timestamp()` },
  { kind: "idempotency_result", table: "app_private.idempotency_results", owner: "enrolled app caller scope", reason: "live mutation receipt",
    count: (tenant, app) => `SELECT count(*) FROM app_private.idempotency_results
      WHERE tenant_id=${tenant} AND expires_at>statement_timestamp()
        AND caller_scope IN (
          SELECT sha256(convert_to((jsonb_build_array(enrolled_app.issuer,caller.subject,
            enrolled_app.oauth_client_id,enrolled_app.app_id,NULL::text) || caller.suffix)::text,'UTF8'))
          FROM ${appEnrollment}
          CROSS JOIN LATERAL (
            SELECT e.resource_subject AS subject, '[]'::jsonb AS suffix
            UNION ALL SELECT e.resource_subject,jsonb_build_array(u.unit) FROM app_private.directory_units u
              WHERE u.tenant_id=enrolled_app.tenant_id
            UNION ALL SELECT m.subject,jsonb_build_array(m.unit) FROM app_private.directory_members m
              WHERE m.tenant_id=enrolled_app.tenant_id
            UNION ALL SELECT d.login_subject,'[]'::jsonb FROM app_private.audit_app_delegates d
              WHERE (d.tenant_id,d.app_id)=(enrolled_app.tenant_id,enrolled_app.app_id)
          ) caller
          WHERE enrolled_app.tenant_id=${tenant} AND enrolled_app.app_id=${app} AND caller.subject IS NOT NULL)` },
  { kind: "queue_lease", table: queueMessages, owner: "owning queue or leasing app", reason: "active queue lease",
    count: (tenant, app) => `SELECT count(*) FROM app_private.queue_messages m
      JOIN app_private.message_queues q USING (tenant_id,queue_id)
      WHERE m.tenant_id=${tenant} AND m.lease_app_id IS NOT NULL AND m.available_at>statement_timestamp()
        AND (q.owner_app_id=${app} OR m.lease_app_id=${app})` },
  { kind: "workflow_delegated_policy", table: "app_private.workflow_delegated_policies", owner: "app_id", reason: "delegated workflow policy",
    count: count("app_private.workflow_delegated_policies", owned("app_id")) },
  { kind: "workflow_task_assignment", table: "app_private.workflow_task_claims", owner: "workflow execution", reason: "live workflow task claim",
    count: (tenant, app) => `SELECT count(*) FROM app_private.workflow_task_claims c
      JOIN app_private.workflow_executions r ON (r.tenant_id,r.execution_id)=(c.tenant_id,c.execution_id)
      WHERE c.tenant_id=${tenant} AND c.expires_at>statement_timestamp() AND ${workflowOwned(tenant, app)}` },
  { kind: "workflow_completion", table: "app_private.workflow_completion_outbox", owner: "workflow execution", reason: "unsettled workflow completion",
    count: (tenant, app) => `SELECT count(*) FROM app_private.workflow_completion_outbox o
      JOIN app_private.workflow_executions r ON (r.tenant_id,r.execution_id)=(o.tenant_id,o.execution_id)
      WHERE o.tenant_id=${tenant} AND o.state IN ('pending','unconfirmed') AND ${workflowOwned(tenant, app)}` },
];

export const unsupportedStateKinds = Object.freeze(unsupportedStates.map(({ kind }) => kind));

export const stateClassification = Object.freeze([
  { kind: "application_enrollment", tables: ["app_private.applications", "app_private.enrollments"], owner: "app_id / oauth_client_id", support: "prerequisite" },
  { kind: "record_collection", tables: ["app_private.record_collections"], owner: "owner_app_id", support: "backup" },
  { kind: "record", tables: ["core.app_records"], owner: "owner_app_id", support: "backup" },
  { kind: "record_field_projection", tables: ["app_private.record_field_values"], owner: "owner_app_id", support: "derived" },
  { kind: "record_read_grant", tables: ["app_private.record_read_grants"], owner: "owner_app_id", support: "backup" },
  { kind: "record_audit_action", tables: ["app_private.app_audit_actions"], owner: "app_id", support: "backup" },
  { kind: "object_metadata", tables: ["app_private.resource_objects"], owner: "owner_app_id", support: "backup" },
  { kind: "object_bytes", tables: ["object store"], owner: "owner_app_id", support: "backup" },
  { kind: "object_quota", tables: ["app_private.object_quotas"], owner: "owner_app_id", support: "backup" },
  { kind: "resource_share", tables: ["app_private.resource_shares"], owner: "owner_app_id", support: "backup" },
  { kind: "message_queue", tables: ["app_private.message_queues"], owner: "owner_app_id", support: "backup" },
  { kind: "queue_message", tables: ["app_private.queue_messages"], owner: "owning queue", support: "backup" },
  { kind: "audit_evidence", tables: ["app_private.audit", "app_private.audit_app_payloads"], owner: "actor_app_id", support: "backup" },
  { kind: "audit_policy", tables: ["app_private.audit_app_units", "app_private.audit_app_delegates"], owner: "app_id", support: "backup" },
  { kind: "audit_rate", tables: ["app_private.audit_app_rate"], owner: "app_id", support: "excluded" },
  { kind: "search_projection", tables: ["Typesense collection", "app_private.search_index_jobs", "app_private.search_generations"], owner: "tenant", support: "derived" },
  { kind: "event_projection", tables: ["app_private.event_heads", "app_private.event_notifications", "app_private.event_observed_tasks"], owner: "tenant", support: "derived" },
  { kind: "audit_chain_head", tables: ["app_private.audit_chain_heads"], owner: "tenant", support: "excluded" },
  { kind: "directory_state", tables: ["app_private.directory_*"], owner: "tenant", support: "prerequisite" },
  { kind: "workflow_definition", tables: ["app_private.workflow_definition_policies", "Flowable definitions"], owner: "tenant", support: "prerequisite" },
  { kind: "workflow_execution", tables: ["app_private.workflow_executions", "Flowable runtime"], owner: "delegated_app_id / caller_scope", support: "refuse" },
  { kind: "workflow_reminder", tables: ["app_private.workflow_reminders"], owner: "workflow execution", support: "derived" },
  { kind: "tenant_ledger", tables: ["core.workflow_requests", "core.records"], owner: "tenant", support: "excluded" },
  { kind: "identity_and_credentials", tables: ["Keycloak", "OpenBao"], owner: "external", support: "excluded" },
  ...unsupportedStates.map(({ kind, table, owner, reason }) => ({ kind, tables: [table], owner, support: "refuse", reason })),
].map(Object.freeze));

function formatUnsupportedState(counts) {
  const present = Object.entries(counts)
    .filter(([, value]) => value === "unknown" || Number(value) > 0)
    .sort(([left], [right]) => left.localeCompare(right));
  return present.length ? `app_backup_unsupported_state: ${present.map(([kind, value]) => `${kind}=${value}`).join(", ")}` : null;
}

export async function requireSupportedState({ unsupported, workflows }, probe) {
  const ids = new Set(workflows.filter(id => typeof id === "string" && id.length));
  let finished = [];
  let active = workflows.length;
  if (ids.size) {
    try {
      finished = await probe([...ids]);
      if (!Array.isArray(finished) || new Set(finished).size !== finished.length ||
          finished.some(id => !ids.has(id))) throw new Error("Invalid workflow probe result");
      active -= finished.length;
    } catch {
      active = "unknown";
    }
  }
  const message = formatUnsupportedState({ ...unsupported, workflow_execution: active });
  if (message) throw new Error(message);
  return finished;
}

export function parseArgs(argv) {
  const [command, subject, ...args] = argv;
  if (command === "backup" && uuid.test(subject ?? "") &&
      (args.length === 0 || (args.length === 2 && args[0] === "--out" && args[1] && !args[1].startsWith("--")))) {
    return { command, appId: subject, out: args[1] };
  }
  if (command === "restore" && subject && !subject.startsWith("--") && args.includes("--yes") &&
      new Set(args).size === args.length && args.every(arg => ["--yes", "--replace"].includes(arg))) {
    return { command, directory: subject, replace: args.includes("--replace") };
  }
  throw new Error("Usage: app-backup.mjs backup <appId> [--out dir] | restore <dir> --yes [--replace]");
}

function regularFile(path) {
  if (!lstatSync(path).isFile()) throw new Error(`Archive entry is not a regular file: ${basename(path)}`);
  return path;
}

export async function validateArchive(directory) {
  const manifest = JSON.parse(readFileSync(regularFile(join(directory, "manifest.json")), "utf8"));
  const { tenant, appId, schemaVersion, files } = manifest;
  if (manifest.format !== format || typeof tenant !== "string" || !tenantPattern.test(tenant) || !uuid.test(appId) ||
      !Number.isSafeInteger(schemaVersion) || schemaVersion < 65 || !Number.isFinite(Date.parse(manifest.createdAt)) ||
      !Array.isArray(files)) throw new Error("Invalid application backup manifest");
  const names = new Set();
  for (const { name, sha256: digest } of files) {
    if (typeof name !== "string" || !(name === "snapshot.json" || name === "audit.json" || (name.startsWith("object-") && name.endsWith(".bin") &&
        uuid.test(name.slice(7, -4)))) || names.has(name) || !/^[a-f0-9]{64}$/.test(digest)) {
      throw new Error("Invalid file inventory");
    }
    if (await sha256(regularFile(join(directory, name))) !== digest) throw new Error(`Checksum mismatch: ${name}`);
    names.add(name);
  }
  if (!names.has("snapshot.json") || !names.has("audit.json") ||
      readdirSync(directory).some(name => name !== "manifest.json" && !names.has(name))) throw new Error("Unexpected archive contents");
  const readMetadata = name => JSON.parse(readFileSync(join(directory, name), "utf8"));
  const snapshot = readMetadata("snapshot.json");
  if (snapshot.appId !== appId || snapshot.tenant !== tenant || snapshot.schemaVersion !== schemaVersion ||
      typeof snapshot.issuer !== "string" || typeof snapshot.client !== "string" || typeof snapshot.owner !== "string" || typeof snapshot.provider !== "string" ||
      !snapshot.rows || ![[...tableNames].sort(), [...legacyTables].sort()].some(names =>
        JSON.stringify(names) === JSON.stringify(Object.keys(snapshot.rows).sort()))) {
    throw new Error("Snapshot scope differs from the manifest");
  }
  const ownedQueues = [];
  for (const [table, column] of dataTables) {
    const rows = rowsOf(snapshot, table);
    if (!Array.isArray(rows)) throw new Error(`Invalid ownership in ${table}`);
    const owned = table === queueMessages
      ? row => ownedQueues.some(queue => queue.queue_id === row.queue_id)
      : row => row[column] === appId;
    if (rows.some(row => row?.tenant_id !== tenant || !owned(row))) throw new Error(`Invalid ownership in ${table}`);
    if (table === "app_private.message_queues" && rows.some(row =>
        !Array.isArray(row.producer_apps) || !Array.isArray(row.consumer_apps) ||
        !Array.isArray(row.producer_versions) || !Array.isArray(row.consumer_versions) ||
        !Number.isSafeInteger(row.max_attempts))) {
      throw new Error(`Invalid queue shape in ${table}`);
    }
    if (table === "app_private.message_queues") ownedQueues.push(...rows);
    if (table === queueMessages && rows.some(row => row.lease_app_id != null || row.lease_token != null)) {
      throw new Error("Queue lease credentials in app_private.queue_messages");
    }
  }
  const objects = snapshot.rows["app_private.resource_objects"].filter(row => !row.deleted);
  const expected = new Set(objects.map(row => objectFile(row.id)));
  if (objects.some(row => !uuid.test(row.id) || !uuid.test(row.version) || !names.has(objectFile(row.id)) ||
      !Number.isSafeInteger(row.size_bytes) || row.size_bytes < 1 || row.size_bytes > 5242880 ||
      lstatSync(join(directory, objectFile(row.id))).size !== row.size_bytes) || objects.length !== expected.size ||
      names.size !== expected.size + 2) throw new Error("Object inventory does not match metadata");
  const audit = readMetadata("audit.json");
  if (audit.tenant !== tenant || audit.appId !== appId || !Array.isArray(audit.entries) || audit.entries.some(entry =>
    entry?.tenant_id !== tenant || entry.actor_app_id !== appId)) {
    throw new Error("Audit evidence scope differs from the manifest");
  }
  if (audit.payloads !== undefined) {
    const events = new Set(audit.entries.filter(entry => entry.schema_version === 2).map(entry => entry.event_id));
    if (!Array.isArray(audit.payloads) || audit.payloads.some(payload =>
      payload?.tenant_id !== tenant || !uuid.test(payload.event_id) || !events.delete(payload.event_id) ||
      typeof payload.visible_to_subject !== "boolean" || !payload.entry ||
      typeof payload.entry !== "object" || Array.isArray(payload.entry)) || events.size) {
      throw new Error("Audit payload does not match app audit evidence");
    }
  }
  return { manifest, snapshot, objects };
}

const psql = ["exec", "-T", "database", "psql", "-XAtq", "-U", "junctura_admin", "-d", "junctura_data",
  "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=terse"];
async function sql(scratch, text) {
  const input = join(scratch, "command.sql"), output = join(scratch, "result");
  writeFileSync(input, "SET standard_conforming_strings=on;\n" + text, { mode: 0o600 });
  await compose([...psql, "-f", "-"], { input, output });
  return readFileSync(output, "utf8").trim();
}

// A fresh UUID remains inaccessible through Core until PostgreSQL references it.
async function objectBytes(method, tenant, appId, id, version, transfer = {}) {
  if (!tenantPattern.test(tenant) || ![appId, id, version].every(value => uuid.test(value))) throw new Error("Invalid object path");
  await compose(["exec", "-T", "core", "node", "--input-type=module", "-e", `
    import { pipeline } from "node:stream/promises";
    import { Readable } from "node:stream";
    import { requireCleanObject } from "./src/modules/objects/malware-scan.mjs";
    const [method, path] = process.argv.slice(1);
    const options = { method, redirect: "error", signal: AbortSignal.timeout(30000) };
    if (method === "POST") {
      const data = new FormData();
      const bytes = await new Response(Readable.toWeb(process.stdin)).arrayBuffer();
      await requireCleanObject(Buffer.from(bytes), {
        clamavHost: process.env.CLAMAV_HOST, clamavPort: Number(process.env.CLAMAV_PORT),
      });
      data.append("file", new Blob([bytes]), "backup.bin");
      options.body = data;
    }
    const result = await fetch(process.env.OBJECTS_URL + "/" + path, options);
    if (!result.ok && !(method === "DELETE" && result.status === 404)) throw new Error("Object transfer failed (" + result.status + ")");
    if (method === "GET") await pipeline(result.body, process.stdout);
    else await result.arrayBuffer();
  `, method, `junctura-app/${tenant}/${appId}/${id}/${version}`], transfer);
}

function unsupportedCounts(tenant, app, snapshot) {
  return `jsonb_build_object(${unsupportedStates.map(({ kind, count }) =>
    `${sqlQuote(kind)},(${count(tenant, app, snapshot)})`).join(",")})`;
}

function snapshotSql(appId) {
  const app = sqlQuote(appId);
  const ownedQueues = "EXISTS (SELECT FROM app_private.message_queues q WHERE (q.tenant_id,q.queue_id)=(r.tenant_id,r.queue_id) AND q.owner_app_id=a.app_id)";
  return `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
    SELECT jsonb_build_object('tenant',a.tenant_id,'appId',a.app_id,'issuer',a.issuer,'client',a.oauth_client_id,
      'owner',a.owner_subject,'provider',a.provider_origin,'schemaVersion',(SELECT max(version) FROM core.schema_migrations),
      'unsupported',${unsupportedCounts("a.tenant_id", "a.app_id")},
      'workflows',${workflowCandidates("a.tenant_id", "a.app_id")},
      'rows',jsonb_build_object(
        ${dataTables.map(([table, column]) => `${sqlQuote(table)},(SELECT coalesce(jsonb_agg(${table === queueMessages
          ? "to_jsonb(r) - 'lease_app_id' - 'lease_token'" : "to_jsonb(r)"}), '[]'::jsonb)
          FROM ${table} r WHERE r.tenant_id=a.tenant_id AND ${table === queueMessages ? ownedQueues
            : `r.${column}=a.app_id`})`).join(",\n")}
      ),'audit',jsonb_build_object('tenant',a.tenant_id,'appId',a.app_id,'entries',(
        SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.chain_seq), '[]'::jsonb)
        FROM app_private.audit e WHERE e.tenant_id=a.tenant_id AND e.actor_app_id=a.app_id),
        'payloads',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.event_id), '[]'::jsonb)
        FROM app_private.audit_app_payloads p JOIN app_private.audit e
          ON (e.tenant_id,e.event_id)=(p.tenant_id,p.event_id)
        WHERE e.tenant_id=a.tenant_id AND e.actor_app_id=a.app_id)))
    FROM app_private.applications a WHERE a.app_id=${app};
    COMMIT;`;
}

const operatorClaims = tenant => sqlQuote(JSON.stringify({ tenant_id: tenant,
  iss: "urn:junctura:operator", sub: "compose-operator", client_id: "app-backup" }));

const workflowProbe = `
import { workflowRequest } from "./src/modules/workflow/client.mjs";
let input = "";
for await (const chunk of process.stdin) input += chunk;
const { tenant, ids } = JSON.parse(input);
const config = { workflowUrl: process.env.WORKFLOW_URL, workflowPassword: process.env.WORKFLOW_ADMIN_PASSWORD };
const finished = [];
async function check(id) {
  try {
    const query = new URLSearchParams({ tenantId: tenant, processInstanceId: id, size: "2" });
    const result = await workflowRequest(config, "history/historic-process-instances?" + query);
    if (!Array.isArray(result?.data) || result.data.length !== 1) return;
    const [item] = result.data;
    if (item?.id === id && item.tenantId === tenant && typeof item.endTime === "string" &&
        Number.isFinite(Date.parse(item.endTime))) finished.push(id);
  } catch (error) {
    if (error.status !== 404) throw error;
  }
}
for (let offset = 0; offset < ids.length; offset += 8) {
  await Promise.all(ids.slice(offset, offset + 8).map(check));
}
console.log(JSON.stringify(finished));
`;

async function finishedWorkflows(scratch, tenant, ids) {
  const input = join(scratch, "workflows.json"), output = join(scratch, "workflow-state");
  writeFileSync(input, JSON.stringify({ tenant, ids }), { mode: 0o600 });
  await compose(["exec", "-T", "core", "node", "--input-type=module", "-e", workflowProbe], { input, output });
  return JSON.parse(readFileSync(output, "utf8"));
}

async function backup(options, scratch) {
  const result = await sql(scratch, snapshotSql(options.appId));
  if (!result || result.split("\n").length !== 1) throw new Error("Application ID did not identify one application");
  const { audit, unsupported, workflows, ...snapshot } = JSON.parse(result);
  await requireSupportedState({ unsupported, workflows }, ids => finishedWorkflows(scratch, snapshot.tenant, ids));
  const { tenant, appId, schemaVersion } = snapshot;
  const directory = resolve(options.out ?? `backups/app-${appId.slice(0, 8)}-${backupName()}`);
  if (existsSync(directory)) throw new Error("Backup directory already exists");
  mkdirSync(dirname(directory), { recursive: true });
  const temporary = mkdtempSync(join(dirname(directory), ".app-backup-"));
  let audited = false;
  try {
    writeFileSync(join(temporary, "snapshot.json"), JSON.stringify(snapshot));
    writeFileSync(join(temporary, "audit.json"), JSON.stringify(audit));
    for (const row of snapshot.rows["app_private.resource_objects"]) {
      if (row.deleted) continue;
      const path = join(temporary, objectFile(row.id));
      await objectBytes("GET", tenant, appId, row.id, row.version, { output: path });
    }
    const files = [];
    for (const name of readdirSync(temporary).sort()) files.push({ name, sha256: await sha256(join(temporary, name)) });
    writeFileSync(join(temporary, "manifest.json"), JSON.stringify({
      format, tenant, appId, schemaVersion, createdAt: new Date().toISOString(), files,
    }, null, 2) + "\n");
    await validateArchive(temporary);
    if (existsSync(directory)) throw new Error("Backup directory already exists");
    const digest = await sha256(join(temporary, "manifest.json"));
    await sql(scratch, `BEGIN;
      SELECT set_config('request.jwt.claims',${operatorClaims(tenant)},true);
      SELECT app_private.audit_append('application.backed_up','application',${sqlQuote(appId)},0,
        'success','app_backup',${sqlQuote(digest)});
      COMMIT;`);
    audited = true;
    try { renameSync(temporary, directory); }
    catch { throw new Error(`Verified backup remains at ${temporary}`); }
    console.log(`Application backup: ${directory}`);
  } finally { if (!audited) rmSync(temporary, { recursive: true, force: true }); }
}

function requireDependencies(snapshot) {
  const source = table => sourceRows(snapshot, table);
  return `
    IF EXISTS (SELECT FROM ${source("app_private.resource_shares")} s
      WHERE (s.grantee_app_id IS NOT NULL AND NOT EXISTS (SELECT FROM app_private.applications a
              WHERE (a.tenant_id,a.app_id)=(s.tenant_id,s.grantee_app_id)))
        OR (s.grantee_app_group IS NOT NULL AND NOT EXISTS (SELECT FROM app_private.app_groups g
              WHERE (g.tenant_id,g.app_group)=(s.tenant_id,s.grantee_app_group))))
      THEN RAISE EXCEPTION 'Missing dependency for a resource share'; END IF;
    IF EXISTS (SELECT FROM ${source("app_private.record_read_grants")} r
      WHERE NOT EXISTS (SELECT FROM app_private.principals p
        WHERE (p.tenant_id,p.issuer,p.subject,p.management_client)=(r.tenant_id,r.issuer,r.subject,r.management_client)))
      THEN RAISE EXCEPTION 'Missing dependency for a record read grant'; END IF;
    IF EXISTS (SELECT FROM ${source("app_private.audit_app_units")} r
      WHERE NOT EXISTS (SELECT FROM app_private.directory_units u
        WHERE (u.tenant_id,u.unit)=(r.tenant_id,r.unit) AND NOT u.pending_delete))
      THEN RAISE EXCEPTION 'Missing dependency for an audit unit'; END IF;
    IF EXISTS (SELECT FROM ${source("app_private.message_queues")} q, unnest(q.producer_apps) peer
      WHERE NOT EXISTS (SELECT FROM app_private.applications a WHERE (a.tenant_id,a.app_id)=(q.tenant_id,peer)))
      THEN RAISE EXCEPTION 'Missing dependency for a queue producer app'; END IF;
    IF EXISTS (SELECT FROM ${source("app_private.message_queues")} q, unnest(q.consumer_apps) peer
      WHERE NOT EXISTS (SELECT FROM app_private.applications a WHERE (a.tenant_id,a.app_id)=(q.tenant_id,peer)))
      THEN RAISE EXCEPTION 'Missing dependency for a queue consumer app'; END IF;
    IF EXISTS (SELECT FROM ${source(queueMessages)} m
      WHERE NOT EXISTS (SELECT FROM app_private.applications a WHERE (a.tenant_id,a.app_id)=(m.tenant_id,m.producer_app_id)))
      THEN RAISE EXCEPTION 'Missing dependency for a queue message producer'; END IF;
    IF EXISTS (SELECT FROM ${source("app_private.message_queues")} q,
        unnest(q.producer_versions || q.consumer_versions) capability_version
      WHERE NOT EXISTS (SELECT FROM app_private.capability_versions v
        WHERE (v.tenant_id,v.provider_app_id,v.version_id)=(q.tenant_id,q.owner_app_id,capability_version)))
      THEN RAISE EXCEPTION 'Missing dependency for a queue capability version'; END IF;
  `;
}

function ownedState(table, column, tenant, appId) {
  return table === queueMessages
    ? `EXISTS (SELECT FROM ${table} m WHERE m.tenant_id=${sqlQuote(tenant)} AND EXISTS (SELECT FROM app_private.message_queues q
        WHERE (q.tenant_id,q.queue_id)=(m.tenant_id,m.queue_id) AND q.owner_app_id=${sqlQuote(appId)}))`
    : `EXISTS (SELECT FROM ${table} WHERE ${appWhere(column, tenant, appId)})`;
}

function targetChecks(snapshot, replace, finished) {
  const { tenant, appId, schemaVersion, issuer, client, owner, provider } = snapshot;
  const t = sqlQuote(tenant), a = sqlQuote(appId);
  const owned = column => appWhere(column, tenant, appId);
  const uncovered = dataTables.filter(([table]) => !(table in snapshot.rows));
  const unverifiedWorkflows = `SELECT count(*) FROM app_private.workflow_executions r
    WHERE r.tenant_id=${t} AND ${workflowOwned(t, a)} AND (r.execution_id IS NULL OR r.execution_id NOT IN (
      SELECT jsonb_array_elements_text(${sqlQuote(JSON.stringify(finished))}::jsonb)))`;
  const body = `DECLARE unsupported text; BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(${sqlQuote(`junctura.app-backup:${tenant}:${appId}`)},0));
    PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array('object-quota',${t}::text,${a}::uuid)::text,0));
    PERFORM FROM app_private.applications
      WHERE ${owned("app_id")} AND issuer=${sqlQuote(issuer)} AND oauth_client_id=${sqlQuote(client)}
        AND owner_subject=${sqlQuote(owner)} AND provider_origin=${sqlQuote(provider)} FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Matching application enrollment is required'; END IF;
    PERFORM FROM app_private.enrollments WHERE tenant_id=${t} AND issuer=${sqlQuote(issuer)}
      AND oauth_client_id=${sqlQuote(client)} AND owner_subject=${sqlQuote(owner)}
      AND provider_origin=${sqlQuote(provider)} FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Matching application enrollment is required'; END IF;
    PERFORM FROM app_private.message_queues WHERE ${owned("owner_app_id")} FOR UPDATE;
    IF (SELECT max(version) FROM core.schema_migrations)<${schemaVersion}
      THEN RAISE EXCEPTION 'Target database is older than the backup'; END IF;
    SELECT string_agg(key||'='||value, ', ' ORDER BY key COLLATE "C") INTO unsupported
      FROM jsonb_each_text(${unsupportedCounts(t, a, snapshot)} || jsonb_build_object('workflow_execution',(${unverifiedWorkflows})))
      WHERE value <> '0';
    IF unsupported IS NOT NULL THEN RAISE EXCEPTION 'app_backup_unsupported_state: %', unsupported; END IF;
    IF EXISTS (SELECT FROM core.app_records r JOIN ${sourceRows(snapshot, "core.app_records")} x USING (tenant_id,id)
      WHERE r.owner_app_id<>${a}) THEN RAISE EXCEPTION 'Backup record ID belongs to another application'; END IF;
    ${requireDependencies(snapshot)}
    ${replace && uncovered.length ? `IF ${uncovered.map(([table, column]) => ownedState(table, column, tenant, appId)).join(" OR ")}
        THEN RAISE EXCEPTION 'Target application has state outside the archive'; END IF;` : ""}
    ${replace ? "" : `IF ${dataTables.map(([table, column]) => ownedState(table, column, tenant, appId)).join(" OR ")}
        THEN RAISE EXCEPTION 'Target application has existing state, use --replace'; END IF;`}
    END`;
  return `DO ${sqlQuote(body)};`;
}

function restoreSql(snapshot, replace, operation, finished) {
  const t = sqlQuote(snapshot.tenant), a = sqlQuote(snapshot.appId);
  const owned = column => appWhere(column, snapshot.tenant, snapshot.appId);
  const claims = operatorClaims(snapshot.tenant);
  const records = "core.app_records";
  const rows = table => sourceRows(snapshot, table);
  const inserts = dataTables.filter(([table]) => rowsOf(snapshot, table).length).map(([table]) =>
    `INSERT INTO ${table} SELECT x.* FROM ${rows(table)} x${table === records
      ? ` WHERE NOT EXISTS (SELECT FROM core.app_records y WHERE (y.tenant_id,y.id)=(x.tenant_id,x.id)
          AND y.owner_app_id=${a} AND y.archived_at IS NOT NULL)` : ""};`).join("\n");
  const immutableRecords = `BEGIN
    IF EXISTS (SELECT FROM core.app_records r WHERE r.${owned("owner_app_id")} AND to_jsonb(r)->>'archived_at' IS NOT NULL
        AND NOT EXISTS (SELECT FROM ${rows(records)} x WHERE to_jsonb(r)=to_jsonb(x)))
      THEN RAISE EXCEPTION 'Replace cannot alter an archived record'; END IF;
    END`;
  // Keep new reservations from appearing between the final check and COMMIT.
  return `BEGIN;
    SET LOCAL lock_timeout='10s';
    LOCK TABLE app_private.workflow_executions IN SHARE MODE;
    ${targetChecks(snapshot, replace, finished)}
    DO ${sqlQuote(immutableRecords)};
    ${replace ? dataTables.filter(([table]) => table in snapshot.rows).reverse().map(([table, col]) =>
      `DELETE FROM ${table} r WHERE ${col === null
        ? `r.tenant_id=${t} AND EXISTS (SELECT FROM app_private.message_queues q
            WHERE (q.tenant_id,q.queue_id)=(r.tenant_id,r.queue_id) AND q.owner_app_id=${a})`
        : owned(col)}${table === records ? " AND to_jsonb(r)->>'archived_at' IS NULL" : ""};`).join("\n") : ""}
    ${inserts}
    SELECT app_private.record_replace_projection(r) FROM core.app_records r WHERE ${owned("owner_app_id")};
    DO $audit$ BEGIN
      PERFORM set_config('request.jwt.claims',${claims},true);
      PERFORM app_private.audit_append('application.restored','application',${a},0,'success','app_restore',${sqlQuote(operation)});
    END $audit$;
    COMMIT;`;
}

async function restore(options, scratch) {
  const directory = resolve(options.directory);
  const { manifest, snapshot, objects } = await validateArchive(directory);
  const checksums = new Map(manifest.files.map(file => [file.name, file.sha256]));
  const { tenant, appId } = snapshot;
  const state = JSON.parse(await sql(scratch, `SELECT jsonb_build_object(
    'unsupported',${unsupportedCounts(sqlQuote(tenant), sqlQuote(appId), snapshot)},
    'workflows',${workflowCandidates(sqlQuote(tenant), sqlQuote(appId))});`));
  const finished = await requireSupportedState(state, ids => finishedWorkflows(scratch, tenant, ids));
  await sql(scratch, `SET lock_timeout='10s'; ${targetChecks(snapshot, options.replace, finished)}`);
  const staged = [];
  const operation = randomUUID();
  let mayBeCommitted = false;
  try {
    for (const row of objects) {
      row.version = randomUUID();
      staged.push(row);
      const input = join(directory, objectFile(row.id)), checked = join(scratch, "object");
      await objectBytes("POST", tenant, appId, row.id, row.version, { input });
      await objectBytes("GET", tenant, appId, row.id, row.version, { output: checked });
      if (checksums.get(objectFile(row.id)) !== await sha256(checked)) throw new Error("Staged object checksum mismatch");
    }
    mayBeCommitted = true;
    try {
      await sql(scratch, restoreSql(snapshot, options.replace, operation, finished));
    } catch (error) {
      const confirmed = await sql(scratch, `SELECT count(*) FROM app_private.audit WHERE ${appWhere("resource_id", tenant, appId)}
        AND event='application.restored' AND reason=${sqlQuote(operation)};`);
      if (confirmed !== "1") { mayBeCommitted = false; throw error; }
    }
    console.log(`Restored application ${appId} in ${tenant}`);
  } finally {
    if (!mayBeCommitted) for (const row of staged) {
      await objectBytes("DELETE", tenant, appId, row.id, row.version).catch(() => {});
    }
  }
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const scratch = mkdtempSync(join(resolve(process.env.TMPDIR ?? "/tmp"), "junctura-app-backup-"));
  chmodSync(scratch, 0o700);
  try {
    if (options.command === "backup") await backup(options, scratch);
    else await restore(options, scratch);
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
