// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { createHash } from "node:crypto";
import { applicationToken } from "../applications/applications.mjs";
import { dataRequest, sendRecordResult } from "../data/data.mjs";
import { HttpError, json, jsonObject, logicalRequestDigest, readRecordJson, requireWriter, uuidPattern } from "../../platform/http/http.mjs";
import { workflowRequest, workflowText } from "./client.mjs";
import { validateDefinition } from "./definition-policy.mjs";
import { workflowSummary } from "./summary.mjs";
import { completeTask, delegatedCaseAggregate, delegatedCaseList, engineId, executionPolicy, handleClaim, managedStart, releaseCancellationLease, requireDelegatedExecution, reserveCancellation, workflowTaskPage } from "./tasks.mjs";

export { startWorkflowReconciler } from "./tasks.mjs";
const executionStatuses = new Set(["running", "completed", "cancelled"]);
const aggregateFields = ["status", "definitionKey", "senderUnit", "receiverUnit", "startDay"];
const aggregateFieldSet = new Set(aggregateFields);
const MAX_AGGREGATE_GROUPS = 1000;
const MAX_AGGREGATE_TENANT_PAGES = 100;

export function canonicalInput(value, depth = 0) {
  if (depth > 32) throw new HttpError(400, "input_too_deep");
  if (Array.isArray(value)) return value.map((item) => canonicalInput(item, depth + 1));
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalInput(value[key], depth + 1)]));
  return value;
}

async function history(config, tenantId, query, includeProcessVariables = true) {
  return workflowRequest(config, `history/historic-process-instances?${new URLSearchParams({
    ...query, tenantId, includeProcessVariables: String(includeProcessVariables), size: "2",
  })}`);
}

async function execution(config, tenantId, id) {
  const result = await history(config, tenantId, { processInstanceId: id });
  const item = result.data[0];
  if (!item || item.tenantId !== tenantId || item.id !== id) throw new HttpError(404, "not_found");
  const definition = await workflowRequest(config, `repository/process-definitions/${encodeURIComponent(item.processDefinitionId)}`);
  if (definition.tenantId !== tenantId || definition.key === "junctura_c4a_single") throw new HttpError(404, "not_found");
  const input = item.variables?.find((variable) => variable.name === "input")?.value;
  const view = { id: item.id, definitionId: item.processDefinitionId,
    status: item.endTime ? (item.deleteReason ? "cancelled" : "completed") : "running",
    input: input ? JSON.parse(input) : {} };
  return { view, definitionKey: definition.key };
}

function parseListQuery(url, delegated = false) {
  const allowed = new Set(delegated ? ["limit", "status", "caseId", "cursor"] : ["limit", "status"]);
  for (const key of new Set(url.searchParams.keys())) {
    if (!allowed.has(key) || url.searchParams.getAll(key).length !== 1) {
      throw new HttpError(400, "invalid_query");
    }
  }
  const rawLimit = url.searchParams.get("limit") ?? "20";
  if (!/^\d+$/.test(rawLimit) || Number(rawLimit) < 1 || Number(rawLimit) > 100) {
    throw new HttpError(400, "invalid_query");
  }
  const status = url.searchParams.get("status");
  if (status !== null && !executionStatuses.has(status)) throw new HttpError(400, "invalid_query");
  if (!delegated) return { limit: Number(rawLimit), status };
  const caseId = url.searchParams.get("caseId");
  if (caseId !== null && !uuidPattern.test(caseId)) throw new HttpError(400, "invalid_query");
  const cursor = url.searchParams.get("cursor");
  if (cursor !== null && !/^[A-Za-z0-9_-]{1,1024}$/.test(cursor)) throw new HttpError(400, "invalid_query");
  return { limit: Number(rawLimit), status, caseId, cursor };
}

function aggregateInstant(value) {
  if (value === null) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!match || match[1] === "0000") throw new HttpError(400, "invalid_query");
  const now = Date.parse(value);
  const calendar = new Date(0);
  calendar.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (!Number.isFinite(now) || calendar.getUTCMonth() !== Number(match[2]) - 1 ||
      calendar.getUTCDate() !== Number(match[3])) throw new HttpError(400, "invalid_query");
  const utcYear = new Date(now).getUTCFullYear();
  if (utcYear < 1 || utcYear > 9999) throw new HttpError(400, "invalid_query");
  return now;
}

function parseAggregateQuery(url) {
  const allowed = new Set(["groupBy", "from", "to", "status", "definitionKey"]);
  for (const key of new Set(url.searchParams.keys())) {
    if (!allowed.has(key) || (key !== "groupBy" && url.searchParams.getAll(key).length !== 1)) {
      throw new HttpError(400, "invalid_query");
    }
  }
  const groupBy = url.searchParams.getAll("groupBy");
  if (groupBy.length > aggregateFields.length || new Set(groupBy).size !== groupBy.length ||
      groupBy.some(field => !aggregateFieldSet.has(field))) {
    throw new HttpError(400, "invalid_query");
  }
  const status = url.searchParams.get("status");
  if (status !== null && !executionStatuses.has(status)) throw new HttpError(400, "invalid_query");
  const definitionKey = url.searchParams.get("definitionKey");
  if (definitionKey !== null && !/^[a-z][a-z0-9_]{2,63}$/.test(definitionKey)) {
    throw new HttpError(400, "invalid_query");
  }
  const from = aggregateInstant(url.searchParams.get("from"));
  const to = aggregateInstant(url.searchParams.get("to"));
  if (from !== null && to !== null && from >= to) throw new HttpError(400, "invalid_query");
  return { groupBy, status, definitionKey, from, to };
}

function statusOf(item) {
  if (!item.endTime) return "running";
  return item.deleteReason ? "cancelled" : "completed";
}

function safeText(value, max = 200) {
  return typeof value === "string" && value.length >= 1 && value.length <= max &&
    !/[\u0000-\u001f\u007f]/u.test(value) ? value : null;
}

function caseTitle(item, definitionName) {
  if (!definitionName) return null;
  const raw = item.variables?.find((variable) => variable.name === "input")?.value;
  let input = raw;
  if (typeof raw === "string") {
    try { input = JSON.parse(raw); } catch { input = null; }
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return definitionName;
  const reference = safeText(input.reference, 32);
  return reference && /^[A-Z][A-Z0-9-]{0,31}$/.test(reference) ? `${definitionName} ${reference}` : definitionName;
}

async function activeTask(config, tenantId, id) {
  const tasks = await workflowRequest(config, `runtime/tasks?${new URLSearchParams({
    processInstanceId: id, tenantId, size: "1",
  })}`);
  const task = Array.isArray(tasks?.data) ? tasks.data[0] : undefined;
  if (!task || typeof task.id !== "string") return null;
  const groups = [];
  try {
    const links = await workflowRequest(config, `runtime/tasks/${encodeURIComponent(task.id)}/identitylinks`);
    if (Array.isArray(links)) {
      for (const link of links) {
        const group = link?.type === "candidate" ? safeText(link.group ?? link.groupId, 128) : null;
        if (group && !groups.includes(group)) groups.push(group);
      }
    }
  } catch {
    // Identity links are optional. The task itself is enough to show the step.
  }
  return {
    name: safeText(task.name),
    assignee: safeText(task.assignee, 128),
    groups,
    createTime: typeof task.createTime === "string" ? task.createTime : null,
  };
}

function definitionParts(item) {
  const parts = typeof item.processDefinitionId === "string" ? item.processDefinitionId.split(":") : [];
  return {
    key: safeText(parts[0], 128),
    version: /^\d+$/.test(parts[1] ?? "") ? Number(parts[1]) : null,
  };
}

function executionView(item, task, definitions) {
  const status = statusOf(item);
  const definitionId = safeText(item.processDefinitionId);
  const parts = definitionParts(item);
  const known = definitionId ? definitions.get(definitionId) : undefined;
  const definitionName = safeText(item.processDefinitionName) ?? known?.name ?? null;
  return {
    id: item.id,
    definition: {
      id: definitionId,
      key: safeText(item.processDefinitionKey, 128) ?? known?.key ?? parts.key ?? null,
      name: definitionName,
      version: Number.isInteger(item.processDefinitionVersion) ? item.processDefinitionVersion : known?.version ?? parts.version ?? null,
    },
    status,
    startedAt: item.startTime ?? null,
    updatedAt: item.endTime ?? task?.createTime ?? item.startTime ?? null,
    title: caseTitle(item, definitionName),
    currentStep: status === "running" && task ? {
      name: task.name,
      assignee: task.assignee,
      groups: task.groups,
    } : null,
  };
}

async function definitionIndex(config, tenantId) {
  const result = await workflowRequest(config, `repository/process-definitions?${new URLSearchParams({
    tenantId, latest: "true", size: "100",
  })}`);
  const definitions = new Map();
  for (const item of Array.isArray(result?.data) ? result.data : []) {
    const id = safeText(item?.id, 256);
    if (id) definitions.set(id, {
      key: safeText(item.key, 128),
      name: safeText(item.name),
      version: Number.isInteger(item.version) ? item.version : null,
    });
  }
  return definitions;
}

async function listExecutions(config, tenantId, { limit, status }) {
  const items = [];
  const definitions = await definitionIndex(config, tenantId);
  let start = 0;
  let scanned = 0;
  for (let page = 0; page < 20 && items.length < limit; page++) {
    const query = new URLSearchParams({
      tenantId, includeProcessVariables: "true", size: "100", start: String(start),
      sort: "startTime", order: "desc",
    });
    // Flowable's finished flag selects both completed and deleted instances; the
    // deleteReason is the only portable distinction and is filtered below.
    if (status === "running") query.set("finished", "false");
    else if (status) query.set("finished", "true");
    const result = await workflowRequest(config, `history/historic-process-instances?${query}`);
    const batch = Array.isArray(result?.data) ? result.data : [];
    scanned += batch.length;
    for (const item of batch) {
      if (!item || typeof item.id !== "string" || item.tenantId !== tenantId) continue;
      const definitionId = safeText(item.processDefinitionId, 256);
      const known = definitionId ? definitions.get(definitionId) : undefined;
      const definitionKey = safeText(item.processDefinitionKey, 128) ?? known?.key ?? definitionParts(item).key;
      if (definitionKey === "junctura_c4a_single") continue;
      if (status && statusOf(item) !== status) continue;
      const task = statusOf(item) === "running" ? await activeTask(config, tenantId, item.id) : null;
      items.push(executionView(item, task, definitions));
      if (items.length >= limit) break;
    }
    const total = Number.isInteger(result?.total) ? result.total : scanned;
    if (!batch.length || scanned >= total) break;
    start = scanned;
  }
  return { items, limit };
}

const cursorTime = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/;

function caseCursorAfter(cursor, scope) {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!Array.isArray(decoded) || decoded.length !== 3 || decoded[0] !== scope ||
        typeof decoded[1] !== "string" || !cursorTime.test(decoded[1]) ||
        typeof decoded[2] !== "string" || !uuidPattern.test(decoded[2])) {
      throw new Error();
    }
    const timestamp = new Date(decoded[1]);
    if (timestamp.getUTCFullYear() < 1 || timestamp.toISOString().slice(0, 19) !== decoded[1].slice(0, 19)) {
      throw new Error();
    }
    return [decoded[1], decoded[2]];
  } catch { throw new HttpError(400, "invalid_query"); }
}

async function delegatedCaseView(config, tenantId, row, status, definitions) {
  const result = await history(config, tenantId, { processInstanceId: row.executionId }, false);
  if (Array.isArray(result?.data) && result.data.length === 0) return null;
  const item = Array.isArray(result?.data) && result.data.length === 1 ? result.data[0] : null;
  if (item?.id !== row.executionId || item.tenantId !== tenantId || item.processDefinitionId !== row.definitionId) {
    throw new HttpError(503, "workflow_unavailable");
  }
  const currentStatus = statusOf(item);
  if (status && currentStatus !== status) return null;
  const name = safeText(item.processDefinitionName);
  if (!name && !definitions.has(row.definitionId)) {
    definitions.set(row.definitionId,
      workflowRequest(config, `repository/process-definitions/${encodeURIComponent(row.definitionId)}`)
        .then(definition => definition?.id === row.definitionId && definition.tenantId === tenantId
          ? safeText(definition.name) : null)
        .catch(error => { if (error.status === 404) return null; throw error; }));
  }
  const parts = definitionParts({ processDefinitionId: row.definitionId });
  const startedAt = typeof item.startTime === "string" ? item.startTime : null;
  return {
    caseId: row.caseId,
    id: row.executionId,
    definition: {
      id: row.definitionId,
      key: typeof row.definitionKey === "string" && row.definitionKey ? row.definitionKey : parts.key,
      name: name ?? (await definitions.get(row.definitionId)),
      version: Number.isInteger(item.processDefinitionVersion) ? item.processDefinitionVersion : parts.version,
    },
    status: currentStatus,
    dueAt: typeof row.dueAt === "string" ? row.dueAt : null,
    startedAt,
    updatedAt: typeof item.endTime === "string" ? item.endTime : startedAt,
    senderUnit: typeof row.senderUnit === "string" ? row.senderUnit : null,
    receiverUnit: typeof row.receiverUnit === "string" ? row.receiverUnit : null,
  };
}

async function delegatedCasePage(config, identity, url) {
  const { limit, status, caseId, cursor } = parseListQuery(url, true);
  const scope = logicalRequestDigest({ body: {
    tenant: identity.tenantId, issuer: identity.issuer, actor: identity.actor.sub,
    app: identity.humanAppId ?? null, client: identity.clientId ?? null,
    unit: identity.resourceUnit ?? null, subject: identity.subject ?? null, caseId, status } });
  const after = cursor === null ? undefined : caseCursorAfter(cursor, scope);
  const candidates = await delegatedCaseList(config, identity, {
    ...(caseId === null ? {} : { caseId }), limit: limit + 1, after });
  if (!Array.isArray(candidates) || candidates.length > limit + 1) {
    throw new HttpError(503, "workflow_unavailable");
  }
  const more = candidates.length > limit;
  const page = more ? candidates.slice(0, limit) : candidates;
  // The cursor names the final examined row; the SQL resumes strictly below
  // it, so filtered rows and empty pages continue without skipping or
  // repeating a case.
  const last = more ? page.at(-1) : null;
  if (more && (typeof last?.caseId !== "string" || !uuidPattern.test(last.caseId) ||
      typeof last.createdAt !== "string" || !cursorTime.test(last.createdAt))) {
    throw new HttpError(503, "workflow_unavailable");
  }
  for (const row of page) {
    if (typeof row?.caseId !== "string" || !uuidPattern.test(row.caseId) ||
        (caseId !== null && row.caseId !== caseId) ||
        typeof row.executionId !== "string" || !engineId.test(row.executionId) ||
        typeof row.definitionId !== "string" || !engineId.test(row.definitionId)) {
      throw new HttpError(503, "workflow_unavailable");
    }
  }
  const definitions = new Map();
  const items = [];
  for (let start = 0; start < page.length; start += 8) {
    const views = await Promise.all(page.slice(start, start + 8)
      .map(row => delegatedCaseView(config, identity.tenantId, row, status, definitions)));
    items.push(...views.filter(Boolean));
  }
  return { items, limit, nextCursor: more
    ? Buffer.from(JSON.stringify([scope, last.createdAt, last.caseId])).toString("base64url") : null };
}

function aggregateStartedAt(item) {
  if (typeof item.startTime !== "string") return null;
  const startedAt = Date.parse(item.startTime);
  return Number.isFinite(startedAt) ? startedAt : null;
}

function validAggregateRow(row) {
  return row && typeof row.executionId === "string" && engineId.test(row.executionId) &&
    typeof row.definitionId === "string" && engineId.test(row.definitionId) &&
    typeof row.definitionKey === "string" && /^[a-z][a-z0-9_]{2,63}$/.test(row.definitionKey) &&
    (row.senderUnit === null || typeof row.senderUnit === "string" && /^[a-z][a-z0-9-]{1,63}$/.test(row.senderUnit)) &&
    (row.receiverUnit === null || typeof row.receiverUnit === "string" && /^[a-z][a-z0-9-]{1,63}$/.test(row.receiverUnit));
}

async function delegatedAggregateEntries(config, identity, options) {
  const rows = await delegatedCaseAggregate(config, identity,
    options.definitionKey === null ? {} : { definitionKey: options.definitionKey });
  if (!Array.isArray(rows)) throw new HttpError(503, "workflow_unavailable");
  if (!rows.every(validAggregateRow)) throw new HttpError(503, "workflow_unavailable");
  const entries = [];
  for (let start = 0; start < rows.length; start += 8) {
    const views = await Promise.all(rows.slice(start, start + 8).map(async (row) => {
      const result = await history(config, identity.tenantId, { processInstanceId: row.executionId }, false);
      if (!Array.isArray(result?.data) || result.data.length > 1) throw new HttpError(503, "workflow_unavailable");
      if (result.data.length === 0) return null;
      const item = result.data[0];
      if (item?.id !== row.executionId || item.tenantId !== identity.tenantId ||
          item.processDefinitionId !== row.definitionId) throw new HttpError(503, "workflow_unavailable");
      return { status: statusOf(item), definitionKey: row.definitionKey, senderUnit: row.senderUnit,
        receiverUnit: row.receiverUnit, startedAt: aggregateStartedAt(item) };
    }));
    entries.push(...views.filter(Boolean));
  }
  return entries;
}

async function tenantAggregateEntries(config, tenantId, options) {
  const entries = [];
  let start = 0;
  let scanned = 0;
  for (let page = 0; page < MAX_AGGREGATE_TENANT_PAGES; page++) {
    const query = new URLSearchParams({
      tenantId, size: "100", start: String(start), sort: "startTime", order: "desc",
    });
    if (options.definitionKey !== null) query.set("processDefinitionKey", options.definitionKey);
    const result = await workflowRequest(config, `history/historic-process-instances?${query}`);
    const batch = Array.isArray(result?.data) ? result.data : [];
    scanned += batch.length;
    for (const item of batch) {
      if (!item || typeof item.id !== "string" || item.tenantId !== tenantId) continue;
      const definitionId = safeText(item.processDefinitionId, 256);
      const key = safeText(item.processDefinitionKey, 128) ?? (definitionId ? definitionParts(item).key : null);
      if (!key || key === "junctura_c4a_single" || (options.definitionKey !== null && key !== options.definitionKey)) continue;
      entries.push({ status: statusOf(item), definitionKey: key, senderUnit: null, receiverUnit: null,
        startedAt: aggregateStartedAt(item) });
    }
    const total = Number.isInteger(result?.total) ? result.total : scanned;
    if (!batch.length || scanned >= total) return entries;
    if (page + 1 === MAX_AGGREGATE_TENANT_PAGES) throw new HttpError(400, "workflow_aggregate_too_large");
    start = scanned;
  }
  return entries;
}

function aggregateDay(startedAt) {
  return startedAt === null ? null : new Date(startedAt).toISOString().slice(0, 10);
}

function aggregateRowOrder(left, right) {
  for (let index = 0; index < left.key.length; index++) {
    if (left.key[index] === right.key[index]) continue;
    if (left.key[index] === null) return -1;
    if (right.key[index] === null) return 1;
    return left.key[index] < right.key[index] ? -1 : 1;
  }
  return 0;
}

async function workflowExecutionAggregate(config, identity, url) {
  const options = parseAggregateQuery(url);
  let scope;
  let entries;
  if (identity.actor) {
    scope = "delegated-participant";
    entries = await delegatedAggregateEntries(config, identity, options);
  } else {
    scope = "tenant-management";
    await requireWorkflowAudit(identity, config);
    entries = await tenantAggregateEntries(config, identity.tenantId, options);
  }
  const matched = entries.filter((entry) => {
    if (options.status !== null && entry.status !== options.status) return false;
    if (options.definitionKey !== null && entry.definitionKey !== options.definitionKey) return false;
    if (options.from !== null && (entry.startedAt === null || entry.startedAt < options.from)) return false;
    if (options.to !== null && (entry.startedAt === null || entry.startedAt >= options.to)) return false;
    return true;
  });
  const groups = new Map();
  for (const entry of matched) {
    const key = options.groupBy.map(field => field === "startDay" ? aggregateDay(entry.startedAt) : entry[field] ?? null);
    const identityKey = JSON.stringify(key);
    const group = groups.get(identityKey);
    if (group) group.count++;
    else groups.set(identityKey, { key, count: 1 });
  }
  if (groups.size > MAX_AGGREGATE_GROUPS) throw new HttpError(400, "invalid_query");
  const rows = [...groups.values()].sort(aggregateRowOrder).map(({ key, count }) => ({
    ...Object.fromEntries(options.groupBy.map((field, index) => [field, key[index]])), count,
  }));
  return {
    rows,
    total: matched.length,
    source: {
      resource: "workflow_executions",
      scope,
      tenantId: identity.tenantId,
      appId: scope === "delegated-participant" ? identity.humanAppId ?? null : null,
      groupBy: options.groupBy,
      from: options.from === null ? null : new Date(options.from).toISOString(),
      to: options.to === null ? null : new Date(options.to).toISOString(),
      status: options.status,
      definitionKey: options.definitionKey,
    },
    generatedAt: new Date().toISOString(),
  };
}

async function requireWorkflowAudit(identity, config) {
  if (!config.dataUrl) throw new HttpError(503, "workflow_unavailable");
  if (!identity.clientId) throw new HttpError(403, "verified_client_required");
  let response;
  try {
    response = await fetch(`${config.dataUrl}/rpc/workflow_audit_access`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicationToken(identity, config.dataSecret, "junctura_workflow_audit_api")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ payload: {} }),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
  } catch { throw new HttpError(503, "workflow_unavailable"); }
  if (!response.ok) throw new HttpError(503, "workflow_unavailable");
  let result;
  try { result = await response.json(); } catch { throw new HttpError(503, "workflow_unavailable"); }
  if (result?.error) throw new HttpError(result.status, result.error);
  if (result?.status !== 200 || result?.value?.allowed !== true) {
    throw new HttpError(503, "workflow_unavailable");
  }
}

async function start(request, identity, config) {
  requireWriter(identity);
  const key = request.headers["idempotency-key"];
  if (typeof key !== "string" || !uuidPattern.test(key)) throw new HttpError(400, "uuid_idempotency_key_required");
  const body = await readRecordJson(request);
  if (!jsonObject(body) || Object.keys(body).some((name) => !["definitionId", "input", "unit", "taskUnits", "dueAt", "taskDueAt", "dueInDays"].includes(name)) ||
      typeof body.definitionId !== "string" || !engineId.test(body.definitionId) ||
      (body.input !== undefined && !jsonObject(body.input))) {
    throw new HttpError(400, "invalid_workflow_request");
  }
  if (body.dueInDays !== undefined && (!identity.actor || !Number.isInteger(body.dueInDays) ||
      body.dueInDays < 1 || body.dueInDays > 90 || body.dueAt !== undefined)) {
    throw new HttpError(400, "invalid_workflow_request");
  }
  const input = canonicalInput(body.input ?? {});
  const definition = await workflowRequest(config, `repository/process-definitions/${encodeURIComponent(body.definitionId)}`);
  if (definition.id !== body.definitionId || definition.tenantId !== identity.tenantId || definition.key === "junctura_c4a_single") {
    throw new HttpError(404, "not_found");
  }
  const startEngine = async (businessKey) => {
    const result = await workflowRequest(config, "runtime/process-instances", { method: "POST", body: JSON.stringify({
      // Flowable derives the tenant from this already-authorized definition ID.
      processDefinitionId: body.definitionId, businessKey,
      variables: [{ name: "input", type: "string", value: JSON.stringify(input) }],
    }) });
    if (result?.tenantId !== identity.tenantId || result.processDefinitionId !== body.definitionId ||
        typeof result.id !== "string" || !engineId.test(result.id)) throw new HttpError(503, "workflow_unavailable");
    return result.id;
  };
  const findEngine = async (businessKey) => {
    const prior = await history(config, identity.tenantId, { businessKey });
    const [item] = prior.data;
    if (prior.data.length !== 1 || item.tenantId !== identity.tenantId || item.businessKey !== businessKey ||
        item.processDefinitionId !== body.definitionId || !engineId.test(item.id ?? "")) {
      throw new HttpError(409, "execution_pending_reconciliation");
    }
    return item.id;
  };
  const readExecution = async (id) => (await execution(config, identity.tenantId, id)).view;
  if (identity.actor && definition.key === "junctura_checkpoint") {
    throw new HttpError(403, "workflow_unit_required");
  }
  if (definition.key !== "junctura_checkpoint" || Object.keys(body).some(name => name !== "definitionId" && name !== "input")) {
    return managedStart(config, identity, definition, body, key, startEngine, findEngine, readExecution);
  }
  const hash = createHash("sha256").update(JSON.stringify({ definitionId: body.definitionId, input })).digest("hex");
  const query = new URLSearchParams({ key: `eq.${key}` });
  const ledger = (options) => dataRequest(config, identity.tenantId, query, options, "workflow_requests");
  let reserved = false;
  let row;
  try {
    [row] = await ledger({ method: "POST", body: JSON.stringify({ key, definition_id: body.definitionId, input_hash: hash }) });
    reserved = true;
  } catch (error) {
    if (error.status !== 409) throw error;
    [row] = await ledger();
  }
  if (!row || row.definition_id !== body.definitionId || row.input_hash !== hash) throw new HttpError(409, "idempotency_conflict");
  if (row.engine_id) return { status: 200, value: await readExecution(row.engine_id) };
  const businessKey = `${identity.tenantId}:${key}`;
  const id = reserved ? await startEngine(businessKey) : await findEngine(businessKey);
  await ledger({ method: "PATCH", body: JSON.stringify({ engine_id: id }) });
  return { status: reserved ? 201 : 200, value: await readExecution(id) };
}

function verifiedDefinition(item, tenantId, key) {
  return item && typeof item.id === "string" && item.id && item.tenantId === tenantId &&
    item.key === key && Number.isInteger(item.version) && item.version >= 1
    ? { id: item.id, key: item.key, version: item.version } : null;
}

async function latestIdenticalDefinition(config, tenantId, key, xml) {
  const result = await workflowRequest(config, `repository/process-definitions?${new URLSearchParams({
    key, tenantId, latest: "true",
  })}`);
  const latest = verifiedDefinition(Array.isArray(result?.data) ? result.data[0] : undefined, tenantId, key);
  if (!latest) return null;
  const resource = await workflowText(config, `repository/process-definitions/${encodeURIComponent(latest.id)}/resourcedata`);
  return resource === xml ? latest : null;
}

// Publishes one tenant-scoped business BPMN definition for operator installers.
// Authorization (verified direct tenant administrator with the writer role, no
// delegated actor) and policy validation complete before any engine request; the
// tenant always comes from the verified identity. consoleRole is the only
// administrator boundary: auth.mjs sets it solely for the verified
// junctura-console client after checking current role membership, so an ordinary
// writer or backend token never publishes. The tenant ledger row is the durable
// cross-replica reservation, so concurrent requests never rely on an in-process
// lock: only the reserving request deploys, and an ambiguous engine outcome is
// reconciled against the deployed resource.
async function publishDefinition(request, identity, config) {
  requireWriter(identity);
  if (identity.actor) throw new HttpError(403, "delegation_not_allowed");
  if (identity.consoleRole !== "admin") throw new HttpError(403, "operator_required");
  const key = request.headers["idempotency-key"];
  if (typeof key !== "string" || !uuidPattern.test(key)) throw new HttpError(400, "uuid_idempotency_key_required");
  const body = await readRecordJson(request, 262144 + 16384);
  if (!jsonObject(body) || Object.keys(body).length !== 1 || typeof body.xml !== "string") {
    throw new HttpError(400, "invalid_workflow_request");
  }
  const model = validateDefinition(body.xml, { includeTasks: true });
  if (!model.ok) throw new HttpError(400, "definition_invalid", { problems: model.problems });
  if (model.tasks.some(task => task.groups.length === 0)) {
    throw new HttpError(400, "definition_invalid", { problems: [{ rule: "missing_group",
      detail: "Every user task must declare flowable:candidateGroups" }] });
  }
  const tenantId = identity.tenantId;
  const hash = createHash("sha256").update(body.xml).digest("hex");
  const query = new URLSearchParams({ key: `eq.${key}` });
  const ledger = (options) => dataRequest(config, tenantId, query, options, "workflow_requests");
  let reserved = false;
  let row;
  try {
    [row] = await ledger({ method: "POST", body: JSON.stringify({ key, definition_id: model.key, input_hash: hash }) });
    reserved = true;
  } catch (error) {
    if (error.status !== 409) throw error;
    [row] = await ledger();
  }
  if (!row || row.definition_id !== model.key || row.input_hash !== hash) throw new HttpError(409, "idempotency_conflict");
  if (row.engine_id) {
    const replay = await workflowRequest(config, `repository/process-definitions/${encodeURIComponent(row.engine_id)}`)
      .catch(error => error.status === 404 ? null : Promise.reject(error));
    const published = verifiedDefinition(replay, tenantId, model.key);
    if (published) return { status: 200, value: published };
  }
  const existing = await latestIdenticalDefinition(config, tenantId, model.key, body.xml);
  if (existing) {
    if (row.engine_id !== existing.id) {
      await ledger({ method: "PATCH", body: JSON.stringify({ engine_id: existing.id }) });
    }
    return { status: 200, value: existing };
  }
  if (!reserved) throw new HttpError(409, "deployment_pending_reconciliation");
  const form = new FormData();
  form.append("tenantId", tenantId);
  form.append("file", new Blob([body.xml], { type: "application/xml" }), `${model.key}.bpmn20.xml`);
  const deployment = await workflowRequest(config, "repository/deployments", { method: "POST", body: form });
  if (typeof deployment?.id !== "string" || !deployment.id) throw new HttpError(503, "workflow_unavailable");
  const result = await workflowRequest(config, `repository/process-definitions?${new URLSearchParams({
    deploymentId: deployment.id, tenantId, key: model.key,
  })}`);
  const item = verifiedDefinition(Array.isArray(result?.data) ? result.data[0] : undefined, tenantId, model.key);
  if (!item) throw new HttpError(503, "workflow_unavailable");
  await ledger({ method: "PATCH", body: JSON.stringify({ engine_id: item.id }) });
  return { status: 201, value: item };
}

function decodeEngineId(raw, error) {
  let id;
  try { id = decodeURIComponent(raw); } catch { throw new HttpError(400, error); }
  if (!engineId.test(id)) throw new HttpError(400, error);
  return id;
}

function requireMethod(request, response, methods) {
  if (methods.includes(request.method)) return;
  response.setHeader("Allow", methods.join(", "));
  throw new HttpError(405, "method_not_allowed");
}

export async function handleWorkflow(request, response, identity, config, url) {
  if (url.pathname === "/v1/workflows/summary") {
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      throw new HttpError(405, "method_not_allowed");
    }
    if (url.search) throw new HttpError(400, "invalid_query");
    await requireWorkflowAudit(identity, config);
    response.setHeader("Cache-Control", "no-store");
    return json(response, 200, await workflowSummary(config, identity.tenantId));
  }
  if (url.pathname === "/v1/workflows/executions:aggregate") {
    requireMethod(request, response, ["GET"]);
    response.setHeader("Cache-Control", "no-store");
    return json(response, 200, await workflowExecutionAggregate(config, identity, url));
  }
  if (url.pathname === "/v1/workflows/executions" && request.method === "GET") {
    if (identity.actor) return json(response, 200, await delegatedCasePage(config, identity, url));
    const options = parseListQuery(url);
    await requireWorkflowAudit(identity, config);
    return json(response, 200, await listExecutions(config, identity.tenantId, options));
  }
  if (url.pathname === "/v1/workflows/tasks") {
    requireMethod(request, response, ["GET"]);
    return json(response, 200, await workflowTaskPage(config, identity, url));
  }
  const historyRoute = url.pathname.match(/^\/v1\/workflows\/executions\/([^/]+)\/history$/);
  if (historyRoute) {
    requireMethod(request, response, ["GET"]);
    const id = decodeEngineId(historyRoute[1], "invalid_execution_id");
    if (identity.actor) await requireDelegatedExecution(config, identity, id);
    await execution(config, identity.tenantId, id);
    return json(response, 200, await workflowTaskPage(config, identity, url, id));
  }
  if (url.search) throw new HttpError(400, "invalid_query");
  const claim = url.pathname.match(/^\/v1\/workflows\/tasks\/([^/]+)\/(claim|release)$/);
  if (claim) {
    requireMethod(request, response, ["POST"]);
    return handleClaim(request, response, identity, config, decodeEngineId(claim[1], "invalid_task_id"), claim[2]);
  }
  if (url.pathname === "/v1/workflows/definitions") {
    if (request.method === "GET") {
      const result = await workflowRequest(config, `repository/process-definitions?${new URLSearchParams({ tenantId: identity.tenantId, latest: "true", size: "100" })}`);
      return json(response, 200, { items: result.data.filter(item => item.key !== "junctura_c4a_single").map(({ id, key, version, name }) => ({ id, key, version, name })) });
    }
    if (request.method === "POST") {
      return sendRecordResult(response, await publishDefinition(request, identity, config));
    }
  }
  if (url.pathname === "/v1/workflows/executions" && request.method === "POST") {
    return sendRecordResult(response, await start(request, identity, config));
  }
  const match = url.pathname.match(/^\/v1\/workflows\/executions\/([^/]+)(\/complete)?$/);
  if (!match) throw new HttpError(404, "not_found");
  requireMethod(request, response, match[2] ? ["POST"] : ["GET", "DELETE"]);
  const id = decodeEngineId(match[1], "invalid_execution_id");
  const readCurrent = () => execution(config, identity.tenantId, id);
  const readExecution = async () => (await readCurrent()).view;
  if (request.method === "GET") {
    const delegated = identity.actor ? await requireDelegatedExecution(config, identity, id) : null;
    const current = await readExecution();
    if (delegated) {
      return json(response, 200, { ...current, dueAt: delegated.dueAt ?? null, caseId: delegated.caseId });
    }
    const policy = await executionPolicy(config, identity, id).catch(error => {
      if (!(error instanceof HttpError) || error.status !== 503) throw error;
      return null;
    });
    return json(response, 200, { ...current, dueAt: policy?.dueAt ?? null });
  }
  requireWriter(identity);
  if (request.method === "POST") {
    const body = await readRecordJson(request, 10 * 65536 + 16384);
    if (!jsonObject(body)) throw new HttpError(400, "invalid_request");
    if (Object.keys(body).length) return completeTask(request, response, identity, config, id, body, readExecution);
    const { view: current, definitionKey } = await readCurrent();
    if (definitionKey !== "junctura_checkpoint" && await executionPolicy(config, identity, id)) {
      throw new HttpError(400, "invalid_request");
    }
    if (current.status === "cancelled") throw new HttpError(409, "already_cancelled");
    if (current.status === "running") {
      const tasks = await workflowRequest(config, `runtime/tasks?${new URLSearchParams({ processInstanceId: id, tenantId: identity.tenantId, size: "2" })}`);
      if (tasks.data.length !== 1) throw new HttpError(409, "workflow_conflict");
      await workflowRequest(config, `runtime/tasks/${encodeURIComponent(tasks.data[0].id)}`, { method: "POST", body: JSON.stringify({ action: "complete" }) });
    }
    return json(response, 200, await readExecution());
  }
  const current = await readExecution();
  const lease = await reserveCancellation(config, identity, current);
  if (current.status === "completed") throw new HttpError(409, "already_completed");
  if (current.status === "running") {
    try {
      await workflowRequest(config, `runtime/process-instances/${encodeURIComponent(id)}?deleteReason=cancelled`, { method: "DELETE" });
    } catch (error) {
      const latest = await readExecution();
      if (latest.status === "completed") throw new HttpError(409, "already_completed");
      if (latest.status === "running" && lease) await releaseCancellationLease(config, identity, id, lease);
      if (latest.status !== "cancelled") throw error;
    }
  }
  return sendRecordResult(response, { status: 204 });
}
