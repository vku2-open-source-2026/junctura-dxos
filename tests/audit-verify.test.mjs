// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import examples from "../docs/contracts/examples/api-examples.json" with { type: "json" };
import { AUDIT_VERIFY_PATH, handleAudit } from "../src/modules/audit/audit.mjs";

test("a broken audit chain includes the hash and break location from the database", async t => {
  const value = examples.auditVerificationBroken.value;
  t.mock.method(globalThis, "fetch", async () => Response.json({ status: 200, value }));
  const request = Object.assign(Readable.from([Buffer.from("{}")]), {
    method: "POST", headers: { "content-type": "application/json" },
  });
  const response = {
    writeHead(status) { this.status = status; },
    end(body) { this.body = JSON.parse(body); },
  };
  const identity = { tenantId: "tenant-a", subject: "auditor", issuer: "https://issuer.test",
    clientId: "management", roles: ["core-reader"] };
  const config = { dataUrl: "http://data.test", dataSecret: "s".repeat(32) };
  await handleAudit(request, response, identity, config, new URL(AUDIT_VERIFY_PATH, "http://core"));
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, value);
  assert.match(response.body.headHash, /^sha256:[a-f0-9]{64}$/);
});
