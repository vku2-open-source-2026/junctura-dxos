// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/bootstrap/config.mjs";
import {
  createClientRateLimiter, DEFAULT_CLIENT_RATE_LIMIT, parseClientRateLimit,
} from "../src/platform/http/rate-limit.mjs";

const env = { OIDC_ISSUER: "https://identity.test/realms/junctura", IDENTITY_URL: "https://identity.test",
  CORE_CLIENT_SECRET: "fixture" };

test("client rate limit defaults are wide and configurable", () => {
  assert.deepEqual(parseClientRateLimit({}), DEFAULT_CLIENT_RATE_LIMIT);
  assert.deepEqual(parseClientRateLimit({ CLIENT_RATE_LIMIT_PER_SECOND: "7", CLIENT_RATE_LIMIT_BURST: "9" }),
    { perSecond: 7, burst: 9 });
  assert.deepEqual(loadConfig(env).config.clientRateLimit, DEFAULT_CLIENT_RATE_LIMIT);
  assert.deepEqual(loadConfig({ ...env, CLIENT_RATE_LIMIT_PER_SECOND: "7", CLIENT_RATE_LIMIT_BURST: "9" })
    .config.clientRateLimit, { perSecond: 7, burst: 9 });
  for (const name of ["CLIENT_RATE_LIMIT_PER_SECOND", "CLIENT_RATE_LIMIT_BURST"]) {
    for (const value of ["0", "-1", "1.5", "wide", "1000001"]) {
      assert.throws(() => parseClientRateLimit({ [name]: value }), new RegExp(name));
    }
  }
});

test("the token bucket permits the burst, then reports Retry-After without refilling early", () => {
  let now = 0;
  const limiter = createClientRateLimiter({ perSecond: 2, burst: 3, now: () => now });
  for (let index = 0; index < 3; index += 1) assert.equal(limiter.take("app-a", now).allowed, true, `burst ${index}`);
  assert.deepEqual(limiter.take("app-a", now), { allowed: false, retryAfter: 1 });
  now = 499;
  assert.deepEqual(limiter.take("app-a", now), { allowed: false, retryAfter: 1 });
  now = 500;
  assert.equal(limiter.take("app-a", now).allowed, true);
  assert.deepEqual(limiter.take("app-a", now), { allowed: false, retryAfter: 1 });
});

test("buckets are isolated by client id and refill up to the configured burst", () => {
  let now = 0;
  const limiter = createClientRateLimiter({ perSecond: 10, burst: 2, now: () => now });
  assert.equal(limiter.take("app-a", now).allowed, true);
  assert.equal(limiter.take("app-a", now).allowed, true);
  assert.equal(limiter.take("app-a", now).allowed, false);
  assert.equal(limiter.take("app-b", now).allowed, true, "another client has its own bucket");
  now = 10_000;
  assert.equal(limiter.take("app-a", now).allowed, true);
  assert.equal(limiter.take("app-a", now).allowed, true);
  assert.equal(limiter.take("app-a", now).allowed, false, "refill never exceeds the burst");
  assert.equal(limiter.take(undefined, now).allowed, true, "requests without a verified client are not charged");
});
