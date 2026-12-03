// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { handleCompositions } from "../src/modules/capability/composition/registry.mjs";
import { createCompositionRuntime } from "../src/modules/capability/composition/runtime.mjs";

const id = "11111111-1111-4111-8111-111111111111";
const config = { dataUrl: "http://127.0.0.1:1", dataSecret: "x" };
const identity = { clientId: "app" };

function call(method, path, { body, headers = {}, cfg = config, who = identity } = {}) {
  const request = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(body)]), { method, headers });
  const response = { setHeader() {}, writeHead() {}, end() {} };
  return handleCompositions(request, response, who, cfg, new URL(path, "http://gateway.test"));
}

async function status(promise) {
  try { await promise; } catch (error) { return `${error.status} ${error.code ?? error.message}`.trim(); }
  return "ok";
}

for (const [name, args, expected] of [
  ["rejects when the data service is not configured", ["GET", "/v1/compositions", { cfg: {} }], "503"],
  ["requires a verified client", ["GET", "/v1/compositions", { who: {} }], "403"],
  ["returns 404 for unknown paths", ["GET", "/v1/compositions/x/y"], "404"],
  ["rejects query strings", ["POST", "/v1/compositions?a=1"], "400"],
  ["rejects a malformed composition id", ["GET", "/v1/compositions/not-a-uuid/versions/1.0.0"], "400"],
  ["rejects a malformed version", ["GET", `/v1/compositions/${id}/versions/1.0`], "400"],
  ["allows only POST on the collection", ["GET", "/v1/compositions"], "405"],
  ["requires a JSON content type on register", ["POST", "/v1/compositions", { body: "{}" }], "415"],
  ["allows only GET and PUT on a version", ["DELETE", `/v1/compositions/${id}/versions/1.0.0`], "405"],
  ["allows only POST for actions", ["GET", `/v1/compositions/${id}/versions/1.0.0/publish`], "405"],
]) {
  test(`composition registry ${name}`, async () => {
    const result = await status(call(...args));
    assert.ok(result.startsWith(expected), `${name}: got ${result}`);
  });
}

test("composition runtime refuses incomplete configuration", () => {
  assert.throws(() => createCompositionRuntime({}, {}), /authority configuration is incomplete/);
  const authority = { dataUrl: "http://d", dataSecret: "s", identityUrl: "http://i", issuer: "iss", clientSecret: "c" };
  assert.throws(() => createCompositionRuntime(authority, {}), /workflow configuration is incomplete/);
  assert.throws(() => createCompositionRuntime({ ...authority, workflowUrl: "http://w/service", workflowPassword: "p" }, { origins: [] }),
    /approved provider origins/);
});
