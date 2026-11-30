// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const compose = readFileSync(new URL("../compose.yaml", import.meta.url), "utf8");
// The pinned container runtime mounts tests and compose.yaml but not .github.
const workflowUrl = new URL("../.github/workflows/images.yml", import.meta.url);
const workflow = existsSync(workflowUrl) ? readFileSync(workflowUrl, "utf8") : null;

test("tagged installs pull the published Core and Console images while the default still builds", () => {
  for (const name of ["core", "console"]) {
    assert.ok(compose.includes(`image: "\${JUNCTURA_IMAGE_PREFIX:-junctura}-${name}:\${JUNCTURA_IMAGE_TAG:-local}"`), `${name} image`);
  }
  assert.match(compose, /core:\n(?:.*\n)*?    build: \.\n/);
  assert.match(compose, /console:\n(?:.*\n)*?    build:\n      context: \.\n      dockerfile: console\/Dockerfile\n/);
  assert.ok(compose.includes('pull_policy: "${JUNCTURA_PULL_POLICY:-build}"'));
  assert.ok(!/\$\{JUNCTURA_IMAGE_TAG\}/.test(compose), "an unset tag must not warn");
});

test("the release image workflow pushes both images with packages: write and pinned actions", { skip: workflow === null && "workflow file not mounted" }, () => {
  assert.match(workflow, /tags: \["v\*"\]/);
  assert.match(workflow, /packages: write/);
  assert.match(workflow, /junctura-core:\$\{GITHUB_REF_NAME\}/);
  assert.match(workflow, /junctura-console:\$\{GITHUB_REF_NAME\}/);
  assert.match(workflow, /docker push "\$image"/);
  for (const line of workflow.split("\n").filter(line => line.trimStart().startsWith("uses:"))) {
    assert.match(line, /@[0-9a-f]{40}(?:\s+#\s+v\S+)?$/, line);
  }
});
