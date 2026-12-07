<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Cài đặt và vận hành DX-OS cục bộ

## Dùng trình cài tự động

Trình cài tải nguồn của bản phát hành mới nhất vào thư mục `junctura`. Nếu không tìm được bản phát hành, trình cài dùng nhánh `main`. Từ bản clone, chạy `bash install.sh` để dùng mã sẵn có. Trình cài dùng Node.js 24 trên máy hoặc tải một bản riêng đã kiểm tra SHA-256 vào `.junctura/node`.

Với tag có đủ image Core và Console, trình cài tải image đã dựng. Các trường hợp khác dùng luồng dựng tại chỗ. Trình cài giữ `.env` đã có. Với lần cài mới, có thể đổi cổng API và Console như sau.

```bash
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh |
  JUNCTURA_PORT=18080 JUNCTURA_CONSOLE_PORT=13000 bash
```

Khi dùng nhiều bản cài trên cùng máy, đặt thêm `JUNCTURA_PROJECT` để tách project Compose và volume. Xem [danh sách biến](CONFIGURATION.md) và [cách chạy từng bước](GETTING_STARTED.md#cài-đặt-khởi-động-kiểm-tra-trạng-thái-và-dừng).

## Dựng từ gói mã nguồn phát hành

Chọn phiên bản Core theo [manifest Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/suite.json). Với Core `0.6.0`, lấy `junctura-0.6.0.tar.gz` và `junctura-0.6.0.tar.gz.sha256` từ [Releases](https://github.com/vku2-open-source-2026/junctura-dxos/releases) khi hai tệp đã được công bố. Đặt chúng trong cùng thư mục rồi kiểm tra checksum trước khi giải nén.

```bash
sha256sum -c junctura-0.6.0.tar.gz.sha256 &&
  tar -xzf junctura-0.6.0.tar.gz &&
  cd junctura-0.6.0
```

Từ thư mục vừa giải nén, dùng Node.js 24 để kiểm liên kết tài liệu, tạo cấu hình, dựng stack và kiểm tra sức khỏe.

```bash
npm run check:docs
npm run setup
npm run local:bootstrap
npm run healthcheck
```

Khi kiểm tra sức khỏe đạt, mở Console tại `http://127.0.0.1:3000`. Cách dựng thêm Workspace và ứng dụng có trong [hướng dẫn dựng Junctura Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md).

## Tài khoản và dữ liệu mô phỏng

`npm run local:bootstrap` gọi `setup` khi chưa có `.env`, rồi lần lượt gọi `local:up`, `directory:provision`, `env:provision`, `local:seed` và `local:console`. Lệnh cuối dựng lại Console với gợi ý đăng nhập đã tạo. Phần gợi ý công khai chỉ chứa tài khoản `demo` chỉ đọc. Mật khẩu sinh cho tenant `production` được ghi vào `.junctura/demo-accounts.json` với quyền `0600` trên hệ Unix. Giữ tệp này và `.env` ở nơi chỉ người vận hành có quyền đọc.

Để đăng ký ứng dụng đầu tiên và thử một lượt gọi, xem [cấp thông tin xác thực](GETTING_STARTED.md#tác-vụ-vận-hành-để-cấp-và-đăng-ký-thông-tin-xác-thực-cho-ứng-dụng), [khởi động ứng dụng phía máy chủ](GETTING_STARTED.md#khởi-tạo-ứng-dụng-phía-máy-chủ) và [bảng lệnh](GETTING_STARTED.md#tra-cứu-lệnh).

## Xử lý sự cố, sao lưu và khôi phục

Chạy `npm run doctor` khi cổng hoặc dịch vụ chưa sẵn sàng. `npm run local:down` dừng stack và giữ lại các volume có tên. `npm run backup` ghi bản sao vào `backups/<thời-điểm>`. Để phục hồi, thay `<thời-điểm>` bằng thư mục bản sao rồi dùng `npm run restore -- backups/<thời-điểm> --yes`. Lệnh khôi phục thay thế dữ liệu hiện tại. Xem phạm vi sao lưu và điều kiện khôi phục trong [hướng dẫn vận hành](OPERATIONS.md#sao-lưu-và-khôi-phục).
