// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

// The Core unit-test container mounts only runtime folders; the installer is checked from a checkout.
const skip = !existsSync("install.sh") && "installer is not part of this tree";
const script = skip ? "" : readFileSync("install.sh", "utf8");

test("installer is valid, executable bash with strict mode", { skip }, () => {
  execFileSync("bash", ["-n", "install.sh"]);
  assert.ok(statSync("install.sh").mode & 0o111, "install.sh must be executable");
  assert.match(script, /^#!\/usr\/bin\/env bash\n/);
  assert.match(script, /^set -euo pipefail$/m);
  assert.ok(script.split("\n", 3)[2].endsWith("Apache-2.0"), "installer carries its license header");
});

test("installer verifies downloaded Node.js and never overwrites configuration", { skip }, () => {
  assert.match(script, /SHASUMS256\.txt/);
  assert.match(script, /Sai checksum Node\.js/);
  assert.match(script, /if \[\[ -f \.env \]\]/);
  assert.match(script, /label=com\.docker\.compose\.project=\$project/, "a fresh install must not reuse another install's volumes");
  assert.doesNotMatch(script, /rm -rf/);
  assert.doesNotMatch(script, /sudo /);
});

test("installer selects main when the latest release endpoint returns 404", { skip }, () => {
  const setup = script.slice(0, script.indexOf("# 1. Preflight"));
  const selectSource = script.slice(script.indexOf("# 2. Source"), script.indexOf("# 3. Node.js"));
  const output = execFileSync("bash", ["-c", `
    ${setup}
    curl() { return 22; }
    JUNCTURA_VERSION= JUNCTURA_DIR=.
    ${selectSource}
    printf '%s\\n' "$version"
  `], { encoding: "utf8" });
  assert.match(output, /\nmain\n$/);
});

test("installer falls back to building when prebuilt images are unavailable", { skip }, () => {
  assert.match(script, /docker manifest inspect "\$IMAGE_PREFIX-core:\$version"/);
  assert.match(script, /--no-build --wait/);
  assert.match(script, /npm run --silent local:bootstrap/);
});

test("documentation shows the one-line install", { skip }, () => {
  const line = "curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash";
  for (const doc of ["README.md", "docs/README_EN.md", "docs/GETTING_STARTED.md"]) {
    assert.ok(readFileSync(doc, "utf8").includes(line), `${doc} must show the one-line install`);
  }
});
