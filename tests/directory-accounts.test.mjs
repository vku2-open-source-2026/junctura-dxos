// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { DIRECTORY_ACCOUNTS_PATH, handleDirectory } from "../src/modules/directory/directory.mjs";

test("account cursors bind tenant, issuer and filters, and the route requires a direct reader", async t => {
  const reader = { tenantId: "tenant-a", issuer: "https://identity.example.invalid", subject: "reader",
    clientId: "management", roles: ["core-reader"] };
  const config = { dataUrl: "https://data.example.invalid", dataSecret: "x".repeat(32) };
  const account = subject => ({ subject, displayName: "Sample Name", kind: "staff", enabled: true, units: [],
    management: [], applications: subject === "a" ? [
      { appId: "393ae46d-8367-40a4-8626-a655ee7db624", clientId: "portal", name: "Portal" },
      { appId: "ae89ee1a-5a7e-4e12-ab07-dedc58be7e9f", clientId: "workspace", name: null },
    ] : [] });
  const payloads = [];
  const rpc = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, `${config.dataUrl}/rpc/directory_accounts`);
    const claims = JSON.parse(Buffer.from(init.headers.Authorization.split(".")[1], "base64url"));
    assert.equal(claims.directory_direct_reader, true);
    assert.equal(claims.role, "junctura_directory_api");
    assert.equal(claims.client_id, reader.clientId);
    const { payload } = JSON.parse(init.body);
    payloads.push(payload);
    if (claims.sub !== reader.subject) return Response.json({ status: 403, error: "directory_permission_required" });
    if (!payload) return Response.json({ status: 400, error: "invalid_query" });
    return Response.json({ status: 200, value: payload.after ? [account("b")] : [account("a"), account("b")] });
  });

  async function read(query, identity = reader) {
    const url = new URL(`${DIRECTORY_ACCOUNTS_PATH}?${new URLSearchParams(query)}`, "http://core");
    const result = {};
    await handleDirectory({ method: "GET" }, {
      writeHead(status, headers) { Object.assign(result, { status, headers }); },
      end(body) { result.body = JSON.parse(body); },
    }, identity, config, url);
    assert.equal(result.status, 200);
    assert.equal(result.headers["Cache-Control"], "no-store");
    return result.body;
  }

  const filters = { limit: "1", kind: "staff", q: "Sample Name" };
  const first = await read(filters);
  assert.deepEqual(first.items, [account("a")]);
  assert.ok(!Buffer.from(first.nextCursor, "base64url").toString().includes(filters.q));
  const second = await read({ ...filters, cursor: first.nextCursor });
  assert.deepEqual(second, { items: [account("b")], nextCursor: null });
  assert.deepEqual(payloads.slice(0, 2), [
    { limit: 1, kind: "staff", q: "Sample Name" },
    { limit: 1, kind: "staff", q: "Sample Name", after: "a" },
  ]);
  await assert.rejects(read({ ...filters, q: "Different", cursor: first.nextCursor }), { status: 400, message: "invalid_cursor" });
  for (const changes of [{ tenantId: "tenant-b" }, { issuer: "https://other.example.invalid" }]) {
    await assert.rejects(read({ ...filters, cursor: first.nextCursor }, { ...reader, ...changes }), { status: 400 });
  }
  await assert.rejects(read({ limit: "101" }), { status: 400 });
  await assert.rejects(read({ limit: "101" }, { ...reader, subject: "no-audit" }), { status: 403 });
  const calls = rpc.mock.callCount();
  for (const changes of [{ actor: { sub: "application" } }, { clientId: undefined }, { roles: [] }]) {
    await assert.rejects(read(filters, { ...reader, ...changes }), { status: 403 });
  }
  assert.equal(rpc.mock.callCount(), calls);
});

test("a direct account reader can list unit types through the tenant-scoped read RPC", async t => {
  const reader = { tenantId: "tenant-a", issuer: "https://identity.example.invalid", subject: "reader",
    clientId: "management", roles: ["core-reader"] };
  const config = { dataUrl: "https://data.example.invalid", dataSecret: "x".repeat(32) };
  const item = { unitType: "office", name: "Office" };
  const rpc = t.mock.method(globalThis, "fetch", async (url, init) => {
    const claims = JSON.parse(Buffer.from(init.headers.Authorization.split(".")[1], "base64url"));
    assert.equal(claims.tenant_id, reader.tenantId);
    assert.equal(claims.iss, reader.issuer);
    if (url.endsWith("/directory_command")) {
      assert.deepEqual(JSON.parse(init.body), { operation: "unit_type_list", payload: { limit: 1 } });
      return Response.json({ status: 403, error: "forbidden" });
    }
    assert.equal(url, `${config.dataUrl}/rpc/directory_account_units`);
    assert.equal(claims.directory_direct_reader, true);
    assert.deepEqual(JSON.parse(init.body), { payload: { limit: 1, unitTypes: true } });
    return Response.json({ status: 200, value: { items: [item], total: 2 } });
  });
  const url = new URL("http://core/v1/directory/unit-types?limit=1");
  await handleDirectory({ method: "GET" }, {
    setHeader() {},
    writeHead(status) { assert.equal(status, 200); },
    end(body) {
      const page = JSON.parse(body);
      assert.deepEqual(page.items, [item]);
      assert.deepEqual(JSON.parse(Buffer.from(page.nextCursor, "base64url")), { k: "office" });
    },
  }, reader, config, url);
  assert.equal(rpc.mock.callCount(), 2);
});
