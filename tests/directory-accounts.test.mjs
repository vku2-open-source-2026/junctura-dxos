// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { DIRECTORY_ACCOUNTS_PATH, handleDirectory } from "../src/modules/directory/directory.mjs";

test("account cursors bind tenant, issuer and filters, and the route requires a direct reader", async t => {
  const reader = { tenantId: "tenant-a", issuer: "https://identity.example.invalid", subject: "reader",
    clientId: "management", roles: ["core-reader"] };
  const config = { dataUrl: "https://data.example.invalid", dataSecret: "x".repeat(32) };
  const account = subject => ({ subject, displayName: "Sample Name", kind: "staff", enabled: true, units: [], management: [] });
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
