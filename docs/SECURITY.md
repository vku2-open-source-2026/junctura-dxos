<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Bảo mật

Tầng 1 dùng OIDC để kiểm tra trực tiếp từng yêu cầu được bảo vệ của Core, bắt buộc áp dụng
bảo mật cấp hàng (RLS) theo tenant và dùng các vai trò RPC do chủ sở hữu kiểm soát. Việc phê duyệt
độc lập do một chủ thể quản trị khác đã được đăng ký thực hiện. Đơn vị vận hành cấp các danh tính đó
cho những người khác nhau. Tầng này cũng bảo vệ nhật ký kiểm toán. Bản triển khai cục bộ qua
loopback chưa được chứng nhận cho môi trường production. Xem [kiến trúc](ARCHITECTURE.md)
và [Core API](CORE_API.md).

## Báo cáo lỗ hổng

Dùng tính năng [Private Vulnerability Reporting](https://github.com/vku2-open-source-2026/junctura-dxos/security/advisories/new) của GitHub.
Không mở issue công khai để báo cáo lỗ hổng. Không đăng khóa hoặc dữ liệu thật.

## Ranh giới tin cậy

- Các vai trò API thông thường không có quyền quản trị dữ liệu phân quyền nội bộ hay truy cập
  bản ghi và nhật ký kiểm toán của tenant khác. Các header chỉ tenant, chủ sở hữu, ứng dụng
  và vai trò không cấp quyền.
- PostgreSQL superuser, chủ sở hữu cơ sở dữ liệu, các hàm của chủ sở hữu và người vận hành
  máy chủ đều nằm trong phạm vi tin cậy. Nếu các hàng kiểm toán và đầu chuỗi bị sửa đồng bộ, cơ chế xác minh
  trong cơ sở dữ liệu sẽ không phát hiện được.
- Kiểm tra quyền tại ranh giới dịch vụ. Trình duyệt xác thực với backend Tầng 2 hoặc Tầng 3.
  Backend kiểm tra quyền của người dùng và dùng thông tin xác thực riêng của dịch vụ để gọi
  tài nguyên Core. Tuyệt đối không đưa thông tin xác thực đó hay token có quyền ghi rộng vào
  trình duyệt. Việc chuyển tiếp header người dùng hay ứng dụng không tạo quyền ủy nhiệm.
  Chỉ giới hạn giao diện hoặc định tuyến thì chưa đủ.
- [Compose](../compose.yaml) mở Gateway và, nếu được bật, Console trên loopback. Các nhà cung cấp
  chỉ truy cập được trong mạng riêng. Core chạy không cần quyền root, ở chế độ chỉ đọc, đã
  loại bỏ các capability của tiến trình và không cho phép nâng quyền. Các nhà cung cấp trong mạng riêng
  và xác nhận danh tính nội bộ dựa vào ranh giới mạng này.
- Bài kiểm thử khôi phục PostgreSQL trong môi trường cô lập bao quát dữ liệu và thông tin phân
  quyền của Core. Phạm vi này không bao gồm phiên hay khóa Keycloak, lịch sử Flowable và siêu
  dữ liệu hay nội dung byte của SeaweedFS. Cần phối hợp tất cả kho dữ liệu, vai trò và thông tin
  xác thực. Xem [hướng dẫn vận hành](OPERATIONS.md) (`npm run backup`/`restore`).

## Danh tính và vai trò

Tài khoản Console có vai trò client `junctura-console.console-admin` trong Keycloak phải dùng TOTP.
Trong môi trường `production`, khi cấp phát, hệ thống gán tác vụ bắt buộc `CONFIGURE_TOTP` của
Keycloak cho các tài khoản quản trị chưa có thông tin xác thực OTP. Họ phải thiết lập OTP trước
khi vào Console. Môi trường `demo` giữ nguyên cách đăng nhập hiện tại. Quản trị viên chưa có
trình xác thực phải đăng ký qua Console SSO, kể cả khi đã có phiên Keycloak. Luồng cấp token bằng
mật khẩu yêu cầu trình xác thực đã đăng ký và mã còn hiệu lực. Người dùng Console khác chỉ
nhập mã nếu đã cấu hình OTP. Với realm hiện có, chạy `npm run directory:provision` khi đã bật
đồng bộ danh tính ứng dụng để cập nhật các luồng Console.

[Cơ chế xác thực Core](../src/platform/auth/auth.mjs) kiểm tra trạng thái hoạt động của token,
issuer, audience `junctura-core`, thời hạn, subject, tư cách thành viên tenant và vai trò
`core-reader`. Core không lưu đệm kết quả xác thực token thành công. Token không hợp lệ nhận 401.
Lỗi tư cách thành viên tenant hoặc vai trò trả về 403. Dịch vụ danh tính không khả dụng trả về
503. Các điểm kiểm tra liveness và readiness đều công khai. Thay đổi bản ghi, đối tượng hoặc
quyền chia sẻ còn cần vai trò `core-writer`.

Các mục đang bật trong `app_private.principals`, định danh bằng khóa `(tenant_id, issuer, subject,
management_client)`, cấp các [quyền](CAPABILITIES.md#permissions) rõ ràng dưới đây.

| Quyền | Phạm vi quyền, tùy theo kiểm tra của từng thao tác |
| --- | --- |
| `applications.register` | Đề xuất ứng dụng khớp với thông tin đăng ký do đơn vị vận hành thiết lập. |
| `applications.approve` | Quản trị vòng đời ứng dụng. Phê duyệt còn cần `trust.approve`. |
| `trust.write` | Đề xuất cấp quyền trực tiếp cho ứng dụng cung cấp mà mình sở hữu. Có thể xem đồ thị tin cậy ở phạm vi rộng hơn đối với các nhà cung cấp của mình. |
| `trust.approve` | Ra quyết định độc lập về quan hệ tin cậy và phê duyệt ứng dụng. Có thể xem đồ thị tin cậy của toàn tenant. |
| `capabilities.write`, `capabilities.publish`, `capabilities.approve` | Soạn capability (tạo mới luôn cần `write`), quản trị danh mục capability của tenant, gồm cả công bố, và phê duyệt công bố. |
| `compositions.write`, `compositions.publish`, `compositions.approve` | Các quyền riêng để soạn, công bố và phê duyệt composition. |
| `audit.read` | Đọc và xác minh lịch sử kiểm toán của tenant mà bên gọi thuộc về. Cũng có quyền xem danh bạ tenant, số liệu lưu lượng, thông tin lưu trữ, thống kê ứng dụng, các chế độ xem quản trị quy trình và đồ thị tin cậy chỉ đọc của tenant (siêu dữ liệu, không có giá trị bản ghi). |

Mỗi lần kích hoạt hoặc kích hoạt lại dùng hết một phê duyệt còn hiệu lực, gắn với giá trị
băm và phiên bản sửa đổi của đề xuất. Người phê duyệt phải có subject khác với chủ sở hữu.
Vai trò và tư cách thành viên trong realm không tự cấp quyền quản trị.

Số liệu lưu lượng yêu cầu client đã xác minh và quyền `audit.read` trong tenant của bên gọi.
Số liệu được ghi riêng theo tiến trình và tenant, lưu trong bộ nhớ và xóa khi khởi động lại.
Hệ thống chỉ ghi nhận yêu cầu có tenant đã xác minh và bỏ qua các lượt kiểm tra tình trạng
dịch vụ cùng những phản hồi `401`.

Quyền ủy nhiệm để bắt đầu, xem chi tiết hoặc xem lịch sử một lượt chạy quy trình là ngoại lệ
cần bật rõ ràng đối với quyền đọc quy trình theo tenant. Core lấy đúng ID ứng dụng, thông tin
phân công người dùng, trạng thái quyền ghi, đơn vị và nhóm của bên gửi từ quá trình trao đổi
token đã xác minh. Sau đó Core yêu cầu một hàng chính sách do đơn vị vận hành thiết lập trong
`app_private.workflow_delegated_policies`, khớp chính xác tenant, client ứng dụng, phiên bản định
nghĩa đã triển khai và đơn vị gửi. Bản ghi đặt chỗ lưu ứng dụng đáng tin cậy và thông tin sở hữu
của bên tham gia. Mỗi lần đọc hoặc phát lại theo quyền ủy nhiệm, Core đối chiếu thông tin phân
công hiện tại và tư cách thành viên đã xác nhận trong Directory với bản ghi này. Core cũng kiểm
tra nhóm và subject gốc của bên gửi đã lưu, kể cả khi đơn vị vận hành đã sửa nhóm gửi trong
chính sách. Người không tham gia, đơn vị ngang cấp, ứng dụng khác trong tenant, nhóm đã lỗi
thời, tenant khác và bản ghi cũ thiếu thông tin sở hữu theo quyền ủy nhiệm đều nhận `404` trước
khi Core đọc dữ liệu từ bộ máy thực thi. Lịch sử theo quyền ủy nhiệm có RPC riêng kiểm tra tư
cách tham gia, nên cách đơn vị vận hành truy cập trực tiếp lịch sử vẫn giữ nguyên. Hệ thống
từ chối quyền truy cập ủy nhiệm khi không xác minh được và không chuyển sang chế độ chỉ kiểm
tra tenant.

Với các lệnh gọi nội bộ về ứng dụng, tài nguyên hoặc kiểm toán, Core ký một xác nhận HS256
chứa tenant, issuer, subject và ID client đã xác minh. Xác nhận có audience `junctura-data`
và hết hạn sau 30 giây. Xác nhận dành cho tài nguyên còn chứa trạng thái quyền ghi. Tài khoản
đăng nhập `junctura_data` của PostgREST chuyển sang các vai trò API `NOLOGIN NOBYPASSRLS`.
Các bản ghi thông thường không thể dùng để quản trị dữ liệu phân quyền nội bộ. Tuyệt đối không
để lộ xác nhận hay bí mật ký cho client hoặc trong nhật ký.

## Môi trường demo và production

`npm run env:provision` tạo tenant riêng cho từng môi trường. `demo` có một danh tính chỉ đọc
là `demo`. Đây là tài khoản duy nhất được ghi vào phần gợi ý đăng nhập công khai (quyền tệp
0644). Core từ chối các yêu cầu đăng ký, phê duyệt và thu hồi của tài khoản này. `production`
có `admin1`–`admin3` và tài khoản giám khảo chỉ đọc `giamkhao`. Các tài khoản này luôn được
giữ kín. `tenant-a`/`tenant-b` vẫn là dữ liệu mẫu cho kiểm thử và CI. Quy trình cấp phát
tạo mật khẩu lúc chạy, không in ra và lưu tất cả vào `.junctura/demo-accounts.json`
(quyền tệp 0600). Riêng mật khẩu `demo` cũng được công khai theo thiết kế. Quy trình này
vô hiệu hóa tài khoản chỉ đọc cũ và gỡ các tài khoản đã chuyển khỏi các nhóm tenant khác,
kể cả nhóm dùng cho kiểm thử.

`giamkhao` chỉ có `audit.read` và vai trò đọc. Khi cấp phát, script so sánh ngày hết hạn
với ngày hiện tại và chỉ bật tài khoản nếu chưa qua ngày đó. Mặc định là 2026-12-15,
có hiệu lực đến hết ngày đó theo UTC. Keycloak không lưu ngày hết hạn. Thời hạn chỉ được
áp dụng khi chạy script. Để vô hiệu hóa tài khoản, chạy lại
`npm run env:provision -- --tenants production` vào ngày hết hạn hoặc sau đó.
`--disable-judge` vô hiệu hóa ngay người dùng Keycloak và danh tính Console, đồng thời
kết thúc các phiên của người dùng. Chỉ có thể bật lại bằng cách chỉ định rõ
`--judge-expires <future-date>`.

## Thống kê ứng dụng

`GET /v1/applications/stats` chỉ đọc. Core xác thực bằng xác nhận nội bộ có thời hạn ngắn
dành cho vai trò `NOLOGIN` là `junctura_application_stats_api` rồi gọi
`core.application_stats(jsonb)`. Hàm `SECURITY DEFINER` này thuộc sở hữu của
`junctura_app_owner`. Quyền EXECUTE chỉ cấp cho vai trò đó và hàm chỉ nhận payload rỗng.
Hàm kiểm tra tenant, issuer, subject và client đã xác minh, rồi yêu cầu một danh tính đang bật
có `audit.read` trong tenant đó. RLS bắt buộc giới hạn quyền đọc theo tenant và issuer.
Phản hồi chỉ chứa số lượng, mốc thời gian, ID ứng dụng, tên hiển thị và trạng thái.
Phản hồi không chứa nội dung bản ghi, tên collection, khóa đối tượng, tên tệp, manifest của
capability, đề xuất cấp quyền, subject hay lý do kiểm toán. Phản hồi dùng `no-store`.
Dữ liệu tổng hợp sai định dạng hoặc lỗi thành phần phụ thuộc trả về
`503 application_stats_unavailable`.

## Phân quyền tài nguyên

V2 xác định ứng dụng từ `(tenant, issuer, oauth_client_id)` và giá trị `resource_subject`
chính xác do đơn vị vận hành đăng ký. Ứng dụng phải đang hoạt động, đăng ký phải được bật
và subject phải được liên kết. Header yêu cầu, ID ứng dụng và trường chủ sở hữu không thay
thế được các điều kiện này.

Dùng chức năng quản trị danh tính đã xác thực để kiểm tra client loại confidential, subject chính xác
của tài khoản dịch vụ, ánh xạ tenant và audience, cũng như việc đã tắt đăng nhập qua trình
duyệt hoặc bằng mật khẩu. Thiết lập `app_private.enrollments.resource_subject` bằng SQL đã
qua rà soát, kể cả khi cần liên kết lại.

`/v2/data/{collection}[/{id}]` hỗ trợ GET/POST/PATCH/DELETE. Máy chủ xác định chủ sở hữu
và không cho phép đổi chủ. Thao tác đọc bao gồm bản ghi sở hữu và bản ghi được chia sẻ.
Chỉ chủ sở hữu mới được thay đổi bản ghi. PATCH thay thế `data`. RLS bắt buộc giới hạn truy cập
theo tenant và ứng dụng, kể cả khi gọi PostgREST nội bộ bằng vai trò tài nguyên. Các vai trò
cũ và vai trò quản trị ứng dụng không có quyền truy cập.

`/v2/objects[/{uuid}]` hỗ trợ POST/GET/PUT/DELETE, với giới hạn tải lên 5 MiB. Dữ liệu tải lên
được cách ly cho đến khi ClamAV xác nhận sạch. Hệ thống từ chối nếu phát hiện mã độc, gặp lỗi
hoặc hết thời gian chờ. Quyền sở hữu không thể thay đổi. V2 ghi phiên bản mới vào
`junctura-app/{tenant}/{owner}/{id}/{version}` và chỉ công bố con trỏ sau khi kiểm tra lại
quyền trực tiếp qua SQL. Nếu công bố thất bại hoặc không rõ kết quả, có thể còn dữ liệu byte
không truy cập được. Với các PUT đồng thời, con trỏ được công bố thành công sau cùng sẽ có
hiệu lực. GET kiểm tra lại quyền sau khi lấy dữ liệu byte. UUID có phạm vi theo tenant.
Cùng một UUID ở tenant khác là một định danh độc lập. DELETE đánh dấu xóa siêu dữ liệu v2
và ngăn tái sử dụng UUID. Dữ liệu byte và các phiên bản cũ vẫn được giữ lại. Hệ thống không
có tác vụ dọn dẹp nền.

Chủ sở hữu đang hoạt động và có quyền ghi tạo quyền chia sẻ chỉ đọc bằng
`POST /v2/resource-shares` với đúng nội dung sau.

```json
{"resourceType":"record","resourceId":"LOWERCASE-UUID","granteeAppId":"LOWERCASE-UUID","action":"read","expiresAt":"UTC-ISO-TIMESTAMP"}
```

`resourceType` nhận `record` hoặc `object`. Tài nguyên phải tồn tại và thuộc về bên gọi.
Bên nhận phải là một ứng dụng khác trong cùng tenant, đang hoạt động và đã bật đăng ký
tài nguyên. Thời điểm hết hạn phải nằm trong tương lai và cách hiện tại tối đa 24 giờ.
Tạo thành công trả về 201 cùng `shareId` và các trường của quyền chia sẻ. Khi chủ sở hữu
đồng ý, không cần quản trị viên phê duyệt riêng. Quyền chia sẻ chỉ cho phép đọc từng tài
nguyên trong cùng tenant, không cho phép chuyển nhượng, chia sẻ lại hay ủy nhiệm.
Bên đọc cần `core-reader`. Quyền chia sẻ đối tượng áp dụng cả cho các phiên bản sau này
của cùng đối tượng còn tồn tại. `DELETE /v2/resource-shares/{shareId}` trả về 204, kể cả khi
thu hồi lại. Quyền chia sẻ thuộc tenant khác hoặc bị ẩn trả về 404. Thay đổi quyền chia
sẻ và ghi thêm sự kiện kiểm toán diễn ra trong cùng một giao dịch nguyên tử.

Ứng dụng đang chờ, bị tạm ngưng hoặc đã bị thu hồi nhận 403 `application_access_required`
ngay khi gọi v2. Tắt đăng ký hoặc xóa giá trị `resource_subject` cũng chặn truy cập.
Bên nhận không còn thấy tài nguyên của chủ sở hữu không hoạt động. Đọc từng tài nguyên
trả về 404. Khi kích hoạt lại, các quyền chia sẻ hợp lệ và còn hạn được khôi phục. Thu hồi
vĩnh viễn giữ lại quyền sở hữu và tài nguyên. Thao tác thu hồi này không vô hiệu hóa
client danh tính. Hệ thống đọc lại quyền ở mỗi thao tác SQL hoặc lần công bố con trỏ. Kết quả
kiểm tra ứng dụng hoặc quyền chia sẻ thành công không được lưu đệm. Thao tác đang chạy
và đã được cấp quyền có thể hoàn tất sau khi trạng thái thay đổi.

Hai API cũ `/v1/data/{collection}[/{id}]` và `/v1/objects[/{uuid}]` không còn được khuyến
dùng cho dữ liệu riêng của ứng dụng. Chúng có phạm vi theo tenant và dùng kho tách biệt
với v2. Trong Core, `LEGACY_RESOURCE_CLIENTS` mặc định để trống. Compose mặc định dùng
`tenant-a,tenant-b,reader`, loại trừ cấu hình thử nghiệm dành cho trình duyệt. Các client
khác nhận 403 `legacy_resources_disabled`. Quyền riêng do đơn vị vận hành cấp này vẫn có
hiệu lực khi ứng dụng bị tạm ngưng hoặc thu hồi ở v2. Để chặn truy cập, xóa client khỏi
danh sách cho phép hoặc vô hiệu hóa client danh tính. Kiểm kê dữ liệu và client cũ, chỉ
định chủ sở hữu bên ngoài quy trình API và đăng ký, kích hoạt backend. Sao chép các bản
ghi và dữ liệu byte đã được duyệt qua v2, cập nhật ID, xác minh tính cô lập và tổng kiểm,
rồi gỡ quyền cho phép cũ. Hệ thống không tự động chuyển quyền sở hữu hay xóa dữ liệu.
Chủ sở hữu quyết định cách xử lý dữ liệu.

## Kiểm toán

`app_private.audit` lưu sự kiện với RLS bắt buộc theo tenant. Các hàm của chủ sở hữu ghi
thêm sự kiện trong chính giao dịch thay đổi quyền. Cơ chế kiểm tra BEFORE INSERT yêu cầu
các claim đã xác minh của bên thực hiện. Cơ chế này từ chối tenant không khớp, xác thực
loại sự kiện, loại tài nguyên, phiên bản sửa đổi, kết quả và mã lý do, rồi xác định tenant,
issuer, subject, client, ứng dụng thực hiện, ID sự kiện, thời điểm và phiên bản lược đồ
(`1`). Hệ thống cố gắng che bearer token, JWT và bí mật trong lý do. Lý do được giới hạn
ở 512 ký tự. Lược đồ không có trường nhận JSON tùy ý, token hoặc mật khẩu.

`junctura_audit_api` có quyền thực thi `core.audit_query` và `core.audit_verify`. Vai trò
này không có quyền trên bảng. Các vai trò API thông thường và PUBLIC không thể đọc hay
ghi thêm hàng kiểm toán. Các hàm SECURITY DEFINER này thuộc sở hữu của `junctura_app_owner`.
Client không thể ghi thêm sự kiện và PostgREST không có tuyến công khai tới bảng kiểm toán.
Nếu không ghi được sự kiện bắt buộc, giao dịch thay đổi sẽ bị hoàn tác, kể cả việc dùng
phê duyệt hoặc thay đổi quyền chia sẻ. Cơ chế này không ghi nhật ký mọi lượt truy cập HTTP.

`GET /v1/audit-events?since=&until=&limit=&cursor=` yêu cầu danh tính quản trị đang bật
và có quyền `audit.read` được cấp rõ ràng trong tenant của mình. Endpoint chỉ nhận bốn
tham số này, mỗi tham số tối đa một lần. Các bộ lọc tenant, bên thực hiện hoặc tài nguyên
đều bị từ chối. `since`/`until` là mốc thời gian có tính cả hai đầu. `since > until`
không hợp lệ. `limit` là số nguyên từ 1 đến 100, mặc định 50. Các giá trị khác phải dài
từ 1 đến 1024 ký tự. `cursor` lấy giá trị hex `nextCursor` và bên gọi không cần diễn
giải giá trị đó. Phản hồi có `items` theo thứ tự mới nhất trước, sắp theo thời điểm và ID
sự kiện, cùng `nextCursor` (null ở trang cuối) và header `Cache-Control: no-store`.
Truy vấn không hợp lệ trả về 400. Thiếu quyền kiểm toán trả về 403. Lỗi kỹ thuật trả về
503 `audit_unavailable`.

`POST /v1/audit-events/verify` nhận body `{}`, không nhận tham số truy vấn và yêu cầu
cùng quyền quản trị và kiểm toán. Trong khi giữ advisory lock riêng cho từng tenant,
hệ thống tính lại các mục đã niêm phong theo thứ tự `chain_seq` và kiểm tra
`app_private.audit_chain_heads`. Bước này phát hiện cả các mục bị thiếu ở cuối chuỗi.
Chỉ khi chuỗi còn nguyên vẹn, hệ thống mới niêm phong các sự kiện đang chờ theo thứ tự
`(occurred_at, event_id)`. Thao tác ghi thêm thông thường không lấy khóa này. Các mục
mới vẫn chưa được niêm phong cho đến khi xác minh. Nếu phát hiện chuỗi bị đứt, hệ thống
không niêm phong thêm mục nào.

[Cách tính giá trị băm](../infra/postgres/018-audit-chain.sql) dùng `n = chain_seq` như sau.

```text
entry_hash = hex(SHA256(UTF8(jsonb_build_array(
  'junctura-audit/1', n, prev_hash, tenant_id, event_id,
  integer_microseconds_since_epoch, issuer, subject, management_client, event,
  resource_type, resource_id, revision, outcome, reason_code, reason,
  actor_app_id, schema_version)::text)))
```

Mục đầu tiên dùng 64 chữ số 0 cho `prev_hash`. JSONB chuẩn hóa và thời điểm biểu diễn
bằng số nguyên micro giây giúp kết quả không phụ thuộc vào múi giờ hay định dạng ngày
của phiên. Kết quả gồm `verified`, `entries`, `newlySealed`, `headHash`, `verifiedAt`
và `firstBreak` (`chainSeq`, `eventId`, `reason`). `headHash` là tổng kiểm của mục
cuối cùng đã xác minh. Nếu chuỗi bị đứt và không thể xác minh mục đầu tiên, trường này
trả về tổng kiểm đã lưu của hàng niêm phong đầu tiên còn lại. Nếu không còn hàng niêm
phong nào, hệ thống dùng tổng kiểm đầu chuỗi đã lưu. Các tổng kiểm dùng trong hai trường
hợp này đều chưa được xác minh. Nếu không có tổng kiểm nào đã lưu, `headHash` là `null`.
Các dạng đứt chuỗi gồm `content_modified`, `chain_link_mismatch`, `missing_entry` và
`head_mismatch`. Khi thiếu mục, `chainSeq` là số thứ tự đầu tiên bị thiếu và `eventId`
là `null`. Nếu đầu chuỗi không khớp, kết quả tham chiếu mục cuối cùng đã xác minh.

Migration 075 bổ sung thông tin liên kết với yêu cầu do máy chủ xác định (phiên bản lược
đồ `3`) cho các sự kiện `grant.activated`, `grant.revoked`,
`application.assignment_granted` và `application.assignment_revoked`. Thông tin này
không bắt buộc. Giá trị băm mới của hàng có thông tin liên kết bao gồm giá trị băm hàng
phiên bản 1 giữ nguyên và `request_id` (`'junctura-audit/3'`). Nhờ đó các giá trị băm
lịch sử giữ nguyên từng byte và `reason` do bên gọi cung cấp (lý do thu hồi hoặc ID
phân công) vẫn là trường riêng. Chức năng liệt kê và xuất dữ liệu dành cho quản trị trả thông tin liên kết qua `requestId`. Nếu giá trị này bị sửa, kết quả báo
`content_modified`. Thay đổi phân công lưu ID yêu cầu khởi tạo trong lúc chờ nhà cung
cấp ghi dữ liệu. Nhờ đó, các lần thử lại bất đồng bộ và xác nhận từ worker đều gắn với
yêu cầu gốc, kể cả khi có phát lại. Các lần gọi lặp có tính lũy đẳng giữ nguyên ID này.

Các lượt đặt chỗ có ngữ cảnh cho một capability ghi thêm sự kiện
`execution.subject_accessed` (hoặc `execution.emergency_access` nếu là lệnh gọi khẩn
cấp). Mục đích được ghi vào `reason_code`. Nếu có chỉ định chủ thể dữ liệu, `reason`
gồm tiền tố `data_subject_sha256:` và giá trị băm SHA-256 của chủ thể. Liên kết này được
lưu trong `execution_private.execution_contexts`, nơi chỉ chủ sở hữu có quyền truy cập
và RLS được áp dụng bắt buộc.
`GET /v1/me/data-access` nhận `limit` và `cursor` gắn với bên gọi. Endpoint chỉ yêu cầu
bên gọi đã xác thực, có vai trò `core-reader` và có ID client đã xác minh. Không cần
quyền quản trị. Phản hồi chỉ gồm các mục khớp tenant, issuer và subject của bên gọi,
theo thứ tự mới nhất trước, tối đa 200 mục, kèm `truncated`. Con trỏ là khóa phân trang
được ký. Dấu vân tay có độ dài cố định của khóa bao gồm tenant, issuer, subject đăng nhập
và subject đã xác minh. Nhờ đó con trỏ vẫn trong giới hạn độ dài dù issuer dài bao nhiêu.
Hệ thống từ chối nếu bên khác dùng lại con trỏ. Các mục chỉ mô tả lượt đặt chỗ đã khai
báo. Chúng không chứng minh việc truy cập đã hoàn tất. Trong lịch sử của chính bên gọi,
lượt truy cập capability theo diện ngoại lệ có `justification` đã lưu, giới hạn ở 500
ký tự đầu. Lệnh gọi capability thông thường và sự kiện ứng dụng bỏ qua trường này.

Trong môi trường phát triển, trước tiên hãy đăng ký ứng dụng demo, chẳng hạn bằng
`npm run app:enroll -- demo`. Công cụ hỗ trợ cấp phát `junctura-demo-auditor-<tenant>`
chỉ với quyền `audit.read`. Các lệnh tương ứng như sau.

```sh
npm run audit:chain              # default verify and seal through Gateway/Core/SQL
npm run audit:chain -- verify    # explicit verification
npm run audit:chain -- tamper    # alter sealed event #2 directly in PostgreSQL
npm run audit:chain              # reports content_modified at #2
npm run audit:chain -- restore   # undo the demo alteration
npm run audit:chain -- token     # short-lived auditor token for the Console
```

Việc dọn dữ liệu thử nghiệm có thể làm đứt các chuỗi đã niêm phong. Hãy chạy minh họa
trên một bản triển khai riêng. Sao lưu các hàng kiểm toán và đầu chuỗi cùng các bảng
phân quyền, vai trò và lịch sử migration. Hệ thống không tự động xóa dữ liệu theo thời
hạn lưu giữ và không có migration hạ phiên bản. Khi hoàn tác, giữ lại bằng chứng và
các vai trò. Vô hiệu hóa bên gọi nếu cần.

## Kiểm tra mã nguồn và kho mã

`npm run check:boundaries` kiểm tra các import tương đối có đường dẫn tường minh để xác
minh điểm vào công khai, chiều phụ thuộc từ tầng trên xuống, sự tách biệt giữa Foundation
và Capability, cũng như các vòng phụ thuộc. Phạm vi kiểm tra gồm cả import chỉ để chạy mã ở cấp mô-đun và import động có đường dẫn
tường minh. Các import có đường dẫn tính khi chạy cần được
rà soát. Đây không phải cơ chế cô lập thực thi.
[Trình chạy migration](../infra/postgres/migrate.sh) chỉ cho một lượt chạy tại một thời
điểm và ghi tổng kiểm SHA-256 trong giao dịch. Trình chạy từ chối tệp migration đã áp
dụng nhưng bị sửa hoặc thiếu, phiên bản trùng lặp, lịch sử không nhất quán và sai lệch
lược đồ chưa qua rà soát. Xem [hướng dẫn phát triển](DEVELOPING.md).
Dấu vân tay bao quát một số lược đồ Core và lược đồ nội bộ, định nghĩa hàm, chủ sở hữu,
ACL, quyền cấp theo cột, cờ RLS và chính sách. Phạm vi này không bao quát toàn bộ tính
toàn vẹn của lược đồ vật lý và extension. `npm run check:schema-drift` chỉ đọc.

## Quét thư viện phụ thuộc và container

Core không dùng gói npm bên thứ ba lúc chạy. Danh mục và bằng chứng được lưu trong
[danh sách phụ thuộc Console](security/console-dependencies.json), [gói trong container](security/container-packages.json),
[kết quả phát hiện](security/container-vulnerabilities.tsv) và [tóm tắt kết quả quét](security/scan-summary.json).
Image mới hoặc chưa có trong danh sách cần được quét. Các phát hiện từ công cụ quét và
siêu dữ liệu giấy phép vẫn chưa được xử lý.
**Chưa đạt điều kiện bảo mật để phát hành cho môi trường production hoặc phân phối lại bản nhị phân**.
Quét lockfile, các yêu cầu đã ghim phiên bản và các image cục bộ theo digest trong
Compose/Dockerfiles. Dùng môi trường pip-audit cô lập. Kết quả quét không chứng minh
được lỗ hổng có thể khai thác hay hệ thống an toàn.

```sh
npm audit --prefix console --json
pip-audit -r requirements-contracts.txt --no-deps --disable-pip
docker scout cves --format sarif <pinned-image>
docker scout sbom --format spdx <pinned-image>
```

CI cũng quét toàn bộ lịch sử bằng bản nhị phân gitleaks đã ghim phiên bản và xác minh
tổng kiểm. `npm run check:hygiene` từ chối tác giả, committer hoặc mục đồng tác giả
là bot hay AI. Lệnh cũng từ chối nội dung ghi công cụ trong commit và pull request.
Các cập nhật phụ thuộc được thực hiện qua commit thông thường có rà soát. Kho mã không
cấu hình bot cập nhật. CodeQL quét JavaScript ở mỗi pull request và hằng tuần. CI công bố
tệp SBOM theo chuẩn SPDX. Các cảnh báo sai đã được rà soát được liệt kê theo dấu vân
tay trong [`.gitleaksignore`](../.gitleaksignore).

Trivy quét các image bên thứ ba đã ghim vào ngày 2026-12-03 và chỉ xét mức HIGH và
CRITICAL. Bản phân phối đã có bản vá cho mọi phát hiện, nhưng image đã công bố chưa
chứa các bản vá đó. Ghim lại theo tag mới nhất của upstream vẫn chưa giải quyết được
các phát hiện này. `nginx:stable-bookworm` vẫn trỏ đến digest đã ghim. Image slim mới
nhất của `node:24` vẫn còn 25 phát hiện. Các phát hiện chỉ được đóng khi upstream
công bố lại image. Junctura không tự vá các image dưới đây.

| Image | Số phát hiện | Ví dụ |
| --- | --- | --- |
| `nginx:stable-bookworm@sha256:552e7481…` (Debian 12.12) | 82 (8 CRITICAL, 74 HIGH) | OpenSSL CVE-2026-31789, GnuTLS CVE-2026-33845, Brotli CVE-2026-111497, Perl CVE-2026-13221 |
| `node:24.23.0-bookworm-slim@sha256:f3690d9d…` (Debian 12, image nền của Core, bản 24.21.0 từng có 40 phát hiện) | 25 HIGH | libpam CVE-2025-6020, libzstd CVE-2026-124851, tar CVE-2026-140230 |
| `typesense/typesense:30.2@sha256:610f2d34…` (Ubuntu 22.04) | 6 HIGH | apt CVE-2026-109518, OpenSSL CVE-2026-45447 |

Tuyệt đối không quét hay tải lên thư mục chứa `.env`. CI kiểm tra đồ thị phụ thuộc
của Console theo ngưỡng mức độ nghiêm trọng cao. Điều kiện bảo mật để phát hành container
vẫn chưa đạt.

## Xác minh

Chạy lần lượt các bộ kiểm thử dịch vụ trên một bản triển khai cô lập vì chúng thay đổi
dữ liệu thử nghiệm và khởi động lại dịch vụ.

```sh
npm run check
npm run check:boundaries
npm test
npm run test:integration
npm run test:audit
npm run test:recovery
npm run test:applications
npm run test:capabilities
```

## Giới hạn

- Các phát hiện chưa xử lý từ công cụ quét vẫn chặn việc đưa vào production và phân phối
  lại bản nhị phân.
- Chưa có đích lưu nhật ký kiểm toán do một bên độc lập kiểm soát hay cơ chế neo đầu
  chuỗi bên ngoài. Vì vậy các sự kiện chưa niêm phong và các thay đổi đồng bộ do quản
  trị viên thực hiện chưa có lớp bảo vệ này.
- Đơn vị vận hành chịu trách nhiệm về lưu giữ, bảo toàn dữ liệu theo yêu cầu pháp lý và
  chính sách xóa.
- API DELETE không xóa vật lý an toàn, kể cả với dữ liệu byte còn lưu của đối tượng v2.
- Thu hồi quyền không hủy từ xa thao tác đã được cấp quyền.
- Lượt chạy quy trình có phạm vi theo tenant. Không đưa dữ liệu riêng của ứng dụng vào
  biến dùng chung.
- Tài liệu không tuyên bố đã thực hiện kiểm thử xâm nhập, kiểm thử tải hoặc khôi phục
  thảm họa có phối hợp đầy đủ.
