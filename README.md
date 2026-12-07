<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

<div align="center">

<img src="console/public/favicon.svg" alt="Junctura" width="88" height="88">

# Junctura DX-OS

**Nền tảng lõi nguồn mở giúp các ứng dụng chia sẻ dữ liệu và năng lực. Nền tảng hỗ trợ cấp quyền, thu hồi và kiểm chứng.**

[![Foundation checks](https://github.com/vku2-open-source-2026/junctura-dxos/actions/workflows/ci.yml/badge.svg)](https://github.com/vku2-open-source-2026/junctura-dxos/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/vku2-open-source-2026/junctura-dxos?color=176B80)](https://github.com/vku2-open-source-2026/junctura-dxos/releases)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![REUSE compliant](https://img.shields.io/badge/REUSE-compliant-18877A.svg)](REUSE.toml)

[Server demo](https://junctura.studio) · [Giới thiệu](#giới-thiệu) · [Giao diện](#giao-diện) · [Kiến trúc](#kiến-trúc) · [Bắt đầu nhanh](#bắt-đầu-nhanh) · [Tài liệu](#tài-liệu)

</div>

---

## Giới thiệu

Trong một tổ chức, mỗi phòng ban thường dùng phần mềm riêng. Mỗi ứng dụng lại có cơ chế đăng nhập, lưu trữ, phân quyền và quy trình duyệt riêng. Dữ liệu vì thế nằm rải rác trong từng ứng dụng. Khi một ứng dụng cần dùng dữ liệu hoặc chức năng của ứng dụng khác, đội phát triển thường phải viết thêm kết nối riêng. Cách này khiến việc kiểm soát ai được dùng gì và đến khi nào trở nên khó khăn.

**Junctura** là nền tảng dịch vụ lõi (headless PaaS) của kiến trúc DX-OS. Junctura xử lý việc dùng chung dịch vụ và chia sẻ chức năng qua hai lớp:

- **Foundation** cung cấp các dịch vụ chỉ cần xây một lần để mọi ứng dụng dùng chung: định danh/SSO, cổng API, dữ liệu có cấu trúc, lưu trữ tệp và bộ máy xử lý quy trình.
- **Capability** cho phép ứng dụng công bố chức năng trong khi vẫn giữ dữ liệu và nghiệp vụ riêng. Ứng dụng khác có thể gọi chức năng khi được cấp quyền. Junctura kiểm tra, thực thi và ghi vết từng lượt gọi. Chủ sở hữu có thể thu hồi quyền bất cứ lúc nào.

> Trong tiếng Latin, *Junctura* nghĩa là “mối nối”, nơi các ứng dụng độc lập gặp nhau.

### Ví dụ

Đơn vị A dùng App X, còn đơn vị B dùng App Y. App X công bố năng lực `view-record`. Sau khi được cấp quyền, App Y có thể gọi năng lực này. Junctura ghi nhật ký cho từng lượt gọi. Hai đơn vị cũng có thể dùng chung App X. Dữ liệu vẫn tách theo đơn vị ghi trong token.

Các gói ngành và ứng dụng ở repo riêng.

## Tính năng nổi bật

**Nền tảng dùng chung**
- Hỗ trợ đăng nhập một lần qua OIDC (Keycloak), vai trò đọc/ghi và cô lập theo tenant.
- Một cổng API duy nhất xác thực mọi request, giới hạn tần suất và gắn request-id.
- Dữ liệu có cấu trúc dùng Row-Level Security để phân quyền theo dòng cho từng tenant và ứng dụng.
- Dịch vụ lưu trữ quét mã độc trước khi nhận tệp.
- Quy trình nghiệp vụ dùng BPMN và dùng idempotency key để tránh chạy trùng.

**Chia sẻ năng lực có kiểm soát**
- Bạn có thể cấp cho ứng dụng khác quyền chỉ đọc với từng bản ghi hoặc tệp. Quyền có hạn dùng và có thể thu hồi.
- Danh mục năng lực (Capability Registry) lưu hợp đồng đầu vào/đầu ra theo phiên bản.
- Bạn có thể cấp và thu hồi quyền giữa các ứng dụng. Người phê duyệt độc lập với người yêu cầu.
- **Sơ đồ tin cậy (Trust Graph)** trên Console cho bạn thấy ngay ứng dụng nào được dùng chức năng của ứng dụng nào, kèm trạng thái và hạn dùng của quyền. Bạn có thể thu hồi quyền bằng một cú bấm.
- Gọi chức năng của ứng dụng khác (C4A) hoặc ghép nhiều chức năng thành một quy trình (C4B).
- Ứng dụng không thể sửa hay xóa dấu vết trong nhật ký kiểm toán. Junctura niêm phong mọi sự kiện bằng chuỗi băm SHA-256 và phát hiện ngay nếu có ai sửa, xóa hoặc đổi thứ tự sự kiện.

**Vận hành và phát triển**
- Bạn chỉ cần một lệnh cho mỗi việc: khởi động toàn bộ hệ thống, đăng ký ứng dụng mới, sao lưu hoặc khôi phục.
- Cổng API ghi nhật ký truy cập dạng JSON. Bạn có thể dùng request-id để truy vết từng request.
- Mọi API đều có đặc tả OpenAPI 3.1. Node SDK không phụ thuộc thư viện ngoài.
- Console quản trị hỗ trợ tiếng Việt và tiếng Anh.
- OpenBao quản lý bí mật. Các migration cơ sở dữ liệu có checksum để phát hiện chỉnh sửa trái phép.

## Giao diện

Ảnh chụp bản demo dùng dữ liệu giả lập.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/preview-1.png" alt="Console DX-OS"><br><sub><b>Console DX-OS</b></sub></td>
    <td width="50%"><img src="docs/screenshots/preview-2.png" alt="Chức năng dùng chung của DX-OS"><br><sub><b>Chức năng dùng chung của DX-OS</b></sub></td>
  </tr>
</table>

## Kiến trúc

<p align="center">
  <a href="docs/images/architecture.svg"><img src="docs/images/architecture.svg" alt="Kiến trúc Tầng 1 Junctura DX-OS: máy khách và tầng trên đi qua Caddy TLS, Nginx API Gateway và Keycloak, qua Boundary Guard và Router vào năm module Junctura Core và năm nhóm hạ tầng nội bộ cô lập" width="100%"></a>
</p>

- **Tầng 1 · Junctura Core (repo này).** Core là nền tảng headless, không có giao diện người dùng cuối hay logic nghiệp vụ. Mọi ứng dụng đi qua một cổng API duy nhất.
- **Tầng 2 · Không gian làm việc dùng chung.** [junctura-workspace](https://github.com/vku2-open-source-2026/junctura-workspace) là cổng làm việc cho người dùng cuối (đã phát hành bản v0.6.x). Console quản trị cũng thuộc tầng này. Console nằm trong repo này để được phát hành cùng Core và gọi API qua cổng như mọi ứng dụng khác. Core vẫn chạy đầy đủ khi bạn tắt Console.
- **Tầng 3 · Nghiệp vụ ngành.** Gói ngành và ứng dụng nằm ở repo riêng. Các ứng dụng trao đổi qua vé dùng một lần của Tầng 1, không gọi trực tiếp lẫn nhau.

Chi tiết: [Mô hình ba tầng](docs/TIER_MODEL.md) · [Kiến trúc](docs/ARCHITECTURE.md) · [Bảo mật](docs/SECURITY.md).

### Bên trong Tầng 1

| Năng lực | Dịch vụ (đều là phần mềm nguồn mở) | Vai trò |
| --- | --- | --- |
| Định danh / SSO | Keycloak | Đăng nhập OIDC, cấp token cho người dùng và ứng dụng |
| Dữ liệu có cấu trúc | PostgreSQL + PostgREST | Bản ghi theo phiên bản, Row-Level Security, nhật ký kiểm toán nối chuỗi băm |
| Tệp | SeaweedFS + ClamAV | Lưu tệp và chỉ công bố tệp sau khi quét sạch mã độc |
| Quy trình | Flowable | Bộ máy xử lý BPMN, chỉ gọi qua REST |
| Bí mật | OpenBao | Quản lý bí mật khi ứng dụng chạy |
| Tìm kiếm | Typesense | Có thể dựng lại chỉ mục dẫn xuất từ PostgreSQL. PostgreSQL luôn kiểm tra lại quyền |
| Giám sát (tùy chọn) | Prometheus + Grafana | Số liệu và bảng điều khiển, chỉ mở trên loopback |

Core và SDK dùng Node.js 24 và không cần gói npm khi chạy. Console dùng React, Vite và TypeScript. Dự án dùng Docker Compose để đóng gói và GitHub Actions cho CI. Xem phiên bản và giấy phép của từng thành phần trong [THIRD-PARTY.md](THIRD-PARTY.md).

Chỉ cổng API (sau proxy TLS) mở ra ngoài. Các dịch vụ còn lại nằm trong mạng nội bộ. Core chạy trên hệ thống tệp chỉ đọc và không dùng quyền root.

### Một lần chia sẻ năng lực diễn ra thế nào

1. Ứng dụng A công bố chức năng kèm hợp đồng có phiên bản.
2. A cấp quyền cho ứng dụng B. Một người duyệt độc lập phê duyệt việc cấp quyền.
3. B gọi chức năng. Junctura kiểm tra quyền, hợp đồng và hạn dùng, rồi chuyển lời gọi tới A kèm vé ủy quyền dùng một lần.
4. Junctura trả kết quả về B và ghi kết quả vào nhật ký kiểm toán.
5. A thu hồi quyền. Nếu B gọi lại, Junctura từ chối.

## Bắt đầu nhanh

### Thử ngay, không cần cài

Bạn có thể gọi server demo công khai mà không cần đăng nhập:

```sh
curl -fsS https://junctura.studio/health
curl -fsS https://junctura.studio/identity/realms/junctura/.well-known/openid-configuration
```

Mở [junctura.studio](https://junctura.studio) để vào Console. Trang đăng nhập gợi ý sẵn tài khoản `demo` với quyền chỉ xem.

### Chạy trên máy của bạn

Bạn cần Docker Engine (hoặc Docker Desktop) với Docker Compose ≥ 2.20. Nên dùng máy có RAM 16 GB và dành ≥ 8 GB cho Docker. Bạn không cần cài sẵn Node.js.

```sh
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
```

Lệnh này tải bản phát hành mới nhất vào thư mục `junctura`. Script dùng Node.js 24 có sẵn hoặc tải bản riêng và kiểm tra checksum. Script cũng dùng image Core và Console build sẵn nếu có.

Sau khi tạo `.env` với mật khẩu ngẫu nhiên, script khởi động hệ thống rồi tạo tài khoản và dữ liệu mô phỏng. Cuối cùng, script kiểm tra tình trạng hệ thống và in địa chỉ Console. Để đổi cổng, đặt `JUNCTURA_PORT=18080 JUNCTURA_CONSOLE_PORT=13000` trước `bash`. Trên Windows, chạy trong WSL2.

Bạn cũng có thể cài từ bản clone. Nếu đã có Node.js 24, bạn có thể chạy từng bước bằng npm:

```sh
git clone https://github.com/vku2-open-source-2026/junctura-dxos.git
cd junctura-dxos
bash install.sh      # hoặc từng bước:
npm run setup        # tạo .env với mật khẩu ngẫu nhiên
npm run local:bootstrap   # build, khởi động, tạo tài khoản và dữ liệu mô phỏng
npm run healthcheck  # kiểm tra các dịch vụ đã sẵn sàng
```

Nếu chưa có `.env`, `local:bootstrap` chạy `setup` trước. Sau đó, lệnh lần lượt chạy `local:up`, `directory:provision`, `env:provision`, `local:seed` và `local:console` rồi in địa chỉ Console. Phần gợi ý đăng nhập chỉ có tài khoản `demo` với quyền xem. Mật khẩu của `production` nằm trong `.junctura/demo-accounts.json` (0600).

Để build Core từ mã nguồn phát hành, dùng phiên bản ghi trong [manifest Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/suite.json). Với Core `0.6.0`, tải `junctura-0.6.0.tar.gz` và `junctura-0.6.0.tar.gz.sha256` từ [Releases](https://github.com/vku2-open-source-2026/junctura-dxos/releases) vào cùng một thư mục. Chạy các lệnh dưới đây trong thư mục đó.

```sh
sha256sum -c junctura-0.6.0.tar.gz.sha256
tar -xzf junctura-0.6.0.tar.gz
cd junctura-0.6.0
npm run check:docs
npm run setup
npm run local:bootstrap
npm run healthcheck
```

Khi healthcheck báo các dịch vụ đã sẵn sàng, mở Console để kiểm tra ứng dụng, quyền, quy trình và nhật ký. Dùng [Workspace](https://github.com/vku2-open-source-2026/junctura-workspace) để mở và xử lý hồ sơ liên đơn vị. Xem thêm [Hướng dẫn dựng Junctura Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md).

| Địa chỉ | Dịch vụ |
| --- | --- |
| `http://127.0.0.1:8080` | Cổng API |
| `http://127.0.0.1:3000` | Junctura Console |

Lần chạy đầu mất vài phút để tải image và bộ nhận diện mã độc của ClamAV. Nếu gặp lỗi, chạy `npm run doctor`. Để dừng hệ thống mà vẫn giữ dữ liệu, chạy `npm run local:down`. Dùng `npm run backup` để sao lưu và `npm run restore -- backups/<thời-điểm> --yes` để khôi phục (xem [Vận hành](docs/OPERATIONS.md#sao-lưu-và-khôi-phục)).

### Bước tiếp theo

- Đăng ký ứng dụng đầu tiên: [hướng dẫn cấp thông tin xác thực](docs/GETTING_STARTED.md#tác-vụ-vận-hành-để-cấp-và-đăng-ký-thông-tin-xác-thực-cho-ứng-dụng).
- Gọi API bằng Node SDK: [khởi động ứng dụng phía máy chủ](docs/GETTING_STARTED.md#khởi-tạo-ứng-dụng-phía-máy-chủ) · [SDK](sdk/node/README.md).
- Mọi lệnh `npm run`: [bảng lệnh](docs/GETTING_STARTED.md#tra-cứu-lệnh).

## Tài liệu

Xem chi tiết trong [Cấu hình](docs/CONFIGURATION.md) và [Kiểm thử](docs/TESTING.md).

[Bản đồ tài liệu](docs/README.md) nhóm các tài liệu theo việc bạn cần làm. Bảng dưới đây liệt kê các tài liệu chính.

| | |
| --- | --- |
| [Hướng dẫn bắt đầu](docs/GETTING_STARTED.md) | Cài đặt, đăng ký ứng dụng, gọi API, bảng lệnh |
| [Kiến trúc](docs/ARCHITECTURE.md) · [Mô hình ba tầng](docs/TIER_MODEL.md) | Ba tầng, dịch vụ, ranh giới tin cậy và quy tắc gọi |
| [Core API](docs/CORE_API.md) · [Chia sẻ năng lực](docs/CAPABILITIES.md) | Route, quyền và payload. Registry, cách cấp quyền, gọi và ghép năng lực |
| [Bảo mật](docs/SECURITY.md) · [Vận hành](docs/OPERATIONS.md) · [Phát hành](docs/RELEASE.md) | Phân quyền và kiểm toán. Sao lưu, server demo và đóng gói |
| [Phát triển](docs/DEVELOPING.md) · [Đóng góp](CONTRIBUTING.md) | Quy trình, module, migration, giấy phép |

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

Dự án hoan nghênh mọi đóng góp. Bạn có thể báo lỗi và gửi đề xuất tại [Issues](https://github.com/vku2-open-source-2026/junctura-dxos/issues). Trước khi gửi Pull Request, hãy đọc [hướng dẫn phát triển](docs/DEVELOPING.md). Viết commit theo chuẩn Conventional Commits. Tuyệt đối không commit tệp `.env` hoặc khóa bí mật. Xem lịch sử thay đổi trong [CHANGELOG.md](CHANGELOG.md).

## Giấy phép

Junctura là phần mềm tự do, phát hành theo [Apache License 2.0](LICENSE). OSI đã phê chuẩn đây là giấy phép nguồn mở. Copyright 2026 Junctura Contributors. Bạn có thể dùng, sửa đổi và phân phối lại phần mềm, kể cả cho mục đích thương mại. Bạn cần giữ thông báo bản quyền, giữ giấy phép và ghi rõ những gì đã sửa. Giấy phép cũng cấp quyền sử dụng bằng sáng chế liên quan. Phần mềm không kèm bảo hành.

<!-- REUSE-IgnoreStart -->
- Mỗi tệp mã nguồn ghi giấy phép ở phần đầu tệp bằng [SPDX](https://spdx.dev/) (`SPDX-License-Identifier: Apache-2.0`). Dự án khai báo các tệp không chứa được chú thích (JSON, dữ liệu) trong [REUSE.toml](REUSE.toml). Dự án tuân thủ chuẩn [REUSE 3.3](https://reuse.software/). Bạn có thể kiểm tra bằng `reuse lint`.
<!-- REUSE-IgnoreEnd -->
- Xem toàn văn giấy phép trong [LICENSE](LICENSE) và thông báo bản quyền trong [NOTICE](NOTICE).
- Các thành phần bên thứ ba đều là phần mềm nguồn mở và giữ giấy phép riêng. Mỗi thành phần chạy như một dịch vụ độc lập trong container chính thức. Dự án không sao chép hay sửa mã nguồn của các thành phần này. Xem danh sách, phiên bản và nghĩa vụ trong [THIRD-PARTY.md](THIRD-PARTY.md).
