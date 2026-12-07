<!--
SPDX-FileCopyrightText: 2026 Junctura Contributors
SPDX-License-Identifier: Apache-2.0
-->

# Junctura Console — Công cụ vận hành Tầng 1

> Console là công cụ vận hành Tầng 1 của Core (tương tự Supabase Studio). Người vận hành dùng Console để xem trạng thái nền tảng và chỉ ra quyết định về **quyền truy cập nền tảng**. Các quyết định này gồm đăng ký ứng dụng, triển khai, gán quyền truy cập, xoay vòng khóa OIDC và cấp quyền chia sẻ. Trên Console, người vận hành chỉ xem được năng lực, sự đồng ý và truy cập ngoại lệ (break-glass). Mọi quyết định liên quan đến các mục này đều phải qua Core API. Console không khởi chạy, hoàn tất, hủy hay phê duyệt **công việc nghiệp vụ**. Tầng 2 xử lý các quy trình hành chính dùng chung. Tầng 3 đưa ra quyết định nghiệp vụ theo ngành. Console dùng chung cho mọi lĩnh vực nghiệp vụ và hiển thị nguyên văn tên quy trình, chủ sở hữu, bước và bộ sưu tập do ứng dụng cung cấp. Core hoạt động đầy đủ mà không cần Console.

Trên các màn hình hiện tại, người vận hành quản lý quyền truy cập ứng dụng, cấu hình, xoay vòng khóa và quyền chia sẻ. Năng lực và truy cập ngoại lệ ở chế độ chỉ xem (xem [Giới hạn](#giới-hạn)).

Hệ thống thiết kế dùng chung có giao diện sáng và tối, cho phép đổi cỡ chữ và hỗ trợ hai ngôn ngữ. Console mặc định dùng tiếng Việt (`vi`). Người dùng có thể chuyển sang tiếng Anh (`en`).

## Tên tài khoản và vai trò

Thanh bên và hồ sơ hiển thị tên tài khoản và nhãn vai trò trên Console. Nếu danh tính không có tên hiển thị, Console lấy tên từ danh mục tài khoản. Nhãn vai trò là “Quản trị viên”, “Quản lý” hoặc “Quản trị viên · chỉ xem”. Console không hiển thị tên vai trò của Core như `core-reader` và không có biểu ngữ cho biết môi trường đang dùng.

## Thuật ngữ

| Khái niệm | Tiếng Việt | Tiếng Anh | Ý nghĩa |
| --- | --- | --- | --- |
| tenant | tổ chức | organization | Một tổ chức có dữ liệu tách biệt với dữ liệu của mọi tổ chức khác. |
| access token | mã truy cập | access token | Token tạm thời để xác thực bên gọi. |
| idempotency key | mã chống gửi trùng | retry key | Cho phép gửi lại lệnh gọi mà không thực thi hai lần. |
| capability | năng lực | capability | Chức năng mà một ứng dụng cho phép ứng dụng khác gọi. |
| consent | đồng ý | consent | Một người cho phép dùng dữ liệu của họ cho một mục đích đến một ngày nhất định. |
| grant / permission | quyền | permission | Cho phép một ứng dụng gọi một năng lực cho một mục đích đến một ngày nhất định. |
| resource share | chia sẻ dữ liệu | data share | Quyền chỉ đọc đối với một mục dữ liệu, có ngày hết hạn. |
| digest / hash | mã kiểm tra (mã băm) | check code (hash) | Khi nội dung thay đổi, mã cũng đổi. Có thể dựa vào mã để phát hiện chỉnh sửa. |
| audit log | nhật ký kiểm toán | audit log | Nhật ký ghi lại ai đã làm gì và cho phép phát hiện việc can thiệp vào nhật ký. |
| API gateway | cổng API | API gateway | Điểm vào duy nhất mà mọi ứng dụng dùng để truy cập nền tảng. |
| request | lệnh gọi | request / call | Thông điệp ứng dụng gửi đến nền tảng. |
| backend / provider origin | phần máy chủ của ứng dụng; địa chỉ máy chủ ứng dụng | application server; application server address | Phần ứng dụng chạy trên máy chủ và có thể lưu giữ thông tin bí mật. |
| consumer / provider | ứng dụng gọi / ứng dụng cung cấp | calling / providing application | Bên sử dụng năng lực và bên cung cấp năng lực đó. |
| workflow | quy trình | workflow | Quy trình BPMN do ứng dụng khởi chạy. Nền tảng thực hiện các bước theo thứ tự. |
| workflow definition | định nghĩa quy trình | workflow definition | Bản mô tả các bước của quy trình đã được cài đặt. |
| execution | lượt chạy | execution | Một lần chạy quy trình do ứng dụng khởi tạo. |
| application-handled step | bước do ứng dụng xử lý | step handled in an application | Một bước trong quy trình do ứng dụng xử lý. Quản trị viên Console chỉ xem được trạng thái của bước. |

- Dùng cùng một tên cho mỗi khái niệm trong [vi.ts](../console/src/locales/vi.ts) và [en.ts](../console/src/locales/en.ts). Giải thích thuật ngữ ở lần đầu xuất hiện trên màn hình. Viết câu ngắn, mỗi câu một ý.
- Giữ các tên kỹ thuật như `tenant_id`, đường dẫn API và mã HTTP trong phần dành cho nhà phát triển (tài liệu tham khảo API, chi tiết bảo mật). Luôn kèm lời giải thích.
- Bản tiếng Việt và tiếng Anh phải cùng nghĩa. Thông báo lỗi phải cho người dùng biết chuyện gì đã xảy ra và nên làm gì tiếp theo.

## Điều hướng

[modules.ts](../console/src/constants/modules.ts) khai báo các mục hiện có trên thanh bên theo thứ tự trong bảng. Console có thể ẩn các mục bị giới hạn tùy theo quyền của người dùng. Tài liệu API và Cài đặt nằm ở chân thanh bên.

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

Người dùng có thể mở các màn hình khác (`records`, `files`, `workflows`, `connect-map`, `grants`, `consents`, `emergency`, `traffic`, `requests`) từ bảng chức năng, bảng lệnh, thẻ nhỏ hoặc tab liên quan. `SIDEBAR_SCREEN_MAP` ánh xạ `traffic`/`requests` vào `dashboard`, `connect-map`/`grants` vào `caps`, và `consents`/`emergency` vào `audit`. Các màn hình còn lại trong ánh xạ trỏ về chính chúng. Dữ liệu, Tệp và Quy trình không có mục riêng trên thanh bên. Mở Hồ sơ từ trình đơn tài khoản.

## Màn hình và thao tác

Các thao tác đọc bên dưới dùng `GET` trừ khi có ghi chú khác. Bảng ghi đường dẫn trên Gateway, chưa thêm tiền tố proxy mặc định `/api`. Xem [mã máy khách API](../console/src/services/apiClient.ts) và [mã các màn hình](../console/src/components/screens). Máy chủ vẫn kiểm tra quyền thực hiện thao tác dù mục đó xuất hiện trên giao diện. Định nghĩa mô-đun đánh dấu `audit.read` cho Dữ liệu, Tệp, Người dùng, Tổ chức, Nhật ký kiểm toán, Đồng ý và Truy cập ngoại lệ.

| Màn hình | Dữ liệu đọc | Thao tác được phép và giới hạn |
| --- | --- | --- |
| Tổng quan (`dashboard`, Hôm nay) | `/v1/metrics/traffic?minutes=60`, `/v1/metrics/requests?limit=40`, `/health`, `/ready`. Đọc `/v1/trust/graph` để đếm việc cần duyệt. Khi có `audit.read`, đọc thêm `/v1/workflows/executions?status=running&limit=100`. | Console hiển thị thông tin hệ thống ở đầu trang, gồm trạng thái dịch vụ, lệnh gọi, lỗi, độ trễ trung bình và tối đa, cùng biểu đồ lưu lượng. Bên dưới là thông báo một dòng dẫn đến hàng đợi duyệt, số hồ sơ đang chạy và sáu lệnh gọi mới nhất. Console ẩn các lệnh gọi thăm dò định kỳ của chính nó (`/v1/metrics/*`, `/v1/trust/graph`, `/health`, `/ready`). Console thu gọn phần hướng dẫn bắt đầu ở cuối trang. Tự làm mới mỗi 30 giây. |
| Hệ sinh thái (`ecosystem`, Hệ sinh thái) | `/v1/applications/stats` khi có `audit.read` | Màn hình chỉ đọc, hiển thị số liệu tổng hợp về các ứng dụng đang hoạt động. Bật tùy chọn hiển thị ứng dụng đã thu hồi để đưa các ứng dụng này vào số liệu và bảng. Bảng ứng dụng hiển thị trạng thái, hoạt động gần nhất, lệnh gọi đến và đi, kết nối, năng lực đã công bố, bản ghi và tệp. Chọn một dòng để mở chi tiết ứng dụng. Mở sơ đồ kết nối bằng liên kết trên màn hình. Người dùng không thể thay đổi dữ liệu ở đây. |
| Lưu lượng (`traffic`, Lưu lượng) | `/v1/metrics/features?minutes=60` | Làm mới và xem lệnh gọi, lỗi, độ trễ theo chức năng. Console sắp xếp các chức năng theo số lệnh gọi. Tự làm mới mỗi 30 giây. |
| Nhật ký lệnh gọi (`requests`, Nhật ký request) | `/v1/metrics/requests?limit=100` | Làm mới và lọc theo trạng thái hoặc phương thức. Tự làm mới mỗi 30 giây. |
| Việc cần duyệt (`queue`) | `/v1/trust/graph`. Tra cứu ứng dụng hoặc quyền chia sẻ khi xử lý đề xuất. | Phê duyệt hoặc từ chối đăng ký ứng dụng và quyền chia sẻ đang chờ duyệt. Khi từ chối, phải nhập lý do. Người dùng không thể tự xử lý đề xuất của mình. Hàng đợi tự làm mới mỗi 15 giây. |
| Ứng dụng (`apps`) | `/v1/applications`, `/v1/applications/{id}`, `/{id}/assignments` và `/{id}/oidc-keys`. Phần tổng quan còn đọc dữ liệu về năng lực, chia sẻ và hoạt động. | Tìm kiếm, lọc và chuyển trang. Xem cấu hình và các quyền truy cập đã gán. Người vận hành có đủ quyền có thể cập nhật triển khai, cấp và thu hồi quyền truy cập, xoay vòng khóa và xử lý đăng ký đang chờ duyệt. |
| Năng lực (`caps`) | `/v1/capabilities?limit=100` | Tìm kiếm, lọc danh mục theo trạng thái và làm mới. Chỉ xem, không có thao tác công bố hay gọi năng lực. |
| Kết nối ứng dụng (`connect-map`, Sơ đồ kết nối) | `/v1/trust/graph` | Ẩn các ứng dụng đã bị thu hồi và quyền chia sẻ của chúng. Sơ đồ xếp các ứng dụng có kết nối đang hiển thị vào cùng một dải. Mỗi ứng dụng không có kết nối nằm ở một dải riêng. Các dải không chồng lên nhau. Có thể kéo nút tròn trong dải hoặc di chuyển bằng Shift và các phím mũi tên. Mỗi cặp ứng dụng có một mũi tên ghi số quyền chia sẻ giữa chúng. Ban đầu, bộ lọc chỉ hiện các quyền còn hiệu lực. Chọn mũi tên hoặc ứng dụng để xem chi tiết. Người có quyền (`trust.write` hoặc `trust.approve`) có thể thu hồi quyền chia sẻ và phải nêu lý do. Chế độ xem “Ai mượn gì” có một thẻ cho mỗi ứng dụng, với cách gọi dễ hiểu (“X mượn Y từ Z”) và trạng thái quyền. Chế độ xem theo tầng lấy dữ liệu trực tiếp từ đồ thị kết nối để đếm các ứng dụng thực sự kết nối với Core và các quan hệ chia sẻ còn hiệu lực giữa chúng. Cổng API và Core nằm bên dưới, tiếp theo là phần giải thích ngắn về Tầng 2 và Tầng 3. Core không thể phân loại ứng dụng theo tầng nên sơ đồ không xếp ứng dụng nào vào các tầng. |
| Danh mục năng lực (`catalog`, Danh mục chức năng) | `/v1/capabilities/catalog`, `/v1/trust/graph` | Danh sách chỉ đọc gồm các chức năng đã công bố, tên bên cung cấp và số ứng dụng đang dùng từng chức năng, kèm liên kết đến Quyền truy cập. Phần máy chủ của ứng dụng gửi yêu cầu dùng chức năng. Console không có nút gửi yêu cầu. Người vận hành chỉ xem và xử lý yêu cầu. |
| Quyền chia sẻ (`grants`, Quyền truy cập) | `/v1/trust/graph`. Có thể đọc thêm `/v1/audit-events?limit=100` và `/v1/directory/principals` khi có `audit.read`. | Tìm kiếm và lọc các quan hệ đang chờ duyệt, còn hiệu lực, đã bị từ chối, đã bị thu hồi hoặc đã hết hạn. Xem siêu dữ liệu về người đề xuất và quyết định. Người có `trust.approve` có thể phê duyệt hoặc từ chối đề xuất đang chờ và thu hồi quyền còn hiệu lực. Khi từ chối hoặc thu hồi, phải nhập lý do. Người dùng không thể tạo, đề xuất hay gia hạn quyền chia sẻ tại đây. |
| Dữ liệu (`records`, Dữ liệu) | `/v1/storage/summary`, `/v1/storage/collections?application={id}` | Chỉ đọc số liệu tổng hợp và cấu trúc bộ sưu tập, gồm tên và kiểu trường, tỷ lệ có dữ liệu, số lượng và thời điểm cập nhật. Không có giá trị bản ghi, dòng mẫu hay biểu mẫu chỉnh sửa. |
| Tệp (`files`, Tệp) | `/v1/storage/summary`, `/v1/storage/files?application={id}&path={folder}` | Liệt kê các ứng dụng có tệp trước. Duyệt từng cấp thư mục, sắp xếp và chuyển giữa dạng bảng và lưới. Console hiển thị nguyên văn tên đã che mà máy chủ trả về, kèm kích thước, loại tệp và trạng thái quét. Core lưu tệp theo mã định danh và danh sách thư mục ẩn các mục có tên là mã định danh. Vì vậy, một ứng dụng có thể có tệp dù thư mục gốc không liệt kê mục nào. Khi đó, Console giải thích tình trạng này và báo số lượng, kích thước tệp thay cho thông báo “thư mục trống”. Không thể tải xuống, xem trước, tải lên hay xóa. |
| Nguồn gốc dữ liệu (`lineage`, Dữ liệu này từ đâu) | `/v1/applications/stats`, `/v1/storage/summary`, `/v1/lineage/records/{collection}`, `/v1/lineage/records/{collection}/{id}` | Chọn ứng dụng sở hữu và một bộ sưu tập của ứng dụng từ các danh sách có kèm số bản ghi. Bảng liệt kê bản ghi trong bộ sưu tập từ mới đến cũ, gồm thời điểm tạo, ID rút gọn, phiên bản, trạng thái đã lưu trữ hoặc đang dùng, cờ đồng ý và đơn vị. Có thể chọn khoảng ngày theo UTC. Nút “tải thêm” dùng con trỏ phân trang. Chọn một bản ghi để xem nguồn gốc mà không cần nhập UUID. Cũng có thể mở bản ghi từ liên kết chứa `ownerAppId`, `collection` và `id` hoặc dán ID của bản ghi. Nút tra cứu chỉ bật khi cả ba trường đều hợp lệ. Console lưu các lượt tra cứu thành công thành lối tắt trong trình duyệt hiện tại. Người dùng có thể xóa các lối tắt này. Lối tắt chỉ lưu mã định danh. API chỉ trả siêu dữ liệu và không bao giờ trả nội dung bản ghi. Console lấy danh sách từ `/v1/lineage/records/{collection}`. |
| Quy trình (`workflows`, Quy trình) | `/v1/workflows/summary`, `/v1/workflows/executions?limit=100` | Chỉ xem tóm tắt định nghĩa, chủ sở hữu và các bước theo thứ tự. Với lượt chạy, có thể xem ID, quy trình, ứng dụng sở hữu, trạng thái và thời điểm bắt đầu hoặc kết thúc. Lọc theo trạng thái đang chạy, đã hoàn tất hoặc đã hủy. Phân trang ngay trên dữ liệu đã tải. Không có nội dung từng hồ sơ, người được giao hay tiến độ chi tiết. Không thể khởi chạy, hoàn tất, phê duyệt hay hủy. |
| Người dùng (`users`) | `/v1/directory/principals`. Đọc `/v1/applications` để liên kết với ứng dụng mà tài khoản sở hữu. | Nếu tài khoản thiếu tên hiển thị, Console đặt tên theo nguồn gốc. Ví dụ, màn hình có thể hiện tên theo tài khoản máy chủ của ứng dụng mà tài khoản đó sở hữu, người phê duyệt độc lập, người quản lý danh mục đơn vị hoặc nhân viên cổng thông tin được đánh số. Console xác định vai trò dựa trên thông tin Core lưu về loại tài khoản, ứng dụng do tài khoản sở hữu và các quyền của tài khoản. Các vai trò gồm quản trị viên, tài khoản ứng dụng, nhân viên cổng thông tin, người phê duyệt truy cập, người quản lý danh mục và người xem nhật ký kiểm toán. Nếu không có quyền nào cho biết vai trò, màn hình hiển thị “chưa rõ vai trò”. Khi hai tài khoản trùng tên hiển thị, mỗi tài khoản hiện thêm client dùng để đăng nhập và phần đầu của định danh subject để phân biệt. Console nhóm tài khoản theo vai trò. Với tài khoản ứng dụng, Console nhóm theo ứng dụng do tài khoản sở hữu, dựa vào subject của chủ sở hữu ứng dụng. Với nhân viên cổng thông tin, Console nhóm theo những ứng dụng có client ID bắt đầu bằng tên client họ dùng để đăng nhập (`health-portal-web` → `health-portal-…`). Ngoài thông tin chủ sở hữu, Core không lưu liên kết giữa từng tài khoản và ứng dụng. Vì vậy, các tài khoản dùng chung một tài khoản dịch vụ để đăng ký sẽ hiển thị cùng các ứng dụng. Tìm theo tên, tổ chức hoặc chức danh. Lọc theo tổ chức hoặc vai trò. Xem tài khoản có được bật hay không và danh sách quyền đã dịch, trình bày theo nhóm. Core không lưu thông tin tài khoản thuộc Tầng 2 hay Tầng 3. Người dùng cuối của mỗi đơn vị được liệt kê trong mục Tổ chức. Tài khoản đang dùng có nhãn “Bạn”. Không thể sửa người dùng hoặc vai trò. |
| Tổ chức (`orgs`) | `/v1/directory/units`, `/v1/directory/unit-types`, `/v1/directory/units/{unit}/groups`, `/v1/directory/units/{unit}/members`, `/v1/directory/principals`, `/v1/applications?unit={unit}` | Console nhóm các đơn vị theo tên loại. Danh sách không có quan hệ cha con. Chọn một đơn vị để xem số nhóm, số thành viên và số ứng dụng đã triển khai, cùng danh sách các nhóm, thành viên (kèm các nhóm mà họ tham gia) và ứng dụng đã triển khai. Giao diện chỉ hiển thị tên. Khóa của loại đơn vị, đơn vị và nhóm được giữ nội bộ. Nếu hệ thống chưa có tên hiển thị của thành viên, Console báo thành viên đó chưa có tên. Workspace quản lý các cấp vai trò. Core không lưu thông tin này. Mở ứng dụng để quản lý quyền truy cập. |
| Nhật ký kiểm toán (`audit`) | `/v1/audit-events?limit=100` | Tìm kiếm hoặc lọc các sự kiện đã tải và xuất kết quả lọc ra CSV. `POST /v1/audit-events/verify` kiểm tra tính toàn vẹn của chuỗi sự kiện. Không thể sửa sự kiện. |
| Sự đồng ý (`consents`, Đồng ý của người dùng) | `/v1/me/consents` | Chỉ xem số lượng và danh sách trạng thái của chủ thể hiện tại. Có thể tìm kiếm trong danh sách. Không thể rút lại sự đồng ý hoặc thao tác thay người dùng khác. |
| Truy cập ngoại lệ (`emergency`, Truy cập ngoại lệ (break-glass)) | `/v1/emergency-accesses` | Chỉ xem số lượng và danh sách các lượt xem xét. Có thể tìm kiếm và lọc theo trạng thái. Không có thao tác yêu cầu truy cập ngoại lệ hoặc ra quyết định khi xem xét. |
| Chức năng (`platform`) | `/health`, `/ready` | Xem mô tả chức năng, làm mới trạng thái tổng hợp của dịch vụ, mở màn hình hoặc tài liệu liên quan. Các mô phỏng minh họa không gọi API nghiệp vụ. |
| Tài liệu API (`docs`) | Hướng dẫn đi kèm và siêu dữ liệu API được tạo tự động | Tìm kiếm tài liệu tham khảo API theo nhóm, mở rộng phần tham số và phản hồi, sao chép URL cơ sở hoặc lệnh cURL. Không thể gọi API trực tiếp từ giao diện. |
| Cài đặt (`settings`) | Kiểm tra kết nối qua `/health` | Lưu cục bộ URL Gateway được phép. Chọn ngôn ngữ, giao diện và cỡ chữ. Không ghi cấu hình lên máy chủ. |
| Hồ sơ (`profile`) | Phiên trong bộ nhớ, đã xác minh qua `/v1/identity` | Xem danh tính, vai trò và quyền. Đổi ngôn ngữ hoặc giao diện. Đăng xuất. |
| Trang chào mừng (`welcome`) | Nội dung tĩnh | Mở màn hình đăng nhập. |
| Đăng nhập (`login`) | `/login-hints.json`, các điểm cuối OIDC mô tả bên dưới, sau đó là `/v1/identity` | Đăng nhập bằng mật khẩu hoặc SSO với PKCE. Có thể thử xác minh lại danh tính. |

Khi xử lý đăng ký ứng dụng, Console gọi `POST /v1/approvals`, sau đó gọi `POST /v1/applications/{id}/approve` hoặc `/state`. Console dùng `/state` để thu hồi. Khi duyệt quyền chia sẻ, Console đọc `GET /v1/trust/grants/{id}` trước, tạo quyết định phê duyệt rồi gọi `POST /v1/trust/grants/{id}/activate`. Khi từ chối hoặc thu hồi quyền chia sẻ, Console gọi `POST /v1/trust/grants/{id}/revoke`. Với thao tác ghi, Console gửi phiên bản kèm `If-Match`.

Thẻ Hoạt động trên trang chi tiết ứng dụng lấy dữ liệu từ `/v1/applications/stats`. Console chỉ hiện thẻ
khi có `audit.read`. Thẻ hiển thị hoạt động gần nhất, lệnh gọi, kết nối, năng lực đã công bố, bản ghi và tệp.
Nếu không có mục tương ứng, thẻ báo không có dữ liệu. Nếu lệnh gọi thất bại, thẻ báo lỗi ngay.
Mã máy khách API kiểm tra toàn bộ phản hồi thống kê. Nếu dữ liệu sai định dạng, cả trang Hệ sinh thái
và thẻ Hoạt động đều báo lỗi và cho phép thử lại. Console không
điền số 0 thay cho dữ liệu lỗi.

## Bảo mật

- Console chỉ giữ token truy cập trong bộ nhớ của tab. Khi khởi động, Console xóa các token đã lưu theo cơ chế cũ. Người dùng phải đăng nhập lại sau khi tải lại trang. Trong giao dịch OIDC, `sessionStorage` tạm giữ thông tin trạng thái, mã xác minh và nonce. Console chỉ dùng các giá trị này cho giao dịch OIDC và xóa chúng sau đó.
- [oidc.ts](../console/src/services/oidc.ts) và [LoginForm](../console/src/components/screens/login/LoginForm.tsx) hỗ trợ hai cách đăng nhập. SSO dùng mã ủy quyền với S256 PKCE. Biểu mẫu tên người dùng và mật khẩu dùng luồng cấp quyền bằng mật khẩu. Cả hai dùng client `junctura-console` tại `/identity/realms/junctura/protocol/openid-connect/{auth,token,logout}` trên origin của Gateway đã cấu hình. Với `/api` tương đối, Console dùng cùng origin. Realm đi kèm bật cả hai luồng. Nếu bản demo có gợi ý đăng nhập công khai, màn hình đăng nhập có thể điền sẵn gợi ý đó. Xem [Vận hành](OPERATIONS.md).
- Console chỉ lấy danh tính của phiên từ `/v1/identity`. Console phân biệt các trường hợp thiếu danh tính, bị từ chối, không có quyền, dịch vụ không khả dụng và hết thời gian chờ. Quyền trên giao diện dựa trên vai trò đã xác minh. Core và cơ sở dữ liệu vẫn quyết định quyền thực thi. Lệnh gọi xác minh danh tính hết thời gian chờ sau 6 giây.
- Console chỉ chấp nhận URL Gateway là đường dẫn tương đối cùng origin hoặc origin loopback qua HTTP(S) (`localhost`, `127.0.0.1`, `[::1]`). URL tuyệt đối không được chứa thông tin xác thực, chuỗi truy vấn hay phần fragment. Console xóa URL đã lưu nếu không hợp lệ. Mã máy khách từ chối gửi thông tin xác thực bearer đến đích chưa được phép. Giữ thông tin bí mật của máy chủ ứng dụng bên ngoài mã chạy trong trình duyệt.
- [Dockerfile](../console/Dockerfile) dùng image Node/Nginx có phiên bản cố định để build qua nhiều giai đoạn. Container chạy bằng tài khoản `nginx` không có quyền root. [Compose](../compose.yaml) đặt hệ thống tệp gốc ở chế độ chỉ đọc, loại bỏ toàn bộ Linux capabilities, bật `no-new-privileges` và cấp một vùng tmpfs nhỏ tại `/tmp`. Khi chạy, container phục vụ tệp tĩnh mà không cần Node/Vite.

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

Vite phục vụ Console tại `http://localhost:3000/`. Với lệnh gọi qua `/api`, Vite chuyển tiếp đến `http://127.0.0.1:8080` sau khi bỏ tiền tố `/api`. Vite cũng chuyển tiếp `/identity` đến cùng Gateway. Bản Console đóng gói lắng nghe tại `http://127.0.0.1:3000/` (dùng `CONSOLE_PORT` để đổi cổng trên máy chủ) và chuyển tiếp đến `gateway:8080` trên mạng Compose `edge`. Core có thể chạy riêng bằng `docker compose up -d`. Console là một profile tùy chọn. Khi build image, dùng thư mục gốc của kho mã làm build context để có các thông báo giấy phép.

### Đăng nhập vào bản Console đóng gói

Image đóng gói chỉ chuyển tiếp `/api/*` đến Gateway. Image này không có tuyến cho `/identity/`. Với đường dẫn cơ sở tương đối mặc định `/api`, các lệnh gọi đến điểm cuối OIDC dùng `/identity/realms/junctura/protocol/openid-connect/{auth,token,logout}` trên origin của Console. Vì vậy, người dùng không đăng nhập được nếu chỉ chạy image này. Trong Compose, Gateway ([infra/nginx/default.conf](../infra/nginx/default.conf)) phục vụ `/identity/` trên cổng 8080, còn Console mở cổng riêng 3000. Để đăng nhập qua bản Console đóng gói, đặt một reverse proxy trước hai dịch vụ để dùng chung origin. Proxy chuyển `/identity/` đến Gateway và mọi đường dẫn khác đến Console, như cấu hình demo công khai trong tài liệu [Vận hành](OPERATIONS.md). Máy chủ phát triển Vite ([vite.config.ts](../console/vite.config.ts)) chuyển tiếp cả `/identity` và `/api` đến `http://127.0.0.1:8080`.

## Quy ước của proxy trong bản đóng gói

Bảng liệt kê mọi đường dẫn API có trong [default.conf](../console/nginx/default.conf). Proxy bỏ tiền tố `/api` trước khi chuyển tiếp. `{id}` là UUID viết thường. `{executionId}` khớp với `[A-Za-z0-9:_-]{1,128}`. Một số tuyến được phép có thể không có thao tác tương ứng trên Console. Với quy trình nghiệp vụ, Console chỉ đọc dữ liệu.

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

- Proxy trả về 404 cho các đường dẫn `/api` khác và 405 nếu lệnh gọi dùng sai phương thức trên một tuyến được phép. Proxy trả về 400 nếu đường dẫn chứa đoạn dấu chấm ở dạng nguyên văn, chứa `//` hoặc chứa dạng mã hóa của các ký tự sau: dấu gạch chéo, gạch chéo ngược, dấu chấm, dấu phần trăm, NUL, dấu hỏi hoặc dấu thăng.
- Proxy yêu cầu `Accept: text/html` để trả về trang SPA dự phòng. Proxy không trả về trang khung SPA khi thiếu tệp tĩnh hoặc source map, hay khi lệnh gọi API thất bại. Nếu máy chủ phía sau trả lỗi, proxy chuyển tiếp lỗi đó. [proxy.conf](../console/nginx/proxy.conf) đặt thời gian chờ kết nối là 3 giây và thời gian chờ gửi hoặc đọc là 15 giây. Cấu hình này tắt việc thử lại với máy chủ phía sau và việc viết lại chuyển hướng. Proxy chuyển tiếp thông tin xác thực của bên gọi đến các tuyến được phép.
- `/healthz` trả về `ok` khi kiểm tra tình trạng của image. `/login-hints.json` trả về tệp JSON nếu có. Nếu thiếu tệp, proxy trả về 404 và không dùng trang SPA dự phòng.
- Các header bật `nosniff`, chặn nhúng trong frame và đặt `no-referrer`. Chúng cũng tắt camera, micrô và định vị, đồng thời áp dụng chính sách cùng origin cho cửa sổ mở và tài nguyên. CSP mặc định chỉ cho phép nguồn cùng origin. Script cũng chỉ được tải từ cùng origin. CSP cho phép kiểu nội tuyến, biểu định kiểu, phông chữ và kết nối của Google Fonts. Hình ảnh và phông chữ có thể đến từ cùng origin hoặc nguồn dữ liệu nội tuyến. CSP đặt `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`. Cấu hình HTTP đi kèm không có HSTS.
- Khi thêm lệnh gọi từ Console đến một tuyến mới trên Gateway, cập nhật [default.conf](../console/nginx/default.conf) và [scripts/check-console-container.mjs](../scripts/check-console-container.mjs).

## Ví dụ OpenAPI

[generate-endpoints.mjs](../console/scripts/generate-endpoints.mjs) tạo `foundationEndpoints.json` từ [foundation-api.openapi.json](contracts/foundation-api.openapi.json). [openapiData.ts](../console/src/constants/openapiData.ts) tạo ví dụ cURL và TypeScript Fetch dùng đúng phương thức, tham số và kiểu nội dung. Ví dụ đặt thông tin xác thực bearer đúng chỗ, dùng `If-Match`/`Idempotency-Key` khi bắt buộc. Ví dụ cũng cho thấy cách xử lý dữ liệu nhị phân và phản hồi rỗng `204`. Các ví dụ dùng mã định danh giả lập và thông tin xác thực giữ chỗ. Nếu nội dung yêu cầu Foundation phụ thuộc vào thời gian, ví dụ tạo mốc thời gian trong tương lai.

[generate-api-reference.mjs](../console/scripts/generate-api-reference.mjs) bổ sung chi tiết về phản hồi và quyền, cùng hợp đồng Capability, vào siêu dữ liệu Foundation. Người dùng có thể sao chép lệnh cURL trên màn hình tài liệu tham khảo hiện tại. Sau khi thay đổi hợp đồng, tạo lại dữ liệu bằng `npm --prefix console run generate:endpoints` và `npm --prefix console run generate:api-reference`. Sau đó, chạy cả hai lệnh kiểm tra độ cập nhật ở trên. CI kiểm tra cả hai đầu ra, chạy thử các ví dụ và build Console.

## Giới hạn

- Console tải tối đa 100 mục cho mỗi danh sách năng lực, sự kiện kiểm toán và lượt chạy quy trình. Nhật ký kiểm toán không đọc trang tiếp theo qua `nextCursor`. Console chỉ phân trang quy trình trên dữ liệu đã tải. Số hồ sơ đang chạy ở Tổng quan cũng chỉ tính trên danh sách đã tải.
- Màn hình Chức năng hiển thị trạng thái tổng hợp từ `/health` và `/ready`. Console không có số liệu riêng theo bên cung cấp hay số liệu sử dụng CPU/RAM của máy chủ. Tổng quan hiển thị lưu lượng lệnh gọi, lỗi và độ trễ, không hiển thị tải máy chủ. API đối tượng công khai (`/v1/objects`, `/v2/objects`) chỉ lưu tệp theo UUID và danh sách quản lý ẩn các mục có tên là UUID. Vì vậy, trang Tệp đếm được các tệp này nhưng không liệt kê được. API cũng không cho đặt tên dễ đọc cho tệp mẫu. Để liệt kê các tệp với ID đã che, kích thước, trạng thái quét và thời điểm, Core cần thêm một endpoint quản lý. Đề xuất này thuộc Tầng 1 và nằm ngoài phạm vi Console.
- Console không có công cụ lưu trữ hay triển khai ứng dụng. Người vận hành không thể sửa người dùng hoặc tổ chức, công bố năng lực hay xử lý các lượt xem xét truy cập ngoại lệ. Console không có mục duyệt thông tin bí mật vì chưa có hợp đồng cho phép liệt kê ở chế độ chỉ đọc.
- Ví dụ trong tài liệu tham khảo API có thể dùng các tuyến nằm ngoài danh sách cho phép của bản đóng gói. Google Fonts cần kết nối mạng. Khi ngoại tuyến, Console dùng phông chữ hệ thống. Bản đóng gói không cung cấp service worker, thiết lập TLS hoặc tên miền được quản lý, hay chứng nhận đầy đủ về khả năng tiếp cận.

Xem [Kiến trúc](ARCHITECTURE.md), [Core API](CORE_API.md), [Bảo mật](SECURITY.md) và [Vận hành](OPERATIONS.md) để biết các hợp đồng liên quan và ranh giới triển khai.
