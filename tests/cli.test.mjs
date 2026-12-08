// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const dir = mkdtempSync(join(tmpdir(), "junctura-cli-"));
process.env.JUNCTURA_SESSION_FILE = join(dir, "session.json");
const { parseArgs, run } = await import("../cli/junctura.mjs");

function mock({ hints = { accounts: [{ username: "demo", password: "pw" }] }, expiresIn = 300 } = {}) {
  const calls = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", chunk => (body += chunk));
    req.on("end", () => {
      calls.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
      const send = (status, value) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
      if (req.url === "/login-hints.json") return hints ? send(200, hints) : send(404, {});
      if (req.url.endsWith("/openid-connect/token")) {
        const form = new URLSearchParams(body);
        return form.get("password") === "pw" ? send(200, { access_token: `tok-${form.get("username")}`, expires_in: expiresIn }) : send(401, { error: "invalid_grant", error_description: "Invalid user credentials" });
      }
      if (req.url === "/ready") return send(200, { status: "ready" });
      if (!req.headers.authorization?.startsWith("Bearer tok-")) return send(401, { error: "unauthorized" });
      if (req.url === "/v1/identity") return send(200, { tenantId: "t1", roles: ["core-reader"], consoleRole: "viewer" });
      if (req.url.startsWith("/v1/applications")) return send(200, { items: [{ displayName: "App A", state: "active", appId: "a-1" }] });
      if (req.url === "/v1/audit-events/verify") return send(200, { verified: true, entries: 3 });
      return send(404, { error: "not_found" });
    });
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve({ server, calls, base: `http://127.0.0.1:${server.address().port}` })));
}
const capture = async args => { const lines = []; await run(args, line => lines.push(line)); return lines.join("\n"); };

test("parseArgs reads flags and rejects unknown ones", () => {
  assert.deepEqual(parseArgs(["apps", "--limit", "5", "--json"]), { _: ["apps"], flags: { limit: "5", json: true } });
  assert.throws(() => parseArgs(["apps", "--nope"]), /--nope/);
  assert.throws(() => parseArgs(["login", "--user"]), /Thiếu giá trị/);
});

test("login without options uses the demo account and stores a private session", async () => {
  const { server, base } = await mock();
  try {
    assert.match(await capture(["login", "--base", base]), /demo/);
    assert.equal(statSync(process.env.JUNCTURA_SESSION_FILE).mode & 0o777, 0o600);
    assert.equal(JSON.parse(readFileSync(process.env.JUNCTURA_SESSION_FILE, "utf8")).demo, true);
    assert.match(await capture(["apps"]), /App A\s+active\s+a-1/);
    assert.match(await capture(["whoami"]), /t1/);
    assert.match(await capture(["verify"]), /3 sự kiện/);
    assert.match(await capture(["apps", "--json"]), /"displayName": "App A"/);
  } finally { server.close(); }
});

test("login with wrong password fails and an expired non-demo session asks to log in again", async () => {
  const { server, base } = await mock({ expiresIn: 1 });
  try {
    await assert.rejects(run(["login", "--base", base, "--user", "x", "--password", "bad"], () => {}), /Đăng nhập thất bại/);
    await capture(["login", "--base", base, "--user", "alice", "--password", "pw"]);
    await assert.rejects(run(["apps"], () => {}), /hết hạn/);
  } finally { server.close(); }
});

test("expired demo session logs in again by itself", async () => {
  const { server, base, calls } = await mock({ expiresIn: 1 });
  try {
    await capture(["login", "--base", base]);
    await capture(["apps"]);
    assert.equal(calls.filter(c => c.url.endsWith("/openid-connect/token")).length, 2);
  } finally { server.close(); }
});

test("login without a demo account asks for credentials; limit is validated", async () => {
  const { server, base } = await mock({ hints: null });
  try {
    await assert.rejects(run(["login", "--base", base], () => {}), /không có tài khoản demo/);
    await capture(["login", "--base", base, "--user", "alice", "--password", "pw"]);
    await assert.rejects(run(["apps", "--limit", "0"], () => {}), /--limit/);
    await assert.rejects(run(["nope"], () => {}), /Không có lệnh/);
  } finally { server.close(); }
});
