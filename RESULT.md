<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Kết quả

- `POST /v1/signup` nhận đúng ba khóa `tenant`, `username`, `password` và trả `{tenant, accounts, console}`. Core và RPC 090 kiểm tra tên tenant và danh sách dành riêng. Tên nhóm cấp cao đã tồn tại trả `409 tenant_taken`. Tên đăng nhập vẫn duy nhất trong realm.
- Mặc định mỗi IP được tạo 5 tenant. Core đếm và tạo nhóm trong cùng đoạn tuần tự, lưu HMAC-SHA256 thay cho IP gốc, và trả `429 rate_limited` khi đủ hạn mức. Cập nhật CLI `signup --tenant`, OpenAPI, trình kiểm hợp đồng và tài liệu về hai tài khoản ban đầu cùng quy trình thêm người qua Console. Mount 090 có sẵn trong Compose.

## Kiểm tra

- `node --test tests/signup*.test.mjs tests/cli.test.mjs` đạt. Chạy trực tiếp hai file xác nhận 19 ca đạt.
- `npm run check`, `npm run check:neutral`, `npm run check:boundaries` và `npm run check:docs` đạt.
- `python3 scripts/check-contracts.py` qua danh mục route và kiểm tra schema cục bộ, rồi dừng khi tải metaschema chính thức vì sandbox không phân giải được `spec.openapis.org`. `python3 -B scripts/check-contracts.py --self-test` đạt. Kiểm tra ngoại tuyến xác nhận 109 operation Foundation, hợp đồng Capability và mẫu request/response signup.

## Cần làm thêm

- Tên bắt đầu bằng số qua validation signup và RPC với fixture, nhưng PostgreSQL thật vẫn từ chối khi ghi `app_private.principals`. Audit và xác thực Core cũng còn yêu cầu chữ cái đầu. Cần đồng bộ các ràng buộc tenant toàn nền tảng trước khi hỗ trợ tên bắt đầu bằng số đầu cuối.
- Chưa chạy tích hợp Keycloak/PostgreSQL/Gateway thật. Cơ chế tuần tự áp dụng trong một tiến trình Core. Hạn mức dựa vào nhóm còn tồn tại và khóa HMAC ổn định. Xóa nhóm hoặc đổi khóa sẽ ảnh hưởng số nhóm được tính.
