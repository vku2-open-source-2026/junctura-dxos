// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOptions, uuidFor } from "../scripts/tenant-rehearsal-seed.mjs";

const env = { COMPOSE_PROJECT_NAME: "jx-dx-final" };

test("tenant rehearsal seed defaults to demo and only accepts isolated jx- projects", () => {
  assert.deepEqual(parseOptions([], env), { tenant: "demo", project: "jx-dx-final", help: false });
  assert.deepEqual(parseOptions(["--tenant", "demo-moi"], env),
    { tenant: "demo-moi", project: "jx-dx-final", help: false });
  assert.deepEqual(parseOptions(["--help"], {}), { help: true });
  for (const tenant of ["production", "tenant-a", "tenant-b", "Demo", "bad_tenant", "../demo", "a".repeat(64)]) {
    assert.throws(() => parseOptions(["--tenant", tenant], env), /Refusing tenant|Usage:/);
  }
  for (const project of [undefined, "", "junctura", "junctura-prod", "jx-", "JX-demo", "jx-demo_"]) {
    assert.throws(() => parseOptions([], { COMPOSE_PROJECT_NAME: project }), /Refusing:/);
  }
  for (const argv of [["demo"], ["--tenant"], ["--unknown"]]) {
    assert.throws(() => parseOptions(argv, env), /Usage:/);
  }
});

test("rehearsal identifiers are stable UUID v4 values derived from each label", () => {
  const labels = ["subject/demo", "consent/demo/capability/app", "checkpoint/demo/process:1:1/{\"reference\":\"REH-0001\"}"];
  const ids = labels.map(uuidFor);
  assert.equal(new Set(ids).size, labels.length);
  for (const id of ids) {
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
  assert.equal(uuidFor("subject/demo"), uuidFor("subject/demo"));
  assert.notEqual(uuidFor("subject/demo"), uuidFor("subject/demo-moi"));
  assert.notEqual(uuidFor("checkpoint/demo/process:1:1/{}"), uuidFor("checkpoint/demo/process:1:2/{}"));
});
