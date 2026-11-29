// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { handleWorkflow } from "../src/modules/workflow/workflow.mjs";

const config = { dataUrl: "https://data.invalid", dataSecret: "fixture",
  workflowUrl: "https://engine.invalid", workflowPassword: "fixture" };
const identity = {
  tenantId: "tenant-a", subject: "user-a", issuer: "https://identity.invalid",
  clientId: "app-x", actor: { sub: "service-account", client_id: "app-x" },
  humanAppId: "22222222-2222-4222-8222-222222222222",
  roles: ["core-reader", "core-writer"], units: ["unit-a"],
  resourceUnit: "unit-a", groups: ["/unit-a/sender"],
  appRoles: ["editor"], assignmentRoles: ["junctura-assignment-11111111-1111-4111-8111-111111111111"],
  delegatedWriter: true,
};
const key = "11111111-1111-4111-8111-111111111111";
const definition = { id: "process_delegated:1:tenant-a", key: "process_delegated", tenantId: "tenant-a", version: 1 };
const run = { id: "run-1", tenantId: "tenant-a", processDefinitionId: definition.id, endTime: null, deleteReason: null,
  variables: [{ name: "input", value: JSON.stringify({ reference: "CASE-1" }) }] };
const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:flowable="http://flowable.org/bpmn"
    targetNamespace="https://example.invalid">
    <process id="process_delegated" isExecutable="true" name="Delegated process">
      <startEvent id="start"/>
      <sequenceFlow id="a" sourceRef="start" targetRef="review"/>
      <userTask id="review" name="Review" flowable:candidateGroups="receiver"/>
      <sequenceFlow id="b" sourceRef="review" targetRef="end"/>
      <endEvent id="end"/>
    </process>
  </definitions>`;

function request(method, path, body) {
  const stream = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  return Object.assign(stream, { method, url: path,
    headers: body === undefined ? {} : { "content-type": "application/json", "idempotency-key": key } });
}
function response() {
  const result = { headers: {}, setHeader(name, value) { this.headers[name] = value; },
    writeHead(status, headers = {}) { this.status = status; Object.assign(this.headers, headers); },
    end(body) { this.body = body ? JSON.parse(body) : null; } };
  return result;
}

test("a delegated start reserves through the dedicated policy boundary before the engine starts", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${options.method ?? "GET"} ${target.origin}${target.pathname}`);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_delegated_command");
      const claims = JSON.parse(Buffer.from(options.headers.Authorization.split(".")[1], "base64url"));
      assert.equal(claims.role, "junctura_workflow_api");
      assert.equal(claims.actor_sub, "service-account");
      assert.equal(claims.app_id, identity.humanAppId);
      assert.equal(claims.app_unit, "unit-a");
      assert.deepEqual(claims.client_roles, identity.assignmentRoles);
      const body = JSON.parse(options.body);
      if (body.operation === "reserve") {
        assert.deepEqual(body.payload.steps.review, { name: "Review", groups: ["receiver"], unit: "unit-b" });
        return Response.json({ status: 200, value: { reserved: true, businessKey: "business-1" } });
      }
      assert.equal(body.operation, "confirm");
      assert.equal(body.payload.execution.id, run.id);
      return Response.json({ status: 201, value: { id: run.id, definitionId: definition.id,
        status: "running", input: { reference: "CASE-1" }, dueAt: null, caseId: caseA } });
    }
    assert.equal(target.origin, config.workflowUrl);
    if (target.pathname === `/repository/process-definitions/${encodeURIComponent(definition.id)}`) {
      return Response.json(definition);
    }
    if (target.pathname === `/repository/process-definitions/${encodeURIComponent(definition.id)}/resourcedata`) {
      return new Response(xml);
    }
    if (target.pathname === "/runtime/process-instances") {
      const body = JSON.parse(options.body);
      assert.equal(body.processDefinitionId, definition.id);
      return Response.json(run);
    }
    if (target.pathname === "/history/historic-process-instances") return Response.json({ data: [run] });
    assert.fail(`unexpected engine request ${options.method ?? "GET"} ${target.pathname}`);
  });
  const result = response();
  await handleWorkflow(request("POST", "/v1/workflows/executions", {
    definitionId: definition.id, input: { reference: "CASE-1" }, taskUnits: { review: "unit-b" },
  }), result, identity, config, new URL("http://core/v1/workflows/executions"));
  assert.equal(result.status, 201);
  assert.equal(result.body.id, run.id);
  assert.equal(result.body.caseId, caseA, "the delegated receipt carries the durable public caseId");
  assert.ok(calls.some(call => call === `POST ${config.dataUrl}/rpc/workflow_delegated_command`));
  assert.ok(!calls.some(call => call.includes("/rpc/workflow_execution_command")));
  assert.equal(calls.filter(call => call.includes("/rpc/workflow_delegated_command")).length, 2);
  assert.equal(calls.filter(call => call === `POST ${config.workflowUrl}/runtime/process-instances`).length, 1);
});

test("a delegated checkpoint never reserves or starts", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${options.method ?? "GET"} ${target.pathname}`);
    assert.equal(target.origin, config.workflowUrl);
    assert.equal(target.pathname, `/repository/process-definitions/${encodeURIComponent("junctura_checkpoint:1:1")}`);
    return Response.json({ id: "junctura_checkpoint:1:1", key: "junctura_checkpoint", tenantId: "tenant-a", version: 1 });
  });
  const result = response();
  await assert.rejects(handleWorkflow(request("POST", "/v1/workflows/executions", {
    definitionId: "junctura_checkpoint:1:1", input: {},
  }), result, identity, config, new URL("http://core/v1/workflows/executions")),
  { status: 403, message: "workflow_unit_required" });
  assert.deepEqual(calls, ["GET /repository/process-definitions/junctura_checkpoint%3A1%3A1"]);
});

for (const [label, access, status, code] of [
  ["missing or foreign ownership", { status: 404, error: "not_found" }, 404, "not_found"],
  ["authorization storage failure", null, 503, "workflow_unavailable"],
]) {
  test(`delegated detail fails closed on ${label} before any engine read`, async (t) => {
    const calls = [];
    t.mock.method(globalThis, "fetch", async (input, options = {}) => {
      const target = new URL(input);
      calls.push(`${options.method ?? "GET"} ${target.origin}${target.pathname}`);
      assert.equal(target.origin, config.dataUrl);
      assert.equal(target.pathname, "/rpc/workflow_delegated_command");
      assert.equal(JSON.parse(options.body).operation, "access");
      return access === null ? new Response(null, { status: 503 }) : Response.json(access);
    });
    const result = response();
    await assert.rejects(handleWorkflow(request("GET", "/v1/workflows/executions/run-1"), result,
      identity, config, new URL("http://core/v1/workflows/executions/run-1")), { status, message: code });
    assert.deepEqual(calls, [`POST ${config.dataUrl}/rpc/workflow_delegated_command`]);
  });
}

test("delegated detail uses the participation access result without a legacy policy round trip", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${options.method ?? "GET"} ${target.origin}${target.pathname}`);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_delegated_command");
      const body = JSON.parse(options.body);
      assert.equal(body.operation, "access");
      return Response.json({ status: 200, value: { allowed: true, executionId: run.id, caseId: caseA,
        appId: identity.humanAppId, senderUnit: "unit-a", senderGroup: "sender", dueAt: "2030-01-12T12:00:00Z" } });
    }
    if (target.pathname === "/history/historic-process-instances") return Response.json({ data: [run] });
    if (target.pathname.startsWith("/repository/process-definitions/")) return Response.json(definition);
    assert.fail(`unexpected engine request ${target.pathname}`);
  });
  const result = response();
  await handleWorkflow(request("GET", "/v1/workflows/executions/run-1"), result,
    identity, config, new URL("http://core/v1/workflows/executions/run-1"));
  assert.equal(result.status, 200);
  assert.equal(result.body.dueAt, "2030-01-12T12:00:00Z");
  assert.equal(result.body.caseId, caseA, "delegated detail reports the durable public caseId");
  assert.equal(calls[0], `POST ${config.dataUrl}/rpc/workflow_delegated_command`);
  assert.ok(!calls.some(call => call.includes("/rpc/workflow_execution_command")));
  assert.ok(calls.indexOf(`GET ${config.workflowUrl}/history/historic-process-instances`) >
    calls.indexOf(`POST ${config.dataUrl}/rpc/workflow_delegated_command`));
});

test("delegated history uses the dedicated participant operation before returning engine history", async (t) => {
  const calls = [];
  let access = { status: 200, value: { allowed: true, dueAt: null } };
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${options.method ?? "GET"} ${target.origin}${target.pathname}`);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_delegated_command");
      const body = JSON.parse(options.body);
      if (body.operation === "access") return Response.json(access);
      assert.equal(body.operation, "history");
      return Response.json({ status: 200, value: [] });
    }
    if (target.pathname === "/history/historic-process-instances") return Response.json({ data: [run] });
    if (target.pathname.startsWith("/repository/process-definitions/")) return Response.json(definition);
    assert.fail(`unexpected engine request ${target.pathname}`);
  });
  const result = response();
  await handleWorkflow(request("GET", "/v1/workflows/executions/run-1/history"), result,
    identity, config, new URL("http://core/v1/workflows/executions/run-1/history"));
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { items: [], nextCursor: null });
  assert.equal(calls[0], `POST ${config.dataUrl}/rpc/workflow_delegated_command`);
  assert.ok(!calls.some(call => call.includes("/rpc/workflow_task_command")));
  assert.equal(calls.filter(call => call === `POST ${config.dataUrl}/rpc/workflow_delegated_command`).length, 2);

  access = { status: 404, error: "not_found" };
  calls.length = 0;
  await assert.rejects(handleWorkflow(request("GET", "/v1/workflows/executions/run-1/history"), response(),
    identity, config, new URL("http://core/v1/workflows/executions/run-1/history")),
  { status: 404, message: "not_found" });
  assert.deepEqual(calls, [`POST ${config.dataUrl}/rpc/workflow_delegated_command`]);
});

const receiverIdentity = {
  tenantId: "tenant-a", subject: "user-b", issuer: "https://identity.invalid",
  clientId: "app-x", actor: { sub: "service-account", client_id: "app-x" },
  humanAppId: "22222222-2222-4222-8222-222222222222",
  roles: ["core-reader"], units: ["unit-b"], resourceUnit: "unit-b",
  groups: ["/unit-b/receivers"], appRoles: ["viewer"],
  assignmentRoles: ["junctura-assignment-22222222-2222-4222-8222-222222222222"],
  delegatedWriter: false,
};
const caseA = "33333333-3333-4333-8333-333333333333";
const caseB = "44444444-4444-4444-8444-444444444444";
const reservedAt = "2030-01-01T08:00:00.123456+00:00";
const listRow = (caseId, executionId, overrides = {}) => ({
  caseId, executionId, definitionId: definition.id, definitionKey: "process_delegated",
  dueAt: null, createdAt: reservedAt, senderUnit: "unit-a", receiverUnit: "unit-b", ...overrides,
});
const runningRun = { ...run, startTime: "2030-01-01T08:00:00.000Z" };
const finishedRun = { ...run, id: "run-2", startTime: "2030-01-01T08:00:00.000Z",
  endTime: "2030-01-02T09:00:00.000Z" };
const historyFor = (id) => id === "run-2" ? finishedRun : runningRun;

function mockDelegatedData(t, rowsByCall, verifyPayload, engineHistory = id => [historyFor(id)]) {
  let call = 0;
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_delegated_command");
      const body = JSON.parse(options.body);
      assert.equal(body.operation, "list");
      verifyPayload?.(body.payload, call);
      return Response.json({ status: 200, value: rowsByCall[call++] ?? [] });
    }
    if (target.pathname === `/repository/process-definitions/${encodeURIComponent(definition.id)}`) {
      return Response.json({ ...definition, name: "Delegated process" });
    }
    if (target.pathname === "/history/historic-process-instances") {
      assert.equal(target.searchParams.get("includeProcessVariables"), "false");
      assert.equal(target.searchParams.get("tenantId"), identity.tenantId);
      const id = target.searchParams.get("processInstanceId");
      assert.ok(id, "history requests must name a scoped execution");
      return Response.json({ data: engineHistory(id) });
    }
    assert.fail(`unexpected engine request ${options.method ?? "GET"} ${target.pathname}`);
  });
}

test("a delegated case list returns one stable shared summary per authorized side", async (t) => {
  let payloads = 0;
  const rows = [listRow(caseA, "run-1")];
  mockDelegatedData(t, [rows, rows], payload => {
    assert.deepEqual(payload, { limit: 21 });
    payloads++;
  });
  const views = [];
  for (const who of [identity, receiverIdentity]) {
    const result = response();
    await handleWorkflow(request("GET", "/v1/workflows/executions"), result, who, config,
      new URL("http://core/v1/workflows/executions"));
    assert.equal(result.status, 200);
    views.push(result.body);
  }
  assert.deepEqual(views[0], views[1]);
  assert.deepEqual(views[0], {
    items: [{
      caseId: caseA, id: "run-1",
      definition: { id: definition.id, key: "process_delegated", name: "Delegated process", version: 1 },
      status: "running", dueAt: null, startedAt: "2030-01-01T08:00:00.000Z",
      updatedAt: "2030-01-01T08:00:00.000Z", senderUnit: "unit-a", receiverUnit: "unit-b",
    }],
    limit: 20, nextCursor: null,
  });
  assert.equal(payloads, 2, "each authorized side resolves its own page");
});

test("an exact caseId lookup is scoped to the same list route and validated", async (t) => {
  mockDelegatedData(t, [[listRow(caseA, "run-1")]], payload => {
    assert.equal(payload.caseId, caseA);
    assert.equal(payload.limit, 21);
  });
  const result = response();
  await handleWorkflow(request("GET", `/v1/workflows/executions?caseId=${caseA}`), result,
    identity, config, new URL(`http://core/v1/workflows/executions?caseId=${caseA}`));
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.items.map(item => item.caseId), [caseA]);
  assert.equal(result.body.nextCursor, null);

  for (const bad of ["not-a-uuid", "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee".toUpperCase(), `${caseA}0`]) {
    const rejected = response();
    await assert.rejects(handleWorkflow(request("GET", `/v1/workflows/executions?caseId=${bad}`),
      rejected, identity, config, new URL(`http://core/v1/workflows/executions?caseId=${bad}`)),
    { status: 400, message: "invalid_query" });
  }
});

test("the cursor continues past status-filtered candidates, including empty pages", async (t) => {
  const seenPayloads = [];
  const engineIds = [];
  mockDelegatedData(t, [
    [listRow(caseA, "run-2"), listRow(caseB, "run-1")],
    [listRow(caseB, "run-1")],
  ], (payload, call) => {
    seenPayloads.push(payload);
    if (call === 1) assert.deepEqual(payload.after, [reservedAt, caseA]);
  }, id => {
    engineIds.push(id);
    return [historyFor(id)];
  });
  const first = response();
  await handleWorkflow(request("GET", "/v1/workflows/executions?limit=1&status=running"), first,
    identity, config, new URL("http://core/v1/workflows/executions?limit=1&status=running"));
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.items, [], "a fully filtered page stays empty but continues");
  assert.ok(first.body.nextCursor);
  const decoded = JSON.parse(Buffer.from(first.body.nextCursor, "base64url").toString("utf8"));
  assert.equal(decoded[2], caseA, "the cursor names the final examined row, not the lookahead");

  const second = response();
  await handleWorkflow(request("GET", `/v1/workflows/executions?limit=1&status=running&cursor=${first.body.nextCursor}`),
    second, identity, config,
    new URL(`http://core/v1/workflows/executions?limit=1&status=running&cursor=${first.body.nextCursor}`));
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.items.map(item => item.caseId), [caseB]);
  assert.equal(second.body.nextCursor, null);
  assert.equal(seenPayloads[1].limit, 2);
  assert.deepEqual(engineIds, ["run-2", "run-1"], "the lookahead is read only when it enters the page");

  const invalidDate = Buffer.from(JSON.stringify([decoded[0], "2026-02-31T10:00:00Z", decoded[2]])).toString("base64url");
  const retries = [
    ["changed filters", identity, `limit=1&cursor=${first.body.nextCursor}`],
    ["another participant", receiverIdentity, `limit=1&status=running&cursor=${first.body.nextCursor}`],
    ["impossible timestamp", identity, `limit=1&status=running&cursor=${invalidDate}`],
  ];
  for (const [label, who, query] of retries) {
    const path = `/v1/workflows/executions?${query}`;
    await assert.rejects(handleWorkflow(request("GET", path), response(), who, config,
      new URL(`http://core${path}`)), { status: 400, message: "invalid_query" }, label);
  }
  const garbage = response();
  await assert.rejects(handleWorkflow(request("GET", "/v1/workflows/executions?cursor=%%%"),
    garbage, identity, config, new URL("http://core/v1/workflows/executions?cursor=%%%")),
  { status: 400, message: "invalid_query" });
});

test("an empty RPC page never triggers Flowable reads", async (t) => {
  const calls = [];
  let listCalls = 0;
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${target.origin}${target.pathname}`);
    if (target.origin === config.dataUrl) {
      assert.equal(target.pathname, "/rpc/workflow_delegated_command");
      const body = JSON.parse(options.body);
      assert.equal(body.operation, "list");
      assert.equal(body.payload.limit, 21);
      listCalls++;
      return Response.json({ status: 200, value: [] });
    }
    assert.fail(`the engine must not be read for unauthorized callers: ${target.pathname}`);
  });
  for (const who of [receiverIdentity, {
    ...identity, humanAppId: "99999999-9999-4999-8999-999999999999",
  }]) {
    const result = response();
    await handleWorkflow(request("GET", "/v1/workflows/executions?limit=20"), result, who, config,
      new URL("http://core/v1/workflows/executions?limit=20"));
    assert.deepEqual(result.body, { items: [], limit: 20, nextCursor: null });
  }
  assert.equal(listCalls, 2);
  assert.ok(calls.every(call => call.startsWith(config.dataUrl)));
});

test("a malformed candidate row fails closed before any engine read", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () => Response.json({
    status: 200, value: [listRow(caseA, "run-1", { executionId: "bad id" })],
  }));
  const result = response();
  await assert.rejects(handleWorkflow(request("GET", "/v1/workflows/executions"), result,
    identity, config, new URL("http://core/v1/workflows/executions")),
  { status: 503, message: "workflow_unavailable" });
  assert.equal(calls.mock.callCount(), 1);
});

test("missing engine history can be paged past and a foreign result fails closed", async (t) => {
  const firstPath = "/v1/workflows/executions?limit=1";
  mockDelegatedData(t, [
    [listRow(caseA, "run-1"), listRow(caseB, "run-2")],
    [listRow(caseB, "run-2")],
  ], undefined, id => id === "run-1" ? [] : [{ ...finishedRun, tenantId: "tenant-b" }]);
  const first = response();
  await handleWorkflow(request("GET", firstPath), first, identity, config, new URL(`http://core${firstPath}`));
  assert.deepEqual(first.body.items, []);
  assert.ok(first.body.nextCursor);
  const secondPath = `${firstPath}&cursor=${first.body.nextCursor}`;
  await assert.rejects(handleWorkflow(request("GET", secondPath), response(), identity, config,
    new URL(`http://core${secondPath}`)), { status: 503, message: "workflow_unavailable" });
});

test("a failed participant lookup never falls back to Flowable", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 500 }));
  const path = "/v1/workflows/executions";
  await assert.rejects(handleWorkflow(request("GET", path), response(), identity, config,
    new URL(`http://core${path}`)), { status: 503, message: "workflow_unavailable" });
  assert.equal(calls.mock.callCount(), 1);
});

test("a direct caller keeps the closed management query set", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    calls.push(`${target.origin}${target.pathname}`);
    return Response.json({ status: 200, value: { allowed: true } });
  });
  const direct = { ...identity, actor: undefined };
  const result = response();
  await assert.rejects(handleWorkflow(request("GET", `/v1/workflows/executions?caseId=${caseA}`),
    result, direct, config, new URL(`http://core/v1/workflows/executions?caseId=${caseA}`)),
  { status: 400, message: "invalid_query" });
  assert.deepEqual(calls, []);
});

test("a relative deadline is sent to the ledger with a stable digest on replay", async (t) => {
  const deadline = "2027-02-26T12:00:00Z";
  const reserves = [];
  let engineStarts = 0;
  const receipt = { status: 201, value: { id: run.id, definitionId: definition.id,
    status: "running", input: { reference: "CASE-1" }, dueAt: deadline, caseId: caseA } };
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const target = new URL(input);
    if (target.origin === config.dataUrl) {
      const body = JSON.parse(options.body);
      if (body.operation === "reserve") {
        assert.equal(body.payload.dueInDays, 90);
        assert.ok(!Object.hasOwn(body.payload, "dueAt"));
        reserves.push(body.payload.digest);
        return Response.json(reserves.length === 1 ? { status: 200, value: { reserved: true, businessKey: caseA } } : receipt);
      }
      assert.equal(body.operation, "confirm");
      assert.equal(body.payload.digest, reserves[0]);
      return Response.json(receipt);
    }
    if (target.pathname === `/repository/process-definitions/${encodeURIComponent(definition.id)}`) {
      return Response.json(definition);
    }
    if (target.pathname === `/repository/process-definitions/${encodeURIComponent(definition.id)}/resourcedata`) {
      return new Response(xml);
    }
    if (target.pathname === "/runtime/process-instances") {
      engineStarts++;
      return Response.json(runningRun);
    }
    if (target.pathname === "/history/historic-process-instances") return Response.json({ data: [runningRun] });
    assert.fail(`unexpected engine request ${target.pathname}`);
  });
  for (const now of [Date.parse("2026-11-28T12:00:00Z"), Date.parse("2026-11-29T12:00:00Z")]) {
    const clock = t.mock.method(Date, "now", () => now);
    const result = response();
    await handleWorkflow(request("POST", "/v1/workflows/executions", {
      definitionId: definition.id, input: { reference: "CASE-1" }, taskUnits: { review: "unit-b" }, dueInDays: 90,
    }), result, identity, config, new URL("http://core/v1/workflows/executions"));
    assert.equal(result.status, 201);
    assert.deepEqual(result.body, receipt.value);
    clock.mock.restore();
  }
  assert.deepEqual(reserves, [reserves[0], reserves[0]]);
  assert.equal(engineStarts, 1);
});

test("a direct caller may not send a relative deadline", async (t) => {
  t.mock.method(globalThis, "fetch", async () => assert.fail("no network call may happen"));
  const direct = { ...identity, actor: undefined };
  const result = response();
  await assert.rejects(handleWorkflow(request("POST", "/v1/workflows/executions", {
    definitionId: definition.id, input: { reference: "CASE-1" }, taskUnits: { review: "unit-b" }, dueInDays: 30,
  }), result, direct, config, new URL("http://core/v1/workflows/executions")),
  { status: 400, message: "invalid_workflow_request" });
});

for (const body of [
  { definitionId: definition.id, dueAt: "2030-01-12T12:00:00Z", dueInDays: 30 },
  { definitionId: definition.id, dueInDays: 0 },
  { definitionId: definition.id, dueInDays: 91 },
  { definitionId: definition.id, dueInDays: 1.5 },
  { definitionId: definition.id, dueInDays: "30" },
]) {
  test(`a relative deadline request ${JSON.stringify(body)} is rejected before any lookup`, async (t) => {
    t.mock.method(globalThis, "fetch", async () => assert.fail("no network call may happen"));
    const result = response();
    await assert.rejects(handleWorkflow(request("POST", "/v1/workflows/executions", body), result,
      identity, config, new URL("http://core/v1/workflows/executions")),
    { status: 400, message: "invalid_workflow_request" });
  });
}
