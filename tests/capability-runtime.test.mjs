// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createApi } from "../src/api.mjs";
import { createAuthorizer } from "../src/platform/auth/auth.mjs";
import { jsonDigest } from "../src/modules/capability/execution/execution.mjs";
import { createCapabilityRuntime, readExecutionJson } from "../src/modules/capability/execution/runtime.mjs";
import { manifestDigest } from "../src/modules/capability/registry/manifest.mjs";

const manifest = JSON.parse(readFileSync(new URL("../docs/contracts/examples/capability-manifest.json", import.meta.url)));
const definitionBytes = readFileSync(new URL("../infra/flowable/capability-single.bpmn20.xml", import.meta.url));

for (const { name, statuses, ended, providerStatus = 200, warning = false, wrongTenant = false, wrongProcess = false } of [
  { name: "Flowable HTTP 409 then success", statuses: [409, 204] },
  { name: "Flowable HTTP 500 optimistic lock then success", statuses: [500, 204] },
  { name: "deadline timer removes the job between attempts", statuses: [409, 404], ended: true },
  { name: "persistent lock resolves correlated deadline history", statuses: [409, 500, 409], ended: true },
  { name: "persistent lock with history from another tenant stays unresolved", statuses: [409, 409, 409], ended: true, wrongTenant: true, warning: true },
  { name: "persistent lock preserves provider failure", statuses: [409, 409, 409], providerStatus: 502, warning: true },
  { name: "unrelated engine failure is not retried", statuses: [503] },
  { name: "a worker quarantines a mismatched runtime process", wrongProcess: true },
]) {
  test(name, async t => {
    const now = Date.now();
    let clock = now;
    t.mock.method(Date, "now", () => clock);
    const config = { issuer: "https://identity.example", identityUrl: "https://identity.example",
      dataUrl: "https://data.example", workflowUrl: "https://flowable.example/service",
      dataSecret: "fixture-data-secret", clientSecret: "fixture-client-secret", workflowPassword: "fixture-password" };
    const providerOrigin = "https://provider.example";
    const roles = ["core-reader", "core-writer"];
    const definition = { id: "junctura_c4a_single:1:1", key: "junctura_c4a_single", tenantId: "tenant-a" };
    const process = { id: "process-1", tenantId: definition.tenantId, processDefinitionId: definition.id };
    const input = { value: "test input" };
    const output = { value: "provider result" };
    const reference = { capabilityId: manifest.capabilityId, version: manifest.version, manifestDigest: manifestDigest(manifest) };
    const job = { id: "job-1", processInstanceId: process.id, tenantId: process.tenantId, processDefinitionId: definition.id,
      topic: "junctura-c4a-invoke", elementId: "invoke" };
    const warnings = t.mock.method(console, "warn", () => {});
    const finishCalls = [];
    const cleanupLookups = [];
    const completions = [];
    let row, variables, workerId;
    let providerCalls = 0, dispatches = 0;

    const provider = t.mock.method(https, "request", (options, callback) => {
      const request = new EventEmitter();
      request.end = body => {
        providerCalls++;
        assert.equal(options.path, manifest.invocation.path);
        assert.equal(dispatches, 1);
        assert.deepEqual(JSON.parse(body).input, input);
        const response = Readable.from([Buffer.from(JSON.stringify({ output }))]);
        Object.assign(response, { statusCode: providerStatus, headers: { "content-type": "application/json" } });
        queueMicrotask(() => callback(response));
      };
      return request;
    });
    syncBuiltinESMExports();
    t.after(() => { provider.mock.restore(); syncBuiltinESMExports(); });

    t.mock.method(globalThis, "fetch", async (url, options) => {
      const { pathname } = new URL(url);
      switch (pathname) {
        case "/protocol/openid-connect/token/introspect":
          return Response.json({ active: true, iss: config.issuer, aud: "junctura-core", sub: "caller", client_id: "consumer",
            exp: now / 1000 + 60, tenant_id: definition.tenantId, tenant_memberships: ["/tenant-a"], realm_access: { roles } });
        case "/rpc/trust_eligibility":
          return Response.json({ allowed: true, reason: "eligible" });
        case "/rpc/execution_command": {
          const { operation, payload } = JSON.parse(options.body);
          const ok = value => Response.json({ status: 200, value });
          switch (operation) {
            case "resolve": return ok({ manifest, providerOrigin, authorityExpiresAt: new Date(now + 60000).toISOString() });
            case "reserve":
              process.businessKey = `c4a:${definition.tenantId}:${payload.executionId}`;
              row = { execution_id: payload.executionId, deadline_at: payload.deadlineAt, tenant_id: definition.tenantId,
                engine_business_key: process.businessKey, input, input_digest: jsonDigest(input), state: "accepted", attempt: 0,
                dispatch_phase: "reserved", capability_id: reference.capabilityId, version: reference.version, manifest_digest: reference.manifestDigest,
                operation_id: "22222222-2222-4222-8222-222222222222" };
              return Response.json({ status: 202, value: { executionId: row.execution_id, state: row.state, deadlineAt: row.deadline_at } });
            case "internal_get": return ok(row);
            case "engine_reserve": row.engine_definition_id = payload.definitionId; return ok({});
            case "engine_bind": row.engine_process_id = payload.processId; return ok({});
            case "prepare": return ok({});
            case "dispatch": dispatches++; row.state = "running"; return ok({});
            case "finish":
              finishCalls.push(payload);
              row.state = payload.state;
              row.output = payload.output;
              row.error = payload.error;
              return ok({});
            case "get": return ok({ executionId: row.execution_id, state: row.state, output: row.output, error: row.error });
            default: assert.fail(`Unexpected ledger operation: ${operation}`);
          }
          break;
        }
        case "/service/repository/process-definitions":
          return Response.json({ data: [definition] });
        case `/service/repository/process-definitions/${encodeURIComponent(definition.id)}`:
          return Response.json(definition);
        case `/service/repository/process-definitions/${encodeURIComponent(definition.id)}/resourcedata`:
          return new Response(definitionBytes);
        case "/service/runtime/process-instances":
          ({ variables } = JSON.parse(options.body));
          return Response.json(process);
        case "/service/runtime/process-instances/process-1":
          if (completions.length) cleanupLookups.push("runtime");
          if (completions.length && ended) return new Response(null, { status: 404 });
          return Response.json(wrongProcess ? { ...process, id: "process-2" } : process);
        case "/service/runtime/process-instances/process-1/variables":
          return Response.json(variables);
        case "/service/history/historic-process-instances/process-1":
          cleanupLookups.push("history");
          return ended ? Response.json({ ...process, tenantId: wrongTenant ? "tenant-b" : process.tenantId,
            endTime: row.deadline_at, endActivityId: "deadline_end", deleteReason: "terminate end event (deadline_end)" })
            : new Response(null, { status: 404 });
        case "/external-job-api/acquire/jobs":
          ({ workerId } = JSON.parse(options.body));
          return Response.json([job]);
        case "/external-job-api/acquire/jobs/job-1/fail":
          assert.ok(wrongProcess);
          return new Response(null, { status: 204 });
        case "/external-job-api/acquire/jobs/job-1/complete": {
          assert.equal(options.method, "POST");
          assert.deepEqual(JSON.parse(options.body), { workerId, variables: [] });
          assert.equal(finishCalls.length, 1);
          if (ended) clock = Date.parse(row.deadline_at);
          const status = statuses[completions.length];
          completions.push(status);
          return new Response(status === 500 ? "FlowableOptimisticLockingException: deadline" : null, { status });
        }
        default: assert.fail(`Unexpected request: ${pathname}`);
      }
    });

    const runtime = createCapabilityRuntime(config, { origins: [providerOrigin],
      resolve: async () => [{ address: "8.8.8.8" }] }, { workerEnabled: false });
    t.after(() => runtime.close());
    const request = { method: "POST", headers: { authorization: "Bearer fixture-token",
      "idempotency-key": "33333333-3333-4333-8333-333333333333" } };
    const identity = await createAuthorizer(config)(request, true);
    const url = new URL("/v1/capability-executions", "https://core.example");
    const response = { setHeader() {}, writeHead() {}, end(data) { this.body = JSON.parse(data); } };
    await runtime.handle(request, response, identity, url, { body: { input, target: { kind: "capability", capability: reference } } });
    assert.equal(response.body.state, "accepted");
    runtime.setWorkerEnabled(true);
    await runtime.poll();
    runtime.setWorkerEnabled(false);
    if (wrongProcess) {
      assert.equal(runtime.stats().quarantined, 1);
      assert.equal(providerCalls, 0);
      assert.equal(completions.length, 0);
      assert.equal(finishCalls.length, 0);
      return;
    }
    url.pathname += `/${row.execution_id}`;
    await runtime.handle({ method: "GET" }, response, identity, url);

    assert.equal(providerCalls, 1);
    assert.equal(finishCalls.length, 1);
    if (providerStatus === 200) {
      assert.deepEqual(response.body, { executionId: row.execution_id, state: "succeeded", output });
    } else {
      assert.deepEqual(response.body, { executionId: row.execution_id, state: "failed", error: "provider_failed" });
    }
    assert.deepEqual(completions, statuses);
    assert.deepEqual(cleanupLookups, ended || warning ? ["runtime", "history"] : []);
    assert.equal(warnings.mock.callCount(), Number(warning));
  });
}

test("execution routes remain absent when the guarded runtime is not configured", async () => {
  const route = createApi({});
  for (const path of ["/v1/capability-executions", "/v1/capability-executions/11111111-1111-4111-8111-111111111111", "/v1/capability-authorizations/introspect"]) {
    await assert.rejects(route({ url: path, method: "POST", headers: {} }, {}), error => error.status === 404);
  }
});

test("execution wire parsing rejects duplicate keys, malformed encoding and oversized bodies before reservation", async () => {
  for (const bytes of [Buffer.from('{"input":1,"input":2}'), Buffer.from('{"a":"\\ud800"}'), Buffer.from([123, 34, 97, 34, 58, 34, 255, 34, 125]), Buffer.from("[]")]) {
    const request = Readable.from([bytes]); request.headers = { "content-type": "application/json" };
    await assert.rejects(readExecutionJson(request), error => error.status === 400);
  }
  const large = Readable.from([Buffer.from(`{"a":"${"x".repeat(65536)}"}`)]); large.headers = { "content-type": "application/json" };
  await assert.rejects(readExecutionJson(large), error => error.status === 413);
  const good = Readable.from([Buffer.from('{"input":{"value":"🙂"}}')]); good.headers = { "content-type": "application/json" };
  assert.deepEqual(await readExecutionJson(good), { input: { value: "🙂" } });
});
