<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Junctura DX-OS

**Tầng 1 của Junctura: nền tảng lõi nguồn mở cho nhiều ứng dụng dùng chung đăng nhập, dữ liệu, tệp và quy trình mà không phải mở quyền truy cập trực tiếp vào hệ thống của nhau.**

[Thử Console](https://junctura.studio/#/login) · [Dựng từ mã nguồn](#bắt-đầu-nhanh) · [Bản phát hành v0.5.0](https://github.com/vku2-open-source-2026/junctura-dxos/releases/tag/v0.5.0) · [Đối chiếu OLP 2026](docs/OLP_REQUIREMENTS.md) · [English](docs/README_EN.md)

## Repo này giải quyết gì?

Khi một đơn vị cần dùng dữ liệu hoặc nghiệp vụ của đơn vị khác, không cần cấp quyền vào cơ sở dữ liệu hay viết lại đăng nhập. Ứng dụng cung cấp công bố một năng lực có hợp đồng; ứng dụng sử dụng gọi năng lực trong phạm vi được cấp. Core kiểm tra định danh, phạm vi, hạn dùng và điều kiện áp dụng trước khi xử lý, rồi ghi lại kết quả để truy vết. Cấu hình gọi và ghép năng lực là tính năng tùy chọn; chỉ nhìn thấy năng lực trong danh mục không có nghĩa là được phép gọi.

| Thành phần | Trách nhiệm |
| --- | --- |
| **Tầng 1 · Junctura Core (repo này)** | Headless PaaS trung lập ngành. Kiểm soát danh tính và quyền, giữ dữ liệu/tệp, chạy BPMN và ghi nhật ký. |
| **Junctura Console (repo này)** | Client quản trị tùy chọn gọi qua Gateway. Dùng để xem trạng thái, cấp quyền nền tảng theo vai và kiểm toán. Không xử lý nghiệp vụ thay Workspace; Core chạy không cần Console. |
| **Tầng 2 · [Workspace](https://github.com/vku2-open-source-2026/junctura-workspace)** | Cổng nghiệp vụ dùng chung: công việc theo nhóm, biểu mẫu, hồ sơ liên thông và điều hành. |
| **Tầng 3 · [Junctura Health](https://github.com/vku2-open-source-2026/junctura-health)** | Gói cấu hình Y tế và đầu mối đến các ứng dụng chuyên môn. Quy tắc từng ngành không được nhúng trong Core. |

## Kiến trúc

<img src="docs/images/architecture.svg" alt="Sơ đồ Junctura DX-OS: ứng dụng gọi Gateway, Core điều phối dịch vụ nền và chia sẻ năng lực theo quyền" width="100%">

| Năng lực lõi | Cách triển khai |
| --- | --- |
| **Định danh / SSO** | Keycloak, OIDC và vai trò; Core kiểm lại ngữ cảnh ứng dụng và tổ chức khi thực thi quyền. |
| **Cổng API** | Nginx nhận yêu cầu, kiểm tra xác thực ở cổng và chuyển vào Core; mã yêu cầu giúp đối chiếu nhật ký. |
| **Dữ liệu có cấu trúc** | PostgreSQL/PostgREST, dữ liệu có phiên bản và phân quyền theo dòng, theo phạm vi ứng dụng/tổ chức. |
| **Dữ liệu phi cấu trúc** | SeaweedFS lưu tệp; ClamAV quét trước khi tệp đủ điều kiện công bố. |
| **Workflow** | Flowable chạy BPMN. Core quản lý quyền thực thi, biên nhận chống gửi trùng và đối soát khi nối kết quả giữa các dịch vụ. |

Core còn có nhật ký theo chuỗi băm để phát hiện sai lệch, OpenBao để quản lý bí mật và chỉ mục Typesense có thể dựng lại. Console truy nguồn từng bản ghi qua siêu dữ liệu; đây không phải hệ thống phả hệ cho toàn bộ pipeline phân tích. Xem [Kiến trúc](docs/ARCHITECTURE.md), [Bảo mật](docs/SECURITY.md), [Năng lực liên ứng dụng](docs/CAPABILITIES.md) và [Thành phần bên thứ ba](THIRD-PARTY.md).

## Bắt đầu nhanh

### Xem trực tuyến

Mở [Console](https://junctura.studio/#/login). Với tài khoản chỉ xem được cấp, bắt đầu từ **Sơ đồ kết nối**, **Quy trình tự động** hoặc **Lịch sử thao tác**. Để minh họa tích hợp thay vì chỉ lướt dashboard, đối chiếu một mã hồ sơ hoặc mã yêu cầu của cùng lần chạy giữa Workspace và Core. [Kịch bản trình diễn trong repo](https://github.com/vku2-open-source-2026/junctura-dxos/tree/main/demo).

### Dựng từ mã nguồn

Cần Git, **Node.js 24**, Docker chạy Linux containers và Docker Compose **2.20 trở lên**. Các lệnh dưới đây dùng cổng mặc định và chỉ chuẩn bị dữ liệu giả lập cho bản cài riêng.

```sh
git clone --branch v0.5.0 https://github.com/vku2-open-source-2026/junctura-dxos.git
cd junctura-dxos
npm run setup
npm run doctor
npm run local:bootstrap
npm run healthcheck
```

Nếu dùng gói phát hành thay cho Git, tải **cả** `junctura-0.5.0.tar.gz` và `junctura-0.5.0.tar.gz.sha256` từ [Releases v0.5.0](https://github.com/vku2-open-source-2026/junctura-dxos/releases/tag/v0.5.0). Đặt chúng cùng thư mục, kiểm tra rồi giải nén:

```sh
sha256sum -c junctura-0.5.0.tar.gz.sha256
tar -xzf junctura-0.5.0.tar.gz
cd junctura-0.5.0
```

Trong thư mục đã giải nén, chạy lại các lệnh từ `npm run setup` ở trên. Khi kiểm tra thành công, Gateway và các dịch vụ đã cấu hình báo sẵn sàng. Mở [Console local](http://127.0.0.1:3000/#/getting-started); Gateway mặc định ở `http://127.0.0.1:8080`. Dùng `npm run local:status` để xem trạng thái, `npm run local:down` để dừng mà vẫn giữ các volume dữ liệu. Giữ kín `.env` và thông tin xác thực sinh khi cài.

Xem [hướng dẫn cài đặt và kết nối ứng dụng](docs/GETTING_STARTED.md) để đổi cổng, dùng image đã phát hành hoặc chạy không cần dữ liệu mẫu. Xem [hướng dẫn phát hành](docs/RELEASE.md) để phân biệt bằng chứng diễn tập của từng phiên bản.

## Tích hợp và kiểm tra

- **Tích hợp:** [Hướng dẫn đăng ký ứng dụng](docs/GETTING_STARTED.md) · [Node SDK](sdk/node/README.md) · [Core API](docs/CORE_API.md).
- **Đặc tả:** [OpenAPI Foundation](docs/contracts/foundation-api.openapi.json) · [OpenAPI Capability](docs/contracts/capability-api-v1.openapi.json).
- **Kiểm tra mã:** `npm test`, `npm run check:neutral`, `npm run check:docs`. Kiểm thử tích hợp cần stack local; xem [hướng dẫn phát triển](docs/DEVELOPING.md).
- **Đọc tiếp:** [Bản đồ tài liệu](docs/README.md) · [Vận hành và khôi phục](docs/OPERATIONS.md) · [Lịch sử thay đổi](CHANGELOG.md).

## Đóng góp và giấy phép

Báo lỗi tại [GitHub Issues](https://github.com/vku2-open-source-2026/junctura-dxos/issues). Dùng dữ liệu giả lập trong báo cáo; không đính kèm bí mật hoặc dữ liệu cá nhân. Xem [hướng dẫn đóng góp](docs/DEVELOPING.md) trước khi mở PR.

Mã nguồn Junctura phát hành theo [Apache-2.0](LICENSE). Xem [NOTICE](NOTICE), [REUSE.toml](REUSE.toml) và [giấy phép các thành phần bên thứ ba](THIRD-PARTY.md).
