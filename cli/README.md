<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Junctura CLI

Bộ điều khiển từ xa cho một máy chủ Junctura DX-OS. CLI chỉ gửi lệnh tới cổng API. Dữ liệu và xử lý nằm ở máy chủ, không nằm trên máy bạn. CLI không có phụ thuộc ngoài và cần Node.js 24.

## Dùng thử

```sh
curl -fsSLO https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/cli/junctura.mjs
node junctura.mjs login
node junctura.mjs apps
```

`login` không kèm tùy chọn sẽ dùng tài khoản demo (chỉ xem) mà máy chủ công bố trong `/login-hints.json`. Mặc định CLI nối tới `https://junctura.studio`.

## Lệnh

| Lệnh | Việc làm | Gọi |
| --- | --- | --- |
| `signup` | Tạo tenant riêng, hai tài khoản và đăng nhập tài khoản chính | `POST /v1/signup` rồi OIDC |
| `login` | Đăng nhập và lưu phiên | OIDC `junctura-console` |
| `logout` | Xóa phiên đã lưu | |
| `whoami` | Tổ chức và vai trò của phiên | `GET /v1/identity` |
| `health` | Máy chủ đã sẵn sàng chưa | `GET /ready` |
| `apps` | Ứng dụng đã đăng ký | `GET /v1/applications` |
| `caps` | Năng lực đã công bố | `GET /v1/capabilities` |
| `audit` | Nhật ký kiểm toán gần nhất | `GET /v1/audit-events` |
| `verify` | Xác minh chuỗi băm của nhật ký | `POST /v1/audit-events/verify` |

Tùy chọn: `--base <url>`, `--user`, `--password`, `--limit <1–100>`, `--json`.

## Dùng với máy chủ của bạn

```sh
node junctura.mjs login --base http://127.0.0.1:8080 --user <tên> --password <mật khẩu>
```

Hoặc đặt `JUNCTURA_URL` và `JUNCTURA_PASSWORD`. Với máy chủ tự chạy bằng `install.sh`, địa chỉ cổng API là `http://127.0.0.1:8080`.

## Đăng ký tài khoản

Trên máy chủ đã bật signup, chạy:

```sh
node junctura.mjs signup --base https://junctura.example --tenant alice-lab --user alice --password "$JUNCTURA_PASSWORD"
```

Có thể đặt `JUNCTURA_PASSWORD` thay cho `--password`. Lệnh đăng nhập tài khoản chính ngay sau khi tạo tenant. Tài khoản `<tên>-approver` dùng cùng mật khẩu ban đầu và có thể đăng nhập riêng vào Console hoặc CLI để duyệt đề xuất.

## Phiên đăng nhập

CLI lưu token ở `~/.config/junctura/session.json` (quyền `0600`) và không lưu mật khẩu. Token sống 5 phút. Với tài khoản demo, CLI tự đăng nhập lại khi hết hạn. Với tài khoản khác, bạn chạy lại `login`. CLI không làm mới token.
