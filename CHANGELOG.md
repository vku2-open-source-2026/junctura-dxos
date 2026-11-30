<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Changelog

All notable changes to Junctura are recorded here. Versions follow
[Semantic Versioning](https://semver.org/).

## 0.3.0-rc.1

- Prepare a repeatable source installation rehearsal with checksum verification and recorded setup timings.

## Unreleased

- Split CI into parallel static and integration jobs while keeping the required `verify` check and skipping integration for documentation-only pull requests.
- Add participant-scoped `GET /v1/workflows/executions:aggregate` counts by status, definition, sender/receiver unit and start day with reproducible `source`, migration 078 and contract/docs coverage.
- **Application backup state coverage:** classify app-owned state and refuse unsupported kinds with `app_backup_unsupported_state` and counts before backup or restore, including running workflows, and archive app audit payloads as evidence.
- Delegated callers can list participant-scoped workflow cases, look up a case ID and set a durable relative deadline (#116).

- **Delegated cross-unit workflow executions (issue #114):** migration 076 adds an opt-in
  operator policy per exact tenant, application client, deployed business definition version and
  verified sender unit. It introduced delegated access to `POST /v1/workflows/executions`,
  `GET /v1/workflows/executions/{executionId}` and
  `GET /v1/workflows/executions/{executionId}/history`; definition publication, listing, summary,
  tasks, claims, completion and cancellation keep their existing authorization. Starts require the
  current app assignment, writer state and sender-group membership resolved from Core's verified
  authorization, all routed units and candidate groups to be operator-allowed confirmed Directory
  rows, and reject the technical checkpoint. Core persists the trusted app, sender and routed
  participation on the durable execution reservation, scopes the key to the verified app/client,
  actor, sender subject and unit, and serializes creation/confirmation so only the reserving
  request starts the engine. While the policy and sender group remain current, identical retries
  return the original `201` and ID and divergent payloads conflict; retiring the policy, editing
  its sender group or losing the original persisted sender group denies replay. Detail and history recheck the persisted ownership against the
  current app assignment, selected unit and Directory membership, returning `404` before engine
  data for sibling units, other apps, nonparticipants, stale groups, foreign tenants and legacy
  rows without delegated ownership. Delegated history uses a dedicated participant-checked RPC,
  leaving direct task history and operator `audit.read` behavior unchanged; delegated reads fail
  closed instead of falling back to tenant-only access. The #113 publication path is unchanged.

- **Tenant-scoped BPMN publishing (issue #112):** `POST /v1/workflows/definitions` lets a verified
  direct tenant administrator publish one business BPMN definition per tenant. Authorization reuses
  the existing Core operator trust boundary — the verified `console-admin` role of the
  `junctura-console` client plus `core-writer`, with no delegated app-actor caller; ordinary writers,
  enrolled backends, non-administrator console sessions and delegated calls answer `403`
  (`operator_required`, `delegation_not_allowed` or `write_forbidden`) before any ledger or engine
  activity. The tenant comes from the verified identity, and the production BPMN safety policy —
  including restricted conditions, `flowable:candidateGroups` on every user task and the reserved
  `junctura_*` process ids — completes before any engine request. The publish key reserves a row in
  the tenant `workflow_requests` ledger, so concurrent replicas deploy exactly once without an
  in-process lock: identical retries replay the recorded key and version (also after a lost engine
  reply, reconciled against the deployed engine resource), changed content under the same key answers
  `409 idempotency_conflict`, and a reserved-but-unresolved request answers
  `409 deployment_pending_reconciliation`. The Foundation contract documents the operation, request
  and response schemas and policy-rule details for the Workspace pack installer (Workspace #12).

- **Audit request correlation (issue #97):** migration 075 seals an optional server-derived
  `request_id` into the audit chain for `grant.activated`, `grant.revoked`,
  `application.assignment_granted` and `application.assignment_revoked`, correlated with the
  `X-Request-Id` of the initiating HTTP response and preserved across pending provider retries.
  Historical version 1/2 hashes are unchanged and `reason` keeps its existing semantics;
  management listing and export expose the correlation as `requestId`.

- **Capability catalog and access requests (issue #49)** adds a cursor-paged catalog of latest
  visible published versions with caller access status and discover-gated manifests. Migration 061
  adds tenant-scoped requests with audited withdrawal, decline and acceptance. Acceptance creates
  a pending direct grant that follows the existing independent approval and activation flow. The
  Capability API contract and Node SDK expose the new routes.

- **Application management and access (issue #72):** added filtered, paginated application listing,
  revision-checked metadata and deployment settings, unit/group/person assignments, and OIDC client
  secret rotation via OpenBao with receipt history. Keycloak checks the client role during user sign-in,
  and Core checks current access on every request. Migrations 047–049 add tenant-protected management
  RPCs, unit isolation on records and objects, and reason codes for authorization denials.
  Console now has separate organization and application connection screens plus the app's access tab.

- **Fix:** app-scoped `/v2/objects` uploads accept plain octet-stream clients again by making the
  `Idempotency-Key` optional (a supplied key must still be a UUID and keeps the 24-hour replay
  receipt; a keyless upload records no receipt and a retry publishes a new version, matching the
  keyless record-create compatibility). A malformed key still answers `400 invalid_request`, and the
  Foundation contract now marks the header optional on `POST /v2/objects` and `PUT /v2/objects/{id}`.
- **Object metadata and tenant search (issue #67):** `/v2/objects` uploads now accept
  `multipart/form-data` with an owned `recordRef` and up to 20 `tags` beside the octet-stream form,
  accept a UUID `Idempotency-Key` for both create and replace (optional for compatibility, see the
  fix above), and preserve omitted metadata on
  replace while explicit `null`/`[]` clears it. The stored link keeps the linked record's incarnation,
  so a deleted or re-created record never presents a stale link, and record links confer no read
  access. A per-app file quota charges the bytes of currently published versions under a per-app lock
  (`429 quota_exceeded` with `appFileBytes`, `limit`, `used`), replacement charges the delta, deletion
  releases the size, and legacy versions are backfilled from the Filer before charging. `GET /v2/objects`
  lists authorized metadata by `recordRef` and/or `tag` with a caller-bound cursor. Migration 043 adds
  the metadata columns, quota table and object command RPC. `GET /v1/search` (migration 044) searches
  declared record fields and text extracted from clean files (plain, Markdown, CSV, JSON and PDFs with
  a text layer) in a per-tenant Meilisearch index on a private network; the queue is written in the
  same transaction as the data change, the worker confirms each index task, and every page is
  re-authorized in PostgreSQL against the current version and schema with sensitive fields never
  indexed. Cursors bind to the query, caller and index generation and expire to `400 invalid_cursor`.
  `npm run setup` generates the Meilisearch master key. Migration 046 completes the privacy block:
  `GET /v1/me/data-access` merges capability calls and application events declared visible to the
  caller's bound subject with a caller-bound cursor, `POST /v1/me/data-access/{accessId}/flag` reports
  a visible entry (same-reason retries replay, changed reasons answer `409`), and
  `POST /v1/me/emergency-accesses/{executionId}/feedback` collects the subject's own emergency-access
  feedback. Reports are separate rows keyed by the access event; the audit chain and the management
  review stay byte-identical, and every flag re-checks the exact history predicate so hidden entries
  stay hidden.
- Applications can append declared business events to the tenant audit chain, query their own
  events and export authorized snapshots as NDJSON. Regulators see entries for assigned units,
  while management readers receive a structural projection of application events. The verifier
  covers both historical platform hashes and application payloads. The Node SDK exposes append,
  query and export.
- `GET /v1/events` streams live task, record status and consent references. Core rechecks
  current authority at delivery. Replicas use a short-lived PostgreSQL journal, and the gateway
  forwards SSE without buffering.

- Business workflows now bind tasks to directory units and candidate groups. The task inbox supports
  execution and per-step deadlines, parallel tasks, and expiring claims. Workflow completion accepts
  optional app-owned records with a durable outbox and replays the original `202`, plus an optional
  business `output` object up to 64 KiB whose keys become process variables beside the primitive
  `variables` (structured values are stored as JSON strings, key collisions answer `400`). The Flowable worker
  confirms each task before publishing its actor, decision and reason in history. Migrations 039–041
  add workflow policies, execution state and cancellation recovery. The SDK requires a caller-provided
  completion key for safe retries, and the Console API reference covers the new operations.
- **Identity review hardening (issue #65, round 1):** migrations 036–038 write their ledger under the
  migration role; tenant membership now names the tenant root group by full path (`/{tenant}`), so a
  leaf group name can no longer prove membership in another tenant; the directory sync client imports
  without a fixed guessable secret (Keycloak generates a random one, `directory:provision` rotates it
  to the configured value) and Core starts with synchronization disabled when no secret is configured
  instead of refusing to boot. Directory coordination moved from an in-process lock map to PostgreSQL:
  every command takes a per-tenant advisory lock, deletions stay as tombstones so a generation is never
  reused across a delete and recreate, and a confirm that updates zero rows reports `409` instead of
  success. Member writes verify the subject in the tenant before committing desired state, the Keycloak
  adapter pages every listing, distinguishes `404` from a broken response and reads the whole membership
  set back. Directory mutations additionally require the `core-writer` role. Legacy consent rows are
  backfilled one way, from a login subject to its bound subjectId, rows no binding reaches stay
  quarantined, and the active-consent limit counts under its own per-subject lock; bindings refuse
  identifiers shared between a subjectId and a login subject. `@junctura/server-client` consent methods
  now carry the caller's own OIDC token (`client.consent(userToken)`), the Console API reference
  resolves cross-file Foundation references (required `Idempotency-Key` headers included) and the
  Console explains `403 verified_subject_required` on the consents screen. Recovery verification now
  checks the new roles, forced RLS and the binding gate after a restore.
- **Verified identity, directory management and subject consents (issue #65):** migrations 036–038 add
  operator-bound subject identifiers per (tenant, issuer), durable directory desired state with per-row
  generations synced into Keycloak through a dedicated service account, and consent under the verified
  subject identity. `GET /v1/identity` now reports verified `units`, `/unit/group` paths and a bound
  `subjectId`; twelve `/v1/directory/*` management operations (unit types, flat units, per-unit groups,
  unit members) confirm a change only after reading the provider back at the stored generation; consent
  list/grant/revoke use the canonical verified subject, keep pre-binding consents authorized through the
  same mapping and return `403 verified_subject_required` without one. The identity provider realm gains
  organization group and subjectId mappers plus the `junctura-directory-sync` service account
  (`npm run directory:provision` reapplies them to an existing realm).
- **Indexed record queries, archives and app-group shares:** migrations 031, 034 and 035 add
  filtered list and aggregate RPCs, short-lived export snapshots with transactional NDJSON import,
  and operator-managed app groups whose live membership authorizes one-record read shares.
  `src/modules/data/query` validates `where[field]` operators, the `sort`/`order` exclusion,
  aggregate `groupBy` (including UTC `day(...)`, at most two dimensions and 1,000 groups), and
  signed opaque cursors bound to owner, filters, sort and schema revision. `@junctura/server-client`
  adds calls for every new record operation, including ETag round-tripping, atomic increments,
  locks, batches, filtered lists, aggregates, NDJSON export/import and app-group shares.
- **Docs — three-tier model (issue #61):** Document the three-tier model and its
  call and storage rules. `junctura-workspace` is the planned Layer 2 workspace.
  The health pack and five health applications belong to Layer 3. This supersedes
  the repository mapping in issue #53.

- **Planned Foundation and Capability API contracts** for record storage, workflow tasks, identity, files, events, search, privacy and application audit, including conditional record writes, atomic increments, expiring locks, task claims and idempotent retries.

- **Read-only viewers see every Console page:** migration 029 lets a
  management principal with `audit.read` list and read every capability
  (`GET /v1/capabilities`), read any application of its tenant
  (`GET /v1/applications/{id}`) and list the emergency access review queue
  (`GET /v1/emergency-accesses`). Writes keep their own permissions; reviewing
  an emergency access still needs `trust.approve`. The Console renews its session
  with the refresh token (memory only) and shows a read-only banner, hides write
  actions and turns a 403 into a calm notice.

- **Read-only trust graph for auditors:** migration 028 lets a
  management principal with `audit.read` read the whole tenant's
  `GET /v1/trust/graph` (tenant scope, read-only); `trust.write` keeps its
  owned-provider scope and `trust.approve` its tenant scope. The response adds
  `readOnly`: `true` only when the caller holds neither `trust.write` nor
  `trust.approve`. Principals without any of the three permissions still get
  `403 trust_permission_required`.

- **Docs — changing `PUBLIC_URL` on a running deployment (issue #55):**
  `docs/OPERATIONS.md` explains how to move an installation that keeps real data
  to a new public origin: back up, stop Core, rewrite the issuer of principals,
  enrollments, applications, grants, executions and subject consents in one
  transaction (the append-only audit keeps the old issuer as history), set
  `PUBLIC_URL`, recreate `identity` and `core`, and open the Console client to the
  public origin. Redirect sign-in needs the public HTTPS origin as issuer.

- **CI dependency audit:** the Console audit now blocks only on advisories in
  dependencies that ship in the served bundle (`npm audit --omit=dev`). The full
  audit, including Vite and Vitest build and test tooling, still runs and prints
  its report without failing the job, so an advisory with no upstream fix (such
  as GHSA-fc5q-39xc-vjpf in `picomatch`) no longer turns `main` red.
- **Environments demo / production (issue #48):** `npm run env:provision`
  (with `demo:provision` as an alias) now creates two environment tenants.
  Tenant `demo` has one read-only account `demo`, the only account in public
  login hints. Tenant `production` has `admin1`–`admin3` and the read-only judge
  `giamkhao`, whose expiry defaults to 2026-12-15 (`--judge-expires`) and is
  applied only when provisioning runs; `--disable-judge` locks it immediately.
  Passwords are generated at run time, never printed, and stored in
  `.junctura/demo-accounts.json` (0600); the legacy read-only account is disabled
  and moved accounts leave the other tenant groups. `npm run demo:seed` writes
  simulated data through the real API and refuses `production`, `tenant-a` and
  `tenant-b`; `npm run local:demo` chains setup (when needed), startup,
  provisioning, seeding and the Console build. `WORKFLOW_TENANTS` now includes
  `demo,production`. `GET /v1/applications/stats` returns tenant-scoped counts
  and timestamps under `audit.read`, and the Console adds an environment banner,
  the Hệ sinh thái (Ecosystem) page and an application activity card; malformed
  data shows an error state, never zeros.

- **Consolidated documentation (issue #40):** `docs/` now holds eleven current
  documents (getting started, architecture, Core API, capabilities, security,
  operations, Console, developing, release, OLP requirements, English README),
  rewritten against the code and free of dated audit statuses. The new
  `docs/CAPABILITIES.md` and `docs/SECURITY.md` merge the former per-feature
  capability, registration, audit, resource-authorization and security-review
  documents. Earlier working notes, reviews, backlogs and the merged sources
  moved unchanged to `docs/archive/`, whose README marks them as historical.

- **Layer 1 domain-neutral and accurately worded (issue #38):** the Console
  shows collection names exactly as applications supply them (no hard-coded
  business collection labels); Console wording matches its scope — it views
  workflows and decides platform access only, runs are "lượt chạy"/executions,
  statuses follow the API (running, completed, cancelled), consent screens
  speak of users. The trust demo uses neutral organisation-wide apps (Danh bạ,
  Văn bản, Lịch họp, Thông báo); examples in README, SDK, contracts and
  integration fixtures are neutral; the workflow executions OpenAPI text
  matches #35. `npm run check:neutral` (part of `npm run check`) blocks sector
  vocabulary and business BPMN in Layer 1, and CI verifies the generated
  Console API reference. Build requirements name Docker Engine; Docker Desktop
  stays optional. Architecture docs describe the three layers and the two kinds
  of approval (platform access in Layer 1, business decisions in Layers 2/3).

- **Breaking — application-supplied business workflows (issue #35):** Core no
  longer ships or deploys business BPMN by default. Set
  `WORKFLOW_DEFINITIONS_DIR` to an operator-provided application directory;
  empty/unset uses the empty `infra/workflows/` directory. Configure deployment
  tenants with `WORKFLOW_TENANTS` (default `tenant-a,tenant-b`). Every business
  file must pass the strict safety policy before any deployment. Changed XML
  now redeploys an existing key; identical XML is skipped. The samples
  temporarily live in `examples/workflows/` pending a move to Layer 2. See
  [workflow deployment](docs/archive/WORKFLOW.md#business-workflow-definitions-supplied-by-applications).

- **Workflow display metadata (issue #35):** summary owners and step labels now
  come from deployed BPMN process metadata (`junctura:owner` / `junctura:group`)
  and named user tasks. Core caches metadata by definition ID; an unreadable
  resource leaves only that definition's metadata empty. Case titles now use
  the definition name and valid `input.reference` only; other input fields are
  ignored. The temporary samples include their owner and group declarations.

- **One-click language switch on the sign-in page (issue #33):** the language drop-down on the
  Keycloak sign-in page is now a single button showing the flag and code of the current
  language (VI or EN); one click switches to the other. It has an accessible name and a visible
  keyboard focus, and the standard drop-down still works if the small script cannot run.

- **Read-only tenant evidence report (issue #50):** `npm run
  tenant:transfer-rehearse` runs a guarded, reproducible rehearsal on an
  isolated `jx-` Compose project, re-verifying the sealed audit chain and
  inventorying Core/Postgres and object digests, then drafts a transfer plan —
  strictly read-only: no tenant data mutation, object staging, token exchange
  or secret probing. OpenBao and Keycloak binding evidence stay blocked until
  a guarded isolated test exists; no production cutover is authorized.

- **Python 3 fallback:** `npm run release:rehearse` exports `PYTHON=python3`
  when `PYTHON` is unset and no `python` binary exists, fixing
  `spawn python ENOENT` on Python3-only hosts; an explicit `PYTHON` still wins.

## 0.2.0 — Console on live APIs (2026-11-11)

- **Junctura sign-in page for applications (issue #30):** applications that sign in
  through Keycloak now show a Junctura-branded page instead of the
  default one: the Junctura mark, a centred card on the pattern background, light and dark
  colours, Vietnamese by default with English available. The theme
  (`infra/keycloak/themes/junctura/login/`) only adds styles and messages on top of Keycloak's
  `keycloak.v2` templates. New stacks get it from `realm.json`; a running stack applies it with
  `npm run login-theme:apply` (see [docs/OPERATIONS.md](docs/OPERATIONS.md)). Console code and
  the Console's own sign-in form are unchanged.

- **Plainer Console text (issue #29):** the Vietnamese and English Console text drops
  unexplained jargon ("tenant", "token", "idempotency key", "digest", ...) in
  favour of one shared set of terms, documented in
  [docs/CONSOLE_GLOSSARY.md](docs/archive/CONSOLE_GLOSSARY.md). Developer areas (API
  reference, security details) keep technical names. No behavior or i18n key
  changes.

- **Domain-neutral workflow samples (issue #28):** the three example BPMN
  workflows in `src/modules/workflow/definitions/` are replaced by "Phê duyệt
  yêu cầu", "Xác minh hồ sơ" and "Đối soát dữ liệu" (each has three named steps
  assigned to a unit). `workflow.mjs`, `summary.mjs`, the Console diagrams and
  i18n (vi/en), the API docs and the tests use the new process keys
  (`junctura_phe_duyet_yeu_cau`, `junctura_xac_minh_ho_so`,
  `junctura_doi_soat_chung_tu`). Workflow behavior is unchanged; Layer 1 no longer
  carries sector-specific examples.

- **Layer 1 no longer seeds health data (removed):** `npm run seed:health`, its
  `scripts/lib/seed-health-*` helpers and tests, and the old `npm run demo:seed` are
  gone (superseded by #48). Layer 1 stays domain-neutral; the health scenario
  (applications, capabilities, grants, records) is created from the Layer-2
  repository with `npm run demo:setup` in `junctura-health`.
  `npm run demo:provision` is unchanged and still creates the demo administrators
  and the read-only `viewer` (superseded by #48). Earlier Unreleased notes that
  mention `seed:health` describe behavior that no longer exists. The Console shows
  no applications or capabilities until a Layer-2 scenario registers them.

- **Stack survives a host reboot:** long-running Compose services now use
  `restart: unless-stopped`, while init and migration jobs stay one-shot. After a
  reboot, OpenBao may return sealed; `npm run local:up` re-runs the init jobs.
- **Public demo login is read-only:** `npm run demo:provision` now also creates a
  `viewer` account (reader role, `audit.read` only) and publishes only that account
  in `/login-hints.json`. The `admin1`–`admin3` passwords move to the private
  `.junctura/demo-accounts.json` (mode `0600`) and are replaced on the first run,
  because the previous ones were served publicly. `--public-admins` restores the
  old behavior for loopback-only development. (superseded by #48)
- **Competition demo provisioning:** `npm run demo:provision` recreates the
  local `admin1`–`admin3` Keycloak users, upserts their Console permissions and
  writes the Git-ignored browser login hints, and `npm run demo:console` rebuilds
  the packaged Console. The packaged Nginx now serves a readable `/login-hints.json` without
  changing the `/api` allowlist. See [the demo server guide](docs/archive/COMPETITION_DEMO.md).

- **Console layout cleanup:** Tổ chức now uses a full-width tree with an anchored detail note, Cài đặt uses the full width, Tài liệu opens the guide from the sidebar, and record collections are labelled datasets.

- **Console data structure and folder file browser:** Dữ liệu now opens a
  read-only collection structure panel from `GET /v1/storage/collections` with
  field names, Vietnamese data types, fill-rate bars, record counts, last update
  and owning application; record values and sample rows are never returned.
  Kho tệp is now a folder browser built on `GET /v1/storage/files`: the left
  column selects an application, the main panel navigates one directory level
  with a breadcrumb, shows folders and masked file names exactly as the API
  returns them, table/grid views and name/size/date sorting, with no download,
  preview, delete or upload action. The Tổ chức page was re-laid out into
  separate tree, relation and detail regions so nothing overlaps at mobile,
  tablet or wide desktop widths, and now distinguishes expired sessions with a
  retry action.

- **Console application detail and state-based sharing review:** the Ứng dụng
  list now opens a full detail page with owning unit, registrant and approver,
  registration/approval times, provided and used capabilities, sharing
  relations and storage totals; technical identifiers are collapsed. The
  Console no longer creates application registrations — applications register
  through the API, and administrators can only approve or reject a pending
  registration or revoke an existing application. Quyền truy cập is now a
  state-based sharing table (proposed, effective, rejected, revoked, expired)
  built from `GET /v1/trust/graph` and `audit.read` events; approve, reject and
  revoke are the only actions, and reject/revoke require a reason before calling
  the real Trust routes. Consents and emergency access became read-only
  oversight pages with aggregate figures and status lists, and the Bí mật screen
  was removed from navigation until a read-only listing API exists
  (`console/REMOVED-UNTIL-API.md`).

- **Console feature traffic and read-only workflow dashboard:** Lưu lượng now
  renders a fixed 60-minute table from `GET /v1/metrics/features?minutes=60`
  with one row per feature, request/error counts, average and peak latency, a
  hand-written per-minute SVG sparkline and a comparison bar, sorted by request
  count. The longer 6-hour and 24-hour selectors are gone; Tổng quan keeps the
  60-minute chart and the six latest requests. Quy trình is now observe-only:
  `GET /v1/workflows/summary` drives the workflow cards, owning-product table
  and step drawer, while `GET /v1/workflows/executions` drives a paginated case
  table that omits current step, assignee, content and per-case progress.
  Start, complete, cancel and trial-run controls and their client methods were
  removed; a note states that administrators only observe and each unit's
  application processes its own cases.

- **Storage file browser and collection structure APIs:**
  `GET /v1/storage/files` returns one level of an application's private file
  tree with folder totals and partially masked file names, sizes, scan status
  and timestamps. `GET /v1/storage/collections` returns inferred field names,
  JSON types and fill rates from at most the 200 newest records of each
  collection. Both require `audit.read`; the new migration 026 adds the private
  `junctura_storage_collections_api` role and `core.storage_collections(jsonb)`.
  Neither route returns record values, object keys, internal filer paths or
  bytes. `npm run seed:health` now also writes deterministic Vietnamese document
  folders (`ho-so/chuyen-tuyen/2026/...`, `ho-so/don-thuoc/...`,
  `giay-to/ket-qua-xet-nghiem/...`) through the real scanned object flow.

- **Per-feature traffic and workflow summary:** `GET /v1/metrics/features` groups
  the in-memory request counters by product feature and `GET /v1/workflows/summary`
  returns a read-only dashboard of business workflows (owning product, steps,
  running/completed/cancelled counts). Both require `audit.read`; neither can start,
  approve or stop anything and neither exposes subject data.
- **Console data, file and workflow overviews:** the Dữ liệu screen now reads
  `GET /v1/storage/summary` and shows per-application collection counts, total
  records and update times without exposing record content or write forms. A new
  Kho tệp screen shows aggregate file counts, storage and quarantine per
  application without file names or bytes, and is reachable from the Tệp function
  card and chips rather than the sidebar. Quy trình lists every tenant case from
  `GET /v1/workflows/executions` with Đang chờ / Đã duyệt / Bị từ chối filters,
  friendly Vietnamese workflow names, the current step, responsible unit and a
  horizontal progress row for running cases. The overview links the running-case
  count to the waiting filter.

- **Storage summary API:** `GET /v1/storage/summary` returns aggregate record
  counts per collection and application plus total file count, bytes,
  quarantine count and last update time. It requires `audit.read`, uses the
  private `junctura_storage_api` role added by migration 025, and never returns
  record content, object keys, file names or bytes. Record counts come from the
  real structured tables; file metadata is reduced from the object filer.

- **Workflow history API:** `GET /v1/workflows/executions` lists every workflow
  execution of the caller tenant, newest first, with `limit` (1–100) and
  `status=running|completed|cancelled`. Each row carries the real definition,
  status, timestamps, a safe business title, the active step and candidate
  groups for running executions; subject names, identifiers and workflow
  variables are excluded. The route requires `audit.read` through the private
  `junctura_workflow_audit_api` role.

- **Business workflow definitions:** the local workflow initializer now deploys
  fictional Vietnamese processes "Chuyển yêu cầu", "Xác minh bản ghi"
  and "Xác minh chi phí" with named steps and assigned units.
  `npm run seed:health` refreshes those definitions, starts pending and completed
  executions for them, and distributes records and files across the scenario
  applications. Its ClamAV check submits the harmless EICAR test string; the
  upload is rejected and never published.

- **Directory shows only active relations:** migration 024 replaces
  `core.directory_organizations(jsonb)` so `GET /v1/directory/organizations`
  lists a trust relation only when its grant is `active` and unexpired.
  Pending proposals, revoked grants and expired grants no longer appear as
  granted access in the organization tree. Migration 022/023 stay immutable;
  024 preserves the private role, ownership, ACLs and row limits.

- **Console directory clarity:** the Tổ chức screen now shows the Junctura
  platform card above a responsive grid of unit cards with right-angle SVG
  connectors, no horizontal scrolling and no arrow labels overlapping buttons.
  Unit cards show provided/used capability counts and relation counts; a
  separate “Quan hệ giữa các đơn vị” list renders each trust relation as
  provider → consumer · capability. Selecting a unit highlights only its
  relations and opens an incoming/outgoing detail card; selecting the platform
  card shows aggregate unit, relation and capability totals. The Người dùng
  screen is a clear table with display name + job title, organisation, kind
  (administrator/application), status and a “Xem quyền” drawer that lists
  permissions in Vietnamese, plus organisation/kind filters, name/organisation
  search and a “Bạn” badge for the signed-in operator. List screens across the
  Console now use empty states that explain what the list is for, why it is
  empty and what makes data appear.

- **Console operator shell:** the sidebar is now a flat seven-item menu
  (Tổng quan, Việc cần duyệt, Ứng dụng, Năng lực, Người dùng, Tổ chức, Nhật ký
  kiểm toán) plus Tài liệu API and Cài đặt. The Chức năng overlay drops the
  identity and gateway cards, keeps the six shared-function cards and their
  page chips, and the header count now matches those six cards. The overview
  uses three tabs — Tổng quan, Lưu lượng and Nhật ký
  request — with a hand-written SVG traffic chart, 1h/6h/24h aggregation and
  status/method filters, all read from the real metrics API. Người dùng and Tổ
  chức render the real directory principals and tenant/application relationship
  tree (including labelled trust relations, collapse and pan, with the Junctura
  root scrolled to the centre on open) with no sample data and no invented
  organisation links.

- **Tenant directory APIs:** `GET /v1/directory/principals` lists the caller
  tenant's enrolled management principals (subject, issuer, management client,
  permissions, enabled) and `GET /v1/directory/organizations` returns the real
  tenant/application tree with current trust relations labelled by the published
  capability title. Both require `audit.read`, are read-only and `no-store`, and
  use the private `junctura_directory_api` database role added by migration 022;
  neither calls the Keycloak admin API or returns secrets. `GET /v1/identity`
  also exposes the caller's own safe `preferred_username` as
  `preferredUsername` for display.

- **Principal profiles:** migration 023 adds nullable `display_name`,
  `organization`, `job_title` and `kind` (`admin` or `application`) columns to
  `app_private.principals` and replaces `core.directory_principals(jsonb)` so
  `GET /v1/directory/principals` returns `displayName`, `organization`,
  `jobTitle` and `kind` (each `null` when unset). The local `npm run seed:health`
  fills three administrator profiles and two application profiles idempotently.
  It also seeds real workflow requests, a small approval queue and subject
  consents through the HTTP API; capability execution remains opt-in.

- **Traffic metrics for the operator overview:** `GET /v1/metrics/traffic` returns
  chronological one-minute buckets for the last `minutes` (default 60, max 1440) with
  requests, 4xx/5xx errors, average and maximum latency, plus totals; `GET
  /v1/metrics/requests` returns the newest observed requests (default 20, max 100).
  Counters are real, in-memory observations recorded as responses finish, per Core
  process, with no database or migration, and reset on restart. The request ring keeps
  only method, normalized path (no query, fragment, tokens or identifiers), status and
  duration. Both routes require `audit.read`, are `no-store`, reject non-GET with `405`
  and malformed parameters with `400`.

- **Console password sign-in:** the login page is now a single form with username and
  password fields, prefilled from the Git-ignored `/login-hints.json` when present, plus
  a compact account picker when the file lists several accounts. SSO remains a secondary
  action. The `junctura-console` Keycloak client enables the password grant for internal
  environments only; production realms should disable `directAccessGrantsEnabled`.

- **Context fixtures:** the example seed enrolls applications, publishes
  example capabilities, and creates five provider-to-consumer trust relationships
  through the real propose/approve/activate Trust API with separate owner and
  approver identities. It then writes deterministic, entirely fictional
  `benh-nhan`, `chuyen-tuyen`, `don-thuoc` records and referral objects through
  the real v2 API. Idempotent, no direct database data writes, no secrets in
  output.

- **Audit event listing:** `GET /v1/audit-events` returns the caller tenant's protected audit
  events, newest first, filtered by `since`/`until` with `limit` (max 100) and an opaque
  `cursor`. Management principals with `audit.read` only; read-only, `no-store`, backed by
  the existing `core.audit_query` (no migration). Documented as `listAuditEvents`.

- **SDK on npm:** `sdk/node` is published as `@junctura/server-client` (Apache-2.0,
  with npm provenance) by the `Publish SDK` workflow on a `sdk-vX.Y.Z` tag, so Layer 2
  applications install it instead of copying it. New `redeemTicket()` and
  `inputDigest()` for capability providers; `ExecutionContext` types now include
  `emergency` and `justification`.
- **Internal capability providers:** C4A/C4B can call Layer 2 services that run next
  to the platform. Exact `https://*.internal` origins only, private (RFC 1918 / ULA)
  addresses only, TLS verified solely against the operator's provider CA; all other
  invocation controls unchanged. Configured with `C4A_INTERNAL_PROVIDER_ORIGINS`,
  `C4B_INTERNAL_PROVIDER_ORIGINS` and `PROVIDER_CA_FILE`, plus `compose.providers.yaml`.
- `npm run provider:pki -- <name>...`: dependency-free local provider CA and server
  certificates (ECDSA P-256) in the Git-ignored `.junctura/pki`.
- TLS verification failures such as an unknown issuer are reported as `tls_error`.
- **Purpose-bound calls and "who accessed my data"** (migration 020): C4A requests may
  carry `context: { purpose, dataSubject }`, bound into the idempotent request, sealed
  into the audit chain (`execution.subject_accessed`, subject only as SHA-256) and passed
  to the provider on redemption. `GET /v1/me/data-access` lists, for the signed-in person
  only, the calls that named them. The SDK `execute()` accepts the context.
- **Data subject consent and emergency access** (migration 021): calls that name a
  person need that person's active consent for the consumer, capability and purpose,
  re-checked at ticket redemption; people grant, list and revoke consents at
  `/v1/me/consents`. Emergency (break-glass) calls with a justification skip consent,
  are sealed (`execution.emergency_access`), shown to the person and reviewed by
  `trust.approve` administrators at `/v1/emergency-accesses` (at most five pending per
  consumer).

## 0.1.0 — Layer 1 release (2026-11-04)

First public release of the Junctura DX-OS Layer 1 platform for OLP'26: a headless
core that lets independent applications share data and capabilities with explicit,
expiring, revocable and audited permission.

### Platform
- Five headless Foundation services behind one Nginx gateway: Keycloak SSO,
  PostgreSQL/PostgREST with row-level security, SeaweedFS with ClamAV ingress
  scanning, Flowable workflows and OpenBao secrets.
- Capability Services: application registration with independent approval, expiring
  resource shares, C1 Registry, C2 cross-app trust, C3 compatibility resolver,
  opt-in C4A invocation and C4B composition, and protected audit.
- **Tamper-evident audit** (migration 018): per-tenant SHA-256 hash chain over the
  protected audit log and `POST /v1/audit-events/verify` (requires `audit.read`).
  Detects modified, deleted, reordered and truncated sealed events; never seals over
  a broken chain.
- **Trust graph** (migration 019): read-only `GET /v1/trust/graph` returns the tenant's
  applications and direct grants with effective state and expiry (administrators see
  the tenant, writers only providers they own).
- Gateway JSON access log with request IDs (paths only, no query strings or headers).

### Console
- **Capability sharing** screen with an interactive trust graph: state filters,
  expiring-soon hints and one-click revocation with a required reason.
- **Verify integrity** card on the Security screen for the audit hash chain.
- Capability screens now reflect the implemented C1–C4B modules instead of the old
  "planned" roadmap; Console, SDK and platform share version 0.1.0.

### Operations and developer experience
- `npm run app:enroll -- <name>`: one-command local enrollment of a Layer-2 backend
  application with separated demo owner/approver and an ignored per-app env file.
- `npm run backup` / `npm run restore`: checksummed backups of the identity, data and
  workflow databases and the object volume; restore verifies, takes a safety backup,
  recreates databases with original ACLs/RLS and restarts the stack.
- Local demos through the real Gateway: `npm run trust:demo` (four sample apps, three
  published capabilities, active, expiring, pending and revoked grants; `-- token`
  prints an approver token for the Console) and `npm run audit:demo` (verify, tamper,
  restore). Shared demo identity helpers live in `scripts/lib/demo-stack.mjs`.
- Packaging accepts final semantic versions and writes a reproducible `.tar.gz` with
  its own SHA-256 sidecar; `release:verify` checks both. GitHub Release steps documented.
- Issue templates for bugs and tasks.
- Every tracked file that can hold a comment now carries an inline SPDX header
  (Markdown, HTML, SVG, TypeScript config, ignore files); `npm run check` enforces it and
  REUSE.toml covers only comment-hostile files. README explains the license and its terms.

### Project
- **Renamed from Rosetta to Junctura DX-OS** (Latin for "joint") before the first
  release, everywhere: code, SDK (`createJuncturaClient`), settings (`JUNCTURA_*`),
  database names and roles (`junctura_*`), Keycloak realm `junctura`, capability URNs
  (`urn:junctura:`), Compose project `junctura`, Console branding and J monogram logo.
  Pre-release local installations are recreated on the next `npm run local:up`
  (new Compose project and volumes; old `rosetta` volumes are left untouched).
  Migration checksums, contract digests and fixtures were regenerated for the new names.
- Vietnamese product README with architecture, security model, quick start and API
  overview; the full English reference is `docs/README_EN.md`, and
  `docs/OLP_REQUIREMENTS.md` maps the contest requirements.
- Internal engineering notes renamed to `ENGINEERING_HISTORY.md` and
  `IMPLEMENTATION_BACKLOG.md`.

### Known issues
- Upstream container images carry unresolved advisories recorded in
  [docs/SECURITY_REVIEW.md](docs/archive/SECURITY_REVIEW.md).
- Loopback-only local installation; production deployment, TLS termination and HA are
  out of scope for this release. Human delegation is not implemented.

## 0.1.0-rc.1 — local candidate preparation (2026-11-02)

- Preserve the implemented five Foundation services and opt-in bounded C1–C4B.
- Reject missing historical migration files and duplicate versions before applying SQL;
  preserve migration bytes 001–017 and existing checksum/lock/drift controls.
- Check side-effect module imports and close workers on listener startup errors.
- Upgrade development-only Vitest to 4.1.12 after Node/Vite compatibility assessment.
- Generate grouped local configuration, provide doctor and start/stop/status commands,
  and require configured Foundation readiness in the host healthcheck.
- Add a dependency-free server-side Node ESM client and executable synthetic example.
- Improve operator/developer onboarding and Console links; preserve upstream UI notices.
- Prepare allowlisted source archives, exact source manifests, checksums and release guides.
- Record dependency/container scan findings honestly; production and final publication
  remain deferred. See docs/SECURITY_REVIEW.md and implementation status for open gates.

Earlier implementation history and exact verification checkpoints remain in
[the engineering history](docs/archive/architecture/ENGINEERING_HISTORY.md) and Git.
