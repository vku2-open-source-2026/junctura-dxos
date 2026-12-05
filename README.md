<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

<div align="center">

<img src="console/public/favicon.svg" alt="Junctura" width="88" height="88">

# Junctura DX-OS

**Nền tảng lõi nguồn mở để các ứng dụng chia sẻ dữ liệu và năng lực với nhau — có cấp quyền, thu hồi và kiểm chứng.**

[![Foundation checks](https://github.com/vku2-open-source-2026/junctura-dxos/actions/workflows/ci.yml/badge.svg)](https://github.com/vku2-open-source-2026/junctura-dxos/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v0.5.0-176B80.svg)](https://github.com/vku2-open-source-2026/junctura-dxos/releases)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![REUSE compliant](https://img.shields.io/badge/REUSE-compliant-18877A.svg)](REUSE.toml)

[Server demo](https://junctura.studio) · [Video demo](#video-demo-kỹ-thuật) · [Giới thiệu](#giới-thiệu) · [Kiến trúc](#kiến-trúc) · [Bắt đầu nhanh](#bắt-đầu-nhanh) · [API](#api-chính) · [Tài liệu](#tài-liệu) · [English](docs/README_EN.md)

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
4. **Nhật ký kiểm toán**: sửa lén một sự kiện thì bị phát hiện (`npm run audit:chain`).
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

<p align="center">
  <a href="docs/images/architecture.svg"><img src="docs/images/architecture.svg" alt="Kiến trúc Junctura DX-OS: máy khách, Tầng 2 và Tầng 3 cắm vào một điểm nối (Caddy và cổng API), Core headless chia sẻ năng lực bằng vé một lần, dịch vụ nền tự chủ có giấy phép rõ ràng" width="100%"></a>
</p>

- **Tầng 1 · Junctura Core (repo này).** Nền tảng headless: không có giao diện người dùng cuối và không chứa nghiệp vụ. Mọi ứng dụng đi qua một cổng API duy nhất.
- **Tầng 2 · Không gian làm việc dùng chung.** [junctura-workspace](https://github.com/vku2-open-source-2026/junctura-workspace) là cổng làm việc cho người dùng cuối (đang xây dựng). **Console quản trị** cũng thuộc tầng này: nó nằm trong repo này để phát hành cùng Core, nhưng chỉ là một ứng dụng gọi API qua cổng như mọi ứng dụng khác. Core chạy đầy đủ khi tắt Console.
- **Tầng 3 · Nghiệp vụ ngành.** Gói ngành và ứng dụng ở repo riêng. Các ứng dụng không gọi thẳng nhau mà trao đổi qua vé dùng một lần của Tầng 1.

Chi tiết: [Mô hình ba tầng](docs/TIER_MODEL.md) · [Kiến trúc](docs/ARCHITECTURE.md) · [Bảo mật](docs/SECURITY.md).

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

Core và SDK dùng Node.js 24, không phụ thuộc gói npm khi chạy; Console dùng React, Vite, TypeScript; đóng gói bằng Docker Compose, CI bằng GitHub Actions. Phiên bản và giấy phép từng thành phần: [THIRD-PARTY.md](THIRD-PARTY.md).

Chỉ cổng API (sau proxy TLS) mở ra ngoài; mọi dịch vụ khác nằm trong mạng nội bộ. Core chạy không quyền root trên hệ thống tệp chỉ đọc.

### Một lần chia sẻ năng lực diễn ra thế nào

1. Ứng dụng A công bố chức năng kèm hợp đồng có phiên bản.
2. A cấp quyền cho ứng dụng B; một người duyệt độc lập phê duyệt.
3. B gọi chức năng. Junctura kiểm tra quyền, hợp đồng và hạn dùng, rồi chuyển lời gọi tới A kèm vé ủy quyền dùng một lần.
4. Kết quả trả về B và được ghi vào nhật ký kiểm toán.
5. A thu hồi quyền; B gọi lại thì bị từ chối.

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
npm run local:bootstrap   # build, khởi động, tạo tài khoản và dữ liệu mô phỏng
npm run healthcheck  # kiểm tra các dịch vụ đã sẵn sàng
```

`local:bootstrap` chạy `setup` khi thiếu `.env`, rồi `local:up`, `directory:provision`, `env:provision`, `local:seed` và `local:console`, và in địa chỉ Console. Login hints chỉ chứa tài khoản `demo` chỉ xem; mật khẩu của `production` nằm trong `.junctura/demo-accounts.json` (0600).

Để dựng Core từ mã nguồn phát hành, dùng phiên bản trong [manifest Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/suite.json). Với Core `0.6.0`, tải `junctura-0.6.0.tar.gz` và `junctura-0.6.0.tar.gz.sha256` từ [Releases](https://github.com/vku2-open-source-2026/junctura-dxos/releases) vào cùng thư mục. Sau đó chạy các lệnh sau trong thư mục tải về.

```sh
sha256sum -c junctura-0.6.0.tar.gz.sha256
tar -xzf junctura-0.6.0.tar.gz
cd junctura-0.6.0
npm run check:docs
npm run setup
npm run local:bootstrap
npm run healthcheck
```

Khi healthcheck đạt, mở Console để kiểm tra ứng dụng, quyền, quy trình và nhật ký. Dùng [Workspace](https://github.com/vku2-open-source-2026/junctura-workspace) để mở và xử lý hồ sơ liên đơn vị. [Hướng dẫn dựng Junctura Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md)

| Địa chỉ | Dịch vụ |
| --- | --- |
| `http://127.0.0.1:8080` | Cổng API |
| `http://127.0.0.1:3000` | Junctura Console |

Lần chạy đầu cần tải image và bộ nhận diện mã độc của ClamAV (vài phút). Gặp lỗi: `npm run doctor`. Dừng mà vẫn giữ dữ liệu: `npm run local:down`. Sao lưu: `npm run backup`; khôi phục: `npm run restore -- backups/<thời-điểm> --yes` (xem [Vận hành](docs/OPERATIONS.md#backup-and-restore)).

### Bước tiếp theo

- Đăng ký ứng dụng đầu tiên: [hướng dẫn cấp thông tin xác thực](docs/GETTING_STARTED.md#operator-tasks-issue-and-enroll-application-credentials).
- Gọi API bằng Node SDK: [khởi động ứng dụng phía máy chủ](docs/GETTING_STARTED.md#bootstrap-a-server-side-application) · [SDK](sdk/node/README.md).
- Mọi lệnh `npm run`: [bảng lệnh](docs/GETTING_STARTED.md#command-reference).

## API chính

Mọi API đi qua cổng `http://127.0.0.1:8080` và yêu cầu `Authorization: Bearer <token>` (trừ health và OIDC).

| Nhóm | Endpoint tiêu biểu |
| --- | --- |
| Dữ liệu | `GET·POST /v2/data/{collection}` · `GET·PATCH·DELETE /v2/data/{collection}/{id}` |
| Tệp | `POST /v2/objects` · `GET·PUT·DELETE /v2/objects/{id}` |
| Chia sẻ | `POST /v2/resource-shares` · `DELETE /v2/resource-shares/{id}` |
| Quy trình | `GET /v1/workflows/definitions` · `POST /v1/workflows/executions` |
| Năng lực và quyền | `GET /v1/capabilities` · `POST /v1/trust/grants` · `POST /v1/capability-executions` |
| Kiểm toán | `POST /v1/audit-events/verify` |

Đặc tả đầy đủ (route, quyền, payload): [Core API](docs/CORE_API.md) · [Foundation OpenAPI](docs/contracts/foundation-api.openapi.json) · [Capability OpenAPI](docs/contracts/capability-api-v1.openapi.json).

## Tài liệu

[Bản đồ tài liệu](docs/README.md) xếp mọi tài liệu theo mục đích đọc. Các tài liệu chính:

| | |
| --- | --- |
| [Hướng dẫn bắt đầu](docs/GETTING_STARTED.md) | Cài đặt, đăng ký ứng dụng, gọi API, bảng lệnh |
| [Kiến trúc](docs/ARCHITECTURE.md) · [Mô hình ba tầng](docs/TIER_MODEL.md) | Ba tầng, dịch vụ, ranh giới tin cậy, luật gọi |
| [Core API](docs/CORE_API.md) · [Chia sẻ năng lực](docs/CAPABILITIES.md) | Route, quyền, payload; registry, cấp quyền, gọi và ghép năng lực |
| [Bảo mật](docs/SECURITY.md) · [Vận hành](docs/OPERATIONS.md) · [Phát hành](docs/RELEASE.md) | Phân quyền, kiểm toán; sao lưu, server demo; đóng gói |
| [Phát triển](docs/DEVELOPING.md) · [Đóng góp](CONTRIBUTING.md) | Quy trình, module, migration, giấy phép |
| [Đối chiếu đề thi OLP'26](docs/OLP_REQUIREMENTS.md) | Yêu cầu của đề và cách Junctura đáp ứng |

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

## Đóng góp

Mọi đóng góp đều được hoan nghênh. Báo lỗi và đề xuất tại [Issues](https://github.com/vku2-open-source-2026/junctura-dxos/issues); trước khi gửi Pull Request, đọc [hướng dẫn phát triển](docs/DEVELOPING.md). Commit theo chuẩn Conventional Commits và không bao giờ commit tệp `.env` hay khóa bí mật. Lịch sử thay đổi: [CHANGELOG.md](CHANGELOG.md).

## Giấy phép

Junctura là phần mềm tự do, phát hành theo [Apache License 2.0](LICENSE), một giấy phép nguồn mở được OSI phê chuẩn — Copyright 2026 Junctura Contributors. Bạn được dùng, sửa đổi và phân phối lại (kể cả cho mục đích thương mại), miễn là giữ lại thông báo bản quyền và giấy phép, ghi rõ các thay đổi; giấy phép cũng cấp quyền sử dụng bằng sáng chế liên quan và không kèm bảo hành.

<!-- REUSE-IgnoreStart -->
- Mỗi tệp mã nguồn đều ghi giấy phép bằng tiêu đề [SPDX](https://spdx.dev/) (`SPDX-License-Identifier: Apache-2.0`); các tệp không chứa được chú thích (JSON, dữ liệu) được khai báo trong [REUSE.toml](REUSE.toml). Dự án tuân thủ chuẩn [REUSE 3.3](https://reuse.software/), kiểm tra bằng `reuse lint`.
<!-- REUSE-IgnoreEnd -->
- Toàn văn giấy phép: [LICENSE](LICENSE) · thông báo bản quyền: [NOTICE](NOTICE).
- Thành phần bên thứ ba giữ giấy phép riêng, đều là nguồn mở, chạy như dịch vụ độc lập trong container chính thức; dự án không chép hay sửa mã nguồn của chúng. Danh sách, phiên bản và nghĩa vụ: [THIRD-PARTY.md](THIRD-PARTY.md).
