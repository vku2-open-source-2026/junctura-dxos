<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Bảo mật

Tầng 1 dùng OIDC để kiểm tra trực tiếp từng yêu cầu được bảo vệ của Core. Tầng này bắt buộc
áp dụng bảo mật cấp hàng (RLS) theo tenant, dùng các vai trò RPC do chủ sở hữu kiểm soát và
bảo vệ nhật ký kiểm toán. Một chủ thể quản trị khác đã đăng ký thực hiện phê duyệt độc lập.
Đơn vị vận hành cấp các danh tính này cho những người khác nhau. Bản triển khai cục
bộ qua loopback chưa được chứng nhận cho production. Xem [kiến trúc](ARCHITECTURE.md) và
[Core API](CORE_API.md).

## Đăng ký tenant tự phục vụ

`SIGNUP_ENABLED=false` là mặc định. Khi bật, phục vụ tuyến `POST /v1/signup` qua HTTPS. Cấu hình Gateway để chỉ tin địa chỉ máy khách do proxy TLS tin cậy cung cấp và chuyển tiếp địa chỉ đã xác minh vào `X-Forwarded-For`.

Core mặc định giới hạn tổng số tenant ở 5 trên mỗi IP (`SIGNUP_MAX_TENANTS_PER_IP`) và 200 tenant tự phục vụ trên toàn hệ thống (`SIGNUP_MAX_ACCOUNTS`). Hạn mức IP không hết hạn theo thời gian. Core lưu mã HMAC-SHA256 dạng hex trong thuộc tính nhóm Keycloak `junctura_signup_ip` và không lưu IP gốc trong nhóm. Dùng giá trị bí mật `SIGNUP_IP_SALT` làm khóa. Khi biến này trống, Core suy ra khóa riêng từ khóa ký Data. Gắn signup với một tiến trình Core và giữ khóa HMAC ổn định để các nhóm đã tạo tiếp tục được tính.

Đăng ký công khai tạo đúng hai tài khoản trong tenant mới. Quản trị viên tenant chỉ thêm người vào tenant hiện có qua Console. Hai tài khoản dùng chung mật khẩu ban đầu. Chỉ dùng cặp này cho môi trường mà một người có thể thử cả hai vai trò. Audit ghi sự kiện tạo tenant và mã yêu cầu, không ghi mật khẩu.

## Báo cáo lỗ hổng

Dùng tính năng [Private Vulnerability Reporting](https://github.com/vku2-open-source-2026/junctura-dxos/security/advisories/new) của GitHub.
Không mở issue công khai để báo cáo lỗ hổng. Không đăng khóa hoặc dữ liệu thật.

## Ranh giới tin cậy

- Các vai trò API thông thường không có quyền quản trị dữ liệu phân quyền nội bộ hoặc truy cập
  bản ghi và nhật ký kiểm toán của tenant khác. Các header chỉ định tenant, chủ sở hữu, ứng
  dụng và vai trò không cấp quyền.
- Phạm vi tin cậy gồm PostgreSQL superuser, chủ sở hữu cơ sở dữ liệu, các hàm của chủ sở hữu và
  người vận hành máy chủ. Nếu ai đó sửa đồng bộ các hàng kiểm toán và đầu chuỗi, cơ chế xác minh
  trong cơ sở dữ liệu sẽ không phát hiện được.
- Kiểm tra quyền tại ranh giới dịch vụ. Trình duyệt xác thực với backend Tầng 2 hoặc Tầng 3.
  Backend kiểm tra quyền của người dùng rồi dùng thông tin xác thực riêng của dịch vụ để gọi
  tài nguyên Core. Không được đưa thông tin xác thực đó hoặc token có quyền ghi rộng vào trình duyệt.
  Chuyển tiếp header của người dùng hoặc ứng dụng không cấp quyền ủy nhiệm. Chỉ giới hạn ở giao
  diện hoặc ở lớp định tuyến thì chưa đủ.
- [Compose](../compose.yaml) mở Gateway trên loopback và mở Console ở đó nếu đã bật Console.
  Chỉ có thể truy cập các nhà cung cấp từ mạng riêng. Core chạy với tài khoản không có quyền
  root, ở chế độ chỉ đọc. Tiến trình Core đã được bỏ các capability và không thể nâng quyền.
  Các nhà cung cấp trong mạng riêng và xác nhận danh tính nội bộ dựa vào ranh giới mạng này.
- Bài kiểm thử khôi phục PostgreSQL chạy trong môi trường cô lập và kiểm tra dữ liệu cùng thông
  tin phân quyền của Core. Bài kiểm thử không bao gồm phiên hay khóa Keycloak, lịch sử Flowable,
  siêu dữ liệu hay nội dung byte của SeaweedFS. Khi khôi phục, cần phối hợp tất cả kho dữ liệu,
  vai trò và thông tin xác thực. Xem [hướng dẫn vận hành](OPERATIONS.md) (`npm run backup`/`restore`).

## Danh tính và vai trò

Tài khoản Console thuộc tenant `production` có vai trò client `junctura-console.console-admin` trong Keycloak phải dùng TOTP.
Khi cấp phát trong môi trường `production`, hệ thống gán tác vụ bắt buộc `CONFIGURE_TOTP` của
Keycloak cho quản trị viên chưa có thông tin xác thực OTP. Họ phải thiết lập OTP trước khi vào
Console. Môi trường `demo` giữ nguyên cách đăng nhập hiện tại.

Quản trị viên chưa có trình xác thực phải đăng ký qua Console SSO, kể cả khi đã có phiên
Keycloak. Để lấy token bằng mật khẩu, họ phải có trình xác thực đã đăng ký và mã còn hiệu lực.
Người dùng Console khác chỉ nhập mã nếu đã cấu hình OTP. Với realm hiện có, bật đồng bộ danh
tính ứng dụng rồi chạy `npm run directory:provision` để cập nhật các luồng Console.

[Cơ chế xác thực Core](../src/platform/auth/auth.mjs) kiểm tra token còn hoạt động hay không,
issuer, audience `junctura-core`, thời hạn, subject, tư cách thành viên tenant và vai trò
`core-reader`. Core không lưu đệm kết quả xác thực token thành công. Core trả 401 nếu token
không hợp lệ, 403 nếu bên gọi không đáp ứng điều kiện về thành viên tenant hoặc vai trò, và
503 nếu dịch vụ danh tính không khả dụng. Các endpoint liveness và readiness đều công khai.
Bên gọi còn cần vai trò `core-writer` để thay đổi bản ghi, đối tượng hoặc quyền chia sẻ.

Mỗi mục đang bật trong `app_private.principals` được định danh bằng khóa
`(tenant_id, issuer, subject, management_client)` và cấp các [quyền](CAPABILITIES.md#quyền-hạn)
sau.

| Quyền | Phạm vi quyền, tùy theo kiểm tra của từng thao tác |
| --- | --- |
| `applications.register` | Đề xuất ứng dụng khớp với thông tin đăng ký do đơn vị vận hành thiết lập. |
| `applications.approve` | Quản trị vòng đời ứng dụng. Để phê duyệt, cần thêm `trust.approve`. |
| `trust.write` | Đề xuất cấp quyền trực tiếp cho ứng dụng cung cấp mà mình sở hữu. Có thể xem đồ thị tin cậy ở phạm vi rộng hơn đối với các nhà cung cấp của mình. |
| `trust.approve` | Quyết định độc lập về quan hệ tin cậy và phê duyệt ứng dụng. Có thể xem đồ thị tin cậy của toàn tenant. |
| `capabilities.write`, `capabilities.publish`, `capabilities.approve` | Soạn capability (luôn cần `write` để tạo mới), quản trị danh mục capability của tenant (gồm cả công bố) và phê duyệt công bố. |
| `compositions.write`, `compositions.publish`, `compositions.approve` | Soạn, công bố và phê duyệt composition là ba quyền riêng. |
| `audit.read` | Đọc và xác minh lịch sử kiểm toán trong tenant của bên gọi. Cũng có thể xem danh bạ tenant, số liệu lưu lượng, thông tin lưu trữ, thống kê ứng dụng, các chế độ xem quản trị quy trình và đồ thị tin cậy chỉ đọc của tenant (chỉ có siêu dữ liệu, không có giá trị bản ghi). |

Mỗi lần kích hoạt hoặc kích hoạt lại sử dụng một phê duyệt còn hiệu lực. Phê duyệt này chỉ
dùng một lần và gắn với giá trị băm và phiên bản sửa đổi của đề xuất. Subject của người phê
duyệt phải khác subject của chủ sở hữu. Vai trò và tư cách thành viên trong realm không tự
cấp quyền quản trị.

Để xem số liệu lưu lượng, bên gọi cần có client đã xác minh và quyền `audit.read` trong tenant
của mình. Hệ thống lưu số liệu trong bộ nhớ, tách theo tiến trình và tenant. Số liệu mất khi
khởi động lại. Hệ thống chỉ ghi nhận yêu cầu có tenant đã xác minh và bỏ qua các lượt kiểm tra
tình trạng dịch vụ cùng những phản hồi `401`.

Cần bật rõ quyền ủy nhiệm để bắt đầu, xem chi tiết hoặc xem lịch sử một lượt chạy quy trình.
Đây là ngoại lệ của quyền đọc quy trình theo tenant. Từ quá trình trao đổi token đã xác minh,
Core lấy đúng ID ứng dụng, thông tin phân công người dùng, trạng thái quyền ghi, đơn vị và
nhóm của bên gửi. Core yêu cầu một hàng chính sách do đơn vị vận hành thiết lập trong
`app_private.workflow_delegated_policies`. Hàng này phải khớp chính xác tenant, client ứng
dụng, phiên bản định nghĩa đã triển khai và đơn vị gửi.

Bản ghi đặt chỗ lưu ứng dụng đáng tin cậy và thông tin sở hữu của bên tham gia. Mỗi lần
đọc hoặc phát lại theo quyền ủy nhiệm, Core đối chiếu bản ghi này với thông tin phân công
hiện tại và tư cách thành viên đã xác nhận trong Directory. Core cũng kiểm tra nhóm và
subject gốc đã lưu của bên gửi, kể cả khi đơn vị vận hành đã sửa nhóm gửi trong chính sách.

Core trả `404` trước khi đọc dữ liệu từ bộ máy thực thi nếu bên gọi không tham gia, thuộc
đơn vị ngang cấp, dùng ứng dụng khác trong tenant, thuộc nhóm đã lỗi thời hoặc thuộc tenant khác.
Core cũng trả mã này nếu bản ghi cũ thiếu thông tin sở hữu theo quyền ủy nhiệm. Lịch sử theo
quyền ủy nhiệm dùng RPC riêng để kiểm tra tư cách tham gia. Đơn vị vận hành vẫn truy cập trực
tiếp lịch sử như trước. Nếu Core không xác minh được quyền ủy nhiệm, Core từ chối truy cập
và không chuyển sang chế độ chỉ kiểm tra tenant.

Khi gọi nội bộ về ứng dụng, tài nguyên hoặc kiểm toán, Core ký xác nhận HS256 chứa tenant,
issuer, subject và ID client đã xác minh. Xác nhận có audience `junctura-data` và hết hạn sau
30 giây. Xác nhận dành cho tài nguyên còn chứa trạng thái quyền ghi. Tài khoản đăng nhập
`junctura_data` của PostgREST chuyển sang các vai trò API `NOLOGIN NOBYPASSRLS`. Không thể
dùng bản ghi thông thường để quản trị dữ liệu phân quyền nội bộ. Không được để lộ xác nhận hay
bí mật ký cho client hoặc trong nhật ký.

## Môi trường demo và production

`npm run env:provision` tạo tenant riêng cho từng môi trường. Môi trường `demo` có một danh
tính chỉ đọc là `demo`. Chỉ tài khoản này xuất hiện trong phần gợi ý đăng nhập công khai
(quyền tệp 0644). Core từ chối các yêu cầu đăng ký, phê duyệt và thu hồi của tài khoản này.
Môi trường `production` có các tài khoản `admin1` đến `admin3` và tài khoản giám khảo chỉ
đọc `giamkhao`. Các tài khoản này luôn được giữ kín. `tenant-a`/`tenant-b` vẫn là dữ liệu
mẫu cho kiểm thử và CI.

Khi chạy, script cấp phát tạo mật khẩu, không in ra và lưu tất cả vào
`.junctura/demo-accounts.json` (quyền tệp 0600). Riêng mật khẩu `demo` được công khai theo
thiết kế. Script cũng vô hiệu hóa tài khoản chỉ đọc cũ và gỡ các tài khoản đã chuyển khỏi
những nhóm tenant khác, kể cả nhóm dùng cho kiểm thử.

`giamkhao` chỉ có `audit.read` và vai trò đọc. Khi cấp phát, script so sánh ngày hết hạn
với ngày hiện tại và chỉ bật tài khoản nếu chưa qua ngày hết hạn. Ngày mặc định là 2026-12-15.
Tài khoản có hiệu lực đến hết ngày đó theo UTC. Keycloak không lưu ngày hết hạn. Script chỉ
áp dụng thời hạn khi chạy. Để vô hiệu hóa tài khoản, chạy lại
`npm run env:provision -- --tenants production` vào ngày hết hạn hoặc sau đó.
`--disable-judge` vô hiệu hóa ngay tài khoản Keycloak và danh tính Console của giám khảo,
đồng thời kết thúc các phiên của họ. Để bật lại, phải chỉ định rõ
`--judge-expires <future-date>`.

## Thống kê ứng dụng

`GET /v1/applications/stats` chỉ đọc. Core xác thực bằng xác nhận nội bộ có thời hạn ngắn
dành cho vai trò `NOLOGIN` là `junctura_application_stats_api`, rồi gọi
`core.application_stats(jsonb)`. Hàm `SECURITY DEFINER` này thuộc sở hữu của
`junctura_app_owner`. Chỉ vai trò đó có quyền EXECUTE. Hàm chỉ nhận payload rỗng.

Hàm kiểm tra tenant, issuer, subject và client đã xác minh. Bên gọi phải có danh tính đang
bật với quyền `audit.read` trong tenant đó. RLS bắt buộc giới hạn quyền đọc theo tenant
và issuer.

Phản hồi dùng `no-store` và chỉ chứa số lượng, mốc thời gian, ID ứng dụng, tên hiển thị
và trạng thái. Phản hồi không chứa nội dung bản ghi, tên collection, khóa đối tượng, tên
tệp, manifest của capability, đề xuất cấp quyền, subject hay lý do kiểm toán. Nếu dữ liệu
tổng hợp sai định dạng hoặc thành phần phụ thuộc gặp lỗi, Core trả về
`503 application_stats_unavailable`.

## Phân quyền tài nguyên

V2 xác định ứng dụng từ `(tenant, issuer, oauth_client_id)` và giá trị `resource_subject`
chính xác mà đơn vị vận hành đã đăng ký. Ứng dụng phải đang hoạt động, đăng ký phải được
bật và subject phải được liên kết. Header yêu cầu, ID ứng dụng và trường chủ sở hữu không
thay thế được các điều kiện này.

Dùng chức năng quản trị danh tính đã xác thực để kiểm tra client thuộc loại confidential,
subject của tài khoản dịch vụ có đúng không và tenant cùng audience được ánh xạ ra sao.
Cũng cần kiểm tra xem đăng nhập qua trình duyệt hoặc bằng mật khẩu đã được tắt chưa. Thiết
lập `app_private.enrollments.resource_subject` bằng SQL đã qua rà soát, kể cả khi liên kết lại.

`/v2/data/{collection}[/{id}]` hỗ trợ GET/POST/PATCH/DELETE. Máy chủ xác định chủ sở hữu
và không cho phép đổi chủ. Ứng dụng có thể đọc bản ghi mình sở hữu hoặc được chia sẻ.
Chỉ chủ sở hữu mới được thay đổi bản ghi. PATCH thay thế `data`. RLS bắt buộc giới hạn
truy cập theo tenant và ứng dụng, kể cả khi gọi PostgREST nội bộ bằng vai trò tài nguyên.
Các vai trò cũ và vai trò quản trị ứng dụng không có quyền truy cập.

`/v2/objects[/{uuid}]` hỗ trợ POST/GET/PUT/DELETE, với giới hạn tải lên 5 MiB. Hệ thống cách
ly dữ liệu tải lên cho đến khi ClamAV xác nhận dữ liệu sạch. Hệ thống từ chối nếu phát hiện
mã độc, gặp lỗi hoặc hết thời gian chờ. Không thể đổi chủ sở hữu.

V2 ghi phiên bản mới vào `junctura-app/{tenant}/{owner}/{id}/{version}` và chỉ công bố con
trỏ sau khi kiểm tra lại quyền trực tiếp qua SQL. Nếu công bố thất bại hoặc không rõ kết
quả, có thể còn dữ liệu byte không truy cập được. Nếu nhiều yêu cầu PUT chạy đồng thời,
con trỏ được công bố thành công sau cùng sẽ có hiệu lực. GET kiểm tra lại quyền sau khi
đọc dữ liệu byte.

UUID có phạm vi theo tenant. Cùng một UUID ở tenant khác là một định danh độc lập. DELETE
đánh dấu xóa siêu dữ liệu v2 và ngăn tái sử dụng UUID. Hệ thống vẫn giữ dữ liệu byte và các
phiên bản cũ, đồng thời không có tác vụ dọn dẹp nền.

Chủ sở hữu đang hoạt động và có quyền ghi có thể tạo quyền chia sẻ chỉ đọc. Gửi
`POST /v2/resource-shares` với đúng nội dung sau.

```json
{"resourceType":"record","resourceId":"LOWERCASE-UUID","granteeAppId":"LOWERCASE-UUID","action":"read","expiresAt":"UTC-ISO-TIMESTAMP"}
```

`resourceType` nhận `record` hoặc `object`. Tài nguyên phải tồn tại và thuộc về bên gọi.
Bên nhận phải là một ứng dụng khác trong cùng tenant, đang hoạt động và đã bật đăng ký
tài nguyên. Thời điểm hết hạn phải ở sau thời điểm hiện tại và cách tối đa 24 giờ. Nếu
tạo thành công, Core trả về 201 cùng `shareId` và các trường của quyền chia sẻ.

Nếu chủ sở hữu đồng ý, không cần quản trị viên phê duyệt riêng. Mỗi quyền chia sẻ chỉ cho
phép đọc một tài nguyên trong cùng tenant. Bên nhận không thể chuyển nhượng, chia sẻ lại
hay ủy nhiệm quyền này. Bên đọc cần `core-reader`. Với đối tượng còn tồn tại, quyền chia
sẻ cũng áp dụng cho các phiên bản sau này của đối tượng đó.

`DELETE /v2/resource-shares/{shareId}` trả về 204, kể cả khi thu hồi lại. Nếu quyền chia
sẻ thuộc tenant khác hoặc bị ẩn, Core trả về 404. Core thay đổi quyền chia sẻ và ghi thêm
sự kiện kiểm toán trong cùng một giao dịch nguyên tử.

Ứng dụng đang chờ, bị tạm ngưng hoặc đã bị thu hồi nhận 403 `application_access_required`
ngay khi gọi v2. Nếu tắt đăng ký hoặc xóa `resource_subject`, Core cũng chặn truy cập.
Bên nhận không còn thấy tài nguyên của chủ sở hữu không hoạt động. Core trả 404 khi bên nhận
yêu cầu đọc từng tài nguyên đó. Khi kích hoạt lại ứng dụng, hệ thống khôi phục các quyền chia sẻ
hợp lệ và còn hạn. Nếu thu hồi vĩnh viễn, hệ thống vẫn giữ quyền sở hữu và tài nguyên.
Thao tác này không vô hiệu hóa client danh tính.

Hệ thống kiểm tra lại quyền ở mỗi thao tác SQL hoặc lần công bố con trỏ. Hệ thống không
lưu đệm kết quả kiểm tra thành công đối với ứng dụng hoặc quyền chia sẻ. Thao tác đang chạy
và đã được cấp quyền có thể hoàn tất sau khi trạng thái thay đổi.

Hai API cũ `/v1/data/{collection}[/{id}]` và `/v1/objects[/{uuid}]` không còn được khuyến
dùng cho dữ liệu riêng của ứng dụng. Cả hai có phạm vi theo tenant và dùng kho riêng, tách
biệt với v2. Trong Core, `LEGACY_RESOURCE_CLIENTS` mặc định để trống. Compose mặc định dùng
`tenant-a,tenant-b,reader`, loại trừ cấu hình thử nghiệm dành cho trình duyệt. Các client
khác nhận 403 `legacy_resources_disabled`. Quyền riêng do đơn vị vận hành cấp cho API cũ
vẫn có hiệu lực khi ứng dụng bị tạm ngưng hoặc thu hồi ở v2. Để chặn truy cập, xóa client
khỏi danh sách cho phép hoặc vô hiệu hóa client danh tính.

Kiểm kê dữ liệu và client cũ. Chỉ định chủ sở hữu bên ngoài quy trình API, rồi đăng ký và
kích hoạt backend. Sao chép các bản ghi và dữ liệu byte đã được duyệt qua v2. Cập nhật ID,
xác minh tính cô lập và tổng kiểm, rồi gỡ quyền cho phép cũ. Hệ thống không tự chuyển quyền
sở hữu hoặc xóa dữ liệu. Chủ sở hữu quyết định cách xử lý dữ liệu.

## Kiểm toán

`app_private.audit` lưu sự kiện và bắt buộc áp dụng RLS theo tenant. Các hàm của chủ sở hữu
ghi thêm sự kiện trong cùng giao dịch thay đổi quyền. Bước kiểm tra BEFORE INSERT yêu cầu
các claim đã xác minh của bên thực hiện và từ chối nếu tenant không khớp. Bước này xác
thực loại sự kiện, loại tài nguyên, phiên bản sửa đổi, kết quả và mã lý do. Sau đó, nó
xác định tenant, issuer, subject, client, ứng dụng thực hiện, ID sự kiện, thời điểm và
phiên bản lược đồ (`1`). Hệ thống cố gắng che bearer token, JWT và bí mật trong lý do.
Lý do tối đa 512 ký tự. Lược đồ không có trường nhận JSON tùy ý, token hoặc mật khẩu.

`junctura_audit_api` có quyền thực thi `core.audit_query` và `core.audit_verify`, nhưng
không có quyền trên bảng. Các hàm SECURITY DEFINER này thuộc sở hữu của `junctura_app_owner`.
Các vai trò API thông thường và PUBLIC không thể đọc hay ghi thêm hàng kiểm toán. Client
không thể ghi thêm sự kiện. PostgREST không có tuyến công khai đến bảng kiểm toán.

Nếu hệ thống không ghi được sự kiện bắt buộc, giao dịch thay đổi sẽ bị hoàn tác. Điều này
áp dụng cả khi dùng phê duyệt hoặc thay đổi quyền chia sẻ. Cơ chế này không ghi nhật ký
mọi lượt truy cập HTTP.

`GET /v1/audit-events?since=&until=&limit=&cursor=` yêu cầu danh tính quản trị đang bật
và được cấp rõ quyền `audit.read` trong tenant của mình. Endpoint chỉ nhận bốn tham số
này, mỗi tham số tối đa một lần. Endpoint từ chối các bộ lọc theo tenant, bên thực hiện
hoặc tài nguyên.

`since`/`until` là các mốc thời gian, tính cả hai đầu. `since > until` không hợp lệ.
`limit` là số nguyên từ 1 đến 100, mặc định 50. Các giá trị khác phải dài từ 1 đến
1024 ký tự. Dùng giá trị hex `nextCursor` làm `cursor`. Bên gọi không cần diễn giải
giá trị này.

Phản hồi sắp xếp `items` theo thời điểm và ID sự kiện, mục mới nhất trước. Phản hồi cũng
có `nextCursor` (null ở trang cuối) và header `Cache-Control: no-store`. Endpoint trả 400
nếu truy vấn không hợp lệ, 403 nếu thiếu quyền kiểm toán và 503 `audit_unavailable` nếu
gặp lỗi kỹ thuật.

`POST /v1/audit-events/verify` nhận body `{}`, không nhận tham số truy vấn và yêu cầu
cùng quyền quản trị và kiểm toán. Hệ thống giữ advisory lock riêng cho từng tenant,
tính lại các mục đã niêm phong theo thứ tự `chain_seq` và kiểm tra
`app_private.audit_chain_heads`. Bước này phát hiện cả các mục bị thiếu ở cuối chuỗi.

Hệ thống chỉ niêm phong các sự kiện đang chờ nếu chuỗi còn nguyên vẹn và xử lý chúng theo
thứ tự `(occurred_at, event_id)`. Thao tác ghi thêm thông thường không lấy khóa này. Các
mục mới phải chờ đến lần xác minh để được niêm phong.

[Cách tính giá trị băm](../infra/postgres/018-audit-chain.sql) dùng `n = chain_seq` như sau.

```text
entry_hash = hex(SHA256(UTF8(jsonb_build_array(
  'junctura-audit/1', n, prev_hash, tenant_id, event_id,
  integer_microseconds_since_epoch, issuer, subject, management_client, event,
  resource_type, resource_id, revision, outcome, reason_code, reason,
  actor_app_id, schema_version)::text)))
```

Mục đầu tiên dùng 64 chữ số 0 cho `prev_hash`. JSONB chuẩn hóa và thời điểm tính bằng
số nguyên micro giây giúp kết quả không phụ thuộc vào múi giờ hay định dạng ngày của
phiên.

Kết quả gồm `verified`, `entries`, `newlySealed`, `headHash`, `verifiedAt` và
`firstBreak` (`chainSeq`, `eventId`, `reason`). `headHash` là tổng kiểm của mục cuối
cùng đã xác minh. Nếu chuỗi bị đứt và không thể xác minh mục đầu tiên, hệ thống dùng
tổng kiểm đã lưu của hàng niêm phong đầu tiên còn lại. Nếu không còn hàng niêm phong
nào, hệ thống dùng tổng kiểm đầu chuỗi đã lưu. Trong hai trường hợp này, tổng kiểm trả
về chưa được xác minh. Nếu không có tổng kiểm nào đã lưu, `headHash` là `null`.

Các dạng đứt chuỗi gồm `content_modified`, `chain_link_mismatch`, `missing_entry` và
`head_mismatch`. Khi thiếu mục, `chainSeq` là số thứ tự đầu tiên bị thiếu và `eventId`
là `null`. Nếu đầu chuỗi không khớp, kết quả tham chiếu mục cuối cùng đã xác minh.

Migration 075 bổ sung liên kết với yêu cầu do máy chủ xác định (phiên bản lược đồ `3`)
cho các sự kiện `grant.activated`, `grant.revoked`, `application.assignment_granted` và
`application.assignment_revoked`. Liên kết này là tùy chọn. Với hàng có liên kết, giá trị
băm mới bao gồm giá trị băm nguyên gốc của hàng phiên bản 1 và `request_id`
(`'junctura-audit/3'`). Nhờ vậy, các giá trị băm lịch sử giữ nguyên từng byte. Trường
`reason` do bên gọi cung cấp (lý do thu hồi hoặc ID phân công) vẫn tách riêng.

Khi quản trị viên liệt kê hoặc xuất dữ liệu, hệ thống trả thông tin liên kết qua
`requestId`. Nếu giá trị này bị sửa, kết quả báo `content_modified`. Khi thay đổi phân
công, hệ thống lưu ID yêu cầu khởi tạo trong lúc chờ nhà cung cấp ghi dữ liệu. Nhờ đó,
các lần thử lại bất đồng bộ và xác nhận từ worker đều gắn với yêu cầu gốc, kể cả khi
phát lại. Các lần gọi lặp có tính lũy đẳng giữ nguyên ID này.

Khi đặt chỗ có ngữ cảnh cho một capability, hệ thống ghi thêm sự kiện
`execution.subject_accessed` (hoặc `execution.emergency_access` nếu là lệnh gọi khẩn
cấp). Hệ thống ghi mục đích vào `reason_code`. Nếu có chỉ định chủ thể dữ liệu, `reason`
chứa tiền tố `data_subject_sha256:` và giá trị băm SHA-256 của chủ thể. Hệ thống lưu liên
kết trong `execution_private.execution_contexts`. Chỉ chủ sở hữu có quyền truy cập và
RLS được áp dụng bắt buộc.

`GET /v1/me/data-access` nhận `limit` và `cursor` gắn với bên gọi. Bên gọi phải xác thực,
có vai trò `core-reader` và có ID client đã xác minh. Endpoint không yêu cầu quyền quản
trị. Phản hồi chỉ gồm các mục khớp tenant, issuer và subject của bên gọi, theo thứ tự mới
nhất trước, tối đa 200 mục, kèm `truncated`.

Con trỏ là khóa phân trang có chữ ký. Dấu vân tay của khóa có độ dài cố định và bao gồm
tenant, issuer, subject đăng nhập và subject đã xác minh. Nhờ vậy, độ dài của issuer
không làm con trỏ vượt giới hạn. Hệ thống từ chối nếu bên khác dùng lại con trỏ.

Mỗi mục chỉ mô tả lượt đặt chỗ đã khai báo. Mục đó không chứng minh việc truy cập đã hoàn
tất. Trong lịch sử của chính bên gọi, lượt truy cập capability theo diện ngoại lệ có
`justification` đã lưu, giới hạn ở 500 ký tự đầu. Lệnh gọi capability thông thường và sự
kiện ứng dụng bỏ qua trường này.

Trong môi trường phát triển, đăng ký ứng dụng demo trước. Có thể dùng
`npm run app:enroll -- demo`. Công cụ hỗ trợ cấp phát `junctura-demo-auditor-<tenant>`
chỉ với quyền `audit.read`. Dùng các lệnh dưới đây để chạy minh họa.

```sh
npm run audit:chain              # default verify and seal through Gateway/Core/SQL
npm run audit:chain -- verify    # explicit verification
npm run audit:chain -- tamper    # alter sealed event #2 directly in PostgreSQL
npm run audit:chain              # reports content_modified at #2
npm run audit:chain -- restore   # undo the demo alteration
npm run audit:chain -- token     # short-lived auditor token for the Console
```

Chạy minh họa trên một bản triển khai riêng vì dọn dữ liệu thử nghiệm có thể làm đứt các
chuỗi đã niêm phong. Sao lưu các hàng kiểm toán và đầu chuỗi cùng các bảng phân quyền,
vai trò và lịch sử migration. Hệ thống không tự động xóa dữ liệu theo thời hạn lưu giữ và
không có migration hạ phiên bản. Khi hoàn tác, giữ lại bằng chứng và các vai trò. Vô hiệu
hóa bên gọi nếu cần.

## Kiểm tra mã nguồn và kho mã

`npm run check:boundaries` kiểm tra các import tương đối có đường dẫn tường minh. Lệnh
kiểm tra điểm vào công khai, chiều phụ thuộc từ tầng trên xuống, sự tách biệt giữa
Foundation và Capability, cùng các vòng phụ thuộc. Lệnh cũng kiểm tra import chỉ để chạy
mã ở cấp mô-đun và import động có đường dẫn tường minh. Cần rà soát các import có đường
dẫn được tính lúc chạy. Lệnh không cô lập mã khi chạy.

[Trình chạy migration](../infra/postgres/migrate.sh) chỉ cho phép một lượt chạy tại mỗi
thời điểm và ghi tổng kiểm SHA-256 trong giao dịch. Nếu tệp migration đã áp dụng bị sửa
hoặc bị thiếu, trình chạy sẽ từ chối chạy. Nó cũng từ chối phiên bản trùng lặp, lịch sử
không nhất quán và sai lệch lược đồ chưa qua rà soát. Xem [hướng dẫn phát triển](DEVELOPING.md).

Dấu vân tay bao gồm một số lược đồ Core và lược đồ nội bộ, định nghĩa hàm, chủ sở hữu,
ACL, quyền cấp theo cột, cờ RLS và chính sách. Phạm vi này không bao quát toàn bộ tính toàn
vẹn của lược đồ vật lý và extension. `npm run check:schema-drift` chỉ đọc.

## Quét thư viện phụ thuộc và container

Core không dùng gói npm bên thứ ba lúc chạy. Danh mục và bằng chứng nằm trong
[danh sách phụ thuộc Console](security/console-dependencies.json), [gói trong container](security/container-packages.json),
[kết quả phát hiện](security/container-vulnerabilities.tsv) và [tóm tắt kết quả quét](security/scan-summary.json).
Quét mọi image mới hoặc chưa có trong danh sách. Các phát hiện từ công cụ quét và siêu
dữ liệu giấy phép vẫn chưa được xử lý.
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

CI cũng quét toàn bộ lịch sử bằng bản nhị phân gitleaks đã ghim phiên bản và xác minh tổng
kiểm. `npm run check:hygiene` từ chối tác giả, committer hoặc mục đồng tác giả là bot hay
AI. Lệnh cũng từ chối nội dung ghi công cụ trong commit và pull request. Kho mã không cấu
hình bot cập nhật. Mọi cập nhật phụ thuộc đi qua commit thông thường có rà soát.

CodeQL quét JavaScript ở mỗi pull request và hằng tuần. CI công bố tệp SBOM theo chuẩn
SPDX. Tệp [`.gitleaksignore`](../.gitleaksignore) liệt kê dấu vân tay của các cảnh báo sai
đã qua rà soát.

Trong lần quét ngày 2026-12-03, Trivy kiểm tra các image bên thứ ba đã ghim và chỉ xét
mức HIGH và CRITICAL.
Bản phân phối đã có bản vá cho mọi phát hiện, nhưng các image đã công bố chưa chứa các
bản vá đó. Ghim lại theo tag mới nhất của upstream vẫn chưa xử lý được các phát hiện.
`nginx:stable-bookworm` vẫn trỏ đến digest đã ghim. Image slim mới nhất của `node:24` vẫn
còn 25 phát hiện. Chỉ đóng các phát hiện khi upstream công bố lại image. Junctura không
tự vá các image dưới đây.

| Image | Số phát hiện | Ví dụ |
| --- | --- | --- |
| `nginx:stable-bookworm@sha256:552e7481…` (Debian 12.12) | 82 (8 CRITICAL, 74 HIGH) | OpenSSL CVE-2026-31789, GnuTLS CVE-2026-33845, Brotli CVE-2026-111497, Perl CVE-2026-13221 |
| `node:24.23.0-bookworm-slim@sha256:f3690d9d…` (Debian 12, image nền của Core, bản 24.21.0 từng có 40 phát hiện) | 25 HIGH | libpam CVE-2025-6020, libzstd CVE-2026-124851, tar CVE-2026-140230 |
| `typesense/typesense:30.2@sha256:610f2d34…` (Ubuntu 22.04) | 6 HIGH | apt CVE-2026-109518, OpenSSL CVE-2026-45447 |

Không được quét hoặc tải lên thư mục chứa `.env`. CI kiểm tra đồ thị phụ thuộc của Console
với ngưỡng nghiêm trọng cao. Container vẫn chưa đạt điều kiện bảo mật để phát hành.

## Xác minh

Chạy lần lượt các bộ kiểm thử dịch vụ trên một bản triển khai cô lập. Các bộ kiểm thử
này thay đổi dữ liệu thử nghiệm và khởi động lại dịch vụ.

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
- Chưa có nơi lưu nhật ký kiểm toán do một bên độc lập kiểm soát hoặc cơ chế neo đầu
  chuỗi bên ngoài. Vì vậy, các sự kiện chưa niêm phong và các thay đổi đồng bộ do quản
  trị viên thực hiện chưa có lớp bảo vệ này.
- Đơn vị vận hành chịu trách nhiệm lưu giữ dữ liệu, bảo toàn dữ liệu theo yêu cầu pháp lý
  và quản lý chính sách xóa.
- API DELETE không xóa vật lý an toàn, kể cả dữ liệu byte còn lưu của đối tượng v2.
- Thu hồi quyền không hủy từ xa thao tác đã được cấp quyền.
- Lượt chạy quy trình có phạm vi theo tenant. Không đưa dữ liệu riêng của ứng dụng vào
  biến dùng chung.
- Tài liệu không tuyên bố đã thực hiện kiểm thử xâm nhập, kiểm thử tải hoặc khôi phục
  thảm họa có phối hợp đầy đủ.
