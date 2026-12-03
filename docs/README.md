<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Bản đồ tài liệu

Tài liệu của Junctura chia theo mục đích đọc. Mỗi chủ đề có một tài liệu chính; các tài liệu khác dẫn tới nó thay vì chép lại.

| Bạn muốn | Đọc | Loại |
| --- | --- | --- |
| Chạy thử trong vài phút | [README: Bắt đầu nhanh](../README.md#bắt-đầu-nhanh) · [Video demo kỹ thuật](../demo/README.md) | Hướng dẫn |
| Cài đặt, đăng ký ứng dụng đầu tiên, gọi API | [GETTING_STARTED](GETTING_STARTED.md) | Hướng dẫn |
| Vận hành, sao lưu, khôi phục, server demo | [OPERATIONS](OPERATIONS.md) | Tác vụ |
| Phát hành và nâng cấp | [RELEASE](RELEASE.md) · [UPGRADE-0.3](UPGRADE-0.3.md) · [CHANGELOG](../CHANGELOG.md) | Tác vụ |
| Tra cứu route, payload, mã lỗi | [CORE_API](CORE_API.md) · [OpenAPI Foundation](contracts/foundation-api.openapi.json) · [OpenAPI Capability](contracts/capability-api-v1.openapi.json) | Tra cứu |
| Tra cứu hợp đồng năng lực | [CAPABILITIES](CAPABILITIES.md) · [manifest schema](contracts/capability-manifest-v1.schema.json) · [composition schema](contracts/composition-v1.schema.json) | Tra cứu |
| Hiểu kiến trúc và lý do thiết kế | [ARCHITECTURE](ARCHITECTURE.md) · [TIER_MODEL](TIER_MODEL.md) | Giải thích |
| Hiểu mô hình bảo mật | [SECURITY](SECURITY.md) | Giải thích |
| Dùng trang quản trị | [CONSOLE](CONSOLE.md) | Tra cứu |
| Đóng góp mã | [DEVELOPING](DEVELOPING.md) | Quy trình |
| Biết giấy phép từng thành phần | [THIRD-PARTY](../THIRD-PARTY.md) · [LICENSE](../LICENSE) · [NOTICE](../NOTICE) | Pháp lý |
| Đối chiếu với đề thi OLP'26 | [OLP_REQUIREMENTS](OLP_REQUIREMENTS.md) | Đối chiếu |
| Đọc bản tiếng Anh | [README_EN](README_EN.md) | Tham chiếu |
| Xem ghi chép thiết kế cũ | [archive](archive/README.md) | Lịch sử |

## Quy ước

- **Một chủ đề, một tài liệu chính.** Hợp đồng API máy đọc được nằm ở `docs/contracts/`; tài liệu viết tay giải thích ý nghĩa và dẫn tới nó.
- **Tài liệu đi cùng mã.** Thay đổi hành vi, cấu hình hoặc cổng phải cập nhật tài liệu tương ứng và [CHANGELOG](../CHANGELOG.md) trong cùng Pull Request.
- **Ngôn ngữ.** README và hướng dẫn cho người dùng viết tiếng Việt; tài liệu tham chiếu kỹ thuật viết tiếng Anh. Mỗi tệp có tiêu đề SPDX.
- **Kiểm tra tự động.** `npm run check:docs` kiểm tra mọi liên kết nội bộ giữa các tệp Markdown. Lệnh chạy trong tài liệu phải chạy được trên bản sao sạch.
- **Sơ đồ** dùng Mermaid trong Markdown để hiển thị trực tiếp trên GitHub và sửa được bằng Git.
