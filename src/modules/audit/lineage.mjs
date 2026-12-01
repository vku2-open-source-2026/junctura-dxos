// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Read-only record lineage for management principals. The database function
// enforces audit.read and tenant scope; this module only validates the path and
// passes the selected record to the private junctura_lineage_api role.
import { signInternalToken } from "../../platform/security/internal-token.mjs";
import { HttpError, json, jsonObject, uuidPattern } from "../../platform/http/http.mjs";

const RECORD_LINEAGE_PREFIX = "/v1/lineage/records/";
const collectionPattern = /^[a-z][a-z0-9_-]{0,62}$/;
const recordFields = ["id", "collection", "ownerAppId", "ownerAppName", "resourceUnit",
  "createdAt", "version", "archivedAt", "hasConsentSubject"];
const shareFields = ["shareId", "granteeAppId", "granteeAppName", "action", "expiresAt", "createdAt"];
const consentFields = ["consentId", "capabilityId", "status", "grantedAt", "revokedAt"];
const accessFields = ["at", "action", "actorAppId", "actorAppName", "unit", "outcome", "auditId", "revision"];
const rpcErrors = new Map([[400, "invalid_request"], [403, "audit_permission_required"], [404, "not_found"]]);

function hasFields(value, fields) {
  return jsonObject(value) && Object.keys(value).length === fields.length &&
    fields.every((key) => Object.hasOwn(value, key));
}

function hasScalarFields(value, fields) {
  return hasFields(value, fields) && Object.values(value).every((field) => field === null || typeof field !== "object");
}

export function isLineagePath(path) {
  return typeof path === "string" && path.startsWith(RECORD_LINEAGE_PREFIX);
}

async function lineageRpc(config, identity, payload) {
  const token = signInternalToken(config.dataSecret, {
    role: "junctura_lineage_api", aud: "junctura-data", exp: Math.floor(Date.now() / 1000) + 30,
    tenant_id: identity.tenantId, iss: identity.issuer, sub: identity.subject, client_id: identity.clientId,
  });
  let result;
  try {
    const db = await fetch(`${config.dataUrl}/rpc/record_lineage`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ payload }),
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    if (db.ok) result = await db.json();
  } catch { /* An unavailable upstream never yields a lineage page. */ }
  if (result?.error && rpcErrors.get(result.status) === result.error) {
    throw new HttpError(result.status, result.error);
  }
  return result;
}

export async function handleRecordLineage(request, response, identity, config, url) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    throw new HttpError(405, "method_not_allowed");
  }
  if (!config.dataUrl) throw new HttpError(503, "lineage_unavailable");
  if (!identity.issuer || !identity.clientId) throw new HttpError(403, "verified_client_required");
  if (identity.actor) throw new HttpError(403, "audit_permission_required");
  const parts = request.url.split("?", 1)[0].slice(RECORD_LINEAGE_PREFIX.length).split("/");
  if (parts.length !== 2 || !collectionPattern.test(parts[0]) || !uuidPattern.test(parts[1])) {
    throw new HttpError(400, "invalid_request");
  }
  let ownerAppId;
  for (const [key, value] of url.searchParams) {
    if (key !== "ownerAppId" || ownerAppId !== undefined) throw new HttpError(400, "invalid_query");
    if (value.length !== 36 || !uuidPattern.test(value)) throw new HttpError(400, "invalid_request");
    ownerAppId = value;
  }
  if (ownerAppId === undefined) throw new HttpError(400, "invalid_request");
  const result = await lineageRpc(config, identity,
    { collection: parts[0], id: parts[1], ownerAppId });
  const value = result?.value;
  if (result?.status !== 200 || !hasFields(value, ["record", "shares", "consents", "accesses", "audit", "generatedAt"]) ||
      !hasScalarFields(value.record, recordFields) || value.record.id !== parts[1] ||
      value.record.collection !== parts[0] || value.record.ownerAppId !== ownerAppId ||
      !Array.isArray(value.shares) || !value.shares.every((share) => hasScalarFields(share, shareFields)) ||
      !Array.isArray(value.consents) || !value.consents.every((consent) =>
        hasScalarFields(consent, [...consentFields, "consumerAppId"]) ||
        hasScalarFields(consent, [...consentFields, "recipientUnit"])) ||
      !Array.isArray(value.accesses) || value.accesses.length > 200 ||
      !value.accesses.every((access) => hasScalarFields(access, accessFields)) ||
      !hasFields(value.audit, ["verifyHint"]) || value.audit.verifyHint !== "POST /v1/audit-events/verify" ||
      typeof value.generatedAt !== "string") {
    throw new HttpError(503, "lineage_unavailable");
  }
  return json(response, 200, value);
}
