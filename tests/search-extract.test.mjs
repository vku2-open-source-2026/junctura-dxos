// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { test } from "node:test";
import { extractText } from "../src/modules/search/extract.mjs";
import { createSearchIndex } from "../src/modules/search/typesense.mjs";
import { decodeSearchCursor, encodeSearchCursor } from "../src/modules/search/search.mjs";

const identity = { tenantId: "tenant-a", appId: "22222222-2222-4222-8222-222222222222" };

function pdfDocument(...streams) {
  const parts = [Buffer.from("%PDF-1.4\n", "latin1")];
  for (const content of streams) {
    const stream = deflateSync(content);
    parts.push(Buffer.from(`3 0 obj << /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`, "latin1"),
      stream, Buffer.from("\nendstream\nendobj\n", "latin1"));
  }
  parts.push(Buffer.from("%%EOF\n", "latin1"));
  return Buffer.concat(parts);
}

test("text extraction covers plain, markdown, csv, json and PDF text layers", () => {
  assert.equal(extractText(Buffer.from("plain notes\nsecond line")), "plain notes\nsecond line");
  assert.equal(extractText(Buffer.from("### Title\n\n- item **bold**\n")), "Title\nitem bold");
  assert.equal(extractText(Buffer.from('name,note\n"junctura, core",ok\n')), "name note\njunctura core ok");
  assert.equal(extractText(Buffer.from('{"report":{"title":"Quarterly","score":4},"tags":["a","b"]}')),
    "report\ntitle\nQuarterly\nscore\n4\ntags\na\nb");
  assert.match(extractText(pdfDocument(Buffer.from("BT /F1 12 Tf 72 720 Td (Quarterly review) Tj 0 -20 Td (second line) Tj ET"))),
    /Quarterly review[\n ]+second line/s);
  // Hexadecimal strings are the second PDF text encoding.
  assert.match(extractText(pdfDocument(Buffer.from("BT /F1 12 Tf 72 720 Td <517561727465726C79 20726576696577> Tj ET"))),
    /^Quarterly review/);
  assert.equal(extractText(pdfDocument(Buffer.from("BT /F1 12 Tf 72 720 Td <41424> Tj ET"))), "AB@");
});

test("binary content and PDFs without text yield nothing", () => {
  assert.equal(extractText(Buffer.alloc(0)), null);
  assert.equal(extractText(Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe])), null);
  assert.equal(extractText(Buffer.from("%PDF-1.4\nempty")), null);
  const broken = Buffer.concat([Buffer.from("%PDF-1.4\n3 0 obj << /Filter /FlateDecode >> stream\n", "latin1"),
    Buffer.from([1, 2, 3, 4]), Buffer.from("\nendstream\nendobj\n", "latin1")]);
  assert.equal(extractText(broken), null);
  // A UTF-8 byte-order mark is tolerated; near-JSON bytes stay indexable text.
  assert.equal(extractText(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("after bom")])).trim(), "after bom");
  assert.equal(extractText(Buffer.from('{"broken": ')), '{"broken":');
});

test("pdf extraction is bounded per stream, per document and in output", () => {
  // A decompression bomb yields no text at all instead of exhausting memory.
  const bomb = pdfDocument(Buffer.concat([
    Buffer.from("BT /F1 12 Tf 72 720 Td (quarterly) Tj ET"), Buffer.alloc(4_000_000, 0x20)]));
  assert.equal(extractText(bomb), null);
  // Many text streams still answer, bounded to the shared output ceiling.
  const page = "BT /F1 12 Tf 72 720 Td (".concat("word ".repeat(8192), ") Tj ET");
  const text = extractText(pdfDocument(page, page, page, page));
  assert.equal(text.length, 65_536);
});

test("extracted text is bounded", () => {
  const long = Buffer.from("x".repeat(100_000));
  assert.equal(extractText(long).length, 65_536);
});

test("search adapter creates the tenant collection once and upserts documents", async () => {
  const calls = [];
  const state = { collection: false };
  const uid = "junctura-search-tenant-a";
  const fetcher = async (url, options = {}) => {
    const target = new URL(url);
    const method = options.method ?? "GET";
    calls.push([target.pathname, method, target.search]);
    assert.equal(options.headers["X-TYPESENSE-API-KEY"], "master");
    if (method === "GET" && target.pathname === `/collections/${uid}`) {
      return Response.json({}, { status: state.collection ? 200 : 404 });
    }
    if (method === "POST" && target.pathname === "/collections") {
      const schema = JSON.parse(options.body);
      assert.equal(schema.name, uid);
      assert.deepEqual(schema.fields.map(field => field.name), ["text", "kind", "resourceId", "sortId", "payload"]);
      state.collection = true;
      return Response.json({}, { status: 201 });
    }
    if (method === "POST" && target.pathname === `/collections/${uid}/documents`) {
      return Response.json({}, { status: 201 });
    }
    return Response.json({}, { status: 400 });
  };
  const engine = createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, fetcher);
  await engine.upsert(uid, { id: "record:1", kind: "record", resourceId: "r1", version: 1, text: "Bệnh nhân" });
  await engine.upsert(uid, { id: "record:2", kind: "record", resourceId: "r2", version: 2, text: "again" });
  assert.deepEqual(calls, [
    [`/collections/${uid}`, "GET", ""],
    ["/collections", "POST", ""],
    [`/collections/${uid}/documents`, "POST", "?action=upsert"],
    [`/collections/${uid}/documents`, "POST", "?action=upsert"],
  ]);
});

test("search adapter keeps original fields, folds diacritics and filters by immutable ids", async () => {
  const uid = "junctura-search-tenant-a";
  const bodies = [];
  const fetcher = async (url, options = {}) => {
    const target = new URL(url);
    if (target.pathname === `/collections/${uid}`) return Response.json({}, { status: 200 });
    bodies.push([options.method ?? "GET", target.pathname, target.searchParams.get("filter_by"), options.body]);
    if (target.pathname === "/multi_search") {
      return Response.json({ results: [{ hits: [
        { document: { id: "a", payload: JSON.stringify({ kind: "record", version: 3, text: "Bệnh nhân" }) } },
        { document: { id: "b", payload: "not json" } },
      ] }] });
    }
    return Response.json({}, { status: 200 });
  };
  const engine = createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, fetcher);
  await engine.upsert(uid, { id: "a", kind: "record", resourceId: "r", text: "Bệnh nhân Đào" });
  assert.equal(JSON.parse(bodies[0][3]).text, "Benh nhan Dao", "indexed text is folded");
  assert.equal(JSON.parse(JSON.parse(bodies[0][3]).payload).text, "Bệnh nhân Đào", "the payload keeps the original text");
  const { hits } = await engine.search(uid, "bệnh", 10, 5);
  assert.deepEqual(hits, [{ kind: "record", version: 3, text: "Bệnh nhân", id: "a" }], "a malformed payload is dropped");
  const sent = JSON.parse(bodies.at(-1)[3]).searches[0];
  assert.equal(sent.q, "benh");
  assert.equal(sent.offset, 5);
  assert.deepEqual(await engine.search(uid, " * ", 10, 0), { hits: [] }, "the match-all token matches nothing");
  await engine.purgeIds(uid, ["x`y", "z"]);
  assert.equal(bodies.at(-1)[0], "DELETE");
  assert.equal(bodies.at(-1)[2], "id:=[`xy`,`z`]", "backticks never reach the filter");
});

test("search adapter folds the Vietnamese letters đ and Đ as well as combining marks", async () => {
  const sent = [];
  const fetcher = async (url, options = {}) => {
    const target = new URL(url);
    if (target.pathname.endsWith("/documents")) sent.push(JSON.parse(options.body));
    if (target.pathname === "/multi_search") { sent.push(JSON.parse(options.body)); return Response.json({ results: [{ hits: [] }] }); }
    return Response.json({}, { status: 200 });
  };
  const engine = createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, fetcher);
  const uid = "junctura-search-tenant-a";
  await engine.upsert(uid, { id: "a", kind: "record", resourceId: "r", text: "Đức đường Đà Nẵng Nguyễn" });
  assert.equal(sent[0].text, "Duc duong Da Nang Nguyen", "đ and Đ become d and D");
  await engine.search(uid, "đức", 10, 0);
  assert.equal(sent.at(-1).searches[0].q, "duc");
  await engine.search(uid, "duc", 10, 0);
  assert.equal(sent.at(-1).searches[0].q, "duc", "the unaccented query folds to the same token");
  const precomposed = "Nguy\u1ec5n";
  const decomposed = "Nguye\u0302\u0303n";
  await engine.search(uid, precomposed, 10, 0);
  const first = sent.at(-1).searches[0].q;
  await engine.search(uid, decomposed, 10, 0);
  assert.equal(sent.at(-1).searches[0].q, first, "composed and decomposed forms fold alike");
});

test("search adapter fails closed on transport, unavailable and rejected writes", async () => {
  const failing = async () => { throw new Error("down"); };
  const uid = "junctura-search-tenant-a";
  const engine = createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, failing);
  await assert.rejects(engine.search(uid, "q", 10, 0), /search_unavailable/);
  const routing = status => async (url, options = {}) => {
    const target = new URL(url);
    if (target.pathname === `/collections/${uid}`) return Response.json({}, { status: 200 });
    if (target.pathname === `/collections/${uid}/documents`) return Response.json({}, { status });
    return Response.json({}, { status: 400 });
  };
  for (const status of [400, 503]) {
    const other = createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, routing(status));
    await assert.rejects(other.upsert(uid, { id: "a", kind: "record", resourceId: "r", text: "x" }), /search_unavailable/);
  }
  const missing = async (url) => new URL(url).pathname === "/multi_search"
    ? Response.json({ results: [{ code: 404 }] }) : Response.json({}, { status: 404 });
  assert.deepEqual(await createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, missing)
    .search(uid, "q", 10, 0), { hits: [] }, "an unbuilt generation has no hits");
  const broken = async () => Response.json({ results: [{ code: 400, error: "bad" }] });
  await assert.rejects(createSearchIndex({ searchUrl: "http://search.test", searchKey: "master" }, broken)
    .search(uid, "q", 10, 0), /search_unavailable/);
  assert.throws(() => createSearchIndex({ searchUrl: "http://search.test", searchKey: undefined }, failing),
    /search_unavailable/);
});

test("search cursors bind to the query, tenant, caller, scope and generation, and expire", () => {
  const secret = "s".repeat(32);
  const generation = "11111111-1111-4111-8111-111111111111";
  const scope = { generation, management: ["22222222-2222-4222-8222-222222222222"], shares: [] };
  const cursor = encodeSearchCursor("review", identity, scope, generation, 51, secret);
  assert.deepEqual(decodeSearchCursor(cursor, "review", identity, scope, secret), { offset: 51, generation });
  assert.throws(() => decodeSearchCursor(cursor, "other", identity, scope, secret));
  assert.throws(() => decodeSearchCursor(cursor, "review", { ...identity, subject: "other" }, scope, secret));
  assert.throws(() => decodeSearchCursor(cursor, "review", { ...identity, clientId: "other" }, scope, secret));
  assert.throws(() => decodeSearchCursor(cursor, "review", identity,
    { ...scope, management: [] }, secret), "a changed read scope expires the cursor");
  assert.throws(() => decodeSearchCursor("broken", "review", identity, scope, secret));
  const expired = `${Buffer.from(JSON.stringify({ o: 0, g: generation, f: "x", e: Date.now() - 1 })).toString("base64url")}.aaaa`;
  assert.throws(() => decodeSearchCursor(expired, "review", identity, scope, secret));
});
