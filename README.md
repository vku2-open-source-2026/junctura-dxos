<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Junctura DX-OS

**DX-OS giúp Workspace và các ứng dụng Junctura dùng chung đăng nhập, lưu trữ và quy trình, đồng thời cấp và thu hồi quyền gọi chức năng giữa các ứng dụng qua API.**

[Bắt đầu nhanh](#bắt-đầu-nhanh) · [Tài liệu](#tài-liệu) · [Tổ chức Junctura](https://github.com/vku2-open-source-2026)

## Tổng quan

Khi nhiều ứng dụng cần dùng chung tài khoản, dữ liệu và quy trình, mỗi đội phải thống nhất cách xác thực, cách cấp quyền và cách truy vết một yêu cầu. DX-OS cung cấp các dịch vụ đó qua một cổng API.

Foundation xử lý đăng nhập, bản ghi, tệp, tìm kiếm, quy trình và kiểm toán. Capability cho phép ứng dụng công bố chức năng theo hợp đồng có phiên bản và cấp quyền gọi cho ứng dụng khác. Workspace và các ứng dụng phụ trách giao diện người dùng, dữ liệu và quy tắc nghiệp vụ.

Bản triển khai mẫu dùng Compose trên một máy. Kiểm thử khôi phục hiện bao quát dữ liệu có cấu trúc trong PostgreSQL. [Phạm vi khôi phục](docs/OPERATIONS.md#restore-boundary-and-verification)

| Ai dùng | Làm được gì |
| --- | --- |
| Đội Workspace | Tích hợp đăng nhập và dùng API để truy cập dữ liệu, tệp và quy trình theo quyền. |
| Đội phát triển ứng dụng | Lưu dữ liệu, chia sẻ bản ghi hoặc tệp và công bố chức năng cho ứng dụng khác gọi. |
| Đội vận hành | Dùng Console để theo dõi ứng dụng, quyền chia sẻ, quy trình và nhật ký. |

### Vị trí trong Junctura

DX-OS là tầng lõi dùng chung. Console đi cùng Core để quản trị nền tảng.

| Tầng | Gọi tới | Được gọi bởi |
| --- | --- | --- |
| Tầng 1 · DX-OS (Core) | Keycloak, PostgreSQL/PostgREST, SeaweedFS, ClamAV, Flowable, OpenBao và Typesense | Tầng 2 · Workspace. Các ứng dụng ngành ở Tầng 3. Console quản trị cũng gọi Core. |

## Xem nhanh

Ảnh chụp từ bản demo, dữ liệu là dữ liệu giả lập.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/preview-1.png" alt="Console DX-OS"><br><sub><b>Console DX-OS</b></sub></td>
    <td width="50%"><img src="docs/screenshots/preview-2.png" alt="Chức năng dùng chung của DX-OS"><br><sub><b>Chức năng dùng chung của DX-OS</b></sub></td>
  </tr>
</table>

## Điểm nổi bật

- Bản ghi có phiên bản. PostgreSQL giới hạn truy cập theo tenant và ứng dụng bằng Row-Level Security.
- Quyền chia sẻ cho phép đọc từng bản ghi hoặc tệp, có thời hạn và có thể thu hồi.
- Tệp tải lên được quét mã độc trước khi công bố. Chỉ mục tìm kiếm có thể dựng lại từ PostgreSQL.
- Flowable chạy quy trình BPMN qua REST. Yêu cầu khởi tạo hỗ trợ khóa idempotency.
- Danh mục năng lực lưu hợp đồng đầu vào và đầu ra, hỗ trợ gọi trực tiếp (C4A) và ghép năng lực (C4B). Trust Graph tiếng Việt và tiếng Anh cho thấy bên cấp, bên nhận, trạng thái và thời hạn quyền.

## Kiến trúc

```mermaid
flowchart LR
    Clients["Workspace, ứng dụng và Console"] --> Gateway["Cổng API Nginx"]
    Gateway --> Identity["Keycloak"]
    Gateway --> Core["DX-OS Core"]
    Core --> Identity
    Core --> Data["PostgREST và PostgreSQL"]
    Core --> Files["SeaweedFS, ClamAV và Typesense"]
    Core --> Services["Flowable và OpenBao"]
```

Nginx chuyển tuyến định danh tới Keycloak và yêu cầu API tới Core. Core xác thực yêu cầu và điều phối các dịch vụ nội bộ. Console chạy với profile Compose tùy chọn. [Sơ đồ chi tiết](docs/images/architecture.svg)

**Luồng chính.** Ứng dụng A công bố năng lực và đề xuất cấp quyền cho B. Sau khi người duyệt độc lập kích hoạt quyền, B có thể gọi khi C4A đã bật. Core kiểm tra quyền, thời hạn và đầu vào, gửi yêu cầu tới A kèm vé dùng một lần, rồi kiểm tra đầu ra và ghi kiểm toán. Khi quyền bị thu hồi, Core từ chối lượt gọi mới theo quyền đó.

Core kiểm tra token OIDC, vai trò và tenant. Quyền tài nguyên dựa trên quyền sở hữu, chia sẻ và đồng thuận khi áp dụng. PostgreSQL kiểm tra lại quyền với kết quả tìm kiếm.\
Cổng API giới hạn tần suất và ghi nhật ký truy cập JSON có mã yêu cầu. OpenBao quản lý bí mật lúc chạy.\
Chuỗi băm SHA-256 giúp phát hiện thay đổi trong phần nhật ký đã niêm phong. Mô hình triển khai hiện vẫn đặt niềm tin vào quản trị viên cơ sở dữ liệu. [Mô hình bảo mật](docs/SECURITY.md)

**Công nghệ chính.** Core và SDK dùng Node.js 24. Console dùng React, Vite và TypeScript. Docker Compose dựng stack, GitHub Actions chạy kiểm tra.

## Bắt đầu nhanh

**Yêu cầu.** Git, Node.js 24 và Docker Engine hoặc Docker Desktop với Linux container và Compose từ 2.20.

**Cài một lệnh.** Trình cài tải bản phát hành mới nhất, dựng stack và tạo dữ liệu mô phỏng. [Chi tiết trình cài](docs/LOCAL_SETUP.md)

```bash
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
```

**Hoặc chạy từ mã nguồn.**

1. Tải mã nguồn và vào thư mục dự án.

   ```bash
   git clone https://github.com/vku2-open-source-2026/junctura-dxos.git
   cd junctura-dxos
   ```

2. Dựng stack và tạo dữ liệu mô phỏng. Khi hoàn tất, lệnh in địa chỉ Console, mặc định là `http://127.0.0.1:3000`. Dùng tài khoản `demo` chỉ đọc theo gợi ý trên trang đăng nhập.

   ```bash
   npm run local:bootstrap
   ```

3. Kiểm tra cổng API và các dịch vụ Foundation. Kết quả thành công là `Gateway liveness and configured Foundation readiness passed`.

   ```bash
   npm run healthcheck
   ```

Chạy `npm test` để kiểm thử Core và SDK. Cách dùng trình cài tự động, đổi cổng và chạy các bộ kiểm thử khác có trong bảng tài liệu.

## Cấu trúc thư mục

```text
src/            Mã Core và các module nền tảng
sdk/node/       SDK phía máy chủ cho ứng dụng
console/        Giao diện quản trị
infra/          Cấu hình dịch vụ nền và migration
scripts/        Cài đặt, vận hành và phát hành
tests/          Kiểm thử đơn vị và hợp đồng HTTP
integration/    Kiểm thử với dịch vụ thật
docs/           Tài liệu kiến trúc, bảo mật và vận hành
  contracts/    Hợp đồng OpenAPI và JSON Schema
examples/       Ví dụ tích hợp qua HTTP và SDK
demo/           Kịch bản video kỹ thuật
```

## Tài liệu

| Tài liệu | Nội dung |
| --- | --- |
| [Cấu hình](docs/CONFIGURATION.md) · [Cài đặt cục bộ](docs/LOCAL_SETUP.md) · [Hướng dẫn bắt đầu](docs/GETTING_STARTED.md) | Biến môi trường, trình cài, dữ liệu mô phỏng và đăng ký ứng dụng. |
| [Core API](docs/CORE_API.md#route-index) · [Foundation OpenAPI](docs/contracts/foundation-api.openapi.json) · [Capability OpenAPI](docs/contracts/capability-api-v1.openapi.json) | Tuyến API, yêu cầu xác thực, quyền và hợp đồng. |
| [Console](docs/CONSOLE.md) · [Chia sẻ năng lực](docs/CAPABILITIES.md) · [Node SDK](sdk/node/README.md) | Quản trị, cấp quyền và tích hợp ứng dụng. |
| [Kiểm thử](docs/TESTING.md) · [Phát triển](docs/DEVELOPING.md) | Kiểm tra tĩnh, kiểm hợp đồng và các bộ kiểm thử tích hợp. |
| [Vận hành](docs/OPERATIONS.md) · [Phát hành](docs/RELEASE.md) · [Lịch sử thay đổi](CHANGELOG.md) | Xử lý sự cố, giám sát, sao lưu và đóng gói. |
| [Kiến trúc](docs/ARCHITECTURE.md) · [Mô hình ba tầng](docs/TIER_MODEL.md) · [Bảo mật](docs/SECURITY.md) | Vai trò các dịch vụ, ranh giới tin cậy và giới hạn triển khai. |
| [Sandbox](https://junctura.studio) · [Kịch bản demo](demo/README.md) | Console công khai với tài khoản chỉ đọc và kịch bản trình diễn kỹ thuật. |
| [Bản đồ tài liệu](docs/README.md) · [English](docs/README_EN.md) · [Đối chiếu OLP'26](docs/OLP_REQUIREMENTS.md) | Mục lục, giới thiệu tiếng Anh và đối chiếu yêu cầu. |
| [Workspace](https://github.com/vku2-open-source-2026/junctura-workspace) · [Hướng dẫn dựng Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md) · [Manifest Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/suite.json) | Tầng làm việc, cách dựng các thành phần và phiên bản tương ứng. |

## Đóng góp

Báo lỗi hoặc đề xuất qua [Issues](https://github.com/vku2-open-source-2026/junctura-dxos/issues).\
Gửi thay đổi theo [hướng dẫn đóng góp](CONTRIBUTING.md). Báo lỗ hổng theo [chính sách bảo mật](docs/SECURITY.md#reporting-a-vulnerability).

## Giấy phép

Apache-2.0. Xem [LICENSE](LICENSE), [NOTICE](NOTICE) và [giấy phép của các thành phần bên thứ ba](THIRD-PARTY.md).
