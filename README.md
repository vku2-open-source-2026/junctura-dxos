<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

<div align="center">

<img src="console/public/favicon.svg" alt="Junctura" width="88" height="88">

# Junctura DX-OS

**Nền tảng lõi nguồn mở để các ứng dụng chia sẻ dữ liệu và năng lực với nhau — có cấp quyền, thu hồi và kiểm chứng.**

[![Foundation checks](https://github.com/vku2-open-source-2026/junctura-dxos/actions/workflows/ci.yml/badge.svg)](https://github.com/vku2-open-source-2026/junctura-dxos/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.3.0-176B80.svg)](https://github.com/vku2-open-source-2026/junctura-dxos/releases)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![REUSE compliant](https://img.shields.io/badge/REUSE-compliant-18877A.svg)](REUSE.toml)

[Server demo](https://junctura.studio) · [Video demo](#video-demo-kỹ-thuật) · [Giới thiệu](#giới-thiệu) · [Kiến trúc](#kiến-trúc) · [Bắt đầu nhanh](#bắt-đầu-nhanh) · [API](#api-chính) · [Tài liệu](#tài-liệu) · [Lộ trình](#lộ-trình) · [English](docs/README_EN.md)

</div>

---

## Giới thiệu

Trong một tổ chức, mỗi phòng ban thường vận hành phần mềm riêng. Mỗi phần mềm tự xây lại đăng nhập, lưu trữ, phân quyền và quy trình duyệt; dữ liệu trở thành những ốc đảo. Khi một ứng dụng cần dữ liệu hay chức năng của ứng dụng khác, người ta lại viết thêm một kết nối riêng — khó kiểm soát ai được dùng gì, đến khi nào.

**Junctura** là tầng nền tảng dịch vụ lõi (headless PaaS) của kiến trúc DX-OS, giải quyết bài toán đó theo hai lớp:

- **Foundation** — những dịch vụ mọi ứng dụng đều cần, xây một lần và dùng chung: định danh/SSO, cổng API, dữ liệu có cấu trúc, lưu trữ tệp và động cơ quy trình.
- **Capability** — mỗi ứng dụng giữ dữ liệu và nghiệp vụ của riêng mình nhưng có thể **công bố chức năng**; ứng dụng khác **được cấp quyền** để gọi; Junctura **kiểm tra, thực thi và ghi vết** từng lần gọi; chủ sở hữu **thu hồi** bất cứ lúc nào.

> *Junctura* — tiếng Latin nghĩa là “mối nối”: nơi các ứng dụng độc lập gặp nhau.

### Ví dụ

Đơn vị A dùng App X và Đơn vị B dùng App Y. App X công bố năng lực `view-record`. App Y gọi năng lực sau khi được cấp quyền, mỗi lượt gọi đều có nhật ký. Hai đơn vị cũng có thể dùng chung App X, với dữ liệu tách theo đơn vị trong token.

Các gói ngành và ứng dụng ở repo riêng.

## Video demo kỹ thuật

<!-- TODO: nhúng video khi đã quay xong. Đặt bản đầy đủ tại demo/junctura-dxos-demo.mp4 và bản ngắn
     tự chạy trên GitHub tại demo/junctura-dxos-demo.gif, rồi thay dòng "Video đang được thực hiện"
     bằng ảnh GIF kèm liên kết tới tệp mp4. Xem demo/README.md. -->

*Video đang được thực hiện.* Nội dung dự kiến, chạy trên server demo [junctura.studio](https://junctura.studio):

1. **Đăng ký và phê duyệt ứng dụng** qua Console, người duyệt độc lập.
2. **Công bố và cấp quyền chức năng** giữa hai ứng dụng, rồi gọi bằng vé dùng một lần.
3. **Thu hồi quyền**: lần gọi lại bị từ chối.
4. **Nhật ký kiểm toán**: sửa lén một sự kiện thì bị phát hiện (`npm run audit:demo`).
5. **Tìm kiếm và an toàn tệp**: tệp nhiễm mã độc bị chặn trước khi công bố.

Kịch bản đầy đủ và hướng dẫn quay: [demo/README.md](demo/README.md).

## Tính năng nổi bật

**Nền tảng dùng chung**
- Đăng nhập một lần qua OIDC (Keycloak), vai trò đọc/ghi, cô lập theo tenant.
- Một cổng API duy nhất: xác thực mọi request ngay tại cổng, giới hạn tần suất, gắn request-id.
- Dữ liệu có cấu trúc với phân quyền theo từng dòng (Row-Level Security) cho từng tenant và từng ứng dụng.
- Lưu trữ tệp, mọi tệp được quét mã độc trước khi nhận.
- Quy trình nghiệp vụ BPMN, chống chạy trùng bằng idempotency key.

**Chia sẻ năng lực có kiểm soát**
- Chia sẻ từng bản ghi/tệp cho ứng dụng khác: chỉ đọc, có hạn dùng, thu hồi được.
- Danh mục năng lực (Capability Registry) với hợp đồng đầu vào/đầu ra có phiên bản.
- Cấp và thu hồi quyền giữa các ứng dụng, phê duyệt bởi người độc lập với người yêu cầu.
- **Sơ đồ tin cậy (Trust Graph)** trên Console: thấy ngay ứng dụng nào đang được dùng chức năng nào của ứng dụng nào, trạng thái và hạn dùng, thu hồi chỉ bằng một cú bấm.
- Gọi chức năng của ứng dụng khác (C4A) hoặc ghép nhiều chức năng thành một quy trình (C4B).
- Nhật ký kiểm toán được bảo vệ: ứng dụng không thể sửa hay xóa dấu vết, và mọi sự kiện được niêm phong bằng **chuỗi băm SHA-256** — sửa, xóa hay đổi thứ tự một sự kiện là bị phát hiện ngay.

**Vận hành và phát triển**
- Khởi động toàn bộ hệ thống, đăng ký ứng dụng mới, sao lưu và khôi phục — mỗi việc một lệnh.
- Nhật ký truy cập dạng JSON tại cổng API, truy vết từng request bằng request-id.
- OpenAPI 3.1 cho mọi API, Node SDK không phụ thuộc thư viện ngoài.
- Console quản trị song ngữ Việt/Anh.
- Bí mật quản lý bằng OpenBao; migration cơ sở dữ liệu có checksum chống sửa lén.

## Kiến trúc

Ba tầng, đọc từ trên xuống: ứng dụng gọi xuống nền tảng, mọi lời gọi đều đi qua một cổng duy nhất.

```mermaid
flowchart TB
  classDef layer fill:#eef6f8,stroke:#176B80,stroke-width:1.5px,color:#10303a
  classDef gate fill:#fff4e0,stroke:#c77a00,stroke-width:1.5px,color:#3a2600
  classDef core fill:#e8f5ee,stroke:#18877A,stroke-width:1.5px,color:#0f3a33
  classDef side fill:#f4f4f4,stroke:#777,stroke-dasharray:4 3,color:#222

  T3["<b>Tầng 3 · Ứng dụng và gói ngành</b><br/>nghiệp vụ chuyên ngành, repo riêng, cắm-rút"]:::layer
  T2["<b>Tầng 2 · Không gian làm việc dùng chung</b><br/>giao diện người dùng cuối · @junctura/ui · junctura-workspace"]:::layer
  GW["<b>Cổng API</b> (Nginx)<br/>kiểm tra token · giới hạn tần suất · request-id<br/><i>điểm duy nhất mở ra ngoài</i>"]:::gate
  CORE["<b>Tầng 1 · Junctura Core</b> (headless, không chứa nghiệp vụ)<br/>Registry · Cross-App Trust · Invocation · Composition · Protected Audit"]:::core
  FND["<b>Foundation</b> · dịch vụ nền, chỉ nằm trong mạng nội bộ<br/>Định danh · Dữ liệu · Tệp · Quy trình · Bí mật · Tìm kiếm"]:::core
  CON["Console quản trị<br/>chỉ xem + duyệt quyền truy cập"]:::side

  T3 --> T2
  T2 --> GW
  T3 -. "gọi trực tiếp, trong giới hạn" .-> GW
  CON --> GW
  GW --> CORE
  CORE --> FND
```

*Nét liền là lời gọi API; nét đứt là đường đi bị hạn chế. Đây là kiến trúc đích: repo này là Tầng 1 và Console, còn Tầng 2 và Tầng 3 ở repo riêng (Tầng 2 đang được xây dựng).*

### Bên trong Tầng 1

| Năng lực | Dịch vụ (đều là phần mềm nguồn mở) | Vai trò |
| --- | --- | --- |
| Định danh / SSO | Keycloak | Đăng nhập OIDC, cấp token cho người dùng và ứng dụng |
| Dữ liệu có cấu trúc | PostgreSQL + PostgREST | Bản ghi theo phiên bản, Row-Level Security, nhật ký kiểm toán nối chuỗi băm |
| Tệp | SeaweedFS + ClamAV | Lưu tệp; tệp chỉ được công bố sau khi quét sạch mã độc |
| Quy trình | Flowable | Động cơ BPMN, chỉ gọi qua REST |
| Bí mật | OpenBao | Bí mật của ứng dụng lúc chạy |
| Tìm kiếm | Typesense | Chỉ mục dẫn xuất, dựng lại được từ PostgreSQL; quyền luôn do PostgreSQL kiểm tra lại |
| Giám sát (tùy chọn) | Prometheus + Grafana | Số liệu và bảng điều khiển, chỉ mở trên loopback |

Chỉ cổng API mở ra ngoài; mọi dịch vụ khác nằm trong mạng nội bộ. Core chạy không quyền root trên hệ thống tệp chỉ đọc.

**Tầng 1 không chứa nghiệp vụ.** Lõi chỉ cung cấp năng lực dùng chung qua API. Quy trình, tên đơn vị, tên bộ dữ liệu và chức năng nghiệp vụ do gói ngành và ứng dụng Tầng 3 cung cấp khi chạy, nên tầng trên đổi nghiệp vụ mà không phải sửa lõi; `npm run check:neutral` chặn từ vựng nghiệp vụ lọt vào lõi.

Tầng 2 là [junctura-workspace](https://github.com/vku2-open-source-2026/junctura-workspace) — không gian năng lực số dùng chung, trung lập ngành: giao diện người dùng cuối, quản lý hồ sơ, công việc, bảng tin, danh bạ, thư viện `@junctura/ui` và đọc gói ngành. `junctura-workspace` đang được xây dựng. API hồ sơ, công việc, bảng tin và danh bạ cho Tầng 3 thuộc thiết kế đích. Các gói ngành và ứng dụng ở repo riêng. Ứng dụng Tầng 3 dùng Tầng 2 qua API của Workspace, dùng Tầng 1 trong giới hạn cho phép, và trao đổi với nhau chỉ qua vé dùng một lần của Tầng 1. Demo mức 2 và 3 là dự kiến. Chi tiết: [Mô hình ba tầng](docs/TIER_MODEL.md).

**Console là trang quản trị của lõi**, giống Supabase Studio hay Directus Data Studio: xem trạng thái nền tảng và duyệt **quyền truy cập**: duyệt hoặc thu hồi đăng ký ứng dụng, duyệt hoặc thu hồi quyền chia sẻ chức năng giữa các ứng dụng. Chức năng đã công bố, đồng ý của người dùng và truy cập ngoại lệ chỉ hiển thị để theo dõi (duyệt công bố và hậu kiểm truy cập ngoại lệ làm qua API). Console không chạy, hoàn thành, hủy hay duyệt **nghiệp vụ**. Tầng 2 xử lý quy trình quản trị dùng chung. Tầng 3 quyết định nghiệp vụ chuyên ngành. Core cung cấp cơ chế thực thi và phân quyền. Lõi chạy đầy đủ khi tắt Console. Chi tiết: [Kiến trúc](docs/ARCHITECTURE.md).

### Một lần chia sẻ năng lực diễn ra thế nào

```mermaid
sequenceDiagram
  participant A as Ứng dụng A (cung cấp)
  participant J as Junctura
  participant B as Ứng dụng B (sử dụng)
  A->>J: Công bố chức năng + hợp đồng có phiên bản
  A->>J: Cấp quyền cho B (người duyệt độc lập phê duyệt)
  B->>J: Gọi chức năng
  J->>J: Kiểm tra quyền, hợp đồng, hạn dùng
  J->>A: Chuyển lời gọi kèm vé ủy quyền dùng một lần
  A-->>J: Kết quả
  J-->>B: Kết quả (ghi vào nhật ký kiểm toán)
  A->>J: Thu hồi quyền
  B->>J: Gọi lại → bị từ chối
```

### Mô hình bảo mật

| Lớp | Cơ chế |
| --- | --- |
| Biên mạng | Chỉ cổng API công bố cổng ra ngoài; mọi dịch vụ khác nằm trên mạng Docker nội bộ. |
| Xác thực | Mọi request tới `/v1`, `/v2` được kiểm tra token OIDC ngay tại cổng (Nginx `auth_request`) trước khi tới Core. |
| Phân quyền | Vai trò đọc/ghi, ứng dụng phải được đăng ký và phê duyệt; quyền được xác định từ token đã xác minh, không tin header do client gửi. |
| Cô lập dữ liệu | Row-Level Security bắt buộc trong PostgreSQL theo tenant và theo ứng dụng sở hữu. |
| Phân tách nhiệm vụ | Người yêu cầu và người phê duyệt phải khác nhau cho ứng dụng, năng lực, quyền và quy trình ghép. |
| Tệp tải lên | ClamAV quét trước khi lưu; tệp nhiễm mã độc bị từ chối. |
| Bí mật | OpenBao giữ khóa và mật khẩu vận hành; không có bí mật trong mã nguồn. |
| Kiểm toán | Nhật ký được bảo vệ ở mức cơ sở dữ liệu, ứng dụng không thể sửa hay xóa; niêm phong bằng chuỗi băm SHA-256 theo tenant để phát hiện mọi can thiệp. |
| Container | Core chạy không quyền root, hệ thống tệp chỉ đọc, bỏ toàn bộ Linux capability. |

## Bắt đầu nhanh

### Thử ngay, không cần cài

Server demo công khai trả lời mà không cần đăng nhập:

```sh
curl -fsS https://junctura.studio/health
curl -fsS https://junctura.studio/identity/realms/junctura/.well-known/openid-configuration
```

Mở [junctura.studio](https://junctura.studio) để vào Console; tài khoản chỉ xem `demo` được gợi ý sẵn trên trang đăng nhập.

### Chạy trên máy của bạn

**Yêu cầu:** Docker Engine (hoặc Docker Desktop) với Docker Compose ≥ 2.20. Khuyến nghị RAM 16 GB (dành ≥ 8 GB cho Docker). Không cần cài sẵn Node.js.

```sh
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
```

Một lệnh này tải bản phát hành mới nhất vào thư mục `junctura`, dùng Node.js 24 có sẵn hoặc tự tải một bản riêng đã kiểm checksum, dùng image Core và Console dựng sẵn khi có, tạo `.env` với mật khẩu ngẫu nhiên, khởi động, tạo tài khoản và dữ liệu mô phỏng, kiểm tra sức khoẻ rồi in địa chỉ Console. Đổi cổng: `JUNCTURA_PORT=18080 JUNCTURA_CONSOLE_PORT=13000` đặt trước `bash`. Trên Windows, chạy trong WSL2.

Cài từ bản clone, hoặc chạy từng bước bằng npm khi đã có Node.js 24:

```sh
git clone https://github.com/vku2-open-source-2026/junctura-dxos.git
cd junctura-dxos
bash install.sh      # hoặc từng bước:
npm run setup        # tạo .env với mật khẩu ngẫu nhiên
npm run local:demo   # build, khởi động, tạo tài khoản và dữ liệu mô phỏng
npm run healthcheck  # kiểm tra các dịch vụ đã sẵn sàng
```

`local:demo` chạy `setup` khi thiếu `.env`, rồi `local:up`, `directory:provision`, `env:provision`, `demo:seed` và `demo:console`, và in địa chỉ Console. Login hints chỉ chứa tài khoản `demo` chỉ xem; mật khẩu của `production` nằm trong `.junctura/demo-accounts.json` (0600).

Hoặc dùng bản phát hành: tải `junctura-<phiên bản>.tar.gz` và tệp `.sha256` từ [Releases](https://github.com/vku2-open-source-2026/junctura-dxos/releases/latest), kiểm tra bằng `sha256sum -c junctura-<phiên bản>.tar.gz.sha256`, giải nén (`tar -xzf junctura-0.3.0.tar.gz`), vào thư mục `junctura-0.3.0` rồi chạy ba lệnh trên từ `npm run setup`.

| Địa chỉ | Dịch vụ |
| --- | --- |
| `http://127.0.0.1:8080` | Cổng API |
| `http://127.0.0.1:3000` | Junctura Console |

Lần chạy đầu cần tải image và bộ nhận diện mã độc của ClamAV (vài phút). Gặp lỗi: `npm run doctor`. Dừng mà vẫn giữ dữ liệu: `npm run local:down`. Sao lưu: `npm run backup`; khôi phục: `npm run restore -- backups/<thời-điểm> --yes` (xem [Vận hành](docs/OPERATIONS.md#backup-and-restore)).

### Đăng ký ứng dụng đầu tiên

```sh
docker compose -f compose.yaml -f infra/openbao/compose.bootstrap.yaml up -d --wait
npm run app:enroll -- lichhop --display-name "Lịch họp"
```

Lệnh đăng ký ứng dụng với phê duyệt độc lập và ghi thông tin chạy AppRole của ứng dụng vào
`.env.app.lichhop.local`. Core ghi thông tin kết nối Gateway và OIDC vào OpenBao khi kích hoạt.

### Gọi API từ ứng dụng

Ví dụ sau dùng SDK Node.js trong repo. Xem [hướng dẫn khởi động ứng dụng](docs/GETTING_STARTED.md#bootstrap-a-server-side-application).

```js
import { createAppBootstrap, createJuncturaClient } from "./sdk/node/index.mjs";

const loadBundle = createAppBootstrap({
  url: process.env.JUNCTURA_OPENBAO_URL,
  roleId: process.env.JUNCTURA_OPENBAO_ROLE_ID,
  secretId: process.env.JUNCTURA_OPENBAO_SECRET_ID,
});
const junctura = createJuncturaClient(await loadBundle());

const record = await junctura.createRecord("contacts", { name: "Nguyễn Văn A" });
const same = await junctura.getRecord("contacts", record.id);
```

Ứng dụng cung cấp năng lực dùng `junctura.redeemTicket(...)` để đổi vé trước khi xử lý ([hướng dẫn SDK](sdk/node/README.md)). Ứng dụng viết bằng ngôn ngữ nào cũng tích hợp được qua HTTP + JSON + OIDC; SDK chỉ là lựa chọn tiện lợi cho Node.js.

### Lệnh thường dùng

| Lệnh | Tác dụng |
| --- | --- |
| `npm run setup` | Tạo `.env` với mật khẩu ngẫu nhiên (chỉ chạy một lần) |
| `npm run local:demo` | Chạy demo cục bộ: `setup` (nếu cần), `local:up`, `env:provision`, `demo:seed`, `demo:console` |
| `npm run local:up` / `local:down` / `local:status` | Khởi động, dừng (giữ dữ liệu), xem trạng thái hệ thống |
| `npm run healthcheck` · `npm run doctor` | Kiểm tra sẵn sàng · kiểm tra lỗi cấu hình |
| `npm run app:enroll -- <tên>` | Đăng ký và phê duyệt một ứng dụng mới |
| `npm run trust:demo` · `-- token` | Tạo dữ liệu demo cho sơ đồ tin cậy (4 ứng dụng, 3 chức năng, 5 quyền) · in token người duyệt cho Console |
| `npm run audit:demo` · `-- tamper` · `-- restore` | Demo kiểm tra toàn vẹn nhật ký: kiểm tra, sửa lén một sự kiện, khôi phục |
| `npm run provider:pki -- <tên>…` | Tạo CA và chứng chỉ TLS cho dịch vụ cung cấp năng lực chạy nội bộ (Tầng 2/3) |
| `npm run backup` · `npm run restore -- <thư-mục> --yes` | Sao lưu · khôi phục toàn bộ dữ liệu |
| `npm run console` | Chạy Console ở chế độ phát triển |
| `npm run env:provision` | Tạo/cập nhật tài khoản `demo`/`production`, quyền Console và login hints (`demo` only); `demo:provision` là bí danh |
| `npm run demo:seed` | Nạp dữ liệu mô phỏng qua API thật; từ chối `production`, `tenant-a`, `tenant-b` |
| `npm run demo:console` | Build lại Console kèm login hints ([hướng dẫn](docs/OPERATIONS.md#public-demo-server)) |
| `npm test` · `npm run test:integration` | Kiểm thử đơn vị · kiểm thử tích hợp |

## API chính

Mọi API đi qua cổng `http://127.0.0.1:8080` và yêu cầu `Authorization: Bearer <token>` (trừ health và OIDC).

| Nhóm | Endpoint | Mô tả |
| --- | --- | --- |
| Định danh | `GET /v1/identity` | Danh tính đã xác minh: subject, tenant, vai trò |
| Dữ liệu | `GET·POST /v2/data/{collection}` · `GET·PATCH·DELETE /v2/data/{collection}/{id}` | Bản ghi JSON riêng của ứng dụng, cô lập bằng RLS |
| Tệp | `POST /v2/objects` · `GET·PUT·DELETE /v2/objects/{id}` | Tệp nhị phân riêng của ứng dụng, quét mã độc khi tải lên |
| Chia sẻ | `POST /v2/resource-shares` · `DELETE /v2/resource-shares/{id}` | Chia sẻ một bản ghi/tệp cho ứng dụng khác, có hạn dùng |
| Quy trình | `GET /v1/workflows/definitions` · `POST /v1/workflows/executions` | Khởi chạy, theo dõi, hoàn thành, hủy quy trình BPMN |
| Ứng dụng | `POST /v1/applications` · `POST /v1/approvals` | Đăng ký ứng dụng và phê duyệt độc lập |
| Thống kê | `GET /v1/applications/stats` | Số đếm và mốc thời gian theo tenant, chỉ cần `audit.read` |
| Năng lực | `GET /v1/capabilities` · `POST /v1/capabilities/{id}/versions` | Công bố và tra cứu năng lực có phiên bản |
| Cấp quyền | `POST /v1/trust/grants` · `POST /v1/trust/grants/{id}/revoke` | Cấp, kích hoạt và thu hồi quyền giữa ứng dụng |
| Đồng ý của tôi | `GET`/`POST /v1/me/consents` · `POST /v1/me/consents/{id}/revoke` | Người dân cho phép ứng dụng nào được gọi chức năng nào về mình, vì mục đích gì, đến khi nào; thu hồi tức thì |
| Truy cập ngoại lệ (break-glass) | `GET /v1/emergency-accesses` · `POST …/{id}/review` | Danh sách truy cập ngoại lệ không cần đồng ý và hậu kiểm (cần `trust.approve`) |
| Ai đã xem dữ liệu của tôi | `GET /v1/me/data-access` | Các lần gọi năng lực có liên quan đến người đang đăng nhập: cơ sở nào, lúc nào, mục đích gì |
| Sơ đồ tin cậy | `GET /v1/trust/graph` | Ứng dụng và quyền giữa chúng, kèm trạng thái và hạn dùng (cần `trust.write` hoặc `trust.approve`) |
| Thực thi | `POST /v1/capability-executions` · `POST /v1/compositions` | Gọi một năng lực hoặc chạy quy trình ghép nhiều năng lực |
| Kiểm toán | `POST /v1/audit-events/verify` | Niêm phong và kiểm tra toàn vẹn chuỗi băm nhật ký (cần quyền `audit.read`) |

Đặc tả đầy đủ: [Foundation OpenAPI](docs/contracts/foundation-api.openapi.json) (44 thao tác) và [Capability OpenAPI](docs/contracts/capability-api-v1.openapi.json).

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Định danh, SSO | Keycloak 26 |
| Cổng API | Nginx |
| Dữ liệu có cấu trúc | PostgreSQL 17, PostgREST |
| Lưu trữ tệp | SeaweedFS, ClamAV |
| Quy trình | Flowable 8 (BPMN 2.0) |
| Quản lý bí mật | OpenBao |
| Core, SDK | Node.js 24 (không phụ thuộc npm khi chạy) |
| Console | React, Vite, TypeScript |
| Đóng gói, CI | Docker Compose, GitHub Actions |

Phiên bản chính xác và giấy phép của từng thành phần: [THIRD-PARTY.md](THIRD-PARTY.md).

## Tài liệu

| | |
| --- | --- |
| [Bản đồ tài liệu](docs/README.md) | Tìm đúng tài liệu theo mục đích: hướng dẫn, tác vụ, tra cứu, giải thích |
| [Hướng dẫn bắt đầu](docs/GETTING_STARTED.md) | Cài đặt, đăng ký ứng dụng, gọi API, SDK |
| [Kiến trúc](docs/ARCHITECTURE.md) | Ba tầng, dịch vụ, ranh giới tin cậy, quyết định chính |
| [Mô hình ba tầng](docs/TIER_MODEL.md) | Vai trò từng tầng, repo theo tầng, luật gọi, lưu trữ, ba mức demo |
| [Core API](docs/CORE_API.md) · [OpenAPI](docs/contracts/foundation-api.openapi.json) | Route, quyền, payload, quy tắc retry, quy trình do ứng dụng cung cấp |
| [Nâng cấp 0.2.0 → 0.3.0](docs/UPGRADE-0.3.md) | Thay đổi phá vỡ, ví dụ request và checklist smoke test cho ứng dụng Tầng 3 |
| [Chia sẻ năng lực](docs/CAPABILITIES.md) | Đăng ký ứng dụng, registry, cấp quyền, gọi và ghép năng lực |
| [Bảo mật](docs/SECURITY.md) | Ranh giới tin cậy, phân quyền tài nguyên, kiểm toán, kết quả quét |
| [Vận hành](docs/OPERATIONS.md) · [Phát hành](docs/RELEASE.md) | Khởi động, bí mật, quét mã độc, sao lưu, server demo, đóng gói |
| [Console](docs/CONSOLE.md) | Trang quản trị: phạm vi, màn hình, thuật ngữ |
| [Phát triển](docs/DEVELOPING.md) | Quy trình đóng góp, module, migration, giấy phép |
| [Đối chiếu đề thi OLP'26](docs/OLP_REQUIREMENTS.md) | Yêu cầu của đề, thể lệ chấm và cách Junctura đáp ứng |
| [Tài liệu lưu trữ](docs/archive/README.md) | Ghi chép thiết kế và rà soát cũ, chỉ để tham khảo lịch sử |

## Cấu trúc thư mục

```text
src/            Junctura Core: xác thực, dữ liệu, tệp, quy trình, ứng dụng, năng lực
sdk/node/       Node SDK cho ứng dụng Tầng 2/3
console/        Junctura Console (React, Vite, TypeScript)
infra/          Cấu hình Keycloak, Nginx, PostgreSQL (migration), SeaweedFS, Flowable, OpenBao
scripts/        Cài đặt, kiểm tra, đăng ký ứng dụng, sao lưu, đóng gói phát hành
tests/          Kiểm thử đơn vị và hợp đồng HTTP
integration/    Kiểm thử tích hợp với dịch vụ thật
examples/       Ví dụ tích hợp qua HTTP và SDK
docs/           Kiến trúc, API, vận hành, bảo mật, đặc tả OpenAPI
```

## Kiểm thử

GitHub Actions chạy ở mỗi lần push: kiểm tra giấy phép SPDX/REUSE, kiểm thử đơn vị, build và khởi động toàn bộ hệ thống, rồi kiểm thử tích hợp với dịch vụ thật — định danh, dữ liệu, tệp, quy trình, chia sẻ năng lực, kiểm toán và khôi phục dữ liệu.

```sh
npm run check && npm test          # kiểm tra mã nguồn và kiểm thử đơn vị
npm run test:integration           # kiểm thử tích hợp
```

### Diễn tập cài từ gói nguồn

Gói nguồn `0.3.0` (cây ứng viên trên nền commit `2167687`) được giải nén và cài
trên máy Linux có 2 vCPU, 15.6 GiB RAM, Node.js 24 và Docker Compose. `setup` mất
0.5 giây, `doctor` mất 1.4 giây và `local:up` mất 313 giây đến khi Foundation
và Console sẵn sàng. `healthcheck` mất 1 giây. Cả 10 ca smoke tích hợp qua
trong 81 giây. Hạ stack mất 14 giây.

Quy trình tái hiện và định dạng báo cáo nằm trong [hướng dẫn phát hành](docs/RELEASE.md#fresh-isolated-installation).

## Lộ trình

- [x] **v0.1.0 — Tầng 1:** Foundation, chia sẻ năng lực (Registry, Trust, Invocation, Composition), kiểm toán, sao lưu/khôi phục, CI.
- [x] Nhật ký kiểm toán niêm phong bằng chuỗi băm SHA-256, kiểm tra toàn vẹn ngay trên Console.
- [x] Sơ đồ tin cậy (Trust Graph) giữa các ứng dụng trên Console, thu hồi quyền ngay trên sơ đồ.
- [x] **v0.2.0 — Console quản trị:** Console đọc hoàn toàn từ API thật (nhật ký kiểm toán, lưu lượng, người dùng, tổ chức, dữ liệu, tệp, quy trình), đăng nhập qua Keycloak.
- [ ] **v0.3.0 — Tầng 2 (junctura-workspace):** không gian năng lực số dùng chung — giao diện hồ sơ, công việc, bảng tin, danh bạ, thư viện `@junctura/ui`, trung lập ngành.
- [ ] **Tầng 3:** các gói ngành và ứng dụng ở repo riêng theo [mô hình ba tầng](docs/TIER_MODEL.md).
- [ ] Giám sát hệ thống (Prometheus, Grafana) và triển khai thử nghiệm trên Internet.

## Đóng góp

Mọi đóng góp đều được hoan nghênh. Báo lỗi và đề xuất tại [Issues](https://github.com/vku2-open-source-2026/junctura-dxos/issues); trước khi gửi Pull Request, đọc [hướng dẫn phát triển](docs/DEVELOPING.md). Commit theo chuẩn Conventional Commits và không bao giờ commit tệp `.env` hay khóa bí mật. Lịch sử thay đổi: [CHANGELOG.md](CHANGELOG.md).

## Giấy phép

Junctura là phần mềm tự do, phát hành theo [Apache License 2.0](LICENSE), một giấy phép nguồn mở được OSI phê chuẩn — Copyright 2026 Junctura Contributors. Bạn được dùng, sửa đổi và phân phối lại (kể cả cho mục đích thương mại), miễn là giữ lại thông báo bản quyền và giấy phép, ghi rõ các thay đổi; giấy phép cũng cấp quyền sử dụng bằng sáng chế liên quan và không kèm bảo hành.

<!-- REUSE-IgnoreStart -->
- Mỗi tệp mã nguồn đều ghi giấy phép bằng tiêu đề [SPDX](https://spdx.dev/) (`SPDX-License-Identifier: Apache-2.0`); các tệp không chứa được chú thích (JSON, dữ liệu) được khai báo trong [REUSE.toml](REUSE.toml). Dự án tuân thủ chuẩn [REUSE 3.3](https://reuse.software/), kiểm tra bằng `reuse lint`.
<!-- REUSE-IgnoreEnd -->
- Toàn văn giấy phép: [LICENSE](LICENSE) · thông báo bản quyền: [NOTICE](NOTICE).
- Thành phần bên thứ ba giữ giấy phép riêng, đều là giấy phép nguồn mở: các dịch vụ (Keycloak, PostgreSQL, PostgREST, Nginx, SeaweedFS, ClamAV, Flowable, OpenBao) chạy như chương trình độc lập trong container chính thức, không chép hay sửa mã nguồn của chúng; thư viện đóng gói vào Console chỉ dùng MIT/ISC. Danh sách, phiên bản và nghĩa vụ tại [THIRD-PARTY.md](THIRD-PARTY.md).
