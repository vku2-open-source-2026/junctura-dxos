// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from "node:crypto";
import { HttpError, uuidPattern } from "../../platform/http/http.mjs";

const clientId = "junctura-console";

export function createSignupProvider(config, fetcher = fetch) {
  const adminUrl = config.identityUrl?.replace(/\/realms\/([^/]+)$/, "/admin/realms/$1");
  if (!adminUrl || adminUrl === config.identityUrl || !config.appSyncClientId || !config.appSyncSecret) return;

  let cachedToken;
  async function token() {
    if (cachedToken?.expires > Date.now()) return cachedToken.value;
    const response = await fetcher(`${config.identityUrl}/protocol/openid-connect/token`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: config.appSyncClientId,
        client_secret: config.appSyncSecret }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw Error();
    }
    const issued = await response.json();
    if (typeof issued.access_token !== "string" || !issued.access_token) throw Error();
    cachedToken = { value: issued.access_token, expires: Date.now() + (issued.expires_in - 10) * 1000 };
    return cachedToken.value;
  }

  async function call(path, { method = "GET", body, expected = 200, alternate } = {}) {
    const response = await fetcher(`${adminUrl}/${path}`, {
      method, redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${await token()}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === expected && method === "GET") return response.json();
    await response.body?.cancel();
    if (response.status !== expected && response.status !== alternate) throw Error();
    return response;
  }

  const findUser = async username => (await call(`users?username=${username}&exact=true&briefRepresentation=false`))
    .find(user => user.username === username);
  const findGroup = async name => (await call(`groups?search=${name}&exact=true&briefRepresentation=false&populateHierarchy=false`))
    .find(group => group.path === `/${name}`);

  async function signupCount(attribute, value, max) {
    const query = encodeURIComponent(`${attribute}:${value}`);
    let count = 0;
    for (let first = 0; count < max;) {
      const groups = await call(`groups?q=${query}&briefRepresentation=false&populateHierarchy=false&first=${first}&max=100`);
      if (!Array.isArray(groups)) throw Error();
      if (groups.length === 0) break;
      count += groups.filter(group => /^\/[^/]+$/.test(group.path) &&
        group.attributes?.[attribute]?.includes(value)).length;
      first += groups.length;
    }
    return count;
  }

  async function roles() {
    const client = (await call(`clients?clientId=${clientId}`)).find(item => item.clientId === clientId);
    if (!uuidPattern.test(client?.id)) throw Error();
    const [reader, writer, consoleRole] = await Promise.all([
      call("roles/core-reader"), call("roles/core-writer"), call(`clients/${client.id}/roles/console-admin`),
    ]);
    if ([reader, writer, consoleRole].some(role => !role?.id)) throw Error();
    return { realm: [reader, writer], client: client.id, console: [consoleRole] };
  }

  // Only undo names owned by this request, including a create whose response was lost.
  async function create(path, body, lookup, owns, undo, conflictCode) {
    let id;
    let conflict = false;
    undo.push(async () => {
      if (conflict) return;
      const item = id ? { id } : await lookup();
      if (item && (id || owns(item))) {
        if (!uuidPattern.test(item.id)) throw Error();
        await call(`${path}/${item.id}`, { method: "DELETE", expected: 204, alternate: 404 });
      }
    });
    const response = await call(path, { method: "POST", body, expected: 201, alternate: 409 });
    if (response.status === 409) {
      conflict = true;
      throw new HttpError(409, conflictCode);
    }
    const locationId = response.headers.get("Location")?.split("/").at(-1);
    if (uuidPattern.test(locationId)) return (id = locationId);
    const item = await lookup();
    if (!item || !owns(item) || !uuidPattern.test(item.id)) throw Error();
    return (id = item.id);
  }

  let allocations = Promise.resolve();
  async function allocate({ tenant, accounts, max, maxPerIp, ipHash }, undo) {
    const previous = allocations;
    let release;
    allocations = new Promise(resolve => { release = resolve; });
    await previous;
    try {
      if (await findGroup(tenant)) throw new HttpError(409, "tenant_taken");
      if (await signupCount("junctura_signup_ip", ipHash, maxPerIp) >= maxPerIp) throw new HttpError(429, "rate_limited");
      if (await signupCount("junctura_signup", "true", max) >= max) throw new HttpError(403, "signup_full");
      if ((await Promise.all(accounts.map(findUser))).some(Boolean)) throw new HttpError(409, "username_taken");
      const marker = randomUUID();
      const attributes = { junctura_signup: ["true"], junctura_signup_request: [marker], junctura_signup_ip: [ipHash] };
      return await create("groups", { name: tenant, attributes }, () => findGroup(tenant),
        group => group.attributes?.junctura_signup_request?.includes(marker), undo, "tenant_taken");
    } finally {
      release();
    }
  }

  return async (signup, store) => {
    const { tenant, accounts, password } = signup;
    const undo = [];
    try {
      const groupId = await allocate(signup, undo);
      const access = await roles();
      const subjects = [];
      for (const username of accounts) {
        const subject = await create("users", {
          username, enabled: false, firstName: "Tenant", lastName: username === accounts[0] ? "Administrator" : "Approver",
          // A synthetic address satisfies the Keycloak profile without email delivery.
          email: `${username}@junctura.invalid`, emailVerified: true, requiredActions: [],
          attributes: { tenant_id: [tenant] },
        }, () => findUser(username), user => user.attributes?.tenant_id?.includes(tenant), undo, "username_taken");
        subjects.push(subject);
        const userPath = `users/${subject}`;
        // Keycloak can attach default groups to new users. Drop them before enabling login.
        for (const membership of await call(`${userPath}/groups?max=-1`)) {
          if (!uuidPattern.test(membership.id)) throw Error();
          if (membership.id !== groupId) {
            await call(`${userPath}/groups/${membership.id}`, { method: "DELETE", expected: 204 });
          }
        }
        await call(`${userPath}/groups/${groupId}`, { method: "PUT", expected: 204 });
        // The reset action audit event omits the password representation.
        await call(`${userPath}/reset-password`, {
          method: "PUT", body: { type: "password", value: password, temporary: false }, expected: 204,
        });
        await call(`users/${subject}/role-mappings/realm`, { method: "POST", body: access.realm, expected: 204 });
        await call(`users/${subject}/role-mappings/clients/${access.client}`,
          { method: "POST", body: access.console, expected: 204 });
      }
      for (const subject of subjects) {
        await call(`users/${subject}`, { method: "PUT", body: { enabled: true, requiredActions: [] }, expected: 204 });
      }
      await store(subjects);
    } catch (error) {
      let cleanupFailed = false;
      for (const remove of undo.reverse()) {
        try { await remove(); }
        catch {
          try { await remove(); }
          catch { cleanupFailed = true; }
        }
      }
      if (cleanupFailed) {
        console.error("Signup identity cleanup failed");
        throw Error();
      }
      throw error;
    }
  };
}
