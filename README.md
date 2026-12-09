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

Trong một tổ chức, mỗi phòng ban thường dùng phần mềm riêng, và mỗi phần mềm có cách đăng nhập, lưu trữ, phân quyền và duyệt quy trình riêng. Dữ liệu vì thế nằm rải rác. Khi một ứng dụng cần dữ liệu hoặc chức năng của ứng dụng khác, đội phát triển phải viết thêm một đường kết nối riêng, và việc kiểm soát ai được dùng gì, đến khi nào, trở nên khó theo dõi.

Junctura là nền tảng dịch vụ lõi (headless PaaS) của kiến trúc DX-OS. Nền tảng gồm hai lớp.

Lớp Foundation cung cấp những dịch vụ chỉ cần xây một lần: định danh và đăng nhập một lần, cổng API, dữ liệu có cấu trúc, lưu trữ tệp và bộ máy chạy quy trình.

Lớp Capability cho ứng dụng công bố chức năng của mình mà vẫn giữ dữ liệu và nghiệp vụ riêng. Ứng dụng khác gọi chức năng đó khi được cấp quyền. Junctura kiểm tra, thực thi và ghi vết từng lượt gọi, còn chủ sở hữu thu hồi quyền được bất cứ lúc nào.

> Trong tiếng Latin, *Junctura* nghĩa là "mối nối", nơi các ứng dụng độc lập gặp nhau.

### Ví dụ

Đơn vị A dùng App X, đơn vị B dùng App Y. App X công bố năng lực `view-record`. Sau khi được cấp quyền, App Y gọi năng lực này và Junctura ghi nhật ký từng lượt gọi. Hai đơn vị cũng có thể dùng chung App X, khi đó dữ liệu vẫn tách theo đơn vị ghi trong token.

Gói ngành và các ứng dụng nằm ở repo riêng.

## Tính năng chính

Nền tảng dùng chung:
- Đăng nhập một lần qua OIDC (Keycloak), có vai trò đọc và ghi, cô lập theo tenant.
- Một cổng API xác thực mọi request, giới hạn tần suất và gắn request-id.
- Dữ liệu có cấu trúc dùng Row-Level Security để phân quyền theo dòng cho từng tenant và ứng dụng.
- Dịch vụ lưu trữ quét mã độc trước khi nhận tệp.
- Quy trình nghiệp vụ viết bằng BPMN, dùng idempotency key để không chạy trùng.

Chia sẻ năng lực có kiểm soát:
- Cấp cho ứng dụng khác quyền chỉ đọc với từng bản ghi hoặc tệp. Quyền có hạn dùng và thu hồi được.
- Capability Registry lưu hợp đồng đầu vào và đầu ra theo phiên bản.
- Người phê duyệt độc lập với người yêu cầu cấp quyền.
- Trust Graph trên Console cho thấy ứng dụng nào được dùng chức năng của ứng dụng nào, kèm trạng thái và hạn dùng. Thu hồi quyền chỉ cần một lần bấm.
- Gọi chức năng của ứng dụng khác (C4A) hoặc ghép nhiều chức năng thành một quy trình (C4B).
- Nhật ký kiểm toán được niêm phong bằng chuỗi băm SHA-256. Sửa, xóa hoặc đổi thứ tự một sự kiện đều bị phát hiện.

Vận hành và phát triển:
- Mỗi việc chính (khởi động hệ thống, đăng ký ứng dụng, sao lưu, khôi phục) có một lệnh riêng.
- Cổng API ghi nhật ký truy cập dạng JSON, tra theo request-id.
- Mọi API có đặc tả OpenAPI 3.1. Node SDK không phụ thuộc thư viện ngoài.
- Console quản trị có tiếng Việt và tiếng Anh.
- OpenBao giữ bí mật. Migration cơ sở dữ liệu có checksum để phát hiện chỉnh sửa trái phép.

## Giao diện

Ảnh chụp bản demo, dữ liệu giả lập.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/preview-1.png" alt="Console DX-OS"><br><sub><b>Console DX-OS</b></sub></td>
    <td width="50%"><img src="docs/screenshots/preview-2.png" alt="Chức năng dùng chung của DX-OS"><br><sub><b>Chức năng dùng chung của DX-OS</b></sub></td>
  </tr>
</table>

## Kiến trúc

<p align="center">
  <a href="docs/images/architecture.png"><img src="docs/images/architecture.png" alt="Kiến trúc Tầng 1 Junctura DX-OS. Backend của Workspace gọi qua SDK vào Caddy và Nginx API Gateway. Gateway chuyển đăng nhập sang Keycloak và đưa API vào Core. Core có Router và Boundary Guard, nhóm quyền và năng lực C4A và C4B, năm module nghiệp vụ nền, và dùng PostgreSQL, SeaweedFS với ClamAV, Flowable với Typesense, OpenBao, Prometheus với Grafana trong mạng nội bộ." width="100%"></a>
</p>

DX-OS là Tầng 1 trong mô hình ba tầng của Junctura. Tầng này chạy không giao diện nghiệp vụ và không chứa logic của ngành nào. Backend của Tầng 2 (Workspace) đi vào qua `@junctura/server-client` và Gateway. Ứng dụng ngành ở Tầng 3 đi vào hệ thống qua API Workspace. Khi hai ứng dụng trao đổi năng lực, Core kiểm quyền rồi gọi ứng dụng cung cấp bằng vé dùng một lần, nên ứng dụng không gọi thẳng nhau.

Repo này có kèm Console, bảng điều khiển để chuyên viên theo dõi ứng dụng nào được dùng chức năng của ứng dụng nào, cùng trạng thái và nhật ký. Console gọi API qua Gateway như mọi bên khác và không có chức năng nào mà API không có. Core vẫn chạy đủ khi tắt Console.

Chi tiết: [Mô hình ba tầng](docs/TIER_MODEL.md) · [Kiến trúc](docs/ARCHITECTURE.md) · [Bảo mật](docs/SECURITY.md).

### Bên trong Tầng 1

| Năng lực | Dịch vụ (đều là phần mềm nguồn mở) | Vai trò |
| --- | --- | --- |
| Định danh / SSO | Keycloak | Đăng nhập OIDC, cấp token cho người dùng và ứng dụng |
| Dữ liệu có cấu trúc | PostgreSQL + PostgREST | Bản ghi theo phiên bản, Row-Level Security, nhật ký kiểm toán nối chuỗi băm |
| Tệp | SeaweedFS + ClamAV | Lưu tệp, chỉ công bố sau khi quét sạch mã độc |
| Quy trình | Flowable | Bộ máy BPMN, chỉ gọi qua REST |
| Bí mật | OpenBao | Quản lý bí mật khi ứng dụng chạy |
| Tìm kiếm | Typesense | Chỉ mục dẫn xuất, dựng lại được từ PostgreSQL. PostgreSQL luôn kiểm tra lại quyền |
| Giám sát (tùy chọn) | Prometheus + Grafana | Số liệu và bảng điều khiển, chỉ mở trên loopback |

Core và SDK chạy trên Node.js 24 và không cần gói npm khi chạy. Console dùng React, Vite và TypeScript. Docker Compose đóng gói hệ thống, GitHub Actions chạy CI. Phiên bản và giấy phép từng thành phần nằm trong [THIRD-PARTY.md](THIRD-PARTY.md).

Chỉ Gateway (sau proxy TLS) mở ra ngoài. Các dịch vụ còn lại nằm trong mạng nội bộ. Core chạy trên hệ thống tệp chỉ đọc và không dùng quyền root.

### Một lần chia sẻ năng lực

1. Ứng dụng A công bố chức năng kèm hợp đồng có phiên bản.
2. A cấp quyền cho ứng dụng B. Một người duyệt độc lập phê duyệt việc cấp quyền.
3. B gọi chức năng. Junctura kiểm tra quyền, hợp đồng và hạn dùng, rồi chuyển lời gọi tới A kèm vé ủy quyền dùng một lần.
4. Junctura trả kết quả về B và ghi vào nhật ký kiểm toán.
5. A thu hồi quyền. Nếu B gọi lại, Junctura từ chối.

## Bắt đầu nhanh

### 1. Thử ngay trên server demo (không cần cài Docker)

Cần Node.js 24. [CLI](cli/README.md) chỉ là bộ điều khiển từ xa: mọi thứ chạy trên server `junctura.studio`, không chạy trên máy bạn.

```sh
curl -fsSLO https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/cli/junctura.mjs
node junctura.mjs login    # dùng tài khoản demo (chỉ xem)
node junctura.mjs apps     # ứng dụng đã đăng ký
node junctura.mjs caps     # năng lực đã công bố
node junctura.mjs audit    # nhật ký kiểm toán
node junctura.mjs verify   # kiểm tra chuỗi băm của nhật ký
```

Bạn cũng có thể mở [junctura.studio](https://junctura.studio) và bấm gợi ý tài khoản `demo` để xem Console.

Muốn tự tạo dữ liệu thay vì chỉ xem, đăng ký một tenant riêng (cần server đã bật đăng ký; mỗi IP tạo tối đa 5 tenant):

```sh
node junctura.mjs signup --tenant ten-cua-ban --user ten-dang-nhap --password 'mat-khau-12-ky-tu-tro-len'
```

Lệnh tạo tenant riêng với hai tài khoản `ten-dang-nhap` và `ten-dang-nhap-approver` (cùng mật khẩu, để thử luồng duyệt độc lập), rồi đăng nhập luôn tài khoản chính. Tenant tách hoàn toàn khỏi `demo` và `production`. Xem [CLI](cli/README.md) và [bảo mật](docs/SECURITY.md).

### 2. Tự chạy trên máy của bạn (self-host)

Cần Docker (Compose ≥ 2.20) và khoảng 8 GB RAM cho Docker. Không cần cài sẵn Node.js. Trên Windows, chạy trong WSL2.

```sh
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
```

Chờ vài phút (lần đầu phải tải image). Khi xong, script in địa chỉ:

| Địa chỉ | Dịch vụ |
| --- | --- |
| `http://127.0.0.1:3000` | Junctura Console |
| `http://127.0.0.1:8080` | Cổng API |

Mở Console, bấm gợi ý tài khoản `demo` để vào. Mật khẩu tài khoản quản trị `production` nằm trong `.junctura/demo-accounts.json`.

Từ thư mục `junctura` vừa tạo, bạn dùng thêm các lệnh sau:

| Việc cần làm | Lệnh |
| --- | --- |
| Dừng, giữ dữ liệu | `npm run local:down` |
| Chạy lại | `npm run local:up` |
| Kiểm tra sẵn sàng | `npm run healthcheck` |
| Gặp lỗi | `npm run doctor` |
| Sao lưu, khôi phục | `npm run backup` · `npm run restore -- backups/<thời-điểm> --yes` |

Muốn đổi cổng, đặt `JUNCTURA_PORT` và `JUNCTURA_CONSOLE_PORT` trước `bash`. Muốn tự build từ mã nguồn hoặc dùng archive phát hành, xem [Cài đặt cục bộ](docs/LOCAL_SETUP.md).

### Bước tiếp theo

- Đăng ký ứng dụng đầu tiên: [cấp thông tin xác thực](docs/GETTING_STARTED.md#tác-vụ-vận-hành-để-cấp-và-đăng-ký-thông-tin-xác-thực-cho-ứng-dụng).
- Gọi API bằng Node SDK: [khởi động ứng dụng phía máy chủ](docs/GETTING_STARTED.md#khởi-tạo-ứng-dụng-phía-máy-chủ) · [SDK](sdk/node/README.md).
- Dùng [Workspace](https://github.com/vku2-open-source-2026/junctura-workspace) để mở và xử lý hồ sơ liên đơn vị, hoặc dựng cả bộ theo [Hướng dẫn Junctura Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md).
- Mọi lệnh `npm run`: [bảng lệnh](docs/GETTING_STARTED.md#tra-cứu-lệnh).

## Tài liệu

Cấu hình nằm trong [CONFIGURATION.md](docs/CONFIGURATION.md), cách kiểm thử nằm trong [TESTING.md](docs/TESTING.md). [Bản đồ tài liệu](docs/README.md) nhóm các tài liệu theo việc cần làm. Bảng dưới liệt kê các tài liệu chính.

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
cli/            Junctura CLI: đăng nhập, xem ứng dụng, năng lực, nhật ký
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
