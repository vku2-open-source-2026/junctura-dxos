// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

const root = process.cwd();
const image = "junctura-console:contract-test";
const nodeImage =
  "node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f";
const suffix = `${process.pid}-${Date.now()}`;
const network = `junctura-console-test-${suffix}`;
const fixtureName = `junctura-console-fixture-${suffix}`;
const consoleName = `junctura-console-${suffix}`;
const fixturePath = path.join(root, "tests", "console-proxy-fixture.mjs");
const uuid = "c3d4e5f6-7a8b-4c9d-0e1f-2a3b4c5d6e7f";
const executionId = "junctura_checkpoint:1:test";
const apiClientPath = path.join(root, "console", "src", "services", "apiClient.ts");
const nginxConfPath = path.join(root, "console", "nginx", "default.conf");

function loadProxyAllowlist() {
  const source = readFileSync(nginxConfPath, "utf8");
  const exact = new Set();
  const patterns = [];
  for (const line of source.split("\n")) {
    const exactMatch = line.match(/^\s*location\s*=\s*(\S+)\s*\{/);
    if (exactMatch) {
      exact.add(exactMatch[1]);
      continue;
    }
    const regexMatch = line.match(/^\s*location\s*~\*?\s*"([^"]+)"\s*\{/);
    if (regexMatch) patterns.push(new RegExp(regexMatch[1]));
  }
  return { exact, patterns };
}

function sendPathCandidates(rawPath) {
  const withoutQuery = rawPath.split("?")[0];
  const candidates = new Set();
  for (const replacement of [uuid, ""]) {
    let candidate = withoutQuery.replace(/\$\{[^}]*\}/g, replacement);
    if (!candidate.startsWith("/api")) candidate = `/api${candidate}`;
    candidates.add(candidate);
  }
  return [...candidates];
}

function checkProxyAllowlist() {
  const { exact, patterns } = loadProxyAllowlist();
  const source = readFileSync(apiClientPath, "utf8");
  const sendPattern =
    /this\.send\(\s*(`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
  const unmatched = [];
  let total = 0;
  for (const match of source.matchAll(sendPattern)) {
    total += 1;
    const rawPath = match[1].slice(1, -1);
    const allowed = sendPathCandidates(rawPath).some(
      (candidate) =>
        exact.has(candidate) || patterns.some((pattern) => pattern.test(candidate)),
    );
    if (!allowed) unmatched.push(rawPath);
  }
  assert.ok(total > 0, "apiClient this.send paths discovered");
  assert.deepEqual(
    unmatched,
    [],
    `apiClient routes without a packaged Nginx location:\n${unmatched.join("\n")}`,
  );
  return total;
}

function dockerOutput(args) {
  const result = spawnSync("docker", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

function dockerInherit(args) {
  const result = spawnSync("docker", args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`docker ${args.join(" ")} failed`);
}

function cleanup() {
  for (const name of [consoleName, fixtureName]) {
    spawnSync("docker", ["rm", "-f", name], { stdio: "ignore" });
  }
  spawnSync("docker", ["network", "rm", network], { stdio: "ignore" });
}

function dumpDiagnostics() {
  for (const name of [consoleName, fixtureName]) {
    const result = spawnSync("docker", ["logs", name], { encoding: "utf8" });
    if (result.stdout || result.stderr) {
      console.error(`\n--- ${name} logs ---\n${result.stdout}\n${result.stderr}`);
    }
  }
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function request(port, requestPath, options = {}) {
  const { method = "GET", headers = {}, body, timeout = 25_000 } = options;
  return new Promise((resolve, reject) => {
    const requestHandle = http.request(
      {
        host: "127.0.0.1",
        port,
        path: requestPath,
        method,
        headers,
        timeout,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          resolve({
            status: response.statusCode,
            headers: response.headers,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    requestHandle.on("timeout", () => requestHandle.destroy(new Error("request timeout")));
    requestHandle.on("error", reject);
    if (body !== undefined) requestHandle.write(body);
    requestHandle.end();
  });
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitFor(port, requestPath, expectedStatus, label) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await request(port, requestPath);
      if (response.status === expectedStatus) return;
    } catch {
      // The container may still be starting.
    }
    await sleep(250);
  }
  throw new Error(`${label} did not become ready`);
}

function expectStatus(response, status, label) {
  assert.equal(
    response.status,
    status,
    `${label}: expected ${status}, got ${response.status}: ${response.text.slice(0, 200)}`,
  );
}

const nonHtml = (response) => assert.doesNotMatch(response.text, /<div id="root"><\/div>/);

async function main() {
  const routes = checkProxyAllowlist();
  console.log(`apiClient proxy allowlist check: ${routes} routes mapped`);

  dockerInherit(["network", "create", network]);
  dockerInherit(["build", "--no-cache", "--tag", image, "--file", "console/Dockerfile", "."]);

  const fixturePort = await freePort();
  dockerOutput([
    "run",
    "-d",
    "--name",
    fixtureName,
    "--network",
    network,
    "--network-alias",
    "gateway",
    "-p",
    `127.0.0.1:${fixturePort}:8080`,
    "-v",
    `${fixturePath}:/fixture.mjs:ro`,
    nodeImage,
    "node",
    "/fixture.mjs",
  ]);
  await waitFor(fixturePort, "/__log", 200, "proxy fixture");

  const consolePort = await freePort();
  dockerOutput([
    "run",
    "-d",
    "--name",
    consoleName,
    "--network",
    network,
    "--read-only",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges:true",
    "-p",
    `127.0.0.1:${consolePort}:3000`,
    image,
  ]);
  await waitFor(consolePort, "/healthz", 200, "packaged Console");

  assert.equal(dockerOutput(["inspect", "-f", "{{.Config.User}}", consoleName]), "nginx");
  assert.equal(
    dockerOutput(["inspect", "-f", "{{.HostConfig.ReadonlyRootfs}}", consoleName]),
    "true",
  );
  assert.equal(
    dockerOutput(["inspect", "-f", '{{json .HostConfig.CapDrop}}', consoleName]),
    '["ALL"]',
  );
  assert.equal(
    dockerOutput(["inspect", "-f", '{{json .HostConfig.SecurityOpt}}', consoleName]),
    '["no-new-privileges:true"]',
  );
  assert.match(
    dockerOutput(["inspect", "-f", '{{json .HostConfig.Tmpfs}}', consoleName]),
    /"\/tmp"/,
  );

  const imageCheck = spawnSync(
    "docker",
    [
      "run",
      "--rm",
      "--entrypoint",
      "sh",
      image,
      "-c",
      "test -f /usr/share/nginx/html/index.html && test -s /usr/share/licenses/junctura/LICENSE && test ! -e /console && test ! -e /app && ! command -v vite",
    ],
    { encoding: "utf8" },
  );
  assert.equal(imageCheck.status, 0, `runtime image content check: ${imageCheck.stderr}`);

  const health = await request(consolePort, "/healthz");
  expectStatus(health, 200, "healthz");
  assert.equal(health.text, "ok\n");

  const notices = await request(consolePort, "/THIRD-PARTY-NOTICES.txt");
  expectStatus(notices, 200, "upstream runtime notices");
  assert.match(notices.headers["content-type"], /text\/plain/);
  for (const name of ["react", "react-dom", "lucide-react", "clsx", "tailwind-merge"]) {
    assert.ok(notices.text.includes(name), `upstream notice for ${name}`);
  }

  const index = await request(consolePort, "/", { headers: { Accept: "text/html" } });
  expectStatus(index, 200, "index");
  assert.match(index.headers["content-type"], /text\/html/);
  assert.match(index.text, /<div id="root"><\/div>/);
  assert.match(index.headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.equal(index.headers["x-content-type-options"], "nosniff");
  assert.equal(index.headers["x-frame-options"], "DENY");
  assert.equal(index.headers["referrer-policy"], "no-referrer");
  assert.doesNotMatch(index.headers.server ?? "", /\d/);
  assert.match(index.headers["cache-control"], /no-cache/);

  const deepLink = await request(consolePort, "/overview", {
    headers: { Accept: "text/html,application/xhtml+xml" },
  });
  expectStatus(deepLink, 200, "SPA deep link");
  assert.match(deepLink.text, /<div id="root"><\/div>/);

  const nonNavigation = await request(consolePort, "/overview");
  expectStatus(nonNavigation, 404, "non-navigation deep link");
  nonHtml(nonNavigation);

  const assetPath = index.text.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(assetPath, "built JavaScript asset");
  const asset = await request(consolePort, assetPath);
  expectStatus(asset, 200, "static asset");
  assert.match(asset.headers["content-type"], /javascript/);
  assert.match(asset.headers["cache-control"], /max-age=31536000/);
  assert.equal((await request(consolePort, "/assets/missing.js")).status, 404);
  assert.equal((await request(consolePort, `${assetPath}.map`)).status, 404);

  const identity = await request(consolePort, "/api/v1/identity", {
    headers: {
      Authorization: "Bearer synthetic-token",
      "X-Forwarded-For": "203.0.113.9",
    },
  });
  expectStatus(identity, 200, "proxied identity");
  const identityRecord = JSON.parse(identity.text);
  assert.equal(identityRecord.authorization, "Bearer synthetic-token");
  assert.equal(identityRecord.host, "gateway:8080");

  const ready = await request(consolePort, "/api/ready");
  expectStatus(ready, 200, "proxied readiness");
  const healthEndpoint = await request(consolePort, "/api/health");
  expectStatus(healthEndpoint, 200, "proxied health");

  const application = await request(consolePort, `/api/v1/applications/${uuid}`);
  expectStatus(application, 200, "application lookup");
  const createApplication = await request(consolePort, "/api/v1/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer synthetic-token" },
    body: JSON.stringify({
      displayName: "Synthetic",
      oauthClientId: "synthetic-client",
      providerOrigin: "https://synthetic.example.test",
    }),
  });
  expectStatus(createApplication, 200, "application creation");
  const approval = await request(consolePort, "/api/v1/approvals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resourceType: "application" }),
  });
  expectStatus(approval, 200, "approval creation");
  const auditVerify = await request(consolePort, "/api/v1/audit-events/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer synthetic-token" },
    body: "{}",
  });
  expectStatus(auditVerify, 200, "audit chain verification");
  const trustGraph = await request(consolePort, "/api/v1/trust/graph", {
    headers: { Authorization: "Bearer synthetic-token" },
  });
  expectStatus(trustGraph, 200, "trust graph");
  const grantRevoke = await request(consolePort, `/api/v1/trust/grants/${uuid}/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "If-Match": '"synthetic-etag"', Authorization: "Bearer synthetic-token" },
    body: JSON.stringify({ reason: "synthetic" }),
  });
  expectStatus(grantRevoke, 200, "grant revocation");
  const grantLookup = await request(consolePort, `/api/v1/trust/grants/${uuid}`, {
    headers: { Authorization: "Bearer synthetic-token" },
  });
  expectStatus(grantLookup, 200, "grant lookup");
  const grantActivate = await request(
    consolePort,
    `/api/v1/trust/grants/${uuid}/activate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": '"synthetic-etag"',
        Authorization: "Bearer synthetic-token",
      },
      body: JSON.stringify({ approvalId: uuid }),
    },
  );
  expectStatus(grantActivate, 200, "grant activation");
  const approve = await request(consolePort, `/api/v1/applications/${uuid}/approve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "If-Match": '"synthetic-etag"',
      Authorization: "Bearer synthetic-token",
    },
    body: JSON.stringify({ approvalId: uuid }),
  });
  expectStatus(approve, 200, "application approval");
  assert.equal(JSON.parse(approve.text).ifMatch, '"synthetic-etag"');
  const state = await request(consolePort, `/api/v1/applications/${uuid}/state`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "If-Match": '"synthetic-etag"' },
    body: JSON.stringify({ action: "suspend", reason: "Synthetic reason" }),
  });
  expectStatus(state, 200, "application state");

  const definitions = await request(consolePort, "/api/v1/workflows/definitions");
  expectStatus(definitions, 200, "workflow definitions");
  const execution = await request(
    consolePort,
    `/api/v1/workflows/executions/${executionId}`,
  );
  expectStatus(execution, 200, "workflow execution");
  const encodedExecution = await request(
    consolePort,
    `/api/v1/workflows/executions/${encodeURIComponent(executionId)}`,
  );
  expectStatus(encodedExecution, 200, "encoded workflow execution");

  for (const [label, requestPath, method, status] of [
    ["workflow start blocked", "/api/v1/workflows/executions", "POST", 405],
    ["workflow cancel blocked", `/api/v1/workflows/executions/${executionId}`, "DELETE", 405],
    ["workflow execution write blocked", `/api/v1/workflows/executions/${executionId}`, "POST", 405],
    ["workflow complete unproxied", `/api/v1/workflows/executions/${executionId}/complete`, "POST", 404],
    ["workflow complete read unproxied", `/api/v1/workflows/executions/${executionId}/complete`, "GET", 404],
  ]) {
    const response = await request(consolePort, requestPath, { method });
    expectStatus(response, status, label);
    nonHtml(response);
  }

  for (const [label, requestPath, status] of [
    ["unproxied v2 data", "/api/v2/data/widgets", 404],
    ["unproxied v1 data", "/api/v1/data/widgets", 404],
    ["unproxied approval lookup", `/api/v1/approvals/${uuid}`, 404],
    ["unproxied OIDC", "/api/identity/realms/junctura/protocol/openid-connect/token", 404],
    ["trailing slash bypass", "/api/v1/identity/", 404],
    ["invalid application id", "/api/v1/applications/not-a-uuid", 404],
    ["application suffix bypass", `/api/v1/applications/${uuid}/approve/`, 404],
    ["invalid grant id", "/api/v1/trust/grants/not-a-uuid/revoke", 404],
    ["trust graph suffix bypass", "/api/v1/trust/graph/", 404],
    ["api root", "/api", 404],
    ["api directory", "/api/", 404],
    ["encoded slash", "/api/v1%2Fidentity", 400],
    ["double-encoded slash", "/api/v1%252Fidentity", 400],
    ["encoded traversal", "/api/v1/%2e%2e/v1/identity", 400],
    ["literal traversal", "/api/v1/../v1/identity", 400],
    ["double slash", "/api//v1/identity", 400],
    ["leading double slash", "//api/v1/identity", 400],
  ]) {
    const response = await request(consolePort, requestPath);
    expectStatus(response, status, label);
    nonHtml(response);
  }

  expectStatus(
    await request(consolePort, "/api/health", { method: "POST" }),
    405,
    "health method",
  );
  expectStatus(
    await request(consolePort, "/api/health", { method: "HEAD" }),
    405,
    "health HEAD method",
  );
  expectStatus(
    await request(consolePort, `/api/v1/applications/${uuid}/approve`),
    405,
    "approve method",
  );
  expectStatus(
    await request(consolePort, "/api/v1/trust/graph", { method: "POST" }),
    405,
    "trust graph method",
  );
  expectStatus(
    await request(consolePort, `/api/v1/trust/grants/${uuid}/revoke`),
    405,
    "grant revoke method",
  );
  expectStatus(
    await request(consolePort, `/api/v1/trust/grants/${uuid}/activate`),
    405,
    "grant activate method",
  );
  expectStatus(
    await request(consolePort, `/api/v1/trust/grants/${uuid}`, { method: "POST" }),
    405,
    "grant lookup POST method",
  );
  expectStatus(
    await request(consolePort, `/api/v1/trust/grants/${uuid}`, { method: "DELETE" }),
    405,
    "grant lookup DELETE method",
  );

  const upstreamError = await request(consolePort, "/api/v1/identity?status=503", {
    headers: { Authorization: "Bearer synthetic-token" },
  });
  expectStatus(upstreamError, 503, "upstream error");
  assert.match(upstreamError.headers["content-type"], /application\/json/);
  nonHtml(upstreamError);

  const timeoutStarted = Date.now();
  const timeout = await request(consolePort, "/api/health?slow=1");
  const timeoutElapsed = Date.now() - timeoutStarted;
  expectStatus(timeout, 504, "upstream timeout");
  assert.ok(timeoutElapsed >= 14_000, `timeout returned too early: ${timeoutElapsed}ms`);
  nonHtml(timeout);

  const blockedCredential = await request(consolePort, "/api/v2/data/widgets", {
    headers: { Authorization: "Bearer blocked-secret" },
  });
  expectStatus(blockedCredential, 404, "blocked credential path");

  const accountQuery = "q=sample-private-name&kind=staff";
  const accountPath = `/api/v1/directory/accounts?${accountQuery}`;
  expectStatus(await request(consolePort, accountPath), 200, "account directory GET");
  for (const method of ["HEAD", "POST", "PUT", "DELETE", "OPTIONS"]) {
    expectStatus(await request(consolePort, accountPath, { method }), 405, `account directory ${method}`);
  }
  const accountLogs = dockerOutput(["logs", consoleName]);
  assert.match(accountLogs, /GET \/v1\/directory\/accounts HTTP/);
  assert.ok(!accountLogs.includes("sample-private-name"), "account searches are absent from Console access logs");

  const fixtureLog = JSON.parse((await request(fixturePort, "/__log")).text);
  assert.deepEqual(fixtureLog.filter(entry => entry.url.startsWith("/v1/directory/accounts"))
    .map(({ method, url }) => ({ method, url })), [{ method: "GET", url: `/v1/directory/accounts?${accountQuery}` }]);
  assert.ok(fixtureLog.length > 0, "fixture received proxy requests");
  assert.ok(
    fixtureLog.some(
      (entry) => entry.url === "/v1/identity" && entry.authorization === "Bearer synthetic-token",
    ),
    "bearer token reached the approved upstream",
  );
  assert.ok(
    !fixtureLog.some((entry) => entry.authorization === "Bearer blocked-secret"),
    "blocked path did not forward its credential",
  );
  assert.ok(
    !fixtureLog.some(
      (entry) =>
        entry.url.startsWith("/v1/data") ||
        entry.url.startsWith("/v2/") ||
        entry.url.startsWith("/identity/") ||
        entry.url.startsWith(`/v1/approvals/`),
    ),
    "unapproved paths never reached the upstream",
  );
  assert.ok(
    fixtureLog.every((entry) => entry.host === "gateway:8080"),
    "proxy rewrote the upstream Host header",
  );
  assert.ok(
    fixtureLog.every((entry) => !entry.xForwardedFor?.includes("203.0.113.9")),
    "proxy did not trust caller-supplied X-Forwarded-For",
  );
  assert.ok(
    fixtureLog.some((entry) => entry.ifMatch === '"synthetic-etag"'),
    "If-Match reached the upstream",
  );

  dockerOutput(["rm", "-f", fixtureName]);
  const unavailable = await request(consolePort, "/api/health", { timeout: 10_000 });
  assert.ok(unavailable.status >= 500, `unavailable upstream status: ${unavailable.status}`);
  assert.notEqual(unavailable.status, 200);
  nonHtml(unavailable);

  console.log("Packaged Console contract checks passed");
}

try {
  await main();
} catch (error) {
  dumpDiagnostics();
  throw error;
} finally {
  cleanup();
}
