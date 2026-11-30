// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { handleWorkflow } from "../src/modules/workflow/workflow.mjs";

const config = { dataUrl: "https://data.invalid", dataSecret: "fixture",
  workflowUrl: "https://engine.invalid", workflowPassword: "fixture" };
const definitionId = "process_delegated:1:tenant-a";
const delegated = {
  tenantId: "tenant-a", subject: "user-a", issuer: "https://identity.invalid",
  clientId: "app-x", actor: { sub: "service-account", client_id: "app-x" },
  humanAppId: "22222222-2222-4222-8222-222222222222",
  roles: ["core-reader"], units: ["unit-a"], resourceUnit: "unit-a",
  groups: ["/unit-a/sender"], appRoles: ["editor"],
  assignmentRoles: ["junctura-assignment-11111111-1111-4111-8111-111111111111"],
};
const direct = { tenantId: "tenant-a", subject: "auditor", issuer: "https://identity.invalid",
  clientId: "management", roles: ["core-reader"] };
const row = (executionId, overrides = {}) => ({ executionId, definitionId,
  definitionKey: "process_delegated", senderUnit: "unit-a", receiverUnit: "unit-b", ...overrides });
const run = (id, { endTime = null, deleteReason = null, startTime = "2030-01-01T08:00:00.000Z" } = {}) =>
  ({ id, tenantId: "tenant-a", processDefinitionId: definitionId, startTime, endTime, deleteReason });
const runs = new Map([
  ["run-1", run("run-1", { startTime: "2030-01-01T23:30:00.000Z" })],
  ["run-2", run("run-2", { startTime: "2030-01-02T01:00:00.000Z",
    endTime: "2030-01-03T09:00:00.000Z" })],
]);

function request(path) {
  return Object.assign(Readable.from([]), { method: "GET", url: path, headers: {} });
}
function response() {
  return { headers: {}, setHeader(name, value) { this.headers[name] = value; },
    writeHead(status, headers = {}) { this.status = status; Object.assign(this.headers, headers); },
    end(body) { this.body = body ? JSON.parse(body) : null; } };
}

function mockDelegated(t, rows, { historyFor = id => runs.has(id) ? [runs.get(id)] : [], failData } = {}) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${target.origin}${target.pathname}`);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_delegated_aggregate");
      const body = JSON.parse(options.body);
      if (failData) return new Response(null, { status: failData });
      const claims = JSON.parse(Buffer.from(options.headers.Authorization.split(".")[1], "base64url"));
      assert.equal(claims.role, "junctura_workflow_api");
      assert.equal(claims.app_id, delegated.humanAppId);
      assert.equal(claims.app_unit, "unit-a");
      if (body.payload.definitionKey !== undefined) assert.equal(body.payload.definitionKey, "process_delegated");
      return Response.json({ status: 200, value: rows });
    }
    assert.equal(target.origin, config.workflowUrl);
    assert.equal(target.pathname, "/history/historic-process-instances");
    assert.equal(target.searchParams.get("tenantId"), "tenant-a");
    assert.equal(target.searchParams.get("includeProcessVariables"), "false");
    const id = target.searchParams.get("processInstanceId");
    assert.ok(id, "status is read only for an authorized execution");
    return Response.json({ data: historyFor(id) });
  });
  return calls;
}

test("delegated aggregate counts participant rows by status, unit and start day", async (t) => {
  const calls = mockDelegated(t, [row("run-1"), row("run-2")]);
  const path = "/v1/workflows/executions:aggregate?groupBy=status&groupBy=receiverUnit&groupBy=startDay" +
    "&definitionKey=process_delegated&from=2030-01-01T00:00:00Z&to=2030-01-03T00:00:00Z";
  const result = response();
  await handleWorkflow(request(path), result, delegated, config, new URL(`http://core${path}`));
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.rows, [
    { status: "completed", receiverUnit: "unit-b", startDay: "2030-01-02", count: 1 },
    { status: "running", receiverUnit: "unit-b", startDay: "2030-01-01", count: 1 },
  ]);
  assert.equal(result.body.total, 2);
  assert.deepEqual(result.body.source, {
    resource: "workflow_executions", scope: "delegated-participant", tenantId: "tenant-a",
    appId: delegated.humanAppId, groupBy: ["status", "receiverUnit", "startDay"],
    from: "2030-01-01T00:00:00.000Z", to: "2030-01-03T00:00:00.000Z",
    status: null, definitionKey: "process_delegated",
  });
  assert.ok(Number.isFinite(Date.parse(result.body.generatedAt)));
  assert.equal(calls[0], `${config.dataUrl}/rpc/workflow_delegated_aggregate`);
  assert.deepEqual(calls.slice(1).sort(), [
    `${config.workflowUrl}/history/historic-process-instances`,
    `${config.workflowUrl}/history/historic-process-instances`,
  ]);
});

test("status and date filters count only authorized executions with engine history", async (t) => {
  mockDelegated(t, [row("run-1"), row("run-2"), row("run-3")], {
    historyFor: id => id === "run-3" ? [] : [runs.get(id)],
  });
  const running = response();
  const runningPath = "/v1/workflows/executions:aggregate?status=running&groupBy=status";
  await handleWorkflow(request(runningPath), running, delegated, config, new URL(`http://core${runningPath}`));
  assert.equal(running.body.total, 1);
  assert.deepEqual(running.body.rows, [{ status: "running", count: 1 }]);

  const bounded = response();
  const boundedPath = "/v1/workflows/executions:aggregate?groupBy=status&from=2030-01-02T00:00:00Z";
  await handleWorkflow(request(boundedPath), bounded, delegated, config, new URL(`http://core${boundedPath}`));
  assert.equal(bounded.body.total, 1);
  assert.deepEqual(bounded.body.rows, [{ status: "completed", count: 1 }]);
});

test("an outside or foreign participant contributes no group or engine read", async (t) => {
  const calls = mockDelegated(t, []);
  const result = response();
  const path = "/v1/workflows/executions:aggregate?groupBy=status";
  await handleWorkflow(request(path), result, delegated, config, new URL(`http://core${path}`));
  assert.equal(result.body.total, 0);
  assert.deepEqual(result.body.rows, []);
  assert.deepEqual(calls, [`${config.dataUrl}/rpc/workflow_delegated_aggregate`]);
});

test("aggregate query validation is closed", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => assert.fail("no network call may happen"));
  for (const query of [
    "groupBy=tenant", "groupBy=status&groupBy=status", "groupBy=status&groupBy=definitionKey&groupBy=senderUnit&groupBy=receiverUnit&groupBy=startDay&groupBy=status",
    "status=done", "status=running&status=completed", "definitionKey=Bad", "definitionKey=ab",
    "from=yesterday", "from=2030-02-31T00:00:00Z",
    "from=9999-12-31T23:59:59-23:59", "to=0001-01-01T00:00:00+23:59",
    "to=2030-01-01T00:00:00Z&from=2030-01-02T00:00:00Z",
    "groupBy=status&tenant=a",
  ]) {
    const path = `/v1/workflows/executions:aggregate?${query}`;
    await assert.rejects(handleWorkflow(request(path), response(), delegated, config,
      new URL(`http://core${path}`)), { status: 400, message: "invalid_query" }, query);
  }
  assert.equal(fetch.mock.callCount(), 0);

  const post = { ...request("/v1/workflows/executions:aggregate"), method: "POST" };
  await assert.rejects(handleWorkflow(post, response(), delegated, config,
    new URL("http://core/v1/workflows/executions:aggregate")), { status: 405, message: "method_not_allowed" });
});

test("delegated authorization storage failures fail closed before the engine", async (t) => {
  const calls = mockDelegated(t, [], { failData: 503 });
  const path = "/v1/workflows/executions:aggregate?groupBy=status";
  await assert.rejects(handleWorkflow(request(path), response(), delegated, config,
    new URL(`http://core${path}`)), { status: 503, message: "workflow_unavailable" });
  assert.deepEqual(calls, [`${config.dataUrl}/rpc/workflow_delegated_aggregate`]);
});

test("direct management aggregation keeps audit.read and tenant scope", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const target = new URL(input);
    calls.push(`${target.origin}${target.pathname}`);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_audit_access");
      return Response.json({ status: 200, value: { allowed: true } });
    }
    assert.equal(target.pathname, "/history/historic-process-instances");
    assert.equal(target.searchParams.get("processDefinitionKey"), "process_delegated");
    return Response.json({ total: 3, data: [
      run("run-1"),
      run("run-2", { endTime: "2030-01-03T09:00:00.000Z" }),
      run("run-3", { endTime: "2030-01-03T09:00:00.000Z", deleteReason: "cancelled" }),
      { ...run("internal"), processDefinitionId: "junctura_c4a_single:1:1" },
    ] });
  });
  const path = "/v1/workflows/executions:aggregate?groupBy=status&definitionKey=process_delegated";
  const result = response();
  await handleWorkflow(request(path), result, direct, config, new URL(`http://core${path}`));
  assert.equal(result.body.total, 3);
  assert.deepEqual(result.body.rows, [
    { status: "cancelled", count: 1 },
    { status: "completed", count: 1 },
    { status: "running", count: 1 },
  ]);
  assert.equal(result.body.source.scope, "tenant-management");
  assert.equal(result.body.source.appId, null);
  assert.equal(calls[0], `${config.dataUrl}/rpc/workflow_audit_access`);
});
