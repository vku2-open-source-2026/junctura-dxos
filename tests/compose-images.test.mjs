// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const compose = readFileSync(new URL("../compose.yaml", import.meta.url), "utf8");
const workflow = readFileSync(new URL("../.github/workflows/images.yml", import.meta.url), "utf8");

test("tagged installs pull the published Core and Console images while the default still builds", () => {
  for (const name of ["core", "console"]) {
    const image = `ghcr.io/vku2-open-source-2026/junctura-${name}`;
    assert.ok(compose.includes(`${image}:\${JUNCTURA_IMAGE_TAG}`), `${name} tagged image`);
    assert.ok(compose.includes(`junctura-${name}:local`), `${name} local fallback`);
  }
  assert.match(compose, /core:\n(?:.*\n)*?    build: \.\n/);
  assert.match(compose, /console:\n(?:.*\n)*?    build:\n      context: \.\n      dockerfile: console\/Dockerfile\n/);
  assert.ok(compose.includes('pull_policy: "${JUNCTURA_IMAGE_TAG:+always}${JUNCTURA_IMAGE_TAG:-build}"'));
  assert.ok(compose.includes('image: "${JUNCTURA_IMAGE_TAG:+ghcr.io/vku2-open-source-2026/junctura-core:${JUNCTURA_IMAGE_TAG}}${JUNCTURA_IMAGE_TAG:-junctura-core:local}"'));
});

test("the release image workflow pushes both images with packages: write and pinned actions", () => {
  assert.match(workflow, /tags: \["v\*"\]/);
  assert.match(workflow, /packages: write/);
  assert.match(workflow, /junctura-core:\$\{GITHUB_REF_NAME\}/);
  assert.match(workflow, /junctura-console:\$\{GITHUB_REF_NAME\}/);
  assert.match(workflow, /docker push "\$image"/);
  for (const line of workflow.split("\n").filter(line => line.trimStart().startsWith("uses:"))) {
    assert.match(line, /@[0-9a-f]{40}(?:\s+#\s+v\S+)?$/, line);
  }
});
