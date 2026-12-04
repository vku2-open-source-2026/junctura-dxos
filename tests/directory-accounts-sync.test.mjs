// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { syncTenantAccounts } from "../src/modules/directory/directory.mjs";
import { createDirectorySync } from "../src/modules/directory/keycloak.mjs";

test("account snapshot walks the exact root, updates all fields and publishes only after a complete pass", async () => {
  const root = { id: "root", name: "tenant-a", path: "/tenant-a" };
  const members = [
    { id: "a", firstName: "An", lastName: "Trần", enabled: true, email: "hidden@example.invalid" },
    { id: "b", enabled: true, serviceAccountClientId: "machine" },
    { id: "c", enabled: false, username: "service-account-legacy" },
    { id: "d", enabled: true, attributes: { junctura_account_kind: ["end-user"] } },
  ];
  let fail = false;
  const offsets = [];
  const provider = createDirectorySync({
    identityUrl: "https://identity.example.invalid/realms/test",
    directorySyncClientId: "test", directorySyncSecret: "fixture",
  }, async (input, options) => {
    const url = new URL(input);
    const path = url.pathname;
    if (path.endsWith("/token")) return Response.json({ access_token: "fixture" });
    assert.equal(options.method, "GET");
    if (path.endsWith("/groups/root")) return Response.json(root);
    if (path.endsWith("/groups")) {
      return Response.json(url.searchParams.get("first") === "0" ? [
        root, { id: "other", name: "tenant-a", path: "/other/tenant-a" },
      ] : []);
    }
    if (path.endsWith("/members")) {
      assert.ok(path.endsWith("/groups/root/members"));
      const offset = Number(url.searchParams.get("first"));
      offsets.push(offset);
      if (fail && offset === 2) return new Response(null, { status: 503 });
      return Response.json(members.slice(offset, offset + 2));
    }
    if (path.endsWith("/clients")) {
      const clientId = url.searchParams.get("clientId");
      return Response.json([{ clientId, id: clientId, serviceAccountsEnabled: clientId === "legacy" }]);
    }
    if (path.endsWith("/clients/legacy/service-account-user")) return Response.json({ id: "c" });
    if (path.endsWith("/composite")) return Response.json(path.includes("/users/a/") ? [{ name: "console-admin" }] : []);
    assert.fail(path);
  });
  assert.deepEqual(await provider.tenantRoots(), [root]);
  let snapshot;
  const sync = () => syncTenantAccounts(provider, root.name, root, async () => {}, rows => { snapshot = rows; });

  await sync();
  assert.deepEqual(offsets, [0, 2, 4]);
  assert.deepEqual(snapshot, [
    { subject: "a", displayName: "An Trần", enabled: true, serviceAccount: false, administrator: true, endUser: false },
    { subject: "b", displayName: null, enabled: true, serviceAccount: true, administrator: false, endUser: false },
    { subject: "c", displayName: null, enabled: false, serviceAccount: true, administrator: false, endUser: false },
    { subject: "d", displayName: null, enabled: true, serviceAccount: false, administrator: false, endUser: true },
  ]);
  const previous = snapshot;
  await sync();
  assert.deepEqual(snapshot, previous);

  members[0].firstName = "Bình";
  members[0].enabled = false;
  members.splice(1, 1);
  fail = true;
  await assert.rejects(sync(), /unavailable/);
  assert.deepEqual(snapshot, previous);
  fail = false;
  await sync();
  assert.deepEqual(snapshot.map(row => row.subject), ["a", "c", "d"]);
  assert.equal(snapshot[0].displayName, "Bình Trần");
  assert.equal(snapshot[0].enabled, false);
  members.length = 0;
  await sync();
  assert.deepEqual(snapshot, []);
});

test("a deleted root clears the snapshot only after the provider confirms absence", async () => {
  const calls = [];
  const provider = { tenantRoot: async tenant => { calls.push(tenant); } };
  await syncTenantAccounts(provider, "tenant-a", undefined, async () => {}, rows => calls.push(rows));
  assert.deepEqual(calls, ["tenant-a", []]);

  provider.tenantRoot = async () => { throw new Error("unavailable"); };
  await assert.rejects(syncTenantAccounts(provider, "tenant-a", undefined, async () => {}, () => {
    assert.fail("a failed root lookup must not publish");
  }), /unavailable/);
});
