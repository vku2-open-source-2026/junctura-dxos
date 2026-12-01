// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createApi } from "../src/api.mjs";

const identity = {
  tenantId: "tenant-a", subject: "auditor", issuer: "https://identity.example.invalid",
  clientId: "management", roles: ["core-reader"],
};
const recordId = "11111111-1111-4111-8111-111111111111";
const appId = "22222222-2222-4222-8222-222222222222";
const collection = "entries";
const lineage = {
  record: {
    id: recordId, collection, ownerAppId: appId, ownerAppName: "Owner app",
    resourceUnit: "unit-a", createdAt: "2026-11-01T00:00:00.000Z", version: 3,
    archivedAt: null, hasConsentSubject: true,
  },
  shares: [{
    shareId: "33333333-3333-4333-8333-333333333333", granteeAppId: appId,
    granteeAppName: "Grantee app", action: "read",
    expiresAt: "2026-11-02T00:00:00.000Z", createdAt: "2026-11-01T01:00:00.000Z",
  }],
  consents: [{
    consentId: "44444444-4444-4444-8444-444444444444", recipientUnit: "unit-b",
    capabilityId: null, status: "active", grantedAt: "2026-11-01T02:00:00.000Z", revokedAt: null,
  }],
  accesses: [{
    at: "2026-11-01T03:00:00.000Z", action: "resource.read", actorAppId: appId,
    actorAppName: "Reader app", unit: "unit-a", outcome: "success",
    auditId: "55555555-5555-4555-8555-555555555555", revision: 0,
  }],
  audit: { verifyHint: "POST /v1/audit-events/verify" },
  generatedAt: "2026-11-01T04:00:00.000Z",
};

const path = () => `/v1/lineage/records/${collection}/${recordId}?ownerAppId=${appId}`;
const dataUrl = "https://data.example.invalid";

function fixture(t, options = {}) {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/token/introspect")) return Response.json({
      active: true, iss: identity.issuer, aud: "junctura-core", sub: identity.subject,
      exp: Date.now() / 1000 + 30, client_id: identity.clientId, tenant_id: identity.tenantId,
      tenant_memberships: ["/tenant-a"], realm_access: { roles: identity.roles }, ...options.claims,
    });
    if (url === `${dataUrl}/rpc/app_access_check`) return Response.json({ status: 200 });
    seen.push({ url, ...init });
    return options.reply?.() ?? Response.json({ status: 200, value: lineage });
  });
  const api = createApi({ dataUrl, dataSecret: "x".repeat(32), issuer: identity.issuer,
    identityUrl: identity.issuer, clientSecret: "fixture", enforceAppAccess: true });
  async function get(url = path(), method = "GET") {
    const response = {
      headers: new Headers(),
      setHeader(name, value) { this.headers.set(name, value); },
      writeHead(status) { this.status = status; },
      end(body) { this.body = JSON.parse(body); },
    };
    await api({ url, method, headers: { authorization: "Bearer fixture" } }, response);
    return response;
  }
  return { get, seen };
}

test("Core returns record lineage using a private token with verified claims", async (t) => {
  const { get, seen } = fixture(t);
  const response = await get();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(response.body, lineage);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, `${dataUrl}/rpc/record_lineage`);
  assert.deepEqual(JSON.parse(seen[0].body), { payload: { collection, id: recordId, ownerAppId: appId } });
  const claims = JSON.parse(Buffer.from(seen[0].headers.Authorization.split(".")[1], "base64url"));
  assert.equal(claims.role, "junctura_lineage_api");
  assert.deepEqual([claims.tenant_id, claims.iss, claims.sub, claims.client_id],
    ["tenant-a", identity.issuer, "auditor", "management"]);
});

test("Core rejects RPC replies containing record content or a consent subject", async (t) => {
  let value = { ...lineage, record: { ...lineage.record, data: { confidential: true } } };
  const { get } = fixture(t, { reply: () => Response.json({ status: 200, value }) });
  assert.equal((await get()).status, 503);
  value = { ...lineage, consents: [{ ...lineage.consents[0], subjectId: "private-fixture" }] };
  const response = await get();
  assert.equal(response.status, 503);
  assert.equal(response.body.error, "lineage_unavailable");
  assert.equal(JSON.stringify(response.body).includes("private-fixture"), false);
});

test("malformed collection, id or ownerAppId is rejected before lineage lookup", async (t) => {
  const { get, seen } = fixture(t);
  const malformed = [
    `/v1/lineage/records/Upper/${recordId}?ownerAppId=${appId}`,
    `/v1/lineage/records/${collection}/not-a-uuid?ownerAppId=${appId}`,
    `/v1/lineage/records/${collection}/${recordId}`,
    `/v1/lineage/records/${collection}/${recordId}?ownerAppId=nope`,
    `/v1/lineage/records/${collection}/${recordId}?ownerAppId=${appId}&ownerAppId=${appId}`,
    `/v1/lineage/records/${collection}/${recordId}?tenant=x`,
    `/v1/lineage/records/${collection}/${recordId}/extra?ownerAppId=${appId}`,
    `/v1/lineage/records/extra/../${collection}/${recordId}?ownerAppId=${appId}`,
  ];
  for (const target of malformed) assert.equal((await get(target)).status, 400, target);
  assert.equal(seen.length, 0);
});

test("wrong method is 405 and a database permission denial is 403", async (t) => {
  const { get } = fixture(t, { reply: () => Response.json({ status: 403, error: "audit_permission_required" }) });
  const response = await get(path(), "POST");
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET");
  const denied = await get();
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("cache-control"), "no-store");
});

for (const [claims, status] of [
  [{ iss: "https://unverified.example.invalid" }, 401],
  [{ client_id: undefined }, 403],
  [{ tenant_memberships: ["/tenant-b"] }, 403],
]) {
  test(`unverified ${Object.keys(claims)[0]} prevents lineage lookup`, async (t) => {
    const { get, seen } = fixture(t, { claims });
    assert.equal((await get()).status, status);
    assert.equal(seen.length, 0);
  });
}

test("a missing record is 404 and an outage or malformed answer fails closed", async (t) => {
  let reply = Response.json({ status: 404, error: "not_found" });
  const { get } = fixture(t, { reply: () => reply });
  assert.equal((await get()).status, 404);
  reply = new Response(null, { status: 503 });
  assert.equal((await get()).status, 503);
  reply = Response.json({ status: 200, value: {} });
  assert.equal((await get()).status, 503, "a partial answer is never reported as lineage");
});

test("migration 082 adds a private SECURITY DEFINER function gated by audit.read", () => {
  const sql = readFileSync(new URL("../infra/postgres/082-record-lineage.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE ROLE junctura_lineage_api NOLOGIN NOBYPASSRLS/);
  assert.match(sql, /SECURITY DEFINER SET search_path=pg_catalog/);
  assert.match(sql, /p\.permissions @> ARRAY\['audit\.read'\]::text\[\]/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION core\.record_lineage\(jsonb\) TO junctura_lineage_api/);
  assert.match(sql, /INSERT INTO core\.schema_migrations\(version\) VALUES\(82\)/);
  assert.doesNotMatch(sql, /'data'/);
});
