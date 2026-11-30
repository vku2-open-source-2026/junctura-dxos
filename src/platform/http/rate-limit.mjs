// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Per-client token bucket. The default is intentionally wider than the gateway
// per-source limit so ordinary test and operator traffic is never throttled.
export const DEFAULT_CLIENT_RATE_LIMIT = Object.freeze({ perSecond: 100, burst: 1000 });
const maximumBuckets = 4096;

function setting(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 1_000_000) {
    throw new Error(`${name} must be an integer between 1 and 1000000`);
  }
  return Number(raw);
}

export function parseClientRateLimit(env = {}) {
  return {
    perSecond: setting(env, "CLIENT_RATE_LIMIT_PER_SECOND", DEFAULT_CLIENT_RATE_LIMIT.perSecond),
    burst: setting(env, "CLIENT_RATE_LIMIT_BURST", DEFAULT_CLIENT_RATE_LIMIT.burst),
  };
}

export function createClientRateLimiter({ perSecond, burst, now = () => performance.now() } = DEFAULT_CLIENT_RATE_LIMIT) {
  if (!Number.isFinite(perSecond) || perSecond <= 0 || !Number.isFinite(burst) || burst <= 0) {
    throw new Error("Client rate limit requires a positive rate and burst");
  }
  const buckets = new Map();
  return {
    take(clientId, currentTime = now()) {
      if (typeof clientId !== "string" || !clientId) return { allowed: true };
      const time = Number.isFinite(currentTime) ? currentTime : now();
      let bucket = buckets.get(clientId);
      if (bucket) {
        bucket.tokens = Math.min(burst, bucket.tokens + Math.max(0, time - bucket.at) * perSecond / 1000);
        bucket.at = time;
        buckets.delete(clientId);
        buckets.set(clientId, bucket);
      } else {
        bucket = { tokens: burst, at: time };
        buckets.set(clientId, bucket);
        if (buckets.size > maximumBuckets) buckets.delete(buckets.keys().next().value);
      }
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return { allowed: true };
      }
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((1 - bucket.tokens) / perSecond)) };
    },
  };
}
