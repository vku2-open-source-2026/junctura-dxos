// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { HttpError, json, readBody, requestIdFor } from "../../platform/http/http.mjs";
import { signInternalToken } from "../../platform/security/internal-token.mjs";
import { parseStrictJson } from "../capability/compatibility/compatibility.mjs";
import { createSignupProvider } from "./keycloak.mjs";

export const SIGNUP_PATH = "/v1/signup";
const maxBody = 2048;
const invalid = () => new HttpError(400, "invalid_request");
const reservedTenants = new Set(["demo", "production", "tenant-a", "tenant-b", "admin", "root", "default", "public", "system", "keycloak", "test"]);

function positiveInteger(value, fallback) {
  if (!value) return fallback;
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
}

async function credentials(request) {
  if (request.headers["content-type"]?.split(";", 1)[0].trim() !== "application/json") throw invalid();
  const bytes = await readBody(request, maxBody);
  let body;
  try { body = parseStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw invalid(); }
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 3) throw invalid();
  const { tenant, username, password } = body;
  if (typeof tenant !== "string" || !/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/.test(tenant) ||
    tenant.includes("--") || reservedTenants.has(tenant)) throw invalid();
  if (typeof username !== "string" || !/^[a-z][a-z0-9._-]{2,31}$/.test(username) ||
    /^(?:admin|root|demo|production|viewer|giamkhao|quantri.*)$/.test(username) || username.endsWith("-approver") ||
    typeof password !== "string" || password === username) throw invalid();
  const length = [...password].length;
  if (length < 12 || length > 128) throw invalid();
  return { tenant, username, password };
}

async function provisionPrincipals(config, tenantId, accounts, subjects, requestId) {
  const token = signInternalToken(config.dataSecret, {
    role: "junctura_directory_api", signup_provision: true, tenant_id: tenantId, iss: config.issuer,
    sub: "signup", client_id: "junctura-console", aud: "junctura-data", exp: Math.floor(Date.now() / 1000) + 30,
  });
  const response = await fetch(`${config.dataUrl}/rpc/signup_provision`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ tenant: tenantId, usernames: accounts, subjects, request_id: requestId }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error();
  }
  if ((await response.json())?.status !== 201) throw Error();
}

export function createSignup(config, env = process.env) {
  const enabled = env.SIGNUP_ENABLED === "true";
  const maxPerIp = positiveInteger(env.SIGNUP_MAX_TENANTS_PER_IP, 5);
  const max = positiveInteger(env.SIGNUP_MAX_ACCOUNTS, 200);
  const provider = enabled && createSignupProvider(config);
  const publicUrl = config.issuer?.replace(/\/identity\/realms\/[^/]+$/, "");
  const ipSalt = env.SIGNUP_IP_SALT || (enabled && config.dataSecret &&
    createHmac("sha256", config.dataSecret).update("junctura:signup-ip").digest());

  return async (request, response) => {
    const requestId = requestIdFor(request);
    response.setHeader("X-Request-Id", requestId);
    try {
      if (!enabled) throw new HttpError(403, "signup_disabled");
      if (request.method !== "POST") {
        response.setHeader("Allow", "POST");
        throw new HttpError(405, "method_not_allowed");
      }
      if (!maxPerIp || !max || !ipSalt || !provider || !config.dataUrl || !config.dataSecret || !publicUrl ||
        publicUrl === config.issuer) throw Error();

      const forwarded = request.headers["x-forwarded-for"];
      const ip = isIP(forwarded) ? forwarded : request.socket?.remoteAddress ?? "unknown";
      const ipHash = createHmac("sha256", ipSalt).update(ip).digest("hex");

      if (request.url.includes("?")) throw invalid();
      const { tenant, username, password } = await credentials(request);
      const accounts = [username, `${username}-approver`];
      await provider({ tenant, accounts, password, max, maxPerIp, ipHash },
        subjects => provisionPrincipals(config, tenant, accounts, subjects, requestId));
      return json(response, 201, { tenant, accounts, console: publicUrl });
    } catch (error) {
      if (error instanceof HttpError && error.status === 413) response.setHeader("Connection", "close");
      return json(response, error instanceof HttpError ? error.status : 503,
        { error: error instanceof HttpError ? error.message : "signup_unavailable", requestId }, request.method);
    }
  };
}
