// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Minimal Typesense HTTP adapter over Node fetch: no client library, one
// collection per tenant generation with a fixed document key. Typesense is
// GPL-3.0 and runs unmodified as a separate service. Writes are synchronous, so
// a write response other than success, or an unreachable service, counts as an
// unavailable index and the durable queue keeps the job for a later retry.
// Each document is stored with its original fields in an unindexed JSON
// payload; only `text`, `kind` and `resourceId` are indexed, so the types of the
// original fields never constrain the collection schema.
import { HttpError } from "../../platform/http/http.mjs";

export const maxTotalHits = 10_000;
const collectionSchema = name => ({
  name,
  fields: [
    { name: "text", type: "string", optional: true },
    { name: "kind", type: "string" },
    { name: "resourceId", type: "string" },
    { name: "sortId", type: "string", sort: true },
    { name: "payload", type: "string", index: false },
  ],
});

// Indexed text and queries are folded the same way, so a search is insensitive
// to diacritics (Vietnamese "tiếng Việt" matches "tieng Viet"); the original text
// stays untouched in the payload.
const fold = value => value.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replaceAll("Đ", "D");

// Filter values are always built from validated ids and fixed kinds; backticks
// are removed so a value can never close the quoting.
const quoted = value => `\`${String(value).replaceAll("`", "")}\``;

export function createSearchIndex(config, fetcher = fetch) {
  if (!config.searchUrl || !config.searchKey) throw new HttpError(503, "search_unavailable");
  const ready = new Set();

  async function call(path, options = {}, deadline = 10_000) {
    let response;
    try {
      response = await fetcher(`${config.searchUrl}${path}`, {
        ...options,
        headers: { "X-TYPESENSE-API-KEY": config.searchKey, "Content-Type": "application/json", ...options.headers },
        signal: AbortSignal.timeout(deadline),
        redirect: "error",
      });
    } catch { throw new HttpError(503, "search_unavailable"); }
    if (response.status >= 500) throw new HttpError(503, "search_unavailable");
    let value;
    try { value = await response.json(); }
    catch { throw new HttpError(503, "search_unavailable"); }
    return { status: response.status, value };
  }

  async function ensureIndex(indexUid) {
    if (ready.has(indexUid)) return;
    if ((await call(`/collections/${encodeURIComponent(indexUid)}`, {}, 5000)).status !== 200) {
      const created = await call("/collections", { method: "POST", body: JSON.stringify(collectionSchema(indexUid)) });
      // 409: another worker created the collection first.
      if (created.status !== 201 && created.status !== 409) throw new HttpError(503, "search_unavailable");
    }
    ready.add(indexUid);
  }

  // A vanished collection (a rebuilt instance) is recreated once and the write
  // retried.
  async function write(indexUid, path, options) {
    await ensureIndex(indexUid);
    const target = () => `/collections/${encodeURIComponent(indexUid)}${path}`;
    let result = await call(target(), options);
    if (result.status === 404) {
      ready.delete(indexUid);
      await ensureIndex(indexUid);
      result = await call(target(), options);
    }
    if (result.status !== 200 && result.status !== 201) throw new HttpError(503, "search_unavailable");
    return result;
  }

  async function query(indexUid, parameters) {
    const { status, value } = await call("/multi_search", {
      method: "POST",
      // drop_tokens_threshold 0: every query word must match, so replaced text
      // never survives through a shared word alone.
      body: JSON.stringify({ searches: [{ collection: indexUid, query_by: "text", limit_hits: maxTotalHits,
        drop_tokens_threshold: 0, sort_by: "_text_match:desc,sortId:asc", ...parameters }] }),
    });
    if (status !== 200) throw new HttpError(503, "search_unavailable");
    const result = Array.isArray(value?.results) ? value.results[0] : undefined;
    // A generation whose collection was never built has no hits, not an outage.
    if (result?.code === 404) return [];
    if (result?.code !== undefined || !Array.isArray(result?.hits)) throw new HttpError(503, "search_unavailable");
    return result.hits.flatMap(({ document }) => {
      try { return [{ ...JSON.parse(document.payload), id: document.id }]; }
      catch { return []; }
    });
  }

  return {
    async search(indexUid, text, limit, offset) {
      // "*" is Typesense's match-all token; a user query of it matches nothing.
      if (fold(text).trim() === "*") return { hits: [] };
      return { hits: await query(indexUid, { q: fold(text), limit, offset }) };
    },
    // The superseded-document cleanup reads the immutable ids of the documents
    // a resource currently has in its generation collection.
    async documents(indexUid, { kind, resourceId }) {
      return query(indexUid, { q: "*", filter_by: `kind:=${quoted(kind)} && resourceId:=${quoted(resourceId)}`, limit: 200,
        sort_by: "sortId:asc" });
    },
    async upsert(indexUid, document) {
      const { id, kind, resourceId, text } = document;
      await write(indexUid, "/documents?action=upsert", {
        method: "POST",
        body: JSON.stringify({ id, sortId: id, kind, resourceId, ...(text === undefined ? {} : { text: fold(text) }),
          payload: JSON.stringify(document) }),
      });
    },
    async purgeIds(indexUid, ids) {
      await write(indexUid, `/documents?filter_by=${encodeURIComponent(`id:=[${ids.map(quoted).join(",")}]`)}`,
        { method: "DELETE" });
    },
    async dropIndex(indexUid) {
      ready.delete(indexUid);
      const result = await call(`/collections/${encodeURIComponent(indexUid)}`, { method: "DELETE" }, 5000);
      // A retired generation whose collection already vanished is done retiring.
      if (result.status !== 200 && result.status !== 404) throw new HttpError(503, "search_unavailable");
    },
  };
}
