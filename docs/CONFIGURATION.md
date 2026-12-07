<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Cấu hình DX-OS

## Trình cài

Trình cài cần Bash, `curl` hoặc `wget`, `tar` và Docker với Linux container và Compose từ 2.20. Trên Windows, chạy trình cài trong WSL2. Trình cài cảnh báo máy dưới khoảng 8 GB RAM có thể khởi động stack chậm. Xem [lệnh cài tự động](GETTING_STARTED.md#cài-đặt-khởi-động-kiểm-tra-trạng-thái-và-dừng) và [ví dụ đổi cổng](LOCAL_SETUP.md#dùng-trình-cài-tự-động).

| Biến | Mặc định | Tác dụng |
| --- | --- | --- |
| `JUNCTURA_DIR` | `junctura` | Chọn thư mục đích khi tải mã nguồn. |
| `JUNCTURA_VERSION` | Bản phát hành mới nhất khi tải từ xa, lùi về `main` nếu không tìm được. Khi cài từ bản clone, dùng tag khớp hoặc `local`. | Chọn tag hoặc nhánh để tải. |
| `JUNCTURA_PORT`, `JUNCTURA_CONSOLE_PORT` | `8080`, `3000` | Chọn cổng API và Console khi tạo cấu hình mới. |
| `JUNCTURA_PROJECT` | `junctura` | Chọn tên project Compose khi tạo cấu hình mới. |
| `JUNCTURA_BUILD` | `0` | Dùng `1` để dựng Core và Console từ mã nguồn. |
| `JUNCTURA_NODE` | Tự phát hiện Node.js 24 | Dùng `portable` để tải bản Node.js riêng cho trình cài. |

## Docker Compose

Khi đổi cổng API, cập nhật `PUBLIC_URL` theo địa chỉ truy cập để Keycloak phát token với đúng định danh bên phát hành. Với stack đã chạy, làm theo [quy trình đổi PUBLIC_URL](OPERATIONS.md#đổi-public_url-trên-hệ-thống-đang-chạy).

| Biến | Bắt buộc | Mặc định | Tác dụng |
| --- | --- | --- | --- |
| `PORT`, `CONSOLE_PORT` | Không | `8080`, `3000` | Cổng API và Console trên loopback. |
| `PUBLIC_URL` | Không | `http://127.0.0.1:8080` | Địa chỉ gốc bên ngoài của cổng API và điểm vào OIDC. |
| `SEARCH_API_KEY`, `DATA_JWT_SECRET` | Có | Sinh khi chạy `npm run setup` | Khóa truy cập Typesense và bí mật ký JWT nội bộ cho PostgREST. |
| `C4A_ENABLED`, `C4B_ENABLED` | Không | `false` | Bật gọi năng lực trực tiếp hoặc ghép nhiều năng lực. |
| `C4A_PROVIDER_ORIGINS`, `C4B_PROVIDER_ORIGINS` | Khi dùng provider qua HTTPS công khai | `[]` | Mảng JSON chứa các origin HTTPS được phép cho từng chế độ. |

`npm run setup` cũng tạo thông tin xác thực cho PostgreSQL, Keycloak, Flowable và các client dịch vụ. Xem [mẫu cấu hình](../.env.example), [hướng dẫn cấu hình nhà cung cấp năng lực](CAPABILITIES.md#thực-thi-năng-lực) và [ghi chú nâng cấp](RELEASE.md).
