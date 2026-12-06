<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Video demo kỹ thuật

Thư mục này ghi lại kịch bản và hướng dẫn quay demo kỹ thuật của Junctura DX-OS.

- Nếu lưu video trong kho mã, dùng tên `demo/junctura-dxos-demo.mp4` (định dạng H.264/AAC, độ phân giải 1080p).
- Giữ tệp dưới 100 MB; tệp lớn hơn nên đăng ở nơi khác và dẫn liên kết từ README.
- Thư mục `demo/` không nằm trong gói phát hành (`scripts/package-release.mjs`).

## Kịch bản gợi ý (5–7 phút)

1. Kiến trúc ba tầng ([docs/TIER_MODEL.md](../docs/TIER_MODEL.md)).
2. Khởi động: `npm run local:bootstrap`.
3. Đăng ký ứng dụng và cấp quyền chia sẻ năng lực.
4. Thu hồi quyền và kiểm tra gọi lại bị từ chối.
5. Toàn vẹn nhật ký: `npm run audit:chain`, `-- tamper`, `-- restore`.
6. Tìm kiếm và mô hình bảo mật.
