// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import test from "node:test";
import { createApi } from "../src/api.mjs";

const publicUrl = "https://signup.example.invalid";
const issuer = `${publicUrl}/identity/realms/junctura`;
const config = {
  issuer, identityUrl: "http://identity/identity/realms/junctura",
  appSyncClientId: "junctura-app-sync", appSyncSecret: "mock-app-sync",
  dataUrl: "http://data", dataSecret: "mock-data-key",
};
const password = "synthetic-signup-password";
const reservedTenants = ["demo", "production", "tenant-a", "tenant-b", "admin", "root", "default", "public", "system", "keycloak", "test"];
const tenantPattern = "^[a-z][a-z0-9-]{1,30}[a-z0-9]$";
const invalidTenants = ["ab", "-abc", "abc-", "ab--cd", "Team1", "a_b", "abc\n", "a".repeat(33), ...reservedTenants];
const sql = readFileSync(new URL("../infra/postgres/090-signup.sql", import.meta.url), "utf8");

function setup(t, options = {}) {
  const { enabled = "true", maxPerIp = "", max = "200", salt = "" } = options;
  const snapshot = { ...process.env };
  const env = { SIGNUP_ENABLED: enabled, SIGNUP_MAX_TENANTS_PER_IP: maxPerIp, SIGNUP_MAX_ACCOUNTS: max, SIGNUP_IP_SALT: salt };
  Object.assign(process.env, env);
  if (enabled === "unset") delete process.env.SIGNUP_ENABLED;
  t.after(() => {
    for (const name of Object.keys(env)) {
      if (snapshot[name] === undefined) delete process.env[name];
      else process.env[name] = snapshot[name];
    }
  });
  const groups = new Map();
  const users = new Map();
  const rpc = [];
  const client = { id: randomUUID(), clientId: "junctura-console" };
  const defaultGroup = randomUUID();
  const order = [];
  let failed = false;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, init) => {
    const { pathname, searchParams, origin } = new URL(url);
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    const path = pathname.split("/admin/realms/junctura/")[1];
    const status = code => new Response(null, { status: code });
    if (pathname.endsWith("/openid-connect/token")) {
      assert.equal(init.body.get("client_id"), config.appSyncClientId);
      return Response.json({ access_token: "mock-admin-token", expires_in: 300 });
    }
    if (origin === config.dataUrl) {
      assert.equal(pathname, "/rpc/signup_provision");
      const claims = JSON.parse(Buffer.from(init.headers.Authorization.split(".")[1], "base64url"));
      assert.equal(claims.role, "junctura_directory_api");
      assert.equal(claims.signup_provision, true);
      assert.equal(claims.tenant_id, body.tenant);
      assert.equal(claims.iss, issuer);
      assert.equal(claims.sub, "signup");
      assert.equal(claims.client_id, "junctura-console");
      assert.ok(!init.body.includes(password));
      rpc.push(body);
      if (options.failDb) return status(500);
      assert.deepEqual(body.subjects.map(id => users.get(id).username), body.usernames);
      assert.ok(body.subjects.every(id => users.get(id).enabled));
      return Response.json({ status: 201 });
    }
    assert.equal(init.headers.Authorization, "Bearer mock-admin-token");
    assert.ok(path, pathname);
    if (path === "clients") return Response.json([client]);
    if (path.includes("/roles/") || path.startsWith("roles/")) {
      return Response.json({ id: randomUUID(), name: path.split("/").at(-1) });
    }
    if (path === "groups" && init.method === "GET") {
      const all = [...groups.values()];
      assert.equal(searchParams.get("briefRepresentation"), "false");
      if (searchParams.has("search")) return Response.json(all.filter(group => group.name === searchParams.get("search")));
      const [attribute, value] = searchParams.get("q").split(":");
      assert.ok(["junctura_signup", "junctura_signup_ip"].includes(attribute));
      assert.equal(searchParams.get("populateHierarchy"), "false");
      const first = Number(searchParams.get("first"));
      return Response.json(all.filter(group => group.attributes?.[attribute]?.includes(value)).slice(first, first + 1));
    }
    if (path === "users" && init.method === "GET") {
      assert.equal(searchParams.get("exact"), "true");
      return Response.json([...users.values()].filter(user => user.username === searchParams.get("username")));
    }
    if ((path === "groups" || path === "users") && init.method === "POST") {
      const id = randomUUID();
      assert.ok(!init.body.includes(password));
      if (path === "groups") {
        if (options.conflictOnGroup) {
          groups.set(id, { id, name: body.name, path: `/${body.name}` });
          return status(409);
        }
        groups.set(id, { ...body, id, path: `/${body.name}` });
      }
      else {
        if (options.conflictOnApprover && body.username.endsWith("-approver")) return status(409);
        users.set(id, { ...body, id, memberships: [defaultGroup] });
        if (options.loseApproverResponse && body.username.endsWith("-approver")) throw Error(password);
      }
      return new Response(null, { status: 201, headers: { Location: `${origin}/${pathname}/${id}` } });
    }
    const [resource, id, step, ...rest] = path.split("/");
    if (init.method === "DELETE" && !step) {
      order.push(resource);
      (resource === "users" ? users : groups).delete(id);
      return status(204);
    }
    const user = users.get(id);
    assert.ok(user, path);
    if (step === "groups") {
      if (init.method === "GET") return Response.json(user.memberships.map(id => ({ id })));
      if (init.method === "PUT") user.memberships.push(rest[0]);
      if (init.method === "DELETE") user.memberships = user.memberships.filter(id => id !== rest[0]);
    } else if (step === "role-mappings") {
      if (options.failSecondMapping && !failed && user.username.endsWith("-approver")) {
        failed = true;
        return status(500);
      }
      if (rest[0] === "realm") user.realmRoles = body.map(role => role.name);
      else {
        assert.deepEqual(rest, ["clients", client.id]);
        user.clientRoles = body.map(role => role.name);
      }
    } else if (step === "reset-password") user.credential = body;
    else if (!step && init.method === "PUT") user.enabled = body.enabled;
    else assert.fail(`Unexpected call: ${init.method} ${path}`);
    return status(204);
  });

  let handle = createApi(config);
  async function request(body = { tenant: "alice-lab", username: "alice", password }, ip = "192.0.2.1", remoteAddress = "192.0.2.100") {
    const req = Object.assign(Readable.from([Buffer.from(typeof body === "string" ? body : JSON.stringify(body))]), {
      method: "POST", url: "/v1/signup", headers: { "content-type": "application/json", "x-forwarded-for": ip },
      socket: { remoteAddress },
    });
    const result = { headers: {} };
    await handle(req, {
      setHeader(name, value) { result.headers[name] = value; },
      writeHead(status) { result.status = status; },
      end(body) { result.body = JSON.parse(body); },
    });
    assert.ok(!JSON.stringify(result).includes(password));
    return result;
  }
  return { request, fetchMock, groups, users, rpc, order, restart() { handle = createApi(config); } };
}

test("disabled by default, with no identity or database calls", async t => {
  const { request, fetchMock } = setup(t, { enabled: "unset" });
  const result = await request("{malformed");
  assert.equal(result.status, 403);
  assert.equal(result.body.error, "signup_disabled");
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("provisions two isolated users with the required roles and tenant-scoped principals", async t => {
  const { request, groups, users, rpc } = setup(t);
  const existingId = randomUUID();
  groups.set(existingId, { id: existingId, name: "production", path: "/production" });
  const result = await request();
  assert.equal(result.status, 201);
  const tenant = "alice-lab";
  assert.deepEqual(result.body, { tenant, accounts: ["alice", "alice-approver"], console: publicUrl });
  const group = [...groups.values()].find(group => group.name === tenant);
  assert.equal(group.path, `/${tenant}`);
  assert.deepEqual(group.attributes.junctura_signup, ["true"]);
  assert.equal(users.size, 2);
  for (const user of users.values()) {
    assert.equal(user.enabled, true);
    assert.deepEqual(user.attributes.tenant_id, [tenant]);
    assert.deepEqual(user.memberships, [group.id]);
    assert.deepEqual(user.realmRoles, ["core-reader", "core-writer"]);
    assert.deepEqual(user.clientRoles, ["console-admin"]);
    assert.deepEqual(user.credential, { type: "password", value: password, temporary: false });
    assert.deepEqual(user.requiredActions, []);
  }
  assert.deepEqual(rpc, [{ tenant, usernames: result.body.accounts,
    subjects: [...users.keys()], request_id: result.headers["X-Request-Id"] }]);
  const duplicate = await request({ tenant: "another-tenant", username: "alice", password });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error, "username_taken");

  const other = await request({ tenant: "t" + "a".repeat(30) + "9", username: "bobby", password });
  assert.equal(other.status, 201);
  assert.equal(other.body.tenant, "t" + "a".repeat(30) + "9");
  const otherGroup = [...groups.values()].find(group => group.name === other.body.tenant);
  for (const user of users.values()) {
    assert.deepEqual(user.memberships, [result.body.accounts.includes(user.username) ? group.id : otherGroup.id]);
  }
});

test("validates exactly three keys and rejects invalid or reserved names", async t => {
  const { request, fetchMock } = setup(t);
  const tenant = "alice-lab";
  const invalidNames = ["ab", "0alice", "Admin", "demo", "production", "giamkhao", "quantri12", "alice-approver", "a".repeat(33)];
  const valid = { tenant, username: "alice", password };
  for (const body of [
    ...invalidNames.map(username => ({ ...valid, username })),
    ...[null, 123, ...invalidTenants].map(tenant => ({ ...valid, tenant })),
    { ...valid, username: "longusername", password: "longusername" },
    { ...valid, password: "x".repeat(129) },
    { username: "alice", password },
    { ...valid, extra: true },
    null,
    `{"tenant":"alice-lab","tenant":"other","username":"alice","password":"${password}"}`,
  ]) {
    const result = await request(body);
    assert.deepEqual([result.status, result.body.error], [400, "invalid_request"]);
  }
  assert.equal((await request("x".repeat(2049))).status, 413);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal((await request(valid)).status, 201);
});

for (const conflictOnGroup of [false, true]) {
  test(`preserves existing tenant groups (${conflictOnGroup ? "create conflict" : "lookup conflict"})`, async t => {
    const { request, groups, users, rpc } = setup(t, { conflictOnGroup });
    const existing = { id: randomUUID(), name: "alice-lab", path: "/alice-lab" };
    if (!conflictOnGroup) groups.set(existing.id, existing);
    const result = await request();
    assert.deepEqual([result.status, result.body.error], [409, "tenant_taken"]);
    assert.equal(groups.size, 1);
    assert.equal([...groups.values()][0].attributes, undefined);
    if (!conflictOnGroup) assert.equal(groups.get(existing.id), existing);
    assert.equal(users.size, 0);
    assert.equal(rpc.length, 0);
  });
}

test("counts five tenant groups per IP across pages and restarts, with only HMACs stored", async t => {
  const salt = "fixture-signup-ip-salt";
  const { request, groups, restart } = setup(t, { salt });
  const ip = "192.0.2.1";
  const otherIp = "192.0.2.2";
  const signup = (n, forwarded, remote) => request({ tenant: `team-${n}`, username: `user${n}`, password }, forwarded, remote);
  for (let n = 1; n <= 5; n++) assert.equal((await signup(n, ip)).status, 201);
  restart();
  const limited = await signup(6, ip);
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error, "rate_limited");
  assert.equal(limited.body.requestId, limited.headers["X-Request-Id"]);
  assert.equal(limited.headers["Retry-After"], undefined);
  assert.equal((await signup(6, "invalid-forwarded", ip)).status, 429);
  assert.equal((await signup(6, "invalid-forwarded", otherIp)).status, 201);
  const hash = address => createHmac("sha256", salt).update(address).digest("hex");
  assert.deepEqual([...groups.values()].map(group => group.attributes.junctura_signup_ip),
    Array.from({ length: 6 }, (_, index) => [hash(index < 5 ? ip : otherIp)]));
  for (const group of groups.values()) {
    const attributes = JSON.stringify(group.attributes);
    for (const address of [ip, otherIp, "192.0.2.100"]) assert.ok(!attributes.includes(address));
  }
});

test("simultaneous signups cannot exceed the per-IP tenant cap", async t => {
  const { request, groups, rpc } = setup(t, { maxPerIp: "1" });
  const results = await Promise.all(["alice", "bobby"].map(username => request({ tenant: `${username}-lab`, username, password })));
  assert.deepEqual(results.map(result => result.status).sort(), [201, 429]);
  assert.equal(results.find(result => result.status === 429).body.error, "rate_limited");
  assert.equal(groups.size, 1);
  assert.equal(rpc.length, 1);
  const key = createHmac("sha256", config.dataSecret).update("junctura:signup-ip").digest();
  assert.deepEqual([...groups.values()][0].attributes.junctura_signup_ip,
    [createHmac("sha256", key).update("192.0.2.1").digest("hex")]);
});

test("counts marked groups across pages and keeps the cap for simultaneous signups", async t => {
  const { request, groups, users, rpc } = setup(t, { max: "2" });
  const id = randomUUID();
  groups.set(id, { id, name: "u-000000000000", path: "/u-000000000000", attributes: { junctura_signup: ["true"] } });
  const results = await Promise.all(["alice", "bobby"].map(username => request({ tenant: `${username}-lab`, username, password })));
  assert.deepEqual(results.map(result => result.status).sort(), [201, 403]);
  assert.equal(results.find(result => result.status === 403).body.error, "signup_full");
  assert.equal(groups.size, 2);
  assert.equal(users.size, 2);
  assert.equal(rpc.length, 1);
});

for (const fault of ["failSecondMapping", "loseApproverResponse", "failDb", "conflictOnApprover"]) {
  test(`cleans up only newly created identities after ${fault}`, async t => {
    const { request, groups, users, order } = setup(t, { [fault]: true });
    const operator = randomUUID();
    users.set(operator, { id: operator, username: "operator" });
    const result = await request();
    const conflict = fault === "conflictOnApprover";
    assert.equal(result.status, conflict ? 409 : 503);
    assert.equal(result.body.error, conflict ? "username_taken" : "signup_unavailable");
    assert.equal(groups.size, 0);
    assert.deepEqual([...users.keys()], [operator]);
    assert.deepEqual(order, conflict ? ["users", "groups"] : ["users", "users", "groups"]);
  });
}

test("the signup SQL checks tenant names and claims before writing and grants the directory API alone", () => {
  assert.match(sql, /SECURITY DEFINER SET search_path=pg_catalog/);
  const [, guard, pattern, reserved] = sql.match(/IF (tenant IS NULL OR tenant !~ '([^']+)' OR tenant LIKE '%--%' OR\s+tenant IN \(([^)]+)\)[\s\S]+?) THEN\s+RETURN jsonb_build_object\('status',403,'error','forbidden'\);/);
  assert.equal(pattern, tenantPattern);
  assert.deepEqual(reserved.match(/[a-z-]+/g), reservedTenants);
  assert.match(guard, /claims->>'tenant_id' IS DISTINCT FROM tenant/);
  assert.match(guard, /claims->'signup_provision' IS DISTINCT FROM 'true'::jsonb/);
  assert.match(sql, /REVOKE ALL ON FUNCTION core\.signup_provision\(text,text\[\],uuid\[\],text\) FROM PUBLIC;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION core\.signup_provision\(text,text\[\],uuid\[\],text\) TO junctura_directory_api;/);
  assert.match(sql, /app_private\.audit_request\('audit\.signup_created'/);
});
