<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Kiểm thử DX-OS

Xem [quy trình kiểm tra cục bộ](DEVELOPING.md#local-verification) để chạy kiểm tra tĩnh, bộ kiểm thử Core và SDK, kiểm hợp đồng và các bài thử tích hợp Foundation. Phần đó ghi điều kiện Node.js 24, [gói Python cho bộ kiểm hợp đồng](../requirements-contracts.txt) và cách chạy khi máy chỉ có `python3`.

## Bản ghi

Chạy lệnh sau từ thư mục gốc trên stack thử nghiệm đã sẵn sàng. Bộ kiểm thử dùng các dịch vụ thật và Python để đối chiếu phản hồi HTTP với hợp đồng.

```bash
npm run test:records
```

Bộ thử bao quát đăng ký schema, chia sẻ theo quyền, ghi đồng thời, thử lại yêu cầu, tính nguyên tử của lô thao tác và trạng thái lưu trữ bản ghi. Xem [mã kiểm thử](../integration/records.mjs) và [hợp đồng bản ghi](CORE_API.md#versioned-records).

## Chia sẻ năng lực

Xem [bài thử Capability](GETTING_STARTED.md#optional-capability-demonstration) để chạy `npm run test:capabilities` và `npm run test:compositions`. Hướng dẫn ghi cách dùng thông tin xác thực thử nghiệm, OpenSSL và các provider phục vụ kiểm thử trên stack cục bộ.
