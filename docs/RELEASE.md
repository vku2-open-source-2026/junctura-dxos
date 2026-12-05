<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Local source release candidates

Junctura's candidate is a versioned **source** distribution for the loopback local
installation. It does not bundle upstream images, Node modules, databases, credentials
or private test state. No public deployment, registry publication, release tag or
final GitHub Release is authorized by this workflow.

## Versioning and build

Use semantic `MAJOR.MINOR.PATCH-rc.N` versions in root `package.json` for candidates
and `MAJOR.MINOR.PATCH` for an owner-approved final version. `v0.1.0` is the Layer 1
competition release, `v0.2.0` adds the live-API Console and `v0.3.0` adds delegated
workflow cases, the capability catalog and the source-installation rehearsal, `v0.4.0` replaces
Meilisearch with Typesense and hardens the public edge, containers and CI, `v0.4.1` renames the local
helper scripts so none carries a `demo` name, and `v0.5.0` adds the application account registry, the tenant account directory and the unit organisation chart; see
[Publishing a GitHub Release](#publishing-a-github-release). Versioning
does not change the existing `/v1` and `/v2` API contracts. Additive database versions
are independent; applied migrations are immutable. No downgrade migration is supplied.

From a reviewed, committed checkout with Git, Node 24 and `tar`:

```sh
npm run check
npm run check:docs
npm test
npm run release:package
npm run release:verify
```

Outputs under ignored `dist/releases/` are a TAR, the published `.tar.gz`, SHA-256
sidecars for both and a source manifest with exact Git commit, both checksums and the
file list. The same commit produces identical TAR bytes across repeated builds: Git
owns path ordering, timestamps, modes and contents. The `.tar.gz` is written by Node
without a file name or timestamp, so it is also reproducible with the same Node
release; `release:verify` checks that it decompresses to exactly the verified TAR.
Tracked modifications cause packaging to refuse. Untracked files are never included;
an explicit source allowlist rejects secrets and generated/private paths. Treat the
allowlist as a control against accidental inclusion, not a general secret detector.
Review every source change before publication. The archive format is an internal
candidate format; verify the organizer's current submission rules separately.

Core: `docker compose build core`. Console: `npm ci --prefix console` then
`npm run console:build`, or `docker compose --profile console build console`.
The Console build preserves upstream runtime license texts in
`THIRD-PARTY-NOTICES.txt`. Builder dependencies and third-party images retain their
own licenses; source distribution does not clear binary redistribution rights.

## Fresh isolated installation

Extract the source TAR into a new directory. Run the following there, not inside
your real development checkout. Choose unused ports and a unique project name:

```sh
npm run setup -- --port=28080 --console-port=23000 --project=junctura-release-smoke
npm run doctor
npm run local:up
npm run healthcheck
npm run local:down
```

The rehearsal command verifies the packaged checksum, extracts a new checkout, and
records elapsed times for setup, doctor, local startup, health and smoke checks.

```sh
npm run release:rehearse -- dist/releases/junctura-0.3.0.tar.gz \
  --project jx-release-smoke --port 28080 --console-port 23000 --report rehearsal.json
```

Use `--prepare` when validating extraction and setup on a host without a free Docker
project. For a release candidate, run the complete rehearsal on a clean runner.
The report records CPU count, host memory and elapsed seconds for each completed step.

Open `http://127.0.0.1:23000/#/getting-started`. Setup writes the fresh directory's
`.env`, Compose creates new project-qualified volumes, and `local:down` retains
them. Never reuse another installation's project name with new credentials.
The SDK example uses an enrolled app's OpenBao AppRole. See
[onboarding](GETTING_STARTED.md#bootstrap-a-server-side-application).
`local:up` waits for Foundation and Console health.

For regression tests install `requirements-contracts.txt`, host OpenSSL and Console
dependencies. Run the commands in [DEVELOPING](DEVELOPING.md) sequentially whenever
they restart shared services. Do not run recovery/fault suites on a real data stack.

Recorded rehearsal (`0.3.0` source package, candidate tree on commit `2167687`, Linux
host with 2 vCPU, 15.6 GiB RAM, Node.js 24 and Docker Compose): `setup` took 0.5 s,
`doctor` 1.4 s and `local:up` 313 s until Foundation and Console were ready;
`healthcheck` took 1 s, all 10 integration smoke cases passed in 81 s, and tearing
the stack down took 14 s.

## Tenant transfer preflight and isolated rehearsal

Run the preflight on an isolated restore of the tenant and pass both IDs and the
new display name. The report inventories Core and Flowable rows and Keycloak tenant
groups. A populated target namespace produces a failing exit status.

```sh
npm run tenant:preflight -- --from old-tenant --to new-tenant --name "New tenant"
```

`npm run tenant:transfer-rehearse` turns that preflight into a strictly
**read-only** rehearsal plan on an isolated `jx-` rehearsal stack. It never
mutates tenant data, never renames preserved source audit rows and never
performs a cutover; the configured Compose project is read from the checkout's
`.env` only and passed explicitly to every Docker invocation, with session
`COMPOSE_*`, `DOCKER_HOST` and `DOCKER_CONTEXT` overrides stripped, so a
session environment cannot point the tool at another running stack or daemon.
It summarizes the read-only preflight (Core/Postgres and Flowable inventory,
Keycloak tenant group counts, destination-namespace conflicts), re-verifies
the sealed audit chain with the same link algorithm as `core.audit_verify`,
records object byte digests inside the Core container, checks loopback-only
gateway health and readiness (redirects refused; the configured `PUBLIC_URL`
is informational and never contacted with credentials) and classifies every
store:

- `ready` — preconditions and read-only evidence collected. The transfer is
  **not** executed; the report stays strictly read-only and embeds no
  executable SQL.
- `blocked` — the tool refuses: source audit rows (`app_private.audit`,
  `app_private.audit_chain_heads`) are preserved, never re-identified;
  `app_private.subject_bindings` require operator reconciliation;
  `app_private.object_upload_staging` must be drained; per-tenant search
  indexes are rebuilt asynchronously and cannot be verified synchronously;
  **OpenBao and Keycloak binding/login evidence stay blocked until a guarded
  isolated test exists** — the planner performs no token exchange, sends no
  operator credentials and probes no secret values or digests, so no secret
  material can reach the report.
- `unavailable` — nothing present or not configured in this fixture. An empty
  fixture, a passing preflight or a `ready` status is never reported as a
  transfer: `complete` is always `false` in this mode, with the reason recorded.
- `failed` — evidence collection failed; the report is still written.

```sh
npm run tenant:transfer-rehearse -- --from old-tenant --to new-tenant \
  --name "New tenant" --project jx-transfer-1 --report transfer-plan.json
```

For sample records, files, a consent and a completed technical checkpoint on an
isolated demo-style stack, run `npm run local:seed` and then
`flock /tmp/jx-stack.lock npm run tenant:rehearsal-seed -- --tenant demo`.
The seed script refuses reserved tenants and non-`jx-` Compose projects, and
reuses fixed identifiers so a rerun replays instead of duplicating. If the
Compose volumes were recreated in the same checkout, remove the stale
`.env.app.<tenant>.*` files written by an earlier seed first; they describe
clients from the previous identity database.

The report lists the concrete remaining gates: sandbox staging with per-write
rollback, OpenBao and Keycloak evidence collection in a guarded isolated test,
guard interactions on archived records and subject bindings, Keycloak
member/mapper verification, search reindexing, a verified restore point taken
with `scripts/backup.mjs` (the platform snapshot does not cover OpenBao
storage) and a coordinated rollback rehearsal in a fresh sandbox. No
production cutover and no final tag is authorized by this tool.

Before authorizing a transfer, inventory SeaweedFS object versions, OpenBao policy
bindings and any external registrations for those IDs. Take and verify a coordinated
restore point, close writes, preserve audit evidence and verify object checksums,
permissions, in-flight workflow state and login on the isolated copy. Record the
original and proposed identifiers with the restore point and the expected counts.
Reopen writes only after the checks pass. Restore the verified source if a check
fails before reopening.

## Upgrade and rollback

1. Record the installed source SHA, Compose project name, configuration location,
   image digests and migration version. Schedule downtime; there is no HA promise.
2. Back up the data database with `pg_dump` and preserve global roles, ACLs, private
   authority/audit schemas, identity and workflow databases, and object bytes/filer
   metadata. Encrypt backups and keep credentials outside release archives.
3. Verify backups on isolated infrastructure before changing the installation.
   Automated restore tests cover structured data, authority, audit and execution
   evidence. They do not establish a coordinated whole-platform recovery point.
4. Keep the existing `.env`, project name and named volumes. Read the changelog and
   compare `.env.example` key names. Do not regenerate secrets or edit applied SQL.
   A key introduced after your install needs a value without rerunning setup: for
   `SEARCH_API_KEY`, generate one (`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`)
   and append it to the existing `.env`; Compose refuses to start while it is missing.
   An install that predates the Typesense search engine (v0.3.0 used Meilisearch) may
   reuse its old `MEILI_MASTER_KEY` value as `SEARCH_API_KEY`. The old `<project>_meili-data`
   volume is unused afterwards and can be removed. The new search index starts empty:
   after the stack is up, flag every generation for a rebuild with
   `UPDATE app_private.search_generations SET rebuild_requested = true;` on the data
   database, and the search worker reindexes each tenant from PostgreSQL and the Filer.
5. Build the new Core/Console and run `docker compose run --rm data-migrate`. The
   runner verifies checksums, applied-version inventory, locks and schema drift.
   Stop on refusal; see [MIGRATIONS](DEVELOPING.md#database-migrations). Do not adopt drift blindly.
6. Run `npm run local:up`, `npm run healthcheck`, `npm run doctor` and
   `npm run check:schema-drift`. Verify your enrolled application's read/write flow.

Important for existing worktrees: this Windows checkout has a preexisting mixed-line-
ending copy of migration 006 with SHA-256
`11d5b72c9033878aba93d3809c949b2e719622bbade78758411402e5da514603`.
The committed Git/archive bytes are
`0a6871b38662c7a5a528509ed5bd9fe30e1e95b922ccd1a0913ed6ab710951e6`.
They are semantically equivalent SQL but different immutable migration inputs.
Fresh Git/archive installs use the latter. Existing installations must retain their
original applied files and matching ledger checksums; do not normalize line endings,
rewrite checksum rows or blindly replace migration files from an archive. A checkout
upgrade that leaves the file untouched can retain its original bytes. If a source
archive differs from an installation's recorded bytes, stop and use the preserved
original migration set with a reviewed deployment configuration. No checksum adoption
or silent alternate-hash acceptance is introduced here.

For this candidate, migrations remain 001–017; upgrades change the runner and
developer tooling, not the authority schema. Older Core code may not understand a
future schema. Roll back only to a previously verified compatible code/image pair,
retaining the current data and all audit/history tables. Never replay historical
SQL, delete ledger entries or delete volumes to force a rollback.

## Candidate checklist and limits

- [ ] Source/archive verification, fresh installation and retained-volume restart pass.
- [ ] Foundation, application, Capability, Composition, migration, worker, audit and recovery suites pass.
- [ ] Console tests/build/proxy checks and SDK tests pass.
- [ ] Exact final SHA is on authorized `main`, with successful GitHub Actions.
- [ ] Dependency/advisory findings and license inventory reviewed for this artifact.
- [ ] Critical unresolved container findings cleared or explicitly resolved before wider distribution.
- [ ] Owner approves publication separately; no final release/tag is created automatically.

Consult [release evidence](ARCHITECTURE.md) and
[security findings](SECURITY.md); an unchecked item is not a passed gate.

| Capability | Local candidate | Production phase |
| --- | --- | --- |
| Five Foundation services / Console | Loopback, Compose, generated synthetic credentials | Server sizing, secure operator provisioning, TLS, ingress and rotation |
| C4A / C4B | Disabled by default; private real-provider demonstrations | Approved origins, real provider onboarding and operational policy |
| Backup/restore | Isolated SQL/authority/audit/execution evidence | Coordinated identity/data/objects/workflow recovery and off-host backups |
| Execution recovery | Conservative observation; lost leases may yield auth_required/outcome_unknown | HA, unattended credential recovery and resume remain unsupported |
| Packaging | Reproducible source TAR, checksums, source manifest | Third-party image remediation and binary notice/source obligations |
| Monitoring | Liveness/readiness, doctor and local status | Operator alerting, retention, incident response and capacity limits |

The owner must later provide a server target, private secret distribution, domain/TLS
decisions, backup destination and recovery objectives, monitoring ownership and a
maintenance/patch policy. Layers 2 and 3 remain separate projects using public
Core contracts; the Console does not meet the business application requirement. See
[TIER_MODEL.md](TIER_MODEL.md).

## Publishing a GitHub Release

Starting with Suite v0.6.0, use the [shared Suite release version](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md#phát-hành-đồng-bộ) as the Core source tag. The owner publishes from a committed `main` checkout after CI passes:

```sh
npm run release:package
npm run release:verify
git tag -a v0.6.0 -m "Junctura v0.6.0"
git push origin v0.6.0
```

On GitHub, create a release from tag `v0.6.0` and attach `junctura-0.6.0.tar.gz`,
`junctura-0.6.0.tar.gz.sha256` and `junctura-0.6.0.manifest.json`. Users verify the
download with `sha256sum -c junctura-0.6.0.tar.gz.sha256` (or
`Get-FileHash junctura-0.6.0.tar.gz` on Windows) before extracting. List unresolved
upstream image advisories from [SECURITY_REVIEW.md](SECURITY.md) under
**Known issues**; they are tracked, not hidden.
