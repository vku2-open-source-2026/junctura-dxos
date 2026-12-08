<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Mô hình ba tầng

Các tổ chức thường mua hoặc tự xây từng phần mềm riêng lẻ. Mỗi phần mềm lại có cơ chế đăng nhập, dữ liệu, phân quyền và quy trình riêng, khiến dữ liệu bị chia cắt. Với hệ thống nguyên khối, mỗi khi đổi nghiệp vụ, tổ chức phải sửa lõi và vẫn phụ thuộc vào một nhà cung cấp.

Junctura DX-OS chia hệ thống thành ba tầng: nền tảng dùng chung, không gian làm việc dùng chung và nghiệp vụ ngành. Các tầng trên có thể thay đổi nghiệp vụ mà không cần sửa tầng nền. Tầng nền phục vụ nhiều ngành và không dùng từ vựng riêng của ngành nào.

## Tầng 1 — Nền tảng dịch vụ lõi

**Vai trò.** Tầng 1 là nền tảng dịch vụ lõi (headless PaaS). Lõi cung cấp qua API các dịch vụ mà mọi ứng dụng đều cần và không phục vụ trực tiếp người dùng cuối. Các dịch vụ tối thiểu gồm định danh và đăng nhập một lần, cổng API, dữ liệu có cấu trúc, lưu trữ tệp và bộ máy chạy quy trình. Lõi cũng quản lý bí mật, sao lưu và khôi phục, đồng thời cung cấp dịch vụ để các ứng dụng chia sẻ năng lực. Lõi bảo vệ và xác minh nhật ký bằng chuỗi băm SHA-256, dựa trên dữ liệu và đầu chuỗi trong cơ sở dữ liệu.

**Được làm**
- Cung cấp năng lực dùng chung qua API công khai có định danh, phân quyền và ghi vết.
- Lưu mọi trạng thái của hệ thống: bản ghi, tệp, quy trình, định danh và bí mật.
- Chạy đầy đủ khi không có Console. Console là bảng điều khiển (dashboard) của Tầng 1, phát hành cùng lõi để chuyên viên theo dõi hệ sinh thái, và gọi lõi qua cổng API như các ứng dụng khác. Console xử lý quyền truy cập nền tảng (đăng ký ứng dụng, quyền dùng chức năng) và không can thiệp vào quyết định nghiệp vụ.

**Không được làm**
- Ghi cứng tên ngành, tên ứng dụng, tên đơn vị hay quy trình nghiệp vụ.
- Biết ứng dụng thuộc ngành hay luồng dữ liệu nào. Lõi chỉ biết mã ứng dụng và tên do ứng dụng tự đặt. Lõi không có khái niệm "luồng". Tầng 2 tách luồng theo ngành dựa trên ranh giới tổ chức (tenant) và đơn vị mà lõi đã có.
- Chạy nghiệp vụ ngành hoặc thay ứng dụng ra quyết định nghiệp vụ.
- Trở thành giao diện người dùng cuối của một ngành.

**Repo trong org:** `junctura-dxos` chứa lõi headless, SDK `@junctura/server-client` và Console quản trị. Console phát hành cùng lõi và chỉ dùng để xem, duyệt quyền truy cập nền tảng.

## Tầng 2 — Không gian năng lực số

**Vai trò.** Tầng 2 số hoá các hoạt động quản trị dùng chung trong một không gian làm việc có giao diện cho người dùng cuối. Không gian này không phụ thuộc vào ngành cụ thể và đi theo thang H–P–D–I: làm việc số, chuẩn hoá quy trình và hồ sơ, điều hành bằng dữ liệu, rồi hỗ trợ AI. Mã Tầng 2 không chứa nghiệp vụ ngành. Khi triển khai, Tầng 2 đọc phần nghiệp vụ từ các gói ngành (pack).

**Được làm**
- Cung cấp giao diện dùng chung: hồ sơ, công việc, bảng tin, danh bạ và các màn hình quản trị nội bộ.
- Dùng Tầng 1 qua SDK `@junctura/server-client` và cung cấp API cho ứng dụng Tầng 3.
- Đọc gói ngành để hiển thị quy trình, biểu mẫu và loại đơn vị do gói khai báo.

**Không được làm**
- Có cơ sở dữ liệu riêng, dùng SQLite hay ghi tệp lên đĩa.
- Ghi cứng tên ngành, tên ứng dụng hoặc quy tắc nghiệp vụ chuyên ngành.
- Tự quyết định nghiệp vụ thay cho ứng dụng Tầng 3.

**Repo trong org:** `junctura-workspace` chứa không gian làm việc chung và thư viện `@junctura/ui`. Repo đang được dựng.

## Tầng 3 — Nền tảng kinh doanh số

**Vai trò.** Tầng 3 chứa nghiệp vụ chuyên ngành và có thể gắn vào hoặc tháo khỏi hệ thống. Một gói ngành gồm hợp đồng năng lực, quy trình BPMN, loại đơn vị, lược đồ dữ liệu, danh mục dùng chung, dữ liệu mẫu và thư viện giao diện. Các ứng dụng nghiệp vụ dùng gói ngành để chạy quy trình của mình.

**Được làm**
- Dùng Tầng 2 qua API của không gian làm việc và dùng Tầng 1 trong giới hạn cho phép.
- Trao đổi với ứng dụng Tầng 3 khác bằng vé dùng một lần của Tầng 1, theo hợp đồng năng lực và các yêu cầu về đồng thuận, ghi nhật ký. Khi tính năng thực thi năng lực được bật, Core chuyển yêu cầu đến nhà cung cấp bằng vé dùng một lần. Nếu lời gọi có chủ thể dữ liệu, Core kiểm tra đồng thuận theo chính sách hiện hành.
- Có thể tháo khỏi hệ thống mà không làm hỏng Tầng 1 và Tầng 2.

**Không được làm**
- Gọi thẳng ứng dụng Tầng 3 khác.
- Dùng API quản trị của Tầng 1.
- Giữ cơ sở dữ liệu riêng hoặc ghi tệp cục bộ. Ứng dụng phải lưu dữ liệu nghiệp vụ ở Tầng 1.

Các gói ngành và ứng dụng ở repo riêng.

## Nguyên tắc lưu trữ

Các ứng dụng đang chuyển dữ liệu về Tầng 1. Khi chuyển xong, ứng dụng Tầng 2 và Tầng 3 phải lưu trạng thái nghiệp vụ qua API Core. Ứng dụng không được dùng SQLite, ghi tệp lên đĩa hay lấy dữ liệu nghiệp vụ từ dữ liệu mẫu lúc chạy. Tầng 1 sẽ giữ toàn bộ trạng thái (bản ghi, tệp, quy trình, định danh và bí mật). Chỉ lệnh dựng môi trường mới nạp dữ liệu mẫu vào Tầng 1 qua API.

Khi đó:
- Xoá container của ứng dụng vẫn giữ được dữ liệu.
- Khi các ứng dụng đã chuyển hết trạng thái về Tầng 1, bản sao lưu đồng bộ các kho của Tầng 1 sẽ chứa toàn bộ trạng thái đó. Hướng dẫn vận hành mô tả phạm vi của `npm run backup` và các thành phần cần sao lưu riêng.
- Console có thể xem cấu trúc dữ liệu đã chuyển về Core. Phần hiển thị này không chứa bản sao dữ liệu nghiệp vụ.

## Luật gọi giữa các tầng

| Bên gọi → bên được gọi | Luật | Cách |
| --- | --- | --- |
| Tầng 2 → Tầng 1 | Được | Backend Tầng 2 xác thực người dùng và dùng định danh ứng dụng đã đăng ký để gọi Core qua `@junctura/server-client`. Core chưa hỗ trợ ủy quyền thay mặt người dùng, dù thiết kế đã tính đến cơ chế này. |
| Tầng 3 → Tầng 2 | Được | Dùng API của không gian làm việc để truy cập hồ sơ, công việc, bảng tin và danh bạ. |
| Tầng 3 → Tầng 1 | Được, có giới hạn | Ứng dụng được đăng nhập, dùng dữ liệu và tệp của mình, đọc bản ghi danh mục mà chủ sở hữu đã cấp quyền đọc cụ thể, dùng vé gọi năng lực và cơ chế đồng thuận. Ứng dụng không được dùng API quản trị. Quy trình liên đơn vị đi qua Tầng 2. |
| Tầng 3 → Tầng 3 | Cấm gọi thẳng | Chỉ gọi qua vé dùng một lần của Tầng 1 theo hợp đồng năng lực. |
| Tầng 1, Tầng 2 → tên ngành, tên ứng dụng | Cấm ghi cứng ở cả hai tầng | `npm run check:neutral` hiện chạy trong CI repo lõi, gồm mã Console |
| Ứng dụng → lưu trữ cục bộ | Cấm | `check:storage` ở các repo ứng dụng (dự kiến) |

Chia sẻ theo nhóm và API ghi nhật ký nghiệp vụ hiện mới ở mức hợp đồng dự kiến.

CI của repo lõi chạy `npm run check:neutral` trên cả mã Console để chặn từ vựng ngành lọt vào Tầng 1 và Tầng 2. Repo này chưa có `check:storage`. Kiểm tra đó dự kiến dành cho các repo ứng dụng.

## Phụ thuộc gói npm

Sơ đồ dưới đây mô tả hướng phụ thuộc dự kiến giữa các tầng. Tầng dưới không import gói của tầng trên.

```text
@junctura/server-client (Tầng 1)
  └── @junctura/ui (Tầng 2)
        └── Các gói ngành và ứng dụng ở repo riêng (Tầng 3)
```

Ứng dụng Tầng 3 dùng `@junctura/ui` và các gói thành phần của gói ngành. Ứng dụng không tự dựng lại các thành phần giao diện đã có ở Tầng 2.

## Sơ đồ

```mermaid
flowchart TB
  subgraph L3["Tầng 3 · Nền tảng kinh doanh số"]
    PACK["Các gói ngành"]
    SECTOR_APPS["Các ứng dụng ở repo riêng"]
    OTHER_SECTOR_APP["Ứng dụng Tầng 3 khác"]
  end

  subgraph L2["Tầng 2 · Không gian năng lực số"]
    WS["junctura-workspace<br/>giao diện dùng chung · @junctura/ui"]
  end

  subgraph L1["Tầng 1 · Nền tảng dịch vụ lõi"]
    CORE["junctura-dxos<br/>định danh · dữ liệu · tệp · quy trình<br/>năng lực · kiểm toán"]
  end

  SECTOR_APPS -->|"API"| WS
  SECTOR_APPS -->|"giới hạn"| CORE
  OTHER_SECTOR_APP -->|"API"| WS
  OTHER_SECTOR_APP -->|"giới hạn"| CORE
  WS --> CORE
  PACK -.->|"đọc khi triển khai"| WS
  CORE -->|"chuyển lời gọi · vé dùng một lần"| OTHER_SECTOR_APP
```

## Ba mức demo

1. **Chỉ Tầng 1:** chạy `junctura-dxos` với lõi và Console để cho thấy các chức năng định danh, cổng API, dữ liệu, tệp, quy trình, chia sẻ năng lực và kiểm toán hoạt động.
2. **Tầng 1 + Tầng 2:** thêm `junctura-workspace` và một gói ngành, sau đó đổi gói qua cấu hình. Tiêu chí đạt mức 2 là có ít nhất một ứng dụng H–P–D–I dùng Core trong một luồng đầu cuối.
3. **Đủ ba tầng:** thêm danh mục dùng chung và các ứng dụng ở repo riêng.

## Trạng thái hiện tại

- **Tầng 1:** đã chạy và được kiểm thử trong repo này.
- **Tầng 2:** `junctura-workspace` đã phát hành (v0.6.x) và chạy end-to-end trên Core.
- **Tầng 3:** các gói ngành và ứng dụng ở repo riêng đang chuyển dữ liệu về Tầng 1. Mức demo thứ ba vẫn là dự kiến.

Tài liệu dùng "đang" hoặc "dự kiến" để đánh dấu các mục chưa hoàn tất. Mô tả trong tài liệu thiết kế chưa đủ để xác nhận một tính năng đã chạy.
