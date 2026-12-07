<!--
SPDX-FileCopyrightText: 2026 Junctura Contributors
SPDX-License-Identifier: Apache-2.0
-->

# Junctura Console — Công cụ vận hành Tầng 1

> Console là công cụ vận hành Tầng 1 của Core (tương tự Supabase Studio). Console cho phép xem trạng thái nền tảng và chỉ dùng để quyết định về **quyền truy cập nền tảng**, gồm đăng ký ứng dụng, triển khai, gán quyền truy cập, xoay vòng khóa OIDC và cấp quyền chia sẻ. Năng lực, sự đồng ý và truy cập ngoại lệ (break-glass) chỉ có thể xem. Mọi quyết định liên quan đến chúng đều thực hiện qua Core API. Console không khởi chạy, hoàn tất, hủy hay phê duyệt **công việc nghiệp vụ**. Tầng 2 xử lý các quy trình hành chính dùng chung, còn Tầng 3 đưa ra quyết định nghiệp vụ theo ngành. Console không phụ thuộc vào lĩnh vực nghiệp vụ và hiển thị nguyên văn tên quy trình, chủ sở hữu, bước và bộ sưu tập do ứng dụng cung cấp. Core hoạt động đầy đủ mà không cần Console.

Trên các màn hình hiện tại, người vận hành quản lý quyền truy cập ứng dụng, cấu hình, xoay vòng khóa và quyền chia sẻ. Năng lực và truy cập ngoại lệ chỉ có thể xem (xem [Giới hạn](#giới-hạn)).

Hệ thống thiết kế dùng chung hỗ trợ giao diện sáng và tối, điều chỉnh cỡ chữ và hai ngôn ngữ. Tiếng Việt (`vi`) là mặc định, người dùng có thể chuyển sang tiếng Anh (`en`).

## Tên tài khoản và vai trò

Thanh bên và hồ sơ hiển thị tên của tài khoản và nhãn vai trò trên Console. Nếu danh tính không có tên hiển thị, Console đọc tên từ danh mục tài khoản. Nhãn vai trò là “Quản trị viên”, “Quản lý” hoặc “Quản trị viên · chỉ xem”. Console không hiển thị tên vai trò của Core như `core-reader` và không có biểu ngữ chỉ môi trường đang dùng.

## Thuật ngữ

| Khái niệm | Tiếng Việt | Tiếng Anh | Ý nghĩa |
| --- | --- | --- | --- |
| tenant | tổ chức | organization | Một tổ chức có dữ liệu tách biệt với dữ liệu của mọi tổ chức khác. |
| access token | mã truy cập | access token | Mã tạm thời dùng để xác thực bên gọi. |
| idempotency key | mã chống gửi trùng | retry key | Cho phép gửi lại lệnh gọi mà không thực thi hai lần. |
| capability | năng lực | capability | Chức năng mà một ứng dụng cho phép ứng dụng khác gọi. |
| consent | đồng ý | consent | Sự cho phép của một người để dữ liệu của họ được dùng cho một mục đích đến một ngày nhất định. |
| grant / permission | quyền | permission | Cho phép một ứng dụng gọi một năng lực cho một mục đích đến một ngày nhất định. |
| resource share | chia sẻ dữ liệu | data share | Quyền chỉ đọc đối với một mục dữ liệu, có ngày hết hạn. |
| digest / hash | mã kiểm tra (mã băm) | check code (hash) | Mã thay đổi khi nội dung thay đổi, nhờ đó phát hiện được chỉnh sửa. |
| audit log | nhật ký kiểm toán | audit log | Bản ghi ai đã làm gì, cho phép phát hiện việc can thiệp vào nhật ký. |
| API gateway | cổng API | API gateway | Điểm vào duy nhất mà mọi ứng dụng dùng để truy cập nền tảng. |
| request | lệnh gọi | request / call | Một thông điệp mà ứng dụng gửi đến nền tảng. |
| backend / provider origin | phần máy chủ của ứng dụng; địa chỉ máy chủ ứng dụng | application server; application server address | Phần ứng dụng chạy trên máy chủ và có thể lưu giữ thông tin bí mật. |
| consumer / provider | ứng dụng gọi / ứng dụng cung cấp | calling / providing application | Bên sử dụng năng lực và bên cung cấp năng lực đó. |
| workflow | quy trình | workflow | Quy trình BPMN do ứng dụng khởi chạy. Nền tảng thực hiện các bước theo thứ tự. |
| workflow definition | định nghĩa quy trình | workflow definition | Bản mô tả các bước của quy trình đã được cài đặt. |
| execution | lượt chạy | execution | Một lần chạy quy trình do ứng dụng khởi tạo. |
| application-handled step | bước do ứng dụng xử lý | step handled in an application | Một bước trong quy trình do ứng dụng xử lý. Quản trị viên Console chỉ xem được trạng thái của bước. |

- Dùng nhất quán một tên cho mỗi khái niệm trong [vi.ts](../console/src/locales/vi.ts) và [en.ts](../console/src/locales/en.ts). Giải thích thuật ngữ khi xuất hiện lần đầu trên màn hình. Viết câu ngắn, mỗi câu một ý.
- Giữ các tên kỹ thuật như `tenant_id`, đường dẫn API và mã HTTP trong phần dành cho nhà phát triển (tài liệu tham khảo API, chi tiết bảo mật). Luôn kèm lời giải thích.
- Bản tiếng Việt và tiếng Anh phải cùng nghĩa. Thông báo lỗi phải nêu việc gì đã xảy ra và người dùng nên làm gì tiếp theo.

## Điều hướng

[modules.ts](../console/src/constants/modules.ts) định nghĩa các mục hiện có trên thanh bên theo thứ tự dưới đây. Các mục bị giới hạn có thể được ẩn tùy theo quyền. Tài liệu API và Cài đặt nằm ở chân thanh bên.

| ID màn hình | Nhãn tiếng Việt trên thanh bên |
| --- | --- |
| `dashboard` | Tổng quan |
| `ecosystem` | Hệ sinh thái |
| `queue` | Việc cần duyệt |
| `apps` | Ứng dụng |
| `caps` | Năng lực |
| `users` | Người dùng |
| `orgs` | Tổ chức |
| `audit` | Nhật ký kiểm toán |
| `docs` (chân thanh bên) | Tài liệu API |
| `settings` (chân thanh bên) | Cài đặt |

Có thể mở các màn hình khác (`records`, `files`, `workflows`, `connect-map`, `grants`, `consents`, `emergency`, `traffic`, `requests`) từ bảng chức năng, bảng lệnh, thẻ nhỏ hoặc tab liên quan. `SIDEBAR_SCREEN_MAP` ánh xạ `traffic`/`requests` vào `dashboard`, `connect-map`/`grants` vào `caps`, và `consents`/`emergency` vào `audit`. Các màn hình còn lại trong ánh xạ trỏ về chính chúng. Dữ liệu, Tệp và Quy trình không có mục riêng trên thanh bên. Trình đơn tài khoản mở Hồ sơ.

## Màn hình và thao tác

Các thao tác đọc bên dưới dùng `GET` trừ khi có ghi chú khác. Đây là các đường dẫn trên Gateway, chưa có tiền tố proxy mặc định `/api`. Xem [mã máy khách API](../console/src/services/apiClient.ts) và [mã các màn hình](../console/src/components/screens). Việc một mục xuất hiện trên giao diện không cấp quyền thực hiện thao tác trên máy chủ. Trong định nghĩa mô-đun, Dữ liệu, Tệp, Người dùng, Tổ chức, Nhật ký kiểm toán, Đồng ý và Truy cập ngoại lệ đều được đánh dấu `audit.read`.

| Màn hình | Dữ liệu đọc | Thao tác được phép và giới hạn |
| --- | --- | --- |
| Tổng quan (`dashboard`, Hôm nay) | `/v1/metrics/traffic?minutes=60`, `/v1/metrics/requests?limit=40`, `/health`, `/ready`. Đọc `/v1/trust/graph` để đếm việc cần duyệt. Khi có `audit.read`, đọc thêm `/v1/workflows/executions?status=running&limit=100`. | Thông tin hệ thống hiển thị đầu tiên, gồm trạng thái dịch vụ, lệnh gọi, lỗi, độ trễ trung bình và tối đa, cùng biểu đồ lưu lượng. Bên dưới là thông báo một dòng dẫn đến hàng đợi duyệt, số hồ sơ đang chạy và sáu lệnh gọi mới nhất. Console ẩn các lệnh gọi thăm dò định kỳ của chính nó (`/v1/metrics/*`, `/v1/trust/graph`, `/health`, `/ready`). Hướng dẫn bắt đầu được thu gọn ở cuối trang. Tự làm mới mỗi 30 giây. |
| Hệ sinh thái (`ecosystem`, Hệ sinh thái) | `/v1/applications/stats` khi có `audit.read` | Hiển thị số liệu tổng hợp về các ứng dụng đang hoạt động ở chế độ chỉ đọc. Ứng dụng đã bị thu hồi chỉ xuất hiện trong số liệu và trong bảng khi chọn tùy chọn hiển thị ứng dụng đã thu hồi. Bảng ứng dụng hiển thị trạng thái, hoạt động gần nhất, lệnh gọi đến và đi, kết nối, năng lực đã công bố, bản ghi và tệp. Chọn một dòng để mở chi tiết ứng dụng. Một liên kết mở sơ đồ kết nối. Không có thao tác thay đổi dữ liệu. |
| Lưu lượng (`traffic`, Lưu lượng) | `/v1/metrics/features?minutes=60` | Làm mới và xem lệnh gọi, lỗi, độ trễ theo chức năng. Các chức năng được sắp theo số lệnh gọi. Tự làm mới mỗi 30 giây. |
| Nhật ký lệnh gọi (`requests`, Nhật ký request) | `/v1/metrics/requests?limit=100` | Làm mới và lọc theo trạng thái hoặc phương thức. Tự làm mới mỗi 30 giây. |
| Việc cần duyệt (`queue`) | `/v1/trust/graph`. Tra cứu ứng dụng hoặc quyền chia sẻ khi xử lý đề xuất. | Phê duyệt hoặc từ chối đăng ký ứng dụng và quyền chia sẻ đang chờ duyệt. Khi từ chối, phải nhập lý do. Người dùng không thể tự xử lý đề xuất của mình. Hàng đợi tự làm mới mỗi 15 giây. |
| Ứng dụng (`apps`) | `/v1/applications`, `/v1/applications/{id}`, `/{id}/assignments` và `/{id}/oidc-keys`. Phần tổng quan còn đọc dữ liệu về năng lực, chia sẻ và hoạt động. | Tìm kiếm, lọc và chuyển trang. Xem cấu hình và các quyền truy cập đã gán. Người vận hành có đủ quyền có thể cập nhật triển khai, cấp và thu hồi quyền truy cập, xoay vòng khóa và xử lý đăng ký đang chờ duyệt. |
| Năng lực (`caps`) | `/v1/capabilities?limit=100` | Tìm kiếm, lọc danh mục theo trạng thái và làm mới. Chỉ xem, không có thao tác công bố hay gọi năng lực. |
| Kết nối ứng dụng (`connect-map`, Sơ đồ kết nối) | `/v1/trust/graph` | Ẩn các ứng dụng đã bị thu hồi và quyền chia sẻ của chúng. Trên sơ đồ, các ứng dụng nối với nhau bằng những kết nối đang hiển thị nằm chung một dải. Mỗi ứng dụng không có kết nối nằm ở một dải riêng. Các dải không chồng lên nhau. Có thể kéo nút tròn trong dải hoặc di chuyển bằng Shift và các phím mũi tên. Mỗi cặp ứng dụng có một mũi tên ghi số quyền chia sẻ giữa chúng. Ban đầu, bộ lọc chỉ hiện các quyền còn hiệu lực. Chọn mũi tên hoặc ứng dụng để xem chi tiết. Có thể thu hồi nếu có quyền (`trust.write` hoặc `trust.approve`) và phải nêu lý do. Chế độ xem “Ai mượn gì” có một thẻ cho mỗi ứng dụng, với cách gọi dễ hiểu (“X mượn Y từ Z”) và trạng thái quyền. Chế độ xem theo tầng lấy dữ liệu trực tiếp từ đồ thị kết nối. Chế độ này đếm các ứng dụng thực sự kết nối với Core và các quan hệ chia sẻ đang có hiệu lực giữa chúng. Cổng API và Core nằm bên dưới, tiếp theo là phần giải thích ngắn về Tầng 2 và Tầng 3. Core không thể phân loại ứng dụng theo tầng nên sơ đồ không xếp ứng dụng nào vào các tầng. |
| Danh mục năng lực (`catalog`, Danh mục chức năng) | `/v1/capabilities/catalog`, `/v1/trust/graph` | Danh sách chỉ đọc gồm các chức năng đã công bố, tên bên cung cấp và số ứng dụng đang dùng từng chức năng, kèm liên kết đến Quyền truy cập. Phần máy chủ của ứng dụng gửi yêu cầu dùng chức năng. Console không có nút gửi yêu cầu. Người vận hành chỉ xem và xử lý yêu cầu. |
| Quyền chia sẻ (`grants`, Quyền truy cập) | `/v1/trust/graph`. Có thể đọc thêm `/v1/audit-events?limit=100` và `/v1/directory/principals` khi có `audit.read`. | Tìm kiếm và lọc các quan hệ đang chờ duyệt, còn hiệu lực, đã bị từ chối, đã bị thu hồi hoặc đã hết hạn. Xem siêu dữ liệu về người đề xuất và quyết định. Người có `trust.approve` có thể phê duyệt hoặc từ chối đề xuất đang chờ và thu hồi quyền còn hiệu lực. Khi từ chối hoặc thu hồi, phải nhập lý do. Không có thao tác tạo, đề xuất hay gia hạn. |
| Dữ liệu (`records`, Dữ liệu) | `/v1/storage/summary`, `/v1/storage/collections?application={id}` | Chỉ đọc số liệu tổng hợp và cấu trúc bộ sưu tập, gồm tên và kiểu trường, tỷ lệ có dữ liệu, số lượng và thời điểm cập nhật. Không có giá trị bản ghi, dòng mẫu hay biểu mẫu chỉnh sửa. |
| Tệp (`files`, Tệp) | `/v1/storage/summary`, `/v1/storage/files?application={id}&path={folder}` | Liệt kê các ứng dụng có tệp trước. Duyệt từng cấp thư mục, sắp xếp và chuyển giữa dạng bảng và lưới. Tên đã che được hiển thị nguyên văn như máy chủ trả về, cùng kích thước, loại tệp và trạng thái quét. Core lưu tệp theo mã định danh và danh sách thư mục ẩn các mục có tên là mã định danh. Vì vậy, một ứng dụng có thể có tệp dù thư mục gốc không liệt kê mục nào. Khi đó Console thông báo tình trạng này, nêu số lượng và kích thước tệp thay cho thông báo “thư mục trống”. Không thể tải xuống, xem trước, tải lên hay xóa. |
| Nguồn gốc dữ liệu (`lineage`, Dữ liệu này từ đâu) | `/v1/applications/stats`, `/v1/storage/summary`, `/v1/lineage/records/{collection}`, `/v1/lineage/records/{collection}/{id}` | Chọn ứng dụng sở hữu và một bộ sưu tập của ứng dụng từ các danh sách có kèm số bản ghi. Bảng liệt kê bản ghi trong bộ sưu tập từ mới đến cũ, gồm thời điểm tạo, ID rút gọn, phiên bản, trạng thái đã lưu trữ hoặc đang dùng, cờ đồng ý và đơn vị. Có thể chọn khoảng ngày theo UTC. Nút “tải thêm” dùng con trỏ phân trang. Chọn một bản ghi để xem nguồn gốc mà không cần nhập UUID. Cũng có thể mở bản ghi từ liên kết chứa `ownerAppId`, `collection` và `id` hoặc dán ID của bản ghi. Nút tra cứu chỉ bật khi cả ba trường đều hợp lệ. Các lượt tra cứu thành công được lưu thành lối tắt trong trình duyệt hiện tại và có thể xóa. Lối tắt chỉ lưu mã định danh. API chỉ trả siêu dữ liệu và không bao giờ trả nội dung bản ghi. Danh sách được đọc từ `/v1/lineage/records/{collection}`. |
| Quy trình (`workflows`, Quy trình) | `/v1/workflows/summary`, `/v1/workflows/executions?limit=100` | Chỉ xem tóm tắt định nghĩa, chủ sở hữu và các bước theo thứ tự. Với lượt chạy, có thể xem ID, quy trình, ứng dụng sở hữu, trạng thái và thời điểm bắt đầu hoặc kết thúc. Lọc theo trạng thái đang chạy, đã hoàn tất hoặc đã hủy. Phân trang ngay trên dữ liệu đã tải. Không có nội dung từng hồ sơ, người được giao hay tiến độ chi tiết. Không thể khởi chạy, hoàn tất, phê duyệt hay hủy. |
| Người dùng (`users`) | `/v1/directory/principals`. Đọc `/v1/applications` để liên kết với ứng dụng mà tài khoản sở hữu. | Tài khoản không có tên hiển thị được đặt tên theo nguồn gốc, chẳng hạn tài khoản máy chủ của các ứng dụng mà nó sở hữu, người phê duyệt độc lập, người quản lý danh mục đơn vị hoặc nhân viên cổng thông tin được đánh số. Vai trò của mỗi tài khoản được xác định từ thông tin Core lưu về loại tài khoản, ứng dụng mà tài khoản sở hữu và các quyền của nó. Các vai trò gồm quản trị viên, tài khoản ứng dụng, nhân viên cổng thông tin, người phê duyệt truy cập, người quản lý danh mục và người xem nhật ký kiểm toán. Nếu không có quyền nào cho biết vai trò, màn hình hiển thị “chưa rõ vai trò”. Khi hai tài khoản trùng tên hiển thị, mỗi tài khoản hiện thêm client dùng để đăng nhập và phần đầu của định danh subject để phân biệt. Các tài khoản được nhóm theo vai trò. Tài khoản ứng dụng được chia nhóm theo ứng dụng mà chúng sở hữu, dựa trên subject của chủ sở hữu ứng dụng. Nhân viên cổng thông tin được chia nhóm theo các ứng dụng có client ID bắt đầu bằng tên client mà họ dùng để đăng nhập (`health-portal-web` → `health-portal-…`). Ngoài thông tin chủ sở hữu, Core không lưu liên kết giữa từng tài khoản và ứng dụng. Vì vậy, các tài khoản dùng chung một tài khoản dịch vụ để đăng ký sẽ hiển thị cùng các ứng dụng. Tìm theo tên, tổ chức hoặc chức danh. Lọc theo tổ chức hoặc vai trò. Xem tài khoản có được bật hay không và danh sách quyền đã dịch, trình bày theo nhóm. Core không lưu thông tin tài khoản thuộc Tầng 2 hay Tầng 3. Người dùng cuối của mỗi đơn vị được liệt kê trong mục Tổ chức. Tài khoản đang dùng có nhãn “Bạn”. Không thể sửa người dùng hoặc vai trò. |
| Tổ chức (`orgs`) | `/v1/directory/units`, `/v1/directory/unit-types`, `/v1/directory/units/{unit}/groups`, `/v1/directory/units/{unit}/members`, `/v1/directory/principals`, `/v1/applications?unit={unit}` | Danh sách đơn vị không có quan hệ cha con và được nhóm theo tên loại đơn vị. Chọn một đơn vị để xem số nhóm, số thành viên và số ứng dụng đã triển khai, cùng danh sách các nhóm, thành viên (kèm các nhóm mà họ tham gia) và ứng dụng đã triển khai. Giao diện chỉ hiển thị tên. Khóa của loại đơn vị, đơn vị và nhóm được giữ nội bộ. Thành viên chưa có tên hiển thị trong hệ thống sẽ xuất hiện là chưa có tên. Workspace quản lý các cấp vai trò. Core không lưu thông tin này. Mở ứng dụng để quản lý quyền truy cập. |
| Nhật ký kiểm toán (`audit`) | `/v1/audit-events?limit=100` | Tìm kiếm hoặc lọc các sự kiện đã tải và xuất kết quả lọc ra CSV. `POST /v1/audit-events/verify` kiểm tra tính toàn vẹn của chuỗi sự kiện. Không thể sửa sự kiện. |
| Sự đồng ý (`consents`, Đồng ý của người dùng) | `/v1/me/consents` | Chỉ xem số lượng và danh sách trạng thái có thể tìm kiếm của chủ thể hiện tại. Không thể rút lại sự đồng ý hoặc thao tác thay người dùng khác. |
| Truy cập ngoại lệ (`emergency`, Truy cập ngoại lệ (break-glass)) | `/v1/emergency-accesses` | Chỉ xem số lượng và danh sách các lượt xem xét, tìm kiếm và lọc theo trạng thái. Không có thao tác yêu cầu truy cập ngoại lệ hoặc ra quyết định khi xem xét. |
| Chức năng (`platform`) | `/health`, `/ready` | Xem mô tả chức năng, làm mới trạng thái tổng hợp của dịch vụ, mở màn hình hoặc tài liệu liên quan. Các mô phỏng minh họa không gọi API nghiệp vụ. |
| Tài liệu API (`docs`) | Hướng dẫn đi kèm và siêu dữ liệu API được tạo tự động | Tìm kiếm tài liệu tham khảo API theo nhóm, mở rộng phần tham số và phản hồi, sao chép URL cơ sở hoặc lệnh cURL. Không thể gọi API trực tiếp từ giao diện. |
| Cài đặt (`settings`) | Kiểm tra kết nối qua `/health` | Lưu cục bộ URL Gateway được phép. Chọn ngôn ngữ, giao diện và cỡ chữ. Không ghi cấu hình lên máy chủ. |
| Hồ sơ (`profile`) | Phiên đã xác minh qua `/v1/identity`, sẵn có trong bộ nhớ | Xem danh tính, vai trò và quyền. Đổi ngôn ngữ hoặc giao diện. Đăng xuất. |
| Trang chào mừng (`welcome`) | Nội dung tĩnh | Mở màn hình đăng nhập. |
| Đăng nhập (`login`) | `/login-hints.json`, các điểm cuối OIDC mô tả bên dưới, sau đó là `/v1/identity` | Đăng nhập bằng mật khẩu hoặc SSO với PKCE. Có thể thử xác minh lại danh tính. |

Để xử lý đăng ký ứng dụng, Console gọi `POST /v1/approvals`, sau đó gọi `POST /v1/applications/{id}/approve` hoặc `/state`. Thao tác thu hồi dùng `/state`. Khi duyệt quyền chia sẻ, Console đọc `GET /v1/trust/grants/{id}` trước, tạo quyết định phê duyệt rồi gọi `POST /v1/trust/grants/{id}/activate`. Khi từ chối hoặc thu hồi quyền chia sẻ, Console gọi `POST /v1/trust/grants/{id}/revoke`. Các thao tác ghi gắn với phiên bản gửi kèm `If-Match`.

Trang chi tiết ứng dụng cũng có thẻ Hoạt động lấy dữ liệu từ `/v1/applications/stats` và chỉ hiển thị khi có
`audit.read`. Thẻ hiển thị hoạt động gần nhất, lệnh gọi, kết nối, năng lực đã công bố, bản ghi và tệp.
Nếu không có mục tương ứng, thẻ hiển thị thông báo không có dữ liệu. Nếu lệnh gọi thất bại, lỗi hiện ngay trên thẻ.
Mã máy khách API kiểm tra toàn bộ phản hồi thống kê. Dữ liệu sai định dạng khiến cả trang Hệ sinh thái
và thẻ Hoạt động hiển thị lỗi, kèm tùy chọn thử lại. Console không
điền số 0 thay cho dữ liệu lỗi.

## Bảo mật

- Mã truy cập chỉ được giữ trong bộ nhớ của tab. Khi khởi động, Console xóa các mã từng được lưu theo cơ chế cũ. Tải lại trang thì phải đăng nhập lại. Trong giao dịch OIDC, `sessionStorage` tạm giữ thông tin trạng thái, mã xác minh và nonce. Các giá trị này sau đó được xóa và không phải là mã truy cập được lưu lâu dài.
- [oidc.ts](../console/src/services/oidc.ts) và [LoginForm](../console/src/components/screens/login/LoginForm.tsx) triển khai SSO bằng mã ủy quyền với S256 PKCE và biểu mẫu tên người dùng, mật khẩu dùng luồng cấp quyền bằng mật khẩu. Cả hai dùng client `junctura-console` tại `/identity/realms/junctura/protocol/openid-connect/{auth,token,logout}` trên origin của Gateway đã cấu hình. Với `/api` tương đối, Console dùng cùng origin. Realm đi kèm bật cả hai luồng. Màn hình đăng nhập có thể điền sẵn gợi ý đăng nhập công khai nếu bản demo có cung cấp. Xem [Vận hành](OPERATIONS.md).
- Danh tính của phiên chỉ lấy từ `/v1/identity`. Các trạng thái thiếu danh tính, bị từ chối, không có quyền, dịch vụ không khả dụng và hết thời gian chờ được phân biệt rõ. Quyền trên giao diện dựa trên vai trò đã xác minh. Core và cơ sở dữ liệu vẫn quyết định quyền thực thi. Lệnh gọi xác minh danh tính hết thời gian chờ sau 6 giây.
- URL Gateway chỉ được dùng đường dẫn tương đối cùng origin hoặc origin loopback qua HTTP(S) (`localhost`, `127.0.0.1`, `[::1]`). URL tuyệt đối không được chứa thông tin xác thực, chuỗi truy vấn hay phần fragment. Console xóa URL đã lưu nếu không hợp lệ. Mã máy khách từ chối gửi thông tin xác thực bearer đến đích chưa được phép. Giữ thông tin bí mật của máy chủ ứng dụng bên ngoài mã chạy trong trình duyệt.
- [Dockerfile](../console/Dockerfile) dùng các image Node/Nginx cố định phiên bản trong bản dựng nhiều giai đoạn và chạy bằng tài khoản `nginx` không có quyền root. [Compose](../compose.yaml) đặt hệ thống tệp gốc ở chế độ chỉ đọc, loại bỏ toàn bộ Linux capabilities, bật `no-new-privileges` và cấp một vùng tmpfs nhỏ tại `/tmp`. Khi chạy, container phục vụ tệp tĩnh mà không cần Node/Vite.

## Chạy cục bộ

Dùng Node.js 24 và chạy lệnh từ thư mục gốc của kho mã. Làm theo [Hướng dẫn bắt đầu](GETTING_STARTED.md) để khởi động và cấu hình Core.

```bash
npm ci --prefix console
npm run console                        # Vite development server
npm run console:test                   # unit/component/example checks
npm run console:build                  # TypeScript check and production build
npm run console:check:endpoints        # generated endpoint freshness
npm --prefix console run check:api-reference
npm run test:console-container         # packaged image/proxy contract (Docker required)
docker compose --profile console up --build -d
# Stop only the Console; preserve Core services and volumes:
docker compose --profile console stop console
```

Vite phục vụ tại `http://localhost:3000/` và chuyển tiếp `/api` đến `http://127.0.0.1:8080` sau khi bỏ tiền tố `/api`. Vite cũng chuyển tiếp `/identity` đến cùng Gateway. Bản Console đóng gói lắng nghe tại `http://127.0.0.1:3000/` (dùng `CONSOLE_PORT` để đổi cổng trên máy chủ) và chuyển tiếp đến `gateway:8080` trên mạng Compose `edge`. Core có thể chạy riêng bằng `docker compose up -d`. Console là một profile tùy chọn. Khi dựng image, dùng thư mục gốc của kho mã làm ngữ cảnh bản dựng để có các thông báo giấy phép.

### Đăng nhập vào bản Console đóng gói

Image đóng gói chỉ chuyển tiếp `/api/*` đến Gateway và không có quy tắc định tuyến cho `/identity/`. Với đường dẫn cơ sở tương đối mặc định `/api`, các lệnh gọi đến điểm cuối OIDC dùng `/identity/realms/junctura/protocol/openid-connect/{auth,token,logout}` trên origin của Console. Vì vậy, chỉ chạy image này thì không thể hoàn tất đăng nhập. Trong Compose, Gateway ([infra/nginx/default.conf](../infra/nginx/default.conf)) phục vụ `/identity/` trên cổng 8080, còn Console mở cổng riêng 3000. Để đăng nhập qua bản Console đóng gói, đặt một reverse proxy dùng chung một origin trước hai dịch vụ. Proxy chuyển `/identity/` đến Gateway và mọi đường dẫn khác đến Console, như cấu hình demo công khai trong tài liệu [Vận hành](OPERATIONS.md). Máy chủ phát triển Vite ([vite.config.ts](../console/vite.config.ts)) chuyển tiếp cả `/identity` và `/api` đến `http://127.0.0.1:8080`.

## Quy ước của proxy trong bản đóng gói

Bảng dưới đây liệt kê mọi đường dẫn API được cấu hình trong [default.conf](../console/nginx/default.conf). Proxy bỏ tiền tố `/api` trước khi chuyển tiếp. `{id}` là UUID viết thường. `{executionId}` khớp với `[A-Za-z0-9:_-]{1,128}`. Một tuyến được phép không nhất thiết có thao tác tương ứng trên Console. Console chỉ đọc quy trình và không thực hiện thao tác ghi lên quy trình nghiệp vụ.

| Đường dẫn trên Gateway | Phương thức được phép |
| --- | --- |
| `/health` | GET |
| `/ready` | GET |
| `/v1/identity` | GET |
| `/v1/applications/{id}` | GET |
| `/v1/applications/stats` | GET |
| `/v1/applications/{id}/approve`, `/v1/applications/{id}/state` | POST |
| `/v1/applications` | POST |
| `/v1/approvals` | POST |
| `/v1/audit-events` | GET |
| `/v1/audit-events/verify` | POST |
| `/v1/capabilities` | GET |
| `/v1/me/consents` | GET |
| `/v1/emergency-accesses` | GET |
| `/v1/metrics/traffic` | GET |
| `/v1/metrics/requests` | GET |
| `/v1/metrics/features` | GET |
| `/v1/directory/principals` | GET |
| `/v1/directory/units`, `/v1/directory/units/{unit}/members` | GET |
| `/v1/trust/graph` | GET |
| `/v1/trust/grants/{id}` | GET |
| `/v1/trust/grants/{id}/activate`, `/v1/trust/grants/{id}/revoke` | POST |
| `/v1/workflows/definitions` | GET |
| `/v1/workflows/executions` | GET |
| `/v1/workflows/summary` | GET |
| `/v1/storage/summary` | GET |
| `/v1/storage/files` | GET |
| `/v1/storage/collections` | GET |
| `/v1/workflows/executions/{executionId}` | GET |
| `/api` (không chuyển tiếp) | Không có (404) |
| Mọi đường dẫn `/api/*` khác (không chuyển tiếp) | Không có (404) |

- Các đường dẫn `/api` khác trả về 404. Dùng sai phương thức trên một tuyến được phép sẽ nhận mã 405. Proxy trả về 400 nếu đường dẫn chứa các dạng mã hóa của dấu gạch chéo, gạch chéo ngược, dấu chấm, dấu phần trăm, NUL, dấu hỏi hoặc dấu thăng, hoặc nếu đường dẫn có đoạn dấu chấm ở dạng nguyên văn hay có `//`.
- Cơ chế trả về trang SPA dự phòng yêu cầu `Accept: text/html`. Proxy không trả về trang khung SPA khi thiếu tệp tĩnh hoặc source map, hay khi lệnh gọi API thất bại. Lỗi từ máy chủ phía sau vẫn được trả về dưới dạng lỗi. [proxy.conf](../console/nginx/proxy.conf) đặt thời gian chờ kết nối là 3 giây và thời gian chờ gửi hoặc đọc là 15 giây. Cấu hình này tắt việc thử lại với máy chủ phía sau và việc viết lại chuyển hướng, đồng thời chuyển tiếp thông tin xác thực của bên gọi đến các tuyến được phép.
- `/healthz` trả về `ok` khi kiểm tra tình trạng của image. `/login-hints.json` phục vụ tệp JSON được cung cấp hoặc trả về 404, không dùng trang SPA dự phòng.
- Các header bật `nosniff`, chặn nhúng trong frame, đặt `no-referrer`, tắt camera, micrô và định vị, đồng thời áp dụng chính sách cùng origin cho cửa sổ mở và tài nguyên. CSP mặc định chỉ cho phép nguồn cùng origin và cũng giới hạn script ở cùng origin. CSP cho phép kiểu nội tuyến, biểu định kiểu, phông chữ và kết nối của Google Fonts, cùng hình ảnh và phông chữ từ cùng origin hoặc nguồn dữ liệu nội tuyến. CSP đặt `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`. Cấu hình HTTP đi kèm không có HSTS.
- Khi thêm lệnh gọi từ Console đến một tuyến mới trên Gateway, cập nhật [default.conf](../console/nginx/default.conf) và [scripts/check-console-container.mjs](../scripts/check-console-container.mjs).

## Ví dụ OpenAPI

[generate-endpoints.mjs](../console/scripts/generate-endpoints.mjs) tạo `foundationEndpoints.json` từ [foundation-api.openapi.json](contracts/foundation-api.openapi.json). [openapiData.ts](../console/src/constants/openapiData.ts) tạo ví dụ cURL và TypeScript Fetch dùng đúng phương thức, tham số và kiểu nội dung. Ví dụ đặt thông tin xác thực bearer đúng chỗ, dùng `If-Match`/`Idempotency-Key` khi bắt buộc, đồng thời minh họa cách xử lý dữ liệu nhị phân và phản hồi rỗng `204`. Các ví dụ dùng mã định danh giả lập và thông tin xác thực giữ chỗ. Với nội dung yêu cầu Foundation phụ thuộc thời gian, ví dụ tạo mốc thời gian nằm trong tương lai.

[generate-api-reference.mjs](../console/scripts/generate-api-reference.mjs) bổ sung chi tiết về phản hồi và quyền, cùng hợp đồng Capability, vào siêu dữ liệu Foundation. Màn hình tài liệu tham khảo hiện tại cho phép sao chép lệnh cURL. Sau khi thay đổi hợp đồng, tạo lại dữ liệu bằng `npm --prefix console run generate:endpoints` và `npm --prefix console run generate:api-reference`, rồi chạy cả hai lệnh kiểm tra độ cập nhật ở trên. CI kiểm tra cả hai đầu ra, chạy thử các ví dụ và dựng Console.

## Giới hạn

- Các danh sách có giới hạn. Mỗi danh sách năng lực, sự kiện kiểm toán và lượt chạy quy trình tải tối đa 100 mục. Nhật ký kiểm toán không đọc trang tiếp theo qua `nextCursor`. Phân trang quy trình chỉ áp dụng cho dữ liệu đã tải. Số hồ sơ đang chạy ở Tổng quan cũng bị giới hạn bởi danh sách đã lấy về.
- Trạng thái chức năng hiển thị lại trạng thái tổng hợp từ `/health` và `/ready`. Không có số liệu đo riêng theo bên cung cấp hay mức sử dụng CPU/RAM của máy chủ. Tổng quan hiển thị lưu lượng lệnh gọi, lỗi và độ trễ, không hiển thị tải máy chủ. API đối tượng công khai (`/v1/objects`, `/v2/objects`) chỉ lưu tệp theo UUID và danh sách quản lý ẩn các mục có tên là UUID. Vì vậy, trang Tệp có thể đếm nhưng không thể liệt kê các tệp đó. API cũng không cho đặt tên dễ đọc cho tệp mẫu. Để liệt kê các tệp với ID đã che, kích thước, trạng thái quét và thời điểm, Core cần có điểm cuối quản lý mới. Đây là đề xuất cho Tầng 1 và nằm ngoài phạm vi Console.
- Không có công cụ lưu trữ hay triển khai ứng dụng, màn hình chỉnh sửa người dùng hoặc tổ chức, thao tác công bố năng lực hay thao tác xử lý khi xem xét truy cập ngoại lệ. Console không có mục duyệt thông tin bí mật vì chưa có hợp đồng cho phép liệt kê ở chế độ chỉ đọc.
- Ví dụ trong tài liệu tham khảo API có thể dùng các tuyến nằm ngoài danh sách cho phép của bản đóng gói. Google Fonts cần kết nối mạng. Khi ngoại tuyến, Console dùng phông chữ hệ thống. Bản đóng gói không cung cấp service worker, thiết lập TLS hoặc tên miền được quản lý, hay chứng nhận đầy đủ về khả năng tiếp cận.

Xem [Kiến trúc](ARCHITECTURE.md), [Core API](CORE_API.md), [Bảo mật](SECURITY.md) và [Vận hành](OPERATIONS.md) để biết các hợp đồng liên quan và ranh giới triển khai.
