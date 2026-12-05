// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { constants, gzipSync } from "node:zlib";

const roots = new Set(["src", "console", "sdk", "infra", "scripts", "docs", "examples", "tests", "integration", ".github", "LICENSES"]);
const rootFiles = new Set([".env.example", ".node-version", ".dockerignore", ".gitattributes", ".gitignore",
  "README.md", "LICENSE", "NOTICE", "THIRD-PARTY.md", "CHANGELOG.md", "REUSE.toml", "compose.yaml", "compose.providers.yaml", "Dockerfile", "package.json", "requirements-contracts.txt", "requirements-reuse.txt",
  "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", ".gitleaksignore", "demo/README.md"]);

export function releaseFiles(paths) {
  return paths.filter(path => {
    const parts = path.split("/");
    assert.ok(!parts.includes("..") && !path.startsWith("/") && !path.includes("\\"), "Unsafe archive path");
    if (!roots.has(parts[0]) && !rootFiles.has(path)) return false;
    assert.ok(!parts.some(p => ["node_modules", "dist", "build", ".cache", ".git"].includes(p)), `Generated/private path: ${path}`);
    assert.ok(path === ".env.example" || !parts.some(p => p === ".env" || p.startsWith(".env.")), `Secret configuration: ${path}`);
    assert.ok(!/\.(pem|key|p12|pfx|jks|dump|sql\.gz|log|db|sqlite3?)$/i.test(path), `Sensitive artifact: ${path}`);
    return true;
  }).sort();
}

export function assertRequiredReleaseFiles(files) {
  for (const path of ["CONTRIBUTING.md", "CODE_OF_CONDUCT.md", ".gitleaksignore", "demo/README.md"]) {
    assert.ok(files.includes(path), `Missing release file ${path}`);
  }
  for (const required of ["LICENSE", "NOTICE", "THIRD-PARTY.md", "CHANGELOG.md", "REUSE.toml", "LICENSES/Apache-2.0.txt", "compose.yaml", ".env.example", "docs/GETTING_STARTED.md", "docs/RELEASE.md", "docs/DEVELOPING.md", "infra/postgres/017-composition-exact-grants.sql", "infra/postgres/018-audit-chain.sql", "infra/postgres/019-trust-graph.sql", "infra/postgres/020-subject-access.sql", "infra/postgres/021-consent-emergency.sql", "infra/postgres/022-directory.sql", "infra/postgres/023-principal-profile.sql", "infra/postgres/024-directory-active-only.sql", "infra/postgres/025-storage-summary.sql", "infra/postgres/026-storage-collections.sql", "infra/postgres/027-application-stats.sql", "infra/postgres/028-trust-graph-read.sql", "infra/postgres/029-read-only-viewers.sql", "infra/postgres/030-versioned-records.sql", "infra/postgres/031-record-queries.sql", "infra/postgres/032-record-locks-and-increments.sql", "infra/postgres/033-record-batch.sql", "infra/postgres/034-record-archives.sql", "infra/postgres/035-app-group-shares.sql", "infra/postgres/036-subject-bindings.sql", "infra/postgres/037-directory-management.sql", "infra/postgres/038-verified-subject-consents.sql", "infra/postgres/039-workflow-deadlines.sql", "infra/postgres/040-workflow-completion-outbox.sql", "infra/postgres/041-workflow-task-recovery.sql",
    "infra/postgres/042-application-audit.sql", "infra/postgres/043-object-metadata-and-quota.sql",
    "infra/postgres/044-search-index-jobs.sql", "infra/postgres/045-authorized-events.sql",
    "infra/postgres/046-subject-access-reports.sql", "infra/postgres/047-app-access.sql",
    "infra/postgres/048-app-data-units.sql", "infra/postgres/049-access-denial-reasons.sql",
    "infra/postgres/050-app-access-compatibility.sql", "infra/postgres/051-delegation.sql"]) {
    assert.ok(files.includes(required), `Missing release file ${required}`);
  }
}

export function packageRelease(directory = "dist/releases") {
  execFileSync("git", ["diff", "--quiet", "HEAD", "--"], { stdio: "pipe" });
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const version = JSON.parse(execFileSync("git", ["show", "HEAD:package.json"], { encoding: "utf8" })).version;
  assert.match(version, /^\d+\.\d+\.\d+(-rc\.\d+)?$/, "Set an explicit MAJOR.MINOR.PATCH or release-candidate version before packaging");
  const tree = execFileSync("git", ["ls-tree", "-rz", "HEAD"], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }).split("\0").filter(Boolean);
  assert.ok(tree.every(entry => !entry.startsWith("120000 ") && !entry.startsWith("160000 ")), "Review symlinks/submodules before release");
  const files = releaseFiles(tree.map(entry => entry.slice(entry.indexOf("\t") + 1)));
  assertRequiredReleaseFiles(files);
  const name = `junctura-${version}`;
  const archive = execFileSync("git", ["archive", "--format=tar", `--prefix=${name}/`, sha, "--", ...files], { maxBuffer: 64 * 1024 * 1024 });
  const hash = createHash("sha256").update(archive).digest("hex");
  mkdirSync(directory, { recursive: true });
  writeFileSync(resolve(directory, `${name}.tar`), archive);
  writeFileSync(resolve(directory, `${name}.tar.sha256`), `${hash}  ${name}.tar\n`);
  // The .tar.gz is the published asset. Node writes no file name or timestamp into the
  // gzip header, so the same commit gives the same bytes with the same Node release.
  const compressed = gzipSync(archive, { level: constants.Z_BEST_COMPRESSION });
  const gzipHash = createHash("sha256").update(compressed).digest("hex");
  writeFileSync(resolve(directory, `${name}.tar.gz`), compressed);
  writeFileSync(resolve(directory, `${name}.tar.gz.sha256`), `${gzipHash}  ${name}.tar.gz\n`);
  writeFileSync(resolve(directory, `${name}.manifest.json`), JSON.stringify({ version, sourceCommit: sha, sha256: hash, gzipSha256: gzipHash, files }, null, 2) + "\n");
  console.log(`Prepared ${name}.tar and ${name}.tar.gz from ${sha}; SHA-256 ${gzipHash} (tar.gz). Source only; no release published.`);
  return { name, sha, hash, gzipHash, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { packageRelease(); }
  catch { console.error("Packaging refused. Commit reviewed changes, use a semantic version, and exclude generated/private files. See docs/RELEASE.md."); process.exitCode = 1; }
}
