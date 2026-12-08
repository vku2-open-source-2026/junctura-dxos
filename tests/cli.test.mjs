// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const dir = mkdtempSync(join(tmpdir(), "junctura-cli-"));
process.env.JUNCTURA_SESSION_FILE = join(dir, "session.json");
const { parseArgs, run } = await import("../cli/junctura.mjs");

function mock(t, { hints = { accounts: [{ username: "demo", password: "pw" }] }, expiresIn = 300 } = {}) {
  const base = "https://cli.example.invalid";
  const calls = [];
  t.mock.method(globalThis, "fetch", async (requestUrl, init = {}) => {
    const { origin, pathname, search } = new URL(requestUrl);
    assert.equal(origin, base);
    const url = pathname + search;
    const method = init.method ?? "GET";
    const auth = init.headers?.authorization;
    const body = init.body?.toString() ?? "";
    calls.push({ method, url, auth, body });
    const send = (status, value) => Response.json(value, { status });
    if (url === "/login-hints.json") return hints ? send(200, hints) : send(404, {});
    if (url === "/v1/signup") {
      const { tenant, username, password } = JSON.parse(body);
      if (tenant === "taken-lab") return send(409, { error: "tenant_taken" });
      if (username === "existing") return send(409, { error: "username_taken" });
      if (method !== "POST" || !tenant || password !== "fixture-signup-password") return send(400, { error: "invalid_request" });
      return send(201, { tenant, accounts: [username, `${username}-approver`], console: base });
    }
    if (url.endsWith("/openid-connect/token")) {
      const form = new URLSearchParams(body);
      if (["pw", "fixture-signup-password"].includes(form.get("password"))) {
        return send(200, { access_token: `tok-${form.get("username")}`, expires_in: expiresIn });
      }
      return send(401, { error: "invalid_grant", error_description: "Invalid user credentials" });
    }
    if (url === "/ready") return send(200, { status: "ready" });
    if (!auth?.startsWith("Bearer tok-")) return send(401, { error: "unauthorized" });
    if (url === "/v1/identity") return send(200, { tenantId: "t1", roles: ["core-reader"], consoleRole: "viewer" });
    if (url.startsWith("/v1/applications")) return send(200, { items: [{ displayName: "App A", state: "active", appId: "a-1" }] });
    if (url === "/v1/audit-events/verify") return send(200, { verified: true, entries: 3 });
    return send(404, { error: "not_found" });
  });
  return { calls, base };
}
const capture = async args => { const lines = []; await run(args, line => lines.push(line)); return lines.join("\n"); };

test("parseArgs reads flags and rejects unknown ones", () => {
  assert.deepEqual(parseArgs(["apps", "--limit", "5", "--json"]), { _: ["apps"], flags: { limit: "5", json: true } });
  assert.throws(() => parseArgs(["apps", "--nope"]), /--nope/);
  assert.throws(() => parseArgs(["login", "--user"]), /Thiếu giá trị/);
});

test("login without options uses the demo account and stores a private session", async t => {
  const { base } = mock(t);
  assert.match(await capture(["login", "--base", base]), /demo/);
  assert.equal(statSync(process.env.JUNCTURA_SESSION_FILE).mode & 0o777, 0o600);
  assert.equal(JSON.parse(readFileSync(process.env.JUNCTURA_SESSION_FILE, "utf8")).demo, true);
  assert.match(await capture(["apps"]), /App A\s+active\s+a-1/);
  assert.match(await capture(["whoami"]), /t1/);
  assert.match(await capture(["verify"]), /3 sự kiện/);
  assert.match(await capture(["apps", "--json"]), /"displayName": "App A"/);
});

test("login with wrong password fails and an expired non-demo session asks to log in again", async t => {
  const { base } = mock(t, { expiresIn: 1 });
  await assert.rejects(run(["login", "--base", base, "--user", "x", "--password", "bad"], () => {}), /Đăng nhập thất bại/);
  await capture(["login", "--base", base, "--user", "alice", "--password", "pw"]);
  await assert.rejects(run(["apps"], () => {}), /hết hạn/);
});

test("expired demo session logs in again by itself", async t => {
  const { base, calls } = mock(t, { expiresIn: 1 });
  await capture(["login", "--base", base]);
  await capture(["apps"]);
  assert.equal(calls.filter(c => c.url.endsWith("/openid-connect/token")).length, 2);
});

test("login without a demo account asks for credentials; limit is validated", async t => {
  const { base } = mock(t, { hints: null });
  await assert.rejects(run(["login", "--base", base], () => {}), /không có tài khoản demo/);
  await capture(["login", "--base", base, "--user", "alice", "--password", "pw"]);
  await assert.rejects(run(["apps", "--limit", "0"], () => {}), /--limit/);
  await assert.rejects(run(["nope"], () => {}), /Không có lệnh/);
});

test("signup uses the login base, logs in immediately and never saves the password", async t => {
  const { base, calls } = mock(t);
  const password = "fixture-signup-password";
  const output = await capture(["signup", "--base", `${base}/`, "--tenant", "new-lab", "--user", "new-user", "--password", password, "--json"]);
  assert.ok(!output.includes(password));
  assert.deepEqual(JSON.parse(output), { tenant: "new-lab", accounts: ["new-user", "new-user-approver"], console: base });
  assert.deepEqual(calls.map(call => call.method), ["POST", "POST"]);
  assert.equal(calls[0].url, "/v1/signup");
  assert.equal(calls[0].auth, undefined);
  assert.deepEqual(JSON.parse(calls[0].body), { tenant: "new-lab", username: "new-user", password });
  assert.match(calls[1].url, /openid-connect\/token$/);
  assert.equal(new URLSearchParams(calls[1].body).get("username"), "new-user");
  const session = readFileSync(process.env.JUNCTURA_SESSION_FILE, "utf8");
  assert.equal(JSON.parse(session).base, base);
  assert.ok(!session.includes(password));
  await assert.rejects(capture(["signup", "--base", base, "--user", "new-user", "--password", password]), /--tenant/);
  await assert.rejects(capture(["signup", "--base", base, "--tenant", "new-lab", "--user", "existing", "--password", password]), /username_taken/);
  await assert.rejects(capture(["signup", "--base", base, "--tenant", "taken-lab", "--user", "new-user", "--password", password]), /tenant_taken/);
  assert.equal(calls.length, 4);
});
