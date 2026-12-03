<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Đóng góp cho Junctura

Cảm ơn bạn đã quan tâm. Hướng dẫn đầy đủ nằm ở [docs/DEVELOPING.md](docs/DEVELOPING.md); đây là bản tóm tắt.

## Báo lỗi và đề xuất

Dùng [GitHub Issues](https://github.com/vku2-open-source-2026/junctura-dxos/issues). Không đăng mật khẩu, khóa hay dữ liệu thật. Lỗ hổng bảo mật: xem [docs/SECURITY.md](docs/SECURITY.md).

## Gửi thay đổi

1. Tạo nhánh từ `main`, giữ thay đổi nhỏ và có một mục đích.
2. Mỗi tệp mới có tiêu đề SPDX giống các tệp hiện có (giấy phép Apache-2.0); tệp không chứa được chú thích khai báo trong `REUSE.toml`.
3. Thêm hoặc cập nhật kiểm thử, tài liệu và [CHANGELOG.md](CHANGELOG.md) trong cùng Pull Request.
4. Chạy trước khi gửi:

```sh
npm test
npm run check
npm run check:docs
```

5. Thành phần bên thứ ba mới phải được ghi vào [THIRD-PARTY.md](THIRD-PARTY.md) kèm giấy phép trước khi dùng.

Tầng 1 giữ trung lập ngành: `npm run check:neutral` chặn từ vựng nghiệp vụ lọt vào lõi.

Đóng góp của bạn được phát hành theo [Apache License 2.0](LICENSE).
