<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Mô hình ba tầng

Các tổ chức thường mua hoặc tự xây từng phần mềm riêng lẻ. Mỗi phần mềm có cách đăng nhập, lưu dữ liệu, phân quyền và chạy quy trình riêng, nên dữ liệu bị chia cắt. Với hệ thống nguyên khối thì mỗi lần đổi nghiệp vụ lại phải sửa lõi, và tổ chức vẫn phụ thuộc vào một nhà cung cấp.

Junctura DX-OS chia hệ thống thành ba tầng: nền tảng dùng chung, không gian làm việc dùng chung và ứng dụng ngành. Tầng trên đổi nghiệp vụ mà không đụng đến tầng nền. Tầng nền phục vụ nhiều ngành và không dùng từ vựng của ngành nào. Cấu hình và thư viện của một ngành đi theo gói ngành, đứng cạnh các tầng chứ không nằm trong tầng nào.

## Tầng 1: nền tảng dịch vụ lõi

Tầng 1 là nền tảng dịch vụ lõi (headless PaaS). Lõi cung cấp qua API những dịch vụ mà mọi ứng dụng cần và không phục vụ trực tiếp người dùng cuối. Các dịch vụ tối thiểu gồm định danh và đăng nhập một lần, cổng API, dữ liệu có cấu trúc, lưu trữ tệp và bộ máy chạy quy trình. Lõi còn quản lý bí mật, sao lưu và khôi phục, cung cấp dịch vụ để ứng dụng chia sẻ năng lực, và xác minh nhật ký bằng chuỗi băm SHA-256 dựa trên dữ liệu cùng đầu chuỗi trong cơ sở dữ liệu.

Tầng 1 làm những việc sau:
- Cung cấp năng lực dùng chung qua API công khai có định danh, phân quyền và ghi vết.
- Lưu mọi trạng thái của hệ thống: bản ghi, tệp, quy trình, định danh và bí mật.
- Chạy đầy đủ khi không có Console. Console là bảng điều khiển phát hành cùng lõi, để chuyên viên theo dõi hệ sinh thái. Console gọi lõi qua cổng API như các bên khác, xử lý quyền truy cập nền tảng (đăng ký ứng dụng, quyền dùng chức năng) và không can thiệp vào quyết định nghiệp vụ.

Tầng 1 không làm những việc sau:
- Ghi cứng tên ngành, tên ứng dụng, tên đơn vị hay quy trình nghiệp vụ.
- Biết ứng dụng thuộc ngành nào hay dữ liệu chảy theo luồng nào. Lõi chỉ biết mã ứng dụng và tên do ứng dụng tự đặt, và không có khái niệm "luồng". Tầng 2 tách luồng theo ngành dựa trên tenant và đơn vị mà lõi đã có.
- Chạy nghiệp vụ ngành hoặc ra quyết định nghiệp vụ thay ứng dụng.
- Làm giao diện người dùng cuối cho một ngành.

Repo: `junctura-dxos` chứa lõi headless, SDK `@junctura/server-client` và Console quản trị.

## Tầng 2: không gian làm việc dùng chung

Tầng 2 là không gian làm việc có giao diện cho người dùng cuối, số hóa các hoạt động quản trị dùng chung. Không gian này không phụ thuộc ngành và đi theo thang H–P–D–I: Con người số, Quy trình số, Dữ liệu số, Trí tuệ số. Mã Tầng 2 không chứa nghiệp vụ ngành. Khi triển khai, Tầng 2 đọc phần nghiệp vụ từ gói ngành (pack).

Tầng 2 làm những việc sau:
- Cung cấp giao diện dùng chung gồm hồ sơ, công việc, bảng tin, danh bạ và các màn hình quản trị nội bộ.
- Là nơi duy nhất dùng SDK `@junctura/server-client` để đi xuống Tầng 1, và cung cấp API Workspace cho ứng dụng Tầng 3.
- Đọc gói ngành để hiển thị quy trình, biểu mẫu và loại đơn vị do gói khai báo.
- Với hồ sơ chạy cùng một client, đổi token đăng nhập của người dùng lấy bearer ngắn hạn qua `POST /v1/token-exchange` để gọi API dưới danh nghĩa người đó.

Tầng 2 không làm những việc sau:
- Có cơ sở dữ liệu riêng, dùng SQLite hay ghi tệp lên đĩa.
- Ghi cứng tên ngành, tên ứng dụng hoặc quy tắc nghiệp vụ chuyên ngành.
- Quyết định nghiệp vụ thay ứng dụng Tầng 3.

Repo: `junctura-workspace` chứa không gian làm việc và thư viện giao diện `@junctura/ui`.

## Tầng 3: ứng dụng ngành

Tầng 3 chứa nghiệp vụ chuyên ngành và gắn vào hoặc tháo khỏi hệ thống được. Mỗi ứng dụng giữ quy tắc, giao diện và bản ghi nghiệp vụ của mình, và dùng gói ngành để chạy quy trình của ngành đó.

Tầng 3 làm những việc sau:
- Dùng Tầng 2 qua API Workspace để truy cập hồ sơ, công việc, bảng tin và danh bạ.
- Trao đổi với ứng dụng khác bằng năng lực. Khi tính năng thực thi năng lực được bật, Core chuyển yêu cầu đến ứng dụng cung cấp bằng vé dùng một lần, theo hợp đồng năng lực. Nếu lời gọi có chủ thể dữ liệu, Core kiểm tra đồng thuận theo chính sách hiện hành.
- Tháo khỏi hệ thống mà không làm hỏng Tầng 1 và Tầng 2.

Tầng 3 không làm những việc sau:
- Gọi thẳng ứng dụng Tầng 3 khác.
- Dùng API quản trị của Tầng 1.
- Giữ cơ sở dữ liệu riêng hoặc ghi tệp cục bộ. Dữ liệu nghiệp vụ nằm ở Tầng 1.

## Gói ngành

Gói ngành là bộ cấu hình và thư viện của một ngành, nằm trong repo riêng và đứng cạnh ba tầng. Một gói gồm hợp đồng năng lực, quy trình BPMN, loại đơn vị, lược đồ dữ liệu, danh mục dùng chung, dữ liệu mẫu và thư viện giao diện. Gói phục vụ hai phía: Tầng 2 đọc pack để biết loại hồ sơ, biểu mẫu và các bước, còn ứng dụng Tầng 3 dùng hợp đồng năng lực và thư viện giao diện của gói.

Gói ngành mẫu là `junctura-health`. Hợp đồng năng lực của gói bám theo chuẩn trao đổi dữ liệu của ngành đó.

## Nguyên tắc lưu trữ

Tầng 2 và Tầng 3 lưu trạng thái nghiệp vụ qua API Core. Ứng dụng không dùng SQLite, không ghi tệp lên đĩa và không lấy dữ liệu nghiệp vụ từ dữ liệu mẫu lúc chạy. Tầng 1 giữ toàn bộ trạng thái: bản ghi, tệp, quy trình, định danh và bí mật. Chỉ lệnh dựng môi trường mới nạp dữ liệu mẫu vào Tầng 1, và nạp qua API.

Nhờ vậy:
- Xóa container của ứng dụng không làm mất dữ liệu.
- Bản sao lưu đồng bộ các kho của Tầng 1 chứa toàn bộ trạng thái. [Hướng dẫn vận hành](OPERATIONS.md) mô tả phạm vi của `npm run backup` và các thành phần cần sao lưu riêng.
- Console xem được cấu trúc dữ liệu đã chuyển về Core. Phần hiển thị này không chứa bản sao dữ liệu nghiệp vụ.

## Luật gọi giữa các tầng

| Bên gọi → bên được gọi | Luật | Cách |
| --- | --- | --- |
| Tầng 2 → Tầng 1 | Được | Backend Tầng 2 xác thực người dùng và gọi Core qua `@junctura/server-client` bằng định danh ứng dụng đã đăng ký. Với hồ sơ cùng client, backend đổi token đăng nhập của người dùng qua `POST /v1/token-exchange` để gọi dưới danh nghĩa người đó. |
| Tầng 3 → Tầng 2 | Được | Dùng API Workspace để truy cập hồ sơ, công việc, bảng tin và danh bạ. Mọi đường vào Tầng 1 của ứng dụng đi qua đây. |
| Tầng 3 → Tầng 1 | Không gọi trực tiếp | Ứng dụng không gọi Gateway hay API quản trị. Chỉ Core gọi ngược Provider của ứng dụng cung cấp năng lực, bằng vé dùng một lần. |
| Tầng 3 → Tầng 3 | Cấm gọi thẳng | Trao đổi qua vé dùng một lần của Tầng 1, theo hợp đồng năng lực. |
| Tầng 1, Tầng 2 → tên ngành, tên ứng dụng | Cấm ghi cứng | `npm run check:neutral` chạy trong CI của repo lõi, gồm cả mã Console. |
| Ứng dụng → lưu trữ cục bộ | Cấm | Kiểm tra `check:storage` thuộc các repo ứng dụng. Repo này không có. |

Chia sẻ theo nhóm và API ghi nhật ký nghiệp vụ mới ở mức hợp đồng dự kiến.

## Phụ thuộc gói npm

Tầng dưới không import gói của tầng trên. Hướng phụ thuộc dự kiến như sau.

```text
@junctura/server-client (Tầng 1)
  └── @junctura/ui (Tầng 2)
        └── gói ngành và ứng dụng ở repo riêng (ví dụ @junctura/health-ui)
```

Ứng dụng Tầng 3 dùng `@junctura/ui` cùng các gói thành phần của gói ngành, không dựng lại thành phần giao diện đã có ở Tầng 2.

## Sơ đồ

```mermaid
flowchart TB
  subgraph L3["Tầng 3 · Ứng dụng ngành"]
    APPS["Các ứng dụng ở repo riêng"]
  end

  PACK["Gói ngành<br/>pack · hợp đồng năng lực · thư viện giao diện"]

  subgraph L2["Tầng 2 · Workspace"]
    WS["junctura-workspace<br/>API Workspace · @junctura/ui"]
  end

  subgraph L1["Tầng 1 · Nền tảng dịch vụ lõi"]
    CORE["junctura-dxos<br/>định danh · dữ liệu · tệp · quy trình<br/>năng lực · kiểm toán"]
  end

  APPS -->|"API Workspace"| WS
  WS -->|"SDK · Gateway"| CORE
  PACK -.->|"pack, đọc khi triển khai"| WS
  PACK -.->|"hợp đồng · thư viện"| APPS
  CORE -->|"vé dùng một lần"| APPS
```

## Ba mức demo

1. **Chỉ Tầng 1:** chạy `junctura-dxos` với lõi và Console để cho thấy định danh, cổng API, dữ liệu, tệp, quy trình, chia sẻ năng lực và kiểm toán hoạt động.
2. **Tầng 1 và Tầng 2:** thêm `junctura-workspace` và một gói ngành, rồi đổi gói qua cấu hình. Mức này đạt khi có ít nhất một ứng dụng H–P–D–I dùng Core trong một luồng đầu cuối.
3. **Đủ ba tầng:** thêm danh mục dùng chung và các ứng dụng ở repo riêng.

## Trạng thái hiện tại

- Tầng 1 đã chạy và được kiểm thử trong repo này.
- Tầng 2: `junctura-workspace` đã phát hành (v0.6.x) và chạy đầu cuối trên Core.
- Tầng 3: gói ngành và ứng dụng nằm ở repo riêng, đang chuyển dữ liệu về Tầng 1. Mức demo thứ ba vẫn là dự kiến.

Tài liệu dùng "đang" hoặc "dự kiến" cho các mục chưa hoàn tất. Mô tả thiết kế chưa đủ để xác nhận một tính năng đã chạy.
