// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// A real Keycloak token against an isolated in-process Core keeps the per-client
// bucket observable without racing the gateway's per-source limit.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApi } from "../src/api.mjs";
import { createHealthServer } from "../src/platform/health/health.mjs";
import { contractFetch, verifyContracts } from "./contract.mjs";
import { issuer } from "./record-test-support.mjs";

let tokenA, tokenB, origin, server;

async function token(client, secret) {
  const response = await fetch(`${issuer}/protocol/openid-connect/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: client, client_secret: secret }),
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(response.status, 200, `${client}: token issuance`);
  return (await response.json()).access_token;
}

const identity = accessToken => contractFetch(`${origin}/v1/identity`, {
  headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10000),
});

before(async () => {
  assert.ok(process.env.CORE_CLIENT_SECRET, "Core client secret is required for token introspection");
  tokenA = await token("tenant-a", process.env.TENANT_A_SECRET);
  tokenB = await token("tenant-b", process.env.TENANT_B_SECRET);
  const route = createApi({ issuer, identityUrl: issuer, clientSecret: process.env.CORE_CLIENT_SECRET,
    clientRateLimit: { perSecond: 1, burst: 2 } });
  server = createHealthServer(route);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  await verifyContracts("rate-limit");
});

test("exceeding one client's token bucket returns 429 with Retry-After while another client continues", { timeout: 30_000 }, async () => {
  for (let index = 0; index < 2; index += 1) assert.equal((await identity(tokenA)).status, 200);
  const limited = await identity(tokenA);
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get("retry-after") ?? "", /^[1-9][0-9]*$/);
  assert.deepEqual({ ...(await limited.json()), requestId: undefined },
    { error: "rate_limited", requestId: undefined });
  assert.equal((await identity(tokenB)).status, 200, "the bucket is keyed by client id");

  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal((await identity(tokenA)).status, 200, "the bucket refills after the advertised delay");
});
