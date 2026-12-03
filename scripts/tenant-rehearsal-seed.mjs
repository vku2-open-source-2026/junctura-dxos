// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Repeatable sample data for an isolated tenant-transfer rehearsal:
//   flock /tmp/jx-stack.lock npm run tenant:rehearsal-seed -- [--tenant demo]
//
// Seeds one verified subject, one capability consent and one completed technical
// checkpoint workflow on top of `npm run local:seed`. Core writes go through the
// real Gateway; the subject is provisioned through the Keycloak administration API
// and its operator binding, like `directory:provision`. Identifiers and idempotency
// keys derive from the tenant, stable labels and the exact payload so rerunning the
// command replays instead of duplicating. It never prints credentials or tokens and
// refuses reserved tenants and non-jx- projects.
import { createHash, randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { connectDemoStack, OWNER_PERMISSIONS } from "./lib/demo-stack.mjs";

const RESERVED_TENANTS = new Set(["production", "tenant-a", "tenant-b"]);
const tenantPattern = /^[a-z][a-z0-9-]{0,62}$/;
const projectPattern = /^jx-[a-z0-9](?:[a-z0-9-]{0,62})$/;
const usage = "Usage: npm run tenant:rehearsal-seed -- [--tenant demo]";

export function uuidFor(label) {
  const hex = createHash("sha256").update(`junctura-tenant-rehearsal/${label}`).digest("hex");
  const version = `4${hex.slice(13, 16)}`;
  const variant = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${version}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function parseOptions(argv, env = process.env) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, allowPositionals: false, options: {
      tenant: { type: "string", default: "demo" },
      help: { type: "boolean", default: false },
    } }));
  } catch { throw new Error(usage); }
  if (values.help) return { help: true };
  const tenant = values.tenant;
  if (!tenantPattern.test(tenant) || RESERVED_TENANTS.has(tenant)) throw new Error(`Refusing tenant ${tenant}; use a demo-style tenant on an isolated stack`);
  const project = env.COMPOSE_PROJECT_NAME?.trim();
  if (!projectPattern.test(project ?? "")) throw new Error("Refusing: COMPOSE_PROJECT_NAME is not an isolated jx- rehearsal project");
  return { tenant, project, help: false };
}

function q(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

async function adminResponse(stack, path, body, method = body === undefined ? "GET" : "POST") {
  return stack.admin(path, body, method);
}

async function adminJson(stack, path, body, method) {
  const response = await adminResponse(stack, path, body, method);
  if (![200, 201, 204].includes(response.status)) throw new Error(`Identity administration failed (${response.status})`);
  return response.status === 204 ? null : response.json();
}

async function ensureSubject(stack, tenant, issuer) {
  const subjectId = uuidFor(`subject/${tenant}`);
  const username = `rehearsal-subject-${tenant}`;
  const password = randomBytes(24).toString("hex");
  const existing = (await adminJson(stack, `users?username=${encodeURIComponent(username)}&exact=true`))[0];
  let id = existing?.id;
  if (!id) {
    const created = await adminResponse(stack, "users", {
      username, enabled: true, firstName: "Rehearsal", lastName: "Subject",
      email: `${username}@example.invalid`, emailVerified: true,
      attributes: { tenant_id: [tenant], subject_id: [subjectId] },
      credentials: [{ type: "password", value: password, temporary: false }],
    });
    if (created.status !== 201) throw new Error(`Create rehearsal subject failed (${created.status})`);
    id = created.headers.get("location").split("/").at(-1);
  } else {
    const current = await adminJson(stack, `users/${id}`);
    const updated = await adminResponse(stack, `users/${id}`, {
      ...current, attributes: { ...current.attributes, tenant_id: [tenant], subject_id: [subjectId] },
    }, "PUT");
    if (updated.status !== 204) throw new Error(`Update rehearsal subject failed (${updated.status})`);
    const reset = await adminResponse(stack, `users/${id}/reset-password`, {
      type: "password", value: password, temporary: false,
    }, "PUT");
    if (reset.status !== 204) throw new Error(`Reset rehearsal subject failed (${reset.status})`);
  }
  const roles = await Promise.all(["core-reader", "core-writer"].map(async name => adminJson(stack, `roles/${name}`)));
  for (const response of [
    await adminResponse(stack, `users/${id}/groups/${stack.group.id}`, undefined, "PUT"),
    await adminResponse(stack, `users/${id}/role-mappings/realm`, roles, "POST"),
  ]) if (response.status !== 204) throw new Error(`Bind rehearsal subject failed (${response.status})`);
  await stack.sql(`INSERT INTO app_private.subject_bindings(tenant_id,issuer,subject_id,login_subject)
    VALUES(${q(tenant)},${q(issuer)},${q(subjectId)},${q(id)})
    ON CONFLICT (tenant_id,issuer,subject_id) DO UPDATE SET login_subject=EXCLUDED.login_subject;`);
  return { id, subjectId, token: await stack.login(username, password) };
}

async function seedConsent(stack, tenant, subject) {
  const capability = (await stack.sql(`SELECT capability_id FROM app_private.capability_versions
    WHERE tenant_id=${q(tenant)} AND state='published' ORDER BY created_at LIMIT 1;`)).trim();
  const consumerApp = (await stack.sql(`SELECT app_id FROM app_private.applications
    WHERE tenant_id=${q(tenant)} AND oauth_client_id=${q(`app-${tenant}-vanban`)} LIMIT 1;`)).trim();
  if (!capability || !consumerApp) throw new Error("Demo capability or consumer application is missing; run npm run local:seed first");
  const listed = await fetch(`${stack.base}/v1/me/consents`, { headers: { Authorization: `Bearer ${subject.token}` } });
  if (listed.status !== 200) throw new Error(`List rehearsal consents failed (${listed.status})`);
  const existing = (await listed.json()).consents ?? [];
  if (existing.some(item => item.state === "active" && item.capabilityId === capability &&
      item.consumer?.appId === consumerApp)) {
    return "reused";
  }
  const consent = { consumerAppId: consumerApp, capabilityId: capability, purposes: ["review"],
    expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() };
  const response = await fetch(`${stack.base}/v1/me/consents`, {
    method: "POST",
    headers: { Authorization: `Bearer ${subject.token}`, "Content-Type": "application/json",
      "Idempotency-Key": uuidFor(`consent/${tenant}/${capability}/${consumerApp}/${consent.expiresAt}`) },
    body: JSON.stringify(consent),
  });
  if (response.status !== 201) throw new Error(`Create rehearsal consent failed (${response.status})`);
  return "created";
}

async function seedCheckpoint(stack, tenant, owner) {
  const definitions = await fetch(`${stack.base}/v1/workflows/definitions`, {
    headers: { Authorization: `Bearer ${owner.token}` },
  });
  if (definitions.status !== 200) throw new Error(`List workflow definitions failed (${definitions.status})`);
  const checkpoint = (await definitions.json()).items.find(item => item.key === "junctura_checkpoint");
  if (!checkpoint) throw new Error("Technical checkpoint definition is missing");
  const input = { reference: "REH-0001" };
  const start = await fetch(`${stack.base}/v1/workflows/executions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${owner.token}`, "Content-Type": "application/json",
      "Idempotency-Key": uuidFor(`checkpoint/${tenant}/${checkpoint.id}/${JSON.stringify(input)}`) },
    body: JSON.stringify({ definitionId: checkpoint.id, input }),
  });
  if (![200, 201].includes(start.status)) throw new Error(`Start rehearsal checkpoint failed (${start.status})`);
  const execution = await start.json();
  if (!execution?.id) throw new Error("Rehearsal checkpoint returned no execution");
  const complete = await fetch(`${stack.base}/v1/workflows/executions/${execution.id}/complete`, {
    method: "POST",
    headers: { Authorization: `Bearer ${owner.token}`, "Content-Type": "application/json",
      "Idempotency-Key": uuidFor(`checkpoint-complete/${tenant}/${execution.id}`) },
    body: "{}",
  });
  if (complete.status !== 200) throw new Error(`Complete rehearsal checkpoint failed (${complete.status})`);
  return start.status;
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const options = parseOptions(argv, env);
  if (options.help) {
    console.log(usage);
    return;
  }
  const { tenant } = options;
  const stack = await connectDemoStack({ tenant });
  await stack.ensureManagementClient();
  const owner = await stack.human("owner", OWNER_PERMISSIONS);
  const subject = await ensureSubject(stack, tenant, stack.issuer);
  const consent = await seedConsent(stack, tenant, subject);
  const checkpointStatus = await seedCheckpoint(stack, tenant, owner);
  console.log(`• ${tenant}: verified subject, ${consent} consent, checkpoint workflow start ${checkpointStatus}; sample data ready`);
}

if (process.argv[1] && process.argv[1].endsWith("/tenant-rehearsal-seed.mjs")) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
