<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# OLP 2026 requirements

Competition requirements, current Junctura coverage and submission checklist.

## Đối chiếu nhanh (tiếng Việt)

| Yêu cầu của đề | Junctura đáp ứng bằng |
| --- | --- |
| Định danh, đăng nhập một lần (SSO) | Keycloak (OIDC, PKCE), vai trò `core-reader` / `core-writer` |
| Cổng API (API Gateway) | Nginx: một cửa duy nhất, kiểm tra token qua `auth_request`, giới hạn tần suất |
| Quản trị dữ liệu có cấu trúc | PostgreSQL + PostgREST, Row-Level Security, migration có checksum |
| Quản trị dữ liệu phi cấu trúc | SeaweedFS; tệp vào vùng cách ly, ClamAV quét sạch rồi mới công bố |
| Động cơ luồng công việc | Flowable REST (BPMN), idempotency key chống chạy trùng |
| Headless, không giao diện người dùng | Core chỉ cung cấp API; Console là công cụ quản trị tách riêng |
| Zero-Trust, an toàn thông tin | Xác thực tại cổng, cô lập tenant/ứng dụng, OpenBao, audit được bảo vệ |
| Sao lưu và khôi phục | Kiểm thử `pg_dump`/`pg_restore` cô lập, kiểm tra lại RLS và audit |
| Ít nhất một ứng dụng Tầng 2 trong H-P-D-I | [junctura-workspace](https://github.com/vku2-open-source-2026/junctura-workspace) (repo riêng): không gian làm việc dùng chung, trung lập ngành, có giao diện người dùng cuối, thư viện `@junctura/ui`; giao diện end-to-end đã chạy được (v0.6.x). Các gói ngành và ứng dụng ở repo riêng |
| Tầng trên đổi nghiệp vụ không ảnh hưởng tầng nền | Lõi trung lập miền: quy trình nghiệp vụ do ứng dụng cấp khi triển khai, Console không ghi cứng tên nghiệp vụ, `npm run check:neutral` chặn từ vựng nghiệp vụ trong CI |

## Bản ứng viên 0.3.0 (30/11/2026)

- Commit gốc: `2167687`; gói nguồn dựng từ cây ứng viên trên nền commit này.
- Gói `junctura-0.3.0.tar.gz`, SHA-256 `88375fbd6e5d48dbf626b0c5ab29b1da13d9e538ef3e5c3ca7c401f4de7c1a89`; dựng bằng `release:package` và qua `release:verify` với 611 tệp nguồn được phép.
- Máy: 2 vCPU, 15.6 GiB RAM, Node.js 24.22.2 và Docker Compose; cài trong thư mục tạm mới với tên Compose riêng.
- Thời gian: `setup` 0,5 giây; `doctor` 1,4 giây; `local:up` 313 giây; `healthcheck` 1 giây; 10 ca smoke tích hợp 81 giây; hạ stack 14 giây.
- Kết quả: healthcheck qua, cả 10 ca smoke qua, README của gói không cần sửa bước nào; stack đã hạ và không sửa nội dung the shared working copy.

## Bản phát hành 0.4.0 (03/12/2026)

- Commit phát hành: `5cac929c770ed2c2ddd2a809f371c23d4d85ff68` (tag `v0.4.0`).
- Gói `junctura-0.4.0.tar.gz`, SHA-256 `c102abd197bf162d8cc31b23e2d3bc8c8247a74b99df7038dfe5f590084f3df0`; dựng bằng `release:package`, qua `release:verify` với 646 tệp nguồn được phép.
- Máy: Linux, Node.js 24.22.2, Docker Compose; cài vào thư mục mới với tên project và cổng riêng, tách khỏi stack đang chạy.
- Cài từ gói theo README (`sha256sum -c`, giải nén, `npm run setup`, `npm run local:demo`, `npm run healthcheck`): `local:demo` mất 3 phút 7 giây; healthcheck qua; Console và Gateway trả 200; `.junctura/demo-accounts.json` có quyền 0600.
- Cài bằng lệnh một dòng của README (`curl … | bash`) từ bản phát hành: hoàn tất sau 2 phút 40 giây, Console và Gateway trả 200.
- Chưa thực hiện: chuyển tenant thực tế và quay lui (xem mục sau); công cụ hiện chỉ lập kế hoạch đọc.

## Diễn tập chuyển tenant (30/11/2026)

**Môi trường.** Worktree `jx-dx-final`, Compose project `jx-dx-final`, Gateway
`http://127.0.0.1:18080`, tenant nguồn `demo`, tenant đích `demo-moi` (tên hiển thị
"Đơn vị mới"). Stack thử riêng của worktree; không dùng stack chung và không đụng
thư mục làm việc chung.

**Dữ liệu mẫu.** Tạo qua API thật và công cụ có sẵn trên stack cô lập:

- `npm run demo:seed`: 4 ứng dụng, 3 năng lực đã công bố, 5 grant, 21 bản ghi,
  3 tệp, cùng các sự kiện audit tương ứng.
- `npm run tenant:rehearsal-seed` (script `scripts/tenant-rehearsal-seed.mjs`,
  chạy lại được): một người dùng thử có `subjectId` đã xác minh, 1 binding,
  1 đồng thuận năng lực.
- Cùng script trên: một quy trình kỹ thuật `junctura_checkpoint` start `201`,
  complete `200`; Flowable ghi 1 process instance, 1 task instance, 5 activity
  instance, 1 deployment và 1 process definition.
- Tổng điều tra nguồn: 18 bảng Core/Postgres có dữ liệu (67 hàng chuyển được,
  49 sự kiện audit được giữ nguyên), 5 bảng Flowable (9 hàng), 1 nhóm tenant
  Keycloak. Đích `demo-moi` trống, không xung đột.

**Lệnh và thời gian.**

| Bước | Lệnh | Thời gian | Kết quả |
| --- | --- | --- | --- |
| Dựng stack | `flock /tmp/jx-stack.lock bash scripts/dev-stack.sh up` | khoảng 3 phút 42 giây từ lúc tạo `.env` đến healthcheck | PASS |
| Nạp dữ liệu mẫu | `directory:provision`, `env:provision`, `demo:seed`, `tenant:rehearsal-seed` | `demo:seed` 49,5 giây; rehearsal seed 3,8 giây (lần hai 3,0 giây) | PASS |
| Preflight | `tenant:preflight --from demo --to demo-moi --name "Đơn vị mới"` | 0,97–1,15 giây | PASS, `conflicts: []` |
| Lập kế hoạch chuyển | `tenant:transfer-rehearse --from demo --to demo-moi --name "Đơn vị mới" --project jx-dx-final --report …` | 2,64–4,04 giây | Trả mã 2; kế hoạch chỉ đọc, `complete: false` |
| Hạ stack | `flock /tmp/jx-stack.lock bash scripts/dev-stack.sh down` | 15 giây | PASS |

**Đối chiếu từng hạng mục.**

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Điều tra dữ liệu nguồn | PASS | 21 bản ghi, 3 tệp, 1 consent, 1 workflow, 49 audit; không có xung đột đích |
| Đăng nhập nguồn | PASS | Phiên chủ sở hữu và người dùng thử đăng nhập được; token không bị in |
| Quyền nguồn | PASS | Role đọc/ghi cho phép tạo consent, start và complete checkpoint |
| Chuỗi audit nguồn | PASS | `chainIntact: true`; 49 sự kiện; fingerprint khác giữa các stack do event ID/thời gian |
| Tệp nguồn | PASS | 3 digest SHA-256 được ghi nhận; không di chuyển byte nguồn |
| Workflow nguồn | PASS | Start `201`, complete `200`; 9 hàng Flowable được phân loại chuyển được |
| Đồng thuận nguồn | PASS | Tạo consent `201`; 1 hàng được phân loại chuyển được |
| Sẵn sàng Gateway | PASS | `/health` và `/ready` trả sẵn sàng qua loopback |
| Chuyển dữ liệu sang `demo-moi` | FAIL | BLOCKED: công cụ hiện tại chỉ lập kế hoạch đọc; `execution: "not-executed"` |
| Đăng nhập/quyền tenant đích | FAIL | BLOCKED: tenant đích chưa được tạo; không có bằng chứng Keycloak đích |
| Đối chiếu dữ liệu đích | FAIL | BLOCKED: không có bản sao đích để so sánh |
| OpenBao | FAIL | BLOCKED: công cụ không đọc/ghi secret và không có bản sao lưu OpenBao |
| Tìm kiếm đích | FAIL | BLOCKED: chỉ mục theo tenant do worker dựng lại; không kiểm tra đồng bộ được |
| Quay lui | FAIL | BLOCKED: chưa có chuyển thực tế để quay lui; cổng khôi phục chưa chạy |

**Kết luận.** Phần trinh sát, tạo dữ liệu mẫu và đối chiếu phía nguồn đạt. Việc
**chuyển tenant thực tế và quay lui chưa được thực hiện**: `scripts/tenant-transfer.mjs`
là công cụ chỉ đọc, luôn trả `complete: false` và liệt kê các cổng còn thiếu. Không
có kết quả chuyển/khôi phục nào được ghi nhận là thành công.

**Công cụ còn thiếu (theo báo cáo).**

1. Dựng bản sao lưu/khôi phục đã xác minh trong sandbox mới và thực thi staging
   với quay lui cho từng lần ghi.
2. Thu thập bằng chứng OpenBao và binding/đăng nhập Keycloak trong test cô lập có
   kiểm soát; hiện không đổi token và không đọc secret.
3. Chứng minh tương tác guard trên bản ghi lưu trữ và subject binding (dữ liệu mẫu
   có 1 binding nên `postgresCore` bị chặn).
4. Kiểm tra cập nhật thuộc tính thành viên/mapper Keycloak và danh tính đích.
5. Xác nhận chỉ mục tìm kiếm được dựng lại cho tenant đích.
6. Chạy diễn tập quay lui phối hợp trong sandbox mới và đối chiếu lại mọi kho.

## Hoàn thiện Tầng 1

Các hạng mục đã xong và có bằng chứng trong tài liệu vận hành:

- [x] Sao lưu/khôi phục theo từng ứng dụng: bao phủ bản ghi, tệp, hàng đợi và
  bằng chứng audit; từ chối trạng thái sống không hỗ trợ trước khi sao lưu/khôi
  phục (PR #118). Xem [Vận hành](OPERATIONS.md#application-backup-and-restore).
- [x] Ghi audit tự động cho thao tác dữ liệu đã commit và hoàn thành quy trình
  (PR #106). Xem [Core API](CORE_API.md#internal-protected-audit-contract).
- [x] Tương quan request trong sự kiện audit cấp/thu hồi grant và assignment
  (PR #97, migration 075). Xem [Bảo mật](SECURITY.md#audit).

## Official references

- [Problem statement](https://vfossa.vn/tin-tuc/de-thi-phan-mem-nguon-mo-olp-2026-798.html): minimum capabilities (§3), technical principles (§4), submission/demo (§§5–6).
- [Rules and scoring](https://vfossa.vn/tin-tuc/the-le-olp-phan-mem-nguon-mo-nam-2026-760.html): participation, schedule and Parts I–II.

Verify the latest organizer announcements before submission. The references, not this summary, are authoritative.

## Product scope

- Layer 1: reusable, **headless** PaaS Core. Minimum capabilities: (1) Identity/SSO, (2) API Gateway, (3) structured data management, (4) unstructured data management, (5) workflow engine.
- Layer 2: at least **one functional GUI application** in H/P/D/I that uses the Core.
- Open-core means independently reusable services, not simply a single application's backend split into folders.
- Technology examples in the problem are **references, not required brands**.

Layer 2 is `junctura-workspace`, the shared workspace with an end-user GUI and `@junctura/ui`. Sector packs and applications live in separate repositories. Layer 3 apps use Layer 2 APIs and a limited part of Layer 1 with their own identity; see [TIER_MODEL.md](TIER_MODEL.md). Applications are migrating their data to Layer 1. When complete, Layer 2 and Layer 3 applications must store business state through the Core API. The end-to-end GUI experience is being completed for the submission round; the operator Console does not satisfy Layer 2.

See [architecture](ARCHITECTURE.md), [Core API](CORE_API.md), [capabilities](CAPABILITIES.md) and [Console](CONSOLE.md).

## Technical principles

Problem §4's four principles are mapped alongside authorization, secrets and data-management boundaries below.

| Principle | Current Junctura mapping | Limit / out of scope |
| --- | --- | --- |
| Governance / governed data flows | Keycloak, Core authorizer, PostgreSQL RLS, application enrollment, resource shares, capability grants and execution/audit history | No general data-lineage or report-quality automation. |
| Zero trust | Live token checks; tenant/app identity from verified tokens; private provider networks; fail-closed readiness | Local Compose controls; public TLS/WAF and device posture are not established. |
| CI / GitOps | GitHub Actions checks source, licenses, packaging, containers and integrations on `main` pushes and pull requests | No GitOps desired-state reconciliation or automatic disaster recovery. |
| Data lifecycle / speed separation | Separate providers, versioned object pointers, tombstones, workflow history and isolated SQL restore tests | No OLTP-to-historical analytical flow or automatic object reclamation; coordinated full-store recovery remains unproven. |
| Malware scanning / quarantine | ClamAV on the internal scanner network; object uploads follow quarantine → scan → publish; scanner failures deny publication | Object ingress only; quarantine cleanup is best-effort. |
| Secrets | OpenBao KV and Compose bootstrap credentials kept outside Git | No production auto-unseal or HA. |
| IT/OT convergence | IT/backend PaaS for independent applications | OT/ICS gateways, sensor integration and digital twins are outside current scope. |
| Lakehouse | Structured JSON records and object bytes behind authorized APIs | No lakehouse, analytical catalog or query engine is implemented. |

Object scanning, secrets and recovery procedures: [operations](OPERATIONS.md). Authorization and protected audit: [security](SECURITY.md).

## Source openness and submission

- Publish project source in an accessible Internet repository under an OSI-approved license, with compatible rights to distributed components.
- Maintain versioned source releases, reproducible source-build instructions, documented dependencies, [README](../README.md), [change history](../CHANGELOG.md), and public issue tracking; see [setup](GETTING_STARTED.md) and [development](DEVELOPING.md).
- Junctura uses Apache-2.0, `LICENSE`, `NOTICE` and per-file SPDX/REUSE metadata; full bundled-asset license review remains a release obligation.
- Submit team/member, lecturer and source-repository details plus the rights declaration by email, as specified in problem §§5–6.
- Participation: ≤3 members per team plus one supervisor; ≤2 teams per institution, registered through the institution.

Scoring: **50 points FOSS/project practices (Part I) + 50 points product quality (Part II)**.

**Note:** Rules part I (50 points) deducts for: no web/open VCS use; missing per-file license, conflicting licenses, missing license notice or full text; no versioned release or a closed archive format; missing build instructions, manual edits in source, closed or self-made build tools, location-bound builds; bundled or modified dependencies; missing bug tracker, changelog or README. Re-check each item against the official rules before the final release.

The rules list ZIP among penalized archive examples; this is a scoring instruction, not a technical classification of ZIP. Junctura ships **tar.gz + SHA-256**; see [release publishing](RELEASE.md#publishing-a-github-release).

## Schedule

- Submission: **2026-12-06 17:00 Vietnam time**, by email (problem §§5–6).
- Source review: **2026-12-07 to 2026-12-09** (rules).
- Final demonstration: **2026-12-10**; awards: **2026-12-11** (rules).
- Prepare a **15-minute presentation with a runnable demo** (problem §6).

## Pre-submission review

- [x] Confirm official rules, submission deadline, source review and final demo schedule.
- [x] Public repository, license and third-party notices in place.
- [x] A versioned release exists (Layer 1: `v0.1.0`, tar.gz with SHA-256; see [RELEASE](RELEASE.md#publishing-a-github-release)). Publish the next release before 2026-12-06.
- [x] Clone/build/run on a clean environment without editing source to configure it (CI builds and starts the stack on fresh `main`/PR runners; configuration lives in `.env`).
- [x] Only open-source tools are required to build and run (Docker Engine, Docker Compose, Node.js).
- [x] Required five Core capabilities work together.
- [x] Layer 1 is domain-neutral and the Console decides platform access only (`npm run check:neutral`).
- [ ] Layer-2 workspace GUI uses Core in an end-to-end scenario.
- [x] README, setup, architecture, dependency list, changelog, and issue tracker are usable.

## Remaining risks

- Complete a real Core-backed Layer-2 end-to-end GUI demo in the separate application repositories.
- Publish the next release before **2026-12-06**, with README download links matching its version and checksums.
- Complete the license/third-party inventory for all bundled assets and distributed artifacts; header checks alone do not establish redistribution rights.
- Prove coordinated full-store disaster recovery. Backup/restore tooling covers identity/data/workflow databases and object storage, but the tested SQL restore boundary does not prove cross-store consistency; OpenBao state and credentials require separate preservation.
