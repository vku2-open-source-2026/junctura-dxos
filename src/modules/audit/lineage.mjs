// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Read-only record lineage for management principals, and a record-reference list to pick from. The database function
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
const listFields = ["id", "createdAt", "version", "archivedAt", "resourceUnit", "hasConsentSubject"];
const timePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$/;
const limitPattern = /^(?:[1-9][0-9]?|100)$/;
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

async function lineageRpc(config, identity, payload, fn = "record_lineage") {
  const token = signInternalToken(config.dataSecret, {
    role: "junctura_lineage_api", aud: "junctura-data", exp: Math.floor(Date.now() / 1000) + 30,
    tenant_id: identity.tenantId, iss: identity.issuer, sub: identity.subject, client_id: identity.clientId,
  });
  let result;
  try {
    const db = await fetch(`${config.dataUrl}/rpc/${fn}`, {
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

const encodeCursor = (next) => Buffer.from(JSON.stringify({ t: next.t, i: next.i })).toString("base64url");

function decodeCursor(value) {
  if (value.length > 128 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new HttpError(400, "invalid_request");
  let parsed;
  try { parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")); }
  catch { throw new HttpError(400, "invalid_request"); }
  if (!hasFields(parsed, ["t", "i"]) || typeof parsed.t !== "string" || typeof parsed.i !== "string" ||
      !timePattern.test(parsed.t) || !uuidPattern.test(parsed.i)) throw new HttpError(400, "invalid_request");
  return parsed;
}

// Lists record references of one collection, newest first. Content is never part of the answer.
async function handleRecordList(response, identity, config, url, collection) {
  const query = new Map();
  for (const [key, value] of url.searchParams) {
    if (!["ownerAppId", "limit", "cursor", "createdFrom", "createdTo"].includes(key) || query.has(key)) {
      throw new HttpError(400, "invalid_query");
    }
    query.set(key, value);
  }
  const ownerAppId = query.get("ownerAppId");
  if (ownerAppId === undefined || ownerAppId.length !== 36 || !uuidPattern.test(ownerAppId)) {
    throw new HttpError(400, "invalid_request");
  }
  const payload = { collection, ownerAppId };
  if (query.has("limit")) {
    if (!limitPattern.test(query.get("limit"))) throw new HttpError(400, "invalid_request");
    payload.limit = Number(query.get("limit"));
  }
  for (const key of ["createdFrom", "createdTo"]) {
    if (!query.has(key)) continue;
    if (!timePattern.test(query.get(key)) || Number.isNaN(Date.parse(query.get(key)))) throw new HttpError(400, "invalid_request");
    payload[key] = query.get(key);
  }
  if (query.has("cursor")) payload.after = decodeCursor(query.get("cursor"));
  const result = await lineageRpc(config, identity, payload, "record_lineage_list");
  const value = result?.value;
  if (result?.status !== 200 || !hasFields(value, ["ownerAppId", "ownerAppName", "collection", "items", "next"]) ||
      value.ownerAppId !== ownerAppId || value.collection !== collection ||
      !Array.isArray(value.items) || value.items.length > (payload.limit ?? 50) ||
      !value.items.every((item) => hasScalarFields(item, listFields) && uuidPattern.test(item.id)) ||
      !(value.next === null || (hasFields(value.next, ["t", "i"]) && timePattern.test(value.next.t) && uuidPattern.test(value.next.i)))) {
    throw new HttpError(503, "lineage_unavailable");
  }
  return json(response, 200, {
    ownerAppId: value.ownerAppId, ownerAppName: value.ownerAppName, collection: value.collection,
    items: value.items, nextCursor: value.next === null ? null : encodeCursor(value.next),
  });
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
  if (parts.length === 1 && collectionPattern.test(parts[0])) {
    return handleRecordList(response, identity, config, url, parts[0]);
  }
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
