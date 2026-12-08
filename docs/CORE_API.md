<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# API Core

Gateway cục bộ dùng `PUBLIC_URL` (mặc định `http://127.0.0.1:8080`). Các tuyến Core có phiên bản dùng `/v1` và `/v2`.
Đặc tả máy đọc được gồm [Foundation OpenAPI](contracts/foundation-api.openapi.json) và [Capability OpenAPI](contracts/capability-api-v1.openapi.json). Compose chỉ mở HTTP trên giao diện loopback.
Hãy cấu hình TLS, proxy tin cậy và thông tin bí mật trước khi mở quyền truy cập từ ngoài môi trường cục bộ. Xem [SECURITY.md](SECURITY.md).

## Đăng ký tenant tự phục vụ

`POST /v1/signup` công khai nhận đúng ba khóa JSON `{"tenant":"<tenant>","username":"<tên>","password":"<mật khẩu>"}`, tối đa 2 KiB. Tên tenant dùng 3–32 ký tự `[a-z0-9-]`, bắt đầu bằng chữ cái thường, kết thúc bằng chữ thường hoặc số, và không chứa `--`. Các tên tenant dành riêng gồm `demo`, `production`, `tenant-a`, `tenant-b`, `admin`, `root`, `default`, `public`, `system`, `keycloak` và `test`.

Tên đăng nhập dùng 3–32 ký tự `[a-z0-9._-]`, bắt đầu bằng chữ thường và phải duy nhất trong realm. Các tên `admin`, `root`, `demo`, `production`, `viewer`, `giamkhao`, tên bắt đầu bằng `quantri` và tên kết thúc bằng `-approver` được dành riêng. Mật khẩu dài 12–128 ký tự và khác tên đăng nhập.

Phản hồi `201` gồm tên `tenant` đã đăng ký, `accounts` gồm tên đăng nhập và tên có hậu tố `-approver`, và `console` là `PUBLIC_URL`. Hai tài khoản có cùng mật khẩu ban đầu và đều có quyền quản trị trong tenant mới. Dùng tài khoản thứ hai để duyệt đề xuất của tài khoản thứ nhất.

Tính năng mặc định tắt. Core trả `400 invalid_request` nếu dữ liệu sai, `409 tenant_taken` nếu trùng tên nhóm cấp cao trong Keycloak, `409 username_taken` nếu một trong hai tên đăng nhập đã tồn tại, `429 rate_limited` khi IP đã đạt giới hạn tổng số tenant, `403 signup_disabled` khi tắt, `403 signup_full` khi hết chỗ và `503 signup_unavailable` khi cấp phát thất bại. Thân yêu cầu quá 2 KiB nhận `413 body_too_large`.

## Đặc tả và kiểm tra

Foundation OpenAPI 3.1.1 mô tả kiểm tra tình trạng hoạt động và mức độ sẵn sàng, tích hợp định danh và OIDC, đăng ký và phê duyệt ứng dụng, truy cập được ủy quyền, tài nguyên cũ và riêng tư, chia sẻ quyền đọc và vòng đời quy trình.
Cả hai file đều có [đặc tả API dự kiến](#api-dự-kiến-chưa-triển-khai). Danh mục bên dưới liệt kê các tuyến đang hoạt động.
Capability OpenAPI đánh dấu riêng phần đã triển khai của sổ đăng ký, quan hệ tin cậy và tính năng thực thi hoặc tổ hợp cần bật, cùng các thao tác mới có thiết kế. Hãy kiểm tra từng thao tác trước khi dùng.
Tiền tố `/identity/` chuyển tiếp đến Keycloak. Dịch vụ upstream vẫn quản lý các thao tác quản trị của nhà cung cấp và thao tác đăng nhập động.
Các giao diện cơ sở dữ liệu, filer và bộ máy thực thi của bên vận hành, cùng `/internal/auth`, nằm ngoài API Foundation công khai.

Các giới hạn phân quyền áp dụng độc lập với việc kiểm tra lược đồ.

- Core kiểm tra trực tiếp bên phát hành OIDC, đối tượng nhận, thời hạn, vai trò và tư cách thành viên tenant. Các header về ứng dụng, tenant, client và chủ sở hữu do bên gọi gửi không cấp quyền.
- V2 xác định đăng ký đang hoạt động và định danh backend đã ghi danh hoặc phân công hiện hành của người dùng.
  Truy cập bản ghi và đối tượng trong ứng dụng đã triển khai còn cần đơn vị đã xác minh. Chủ sở hữu ghi trong phạm vi đơn vị được phép. Chia sẻ do chủ sở hữu duyệt cho phép đọc tài nguyên trong cùng phạm vi đó.
- Bên sử dụng không còn hoạt động sẽ mất quyền truy cập v2. Khi chủ sở hữu bị đình chỉ hoặc thu hồi quyền, lượt đọc qua chia sẻ bị chặn. Công việc đang xử lý có thể hoàn tất.
- Đăng nhập trên trình duyệt dùng client OIDC của ứng dụng. Core nhận biết vai trò ứng dụng và đơn vị qua kiểm tra phân công hiện hành.
  Ứng dụng tự quy định quyền nghiệp vụ. Header và thông tin mô tả người dùng được chuyển tiếp không cấp quyền.
- Dữ liệu và đối tượng v1 đã lỗi thời, thuộc không gian tên riêng theo tenant và được giới hạn bởi `LEGACY_RESOURCE_CLIENTS` (mặc định rỗng ngoài Compose). Chúng không đọc bảng hoặc dữ liệu nhị phân v2. Khi di chuyển dữ liệu, hãy xác định rõ chủ sở hữu và tránh cơ chế dự phòng.
- Quy trình và biến quy trình vẫn có phạm vi tenant. Đừng đưa nội dung riêng của ứng dụng vào biến.

Danh sách bản ghi nhận `limit` từ 1–100 (mặc định 100), `order=asc|desc` (mặc định `asc`) và `cursor` dạng opaque.
Danh sách ứng dụng có bộ lọc và con trỏ riêng.
Danh sách định nghĩa quy trình tối đa 100 mục và không có phân trang công khai. Foundation giới hạn thao tác ghi JSON ở 64 KiB và tải lên đối tượng ở 1 byte–5 MiB. Nginx giới hạn riêng thân yêu cầu ở 10 MiB. Các phần mở rộng có thể áp dụng giới hạn thấp hơn.
Lỗi Core có dạng `{error: code}`. Trình xử lý ở lớp điều khiển còn trả `requestId` và đặt `X-Request-Id`.
Gateway và Core dùng `{error, requestId}` khi từ chối truy cập ứng dụng. HEAD không có thân phản hồi.
Nginx có thể thêm giá trị `nosniff` thứ hai và đặc tả chấp nhận trường hợp này. Thẻ phiên bản có giá trị opaque.
Quản trị đăng ký dựa trên quyền đã ghi danh. Vai trò ghi chung không đủ.
OpenAPI không thể chứng minh quyền sở hữu hiện tại, phê duyệt độc lập của con người, quyền kiểm soát origin, thời hạn tương đối, độ sâu quy trình hoặc hiệu ứng đúng một lần. Kiểm thử trên dịch vụ thật xác nhận hành vi. Giới hạn byte khi truyền được kiểm tra riêng với lược đồ đã giải mã.

Dùng Node 24 và Python 3.10+ với các trình kiểm tra phát triển đã ghim phiên bản. Script của gói gọi **`python`**, nên lệnh này phải trỏ đến đúng trình thông dịch Python. CI cài `requirements-contracts.txt`.

```sh
python -m pip install -r requirements-contracts.txt
npm run check
npm run check:contracts
npm run test:contract-validator
npm test
```

`scripts/check-contracts.py` kiểm tra tham chiếu cục bộ, lược đồ, ID thao tác duy nhất, tham số, vai trò và phạm vi tài nguyên.
Danh mục tuyến và phương thức đã được rà soát độc lập, cùng phạm vi kiểm thử trên dịch vụ thật, áp dụng cho các thao tác Foundation đã triển khai.
Các thao tác và phương án thay thế dự kiến trong cả hai đặc tả đều được kiểm tra cấu trúc, tham chiếu và phân quyền.
Script cũng kiểm tra ánh xạ tuyến, nguồn và trạng thái của tổ hợp. Siêu lược đồ OpenAPI chính thức được tải vào bộ nhớ và xác minh bằng SHA-256 đã ghim. Nếu lỗi mạng hoặc giá trị băm thay đổi, kiểm tra thất bại và không có phương án dự phòng.
Bộ tự kiểm thử cố ý làm sai lược đồ, tuyến, tham chiếu, thông tin xác thực, trạng thái, kiểu nội dung và header.

Chạy các bộ kiểm thử trên dịch vụ thật **lần lượt** với một hệ thống phát triển cục bộ riêng biệt. Các bộ kiểm thử tích hợp, khôi phục và kiểm toán có thể làm gián đoạn dịch vụ phụ thuộc.

```sh
docker compose config --quiet
docker compose up --build --detach --wait --wait-timeout 240
npm run directory:provision
npm run test:integration
npm run test:applications
npm run test:flowable-worker
npm run test:recovery
npm run test:audit
```

Sau khi dọn dữ liệu kiểm thử, các bộ kiểm thử tích hợp và ứng dụng xác thực lưu lượng HTTP ghi nhận trong bộ nhớ. Mỗi thao tác Foundation được giao cho bộ kiểm thử phải có ca thành công. Với yêu cầu thất bại, bộ kiểm thử xác thực đặc tả phản hồi và bỏ qua lược đồ yêu cầu thành công.
Bộ quan sát bỏ qua header thông tin xác thực, che các trường OAuth đã biết và chỉ giữ độ dài dữ liệu nhị phân. Thông tin gỡ lỗi không chứa giá trị payload.
Kiểm thử xác nhận dữ liệu byte giữ nguyên khi gửi và nhận lại, đồng thời kiểm tra phân quyền. Kiểm thử tích hợp còn bao gồm giả mạo tenant, đăng nhập và đăng xuất PKCE và khôi phục dịch vụ phụ thuộc.
CI kiểm tra cả cấu trúc lẫn hoạt động thực tế. Trình kiểm tra không bổ sung phụ thuộc cho môi trường sản xuất.
Phạm vi kiểm thử không bao quát mọi trường hợp hết thời gian chờ proxy, lưu lượng đột biến chạm giới hạn, nhánh giao diện của nhà cung cấp hay hành vi giao thức riêng của nhà cung cấp.

## Danh mục tuyến

Mọi tuyến có phiên bản đều yêu cầu `core-reader`. Trong bảng dưới đây, **quyền ghi** yêu cầu thêm vai trò `core-writer`.
**Quyền quản trị** yêu cầu một định danh đang được bật, đã được bên vận hành ghi danh, có quyền tenant được nêu và liên kết client đã xác minh.
Mỗi nhóm tuyến ghi rõ phương thức. Tài liệu tham chiếu mô tả các hậu tố thao tác.

| Nhóm tuyến (phương thức) | Mục đích | Quyền hoặc phạm vi bổ sung | Tham chiếu |
| --- | --- | --- | --- |
| `/health` (GET, HEAD), `/ready` (GET), `/metrics` (GET) | Tình trạng tiến trình, mức độ sẵn sàng của dịch vụ phụ thuộc và số liệu tiến trình Prometheus | Công khai. Chỉ truy cập được `/metrics` trong mạng giám sát nội bộ | Định danh và gateway bên dưới |
| `/v1/identity` (GET) | Định danh đã xác minh của bên gọi | Không có | Định danh và gateway bên dưới |
| `/v1/token-exchange` (POST) | Lấy bearer token ngắn hạn để gọi dưới danh nghĩa người dùng được phân công | Tài khoản dịch vụ ứng dụng đã ghi danh và access token đăng nhập của cùng client (hoặc client web của ứng dụng có client backend trong `aud`) và cùng tenant | Truy cập ứng dụng được ủy quyền bên dưới |
| `/identity/` (phương thức upstream) | Chuyển tiếp OIDC đến Keycloak | Giao thức và chính sách client Keycloak | Định danh và gateway bên dưới |
| `/v1/data/*` (GET, POST, PATCH, DELETE) | Bản ghi tenant theo cơ chế cũ | Danh sách client cũ được phép. Thay đổi cần quyền ghi | Dữ liệu có cấu trúc bên dưới |
| `/v2/data/*` (GET, POST, PATCH, DELETE) | Bản ghi riêng của ứng dụng, danh sách có bộ lọc và số liệu tổng hợp | Backend đã liên kết và đang hoạt động. Thay đổi cần chủ sở hữu có quyền ghi. Cho phép chia sẻ quyền đọc cho ứng dụng cụ thể hoặc nhóm ứng dụng | Dữ liệu có cấu trúc bên dưới và [SECURITY.md](SECURITY.md) |
| `/v2/data:export`, `/v2/data:import` (GET, POST) | Chỉ chủ sở hữu được xuất ảnh chụp NDJSON và nhập theo giao dịch | Backend đã liên kết và đang hoạt động. Nhập cần quyền ghi | Dữ liệu có cấu trúc bên dưới |
| `/v2/data/{collection}/aggregate` (GET) | Đếm và nhóm các bản ghi được phép đọc | Backend đã liên kết và đang hoạt động. Cần là chủ sở hữu, có chia sẻ quyền đọc hoặc quyền được cấp cho quản trị | Dữ liệu có cấu trúc bên dưới |
| `/v1/objects` và `/*` (GET, POST, PUT, DELETE) | Dữ liệu nhị phân tenant theo cơ chế cũ | Danh sách client cũ được phép. Thay đổi cần quyền ghi | Đối tượng phi cấu trúc bên dưới |
| `/v2/objects` và `/*` (GET, POST, PUT, DELETE) | Dữ liệu nhị phân riêng của ứng dụng | Backend đã liên kết và đang hoạt động. Thay đổi cần chủ sở hữu có quyền ghi. Cho phép chia sẻ quyền đọc đích danh | Đối tượng phi cấu trúc bên dưới và [SECURITY.md](SECURITY.md) |
| `/v2/resource-shares` (POST), `/{shareId}` (DELETE) | Tạo hoặc thu hồi chia sẻ quyền đọc cho ứng dụng cụ thể hoặc nhóm ứng dụng | Backend chủ sở hữu đang hoạt động và có quyền ghi | [SECURITY.md](SECURITY.md) |
| `/v2/secrets/{name}` (GET, PUT, DELETE) | Đọc siêu dữ liệu, ghi hoặc xóa thông tin bí mật. GET không trả bản rõ | Backend đã liên kết và đang hoạt động. PUT/DELETE cần quyền ghi | [OPERATIONS.md](OPERATIONS.md) |
| `/v1/workflows/*` (GET, POST, DELETE) | Định nghĩa, quản lý vòng đời và giám sát lượt thực thi | Thay đổi vòng đời cần quyền ghi. Danh sách và tổng hợp cần quyền quản trị `audit.read` | Bộ máy quy trình và Tổng quan lưu trữ và lịch sử quy trình bên dưới |
| `/v1/applications` (POST), `/{appId}` (GET), `/{appId}/approve`, `/{appId}/state` (POST) | Đăng ký bằng công cụ thiết lập được cấp quyền, xem, kích hoạt và đổi trạng thái ứng dụng | Chủ sở hữu hoặc quản trị viên đã ghi danh xem trong phạm vi được phép. `audit.read` đọc được mọi ứng dụng. Cần `applications.register` / `applications.approve` | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/applications` (GET), `/{appId}` (PATCH) | Lọc ứng dụng được phép xem và cập nhật siêu dữ liệu triển khai | Chủ sở hữu đã ghi danh hoặc vai trò quản trị | Triển khai và truy cập ứng dụng bên dưới |
| `/v1/applications/{appId}/accounts` (GET), `/{subject}` (PUT/DELETE) | Liệt kê, đăng ký và hủy đăng ký tài khoản ứng dụng | Quyền đọc theo phạm vi hiển thị của ứng dụng. Ghi cần backend đã ghi danh, chủ sở hữu có `applications.register` hoặc quản trị có `applications.approve`. | Sổ đăng ký tài khoản ứng dụng bên dưới |
| `/v1/applications/{appId}/assignments` (GET/POST), `/{assignmentId}` (DELETE) | Xem, phân công và thu hồi quyền truy cập ứng dụng | Quyền đọc theo phạm vi hiển thị của ứng dụng. Ghi cần quyền chủ sở hữu hoặc quản trị. | Triển khai và truy cập ứng dụng bên dưới |
| `/v1/applications/{appId}/oidc-keys` (GET/POST) | Xem biên nhận xoay vòng và xoay vòng secret của client OIDC | Quyền của chủ sở hữu đã ghi danh hoặc quyền quản trị | Triển khai và truy cập ứng dụng bên dưới |
| `/v1/applications/stats` (GET) | Số lượng ứng dụng, mốc thời gian hoạt động và ID trong tenant | Quyền quản trị `audit.read` và ID client đã xác minh | Thống kê ứng dụng bên dưới |
| `/v1/approvals` (POST), `/{approvalId}` (GET), `/{approvalId}/revoke` (POST) | Quyết định về ứng dụng, năng lực, quyền được cấp và tổ hợp đã bật | Phê duyệt độc lập và phạm vi hiển thị theo tài nguyên. Ghi quyền được cấp còn cần quyền ghi | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/capabilities` (GET), `/{capabilityId}/versions/*` (GET, POST, PUT) | Sổ đăng ký, mức hiển thị trong danh mục và tìm năng lực theo quyền | Quyền quản trị `capabilities.write` / `capabilities.publish`. `audit.read` chỉ được đọc mọi phiên bản. Bên sử dụng cần quyền khám phá đích danh. Danh mục mặc định ẩn và có thể thay đổi bằng `PUT …/visibility` | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/capabilities/catalog` (GET) | Phiên bản đã công bố mới nhất được phép xem của mỗi năng lực, kèm `myAccess` và phân trang bằng con trỏ | Thành viên tenant hoặc ứng dụng đang hoạt động đã xác minh. Quyền `discover` đích danh còn hiệu lực cho phép xem manifest. | [CAPABILITIES.md](CAPABILITIES.md#phạm-vi-hiển-thị-trong-danh-mục) |
| `/v1/trust/access-requests` (GET, POST), `/{requestId}` (GET), `/{requestId}/withdraw`, `/decline`, `/accept` (POST) | Yêu cầu truy cập năng lực và tiếp nhận vào quy trình phê duyệt cấp quyền trực tiếp | Ứng dụng gửi hoặc chủ sở hữu bên cung cấp có `trust.write`. Thay đổi cần `core-writer`. | [CAPABILITIES.md](CAPABILITIES.md#yêu-cầu-quyền-truy-cập-năng-lực) |
| `/v1/trust/grants` (POST), `/{grantId}` (GET), `/{grantId}/activate`, `/{grantId}/revoke` (POST) | Vòng đời quan hệ tin cậy trực tiếp | Quyền quản trị `trust.write` / `trust.approve`. Thay đổi cần quyền ghi | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/trust/graph` (GET) | Ứng dụng và quyền cấp trực tiếp được phép xem | Quyền quản trị `trust.write` (bên cung cấp do mình sở hữu) hoặc `trust.approve`/`audit.read` (tenant). Chỉ đọc | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/capability-executions` (POST), `/{executionId}` (GET) | Gọi C4A/C4B và xem trạng thái khi đã bật tính năng | Bên sử dụng đã liên kết và có quyền gọi đích danh. Gửi yêu cầu cần quyền ghi | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/capability-authorizations/introspect` (POST) | Bên cung cấp sử dụng vé khi đã bật tính năng | Quyền ghi, đúng bên cung cấp đã liên kết, vé và ngữ cảnh hợp lệ | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/compositions` và `/*` (GET, POST, PUT) | Sổ đăng ký và vòng đời C4B khi đã bật tính năng | `config.compositionRuntime` và quyền quản trị `compositions.write` / `compositions.publish` | [CAPABILITIES.md](CAPABILITIES.md) |
| `/v1/me/consents` (GET, POST), `/{consentId}/revoke` (POST) | Quản lý chấp thuận của chính bên gọi | Phiên đăng nhập đã xác thực của chính bên gọi, có liên kết khớp nếu token cung cấp `subjectId` | [SECURITY.md](SECURITY.md) |
| `/v1/me/resource-consents` (GET, POST), `/{consentId}/revoke` (POST) | Quản lý việc bên gọi chấp thuận cho đơn vị tổ chức đọc bản ghi hoặc đối tượng liên kết | Token đăng nhập của chính bên gọi có liên kết chủ thể đã xác minh | Chấp thuận truy cập tài nguyên bên dưới |
| `/v1/resource-consent-requests` (POST), `/{requestId}` (GET), `/{requestId}/cancel` (POST) | Gửi, kiểm tra hoặc hủy yêu cầu chấp thuận truy cập tài nguyên | Token đã trao đổi với phân công ứng dụng hiện hành tại đơn vị ban đầu | Yêu cầu chấp thuận truy cập tài nguyên bên dưới |
| `/v1/me/resource-consent-requests` (GET), `/{requestId}/accept` và `/{requestId}/decline` (POST) | Liệt kê và xử lý các yêu cầu chấp thuận truy cập tài nguyên đang chờ chủ thể | Token đăng nhập của chính bên gọi có liên kết chủ thể đã xác minh | Yêu cầu chấp thuận truy cập tài nguyên bên dưới |
| `/v1/me/data-access` (GET), `/{accessId}/flag` (POST) | Lịch sử truy cập hợp nhất ghi bên gọi là chủ thể dữ liệu. Có thể đánh dấu mục được phép xem để rà soát | Client đã xác minh và đúng tenant, bên phát hành và chủ thể của mình | [SECURITY.md](SECURITY.md) |
| `/v1/me/emergency-accesses/{executionId}/feedback` (POST) | Phản hồi của chủ thể về lượt truy cập khẩn cấp vào dữ liệu của mình | Client đã xác minh và đúng tenant, bên phát hành và chủ thể của mình | [SECURITY.md](SECURITY.md) |
| `/v1/emergency-accesses` (GET), `/{executionId}/review` (POST) | Rà soát lượt gọi truy cập khẩn cấp | Liệt kê cần quyền quản trị `trust.approve` hoặc `audit.read`. Rà soát cần `trust.approve` và quyền ghi | [SECURITY.md](SECURITY.md) |
| `/v1/events` (GET) | Tham chiếu đến tác vụ, trạng thái bản ghi và chấp thuận theo thời gian thực qua SSE | Bearer token có `core-reader` và quyền hiện hành trên tài nguyên | Sự kiện trực tiếp bên dưới |
| `/v1/queues/{queue}` và các tuyến tin nhắn, thuê và thư lỗi | Chuyển giao công việc nền giữa các ứng dụng | Backend đã ghi danh, đang hoạt động và có quyền truy cập hàng đợi | Hàng đợi tin nhắn bên dưới |
| `/v1/audit-events` (GET, POST), `/v1/audit-events:export` (GET), `/v1/audit-events/verify` (POST) | Ghi thêm, truy vấn, xuất và xác minh chuỗi kiểm toán tenant | Ghi thêm cần ứng dụng đang hoạt động có quyền ghi. Ứng dụng đọc sự kiện của mình, cơ quan giám sát đọc theo phân công, quản trị đọc bằng `audit.read`. Xác minh cần quyền quản trị `audit.read`. | Nhật ký kiểm toán ứng dụng bên dưới và [SECURITY.md](SECURITY.md) |
| `/v1/lineage/records/{collection}` (GET) | Tham chiếu bản ghi của một bộ sưu tập, mới nhất trước, để chọn bản ghi. Gồm ID, thời điểm tạo, phiên bản, thời điểm lưu trữ, đơn vị và thông tin có chủ thể chấp thuận hay không. Không chứa nội dung | Quyền quản trị `audit.read` với bên phát hành và ID client đã xác minh | Nguồn gốc và lịch sử bản ghi bên dưới |
| `/v1/lineage/records/{collection}/{id}` (GET) | Chủ sở hữu, chia sẻ, chấp thuận và lịch sử kiểm toán của một bản ghi | Quyền quản trị `audit.read` với bên phát hành và ID client đã xác minh | Nguồn gốc và lịch sử bản ghi bên dưới |
| `/v1/metrics/traffic`, `/requests`, `/features` (GET) | Số liệu lưu lượng theo tenant trong từng tiến trình | Quyền quản trị `audit.read` và ID client đã xác minh | Số liệu lưu lượng bên dưới |
| `/v1/directory/accounts` (GET) | Danh bạ đầy đủ tài khoản của tenant | Quyền quản trị trực tiếp `audit.read` | Danh bạ tenant bên dưới |
| `/v1/directory/principals`, `/organizations` (GET) | Danh bạ định danh và ứng dụng của tenant | Quyền quản trị `audit.read` | Danh bạ tenant bên dưới |
| `/v1/directory/unit-types`, `/units`, `/units/{unit}/groups`, `/units/{unit}/members` (GET), PUT/DELETE từng mục | Trạng thái mong muốn của danh bạ khi quản trị | Quyền quản trị `directory.write`. Vai trò admin, manager và viewer của Console đọc được cả bốn bộ sưu tập. Quyền quản trị trực tiếp `audit.read` cũng cho phép liệt kê đơn vị và loại đơn vị. Thay đổi cần `core-writer` và `directory.write`. | Danh bạ tenant bên dưới |
| `/v1/storage/summary`, `/files`, `/collections` (GET) | Số liệu tổng hợp lưu trữ và siêu dữ liệu rút gọn | Quyền quản trị `audit.read` | Tổng quan lưu trữ và lịch sử quy trình bên dưới |

Nginx gửi yêu cầu con đến Core để kiểm tra quyền trên các đường dẫn có phiên bản. Trình xử lý trao đổi token tự xác thực cả hai token đầu vào. Khi thiếu cả `config.executionRuntime` và `config.compositionRuntime` (mặc định `C4A_ENABLED=false`, `C4B_ENABLED=false`), các đường dẫn gọi và kiểm tra token đi đến phản hồi `404` của Core. Các đường dẫn sổ đăng ký tổ hợp cũng trả `404` nếu thiếu `config.compositionRuntime`.
Nếu chỉ bật tổ hợp, yêu cầu gửi tới đích là năng lực trả `422 capability_runtime_disabled`.
Lỗi xác thực hoặc gateway có thể xuất hiện trước các phản hồi này. Xem các thao tác được hỗ trợ khi bật tính năng trong [CAPABILITIES.md](CAPABILITIES.md).

## Định danh và gateway

- `GET /health` kiểm tra tiến trình còn hoạt động. `GET /ready` trả `200` hoặc `503` sau khi kiểm tra khám phá OIDC và bên phát hành, quyền truy cập RLS đã cấu hình cho dữ liệu, siêu dữ liệu filer và volume đã đăng ký, ClamAV, dịch vụ thông tin bí mật và bộ máy quy trình đã xác thực.
  Kết quả sẵn sàng không bảo đảm mọi thao tác sau này thành công hoặc khả năng khôi phục hoàn toàn sau sự cố.
- `GET /metrics` trả định dạng văn bản Prometheus (phiên bản 0.0.4). Số liệu gồm bộ đếm yêu cầu theo phương thức, nhóm tuyến và trạng thái, tổng thời lượng xử lý yêu cầu, cùng các chỉ số thời gian tiến trình đã chạy, thời điểm bắt đầu và bộ nhớ. Prometheus không hỗ trợ OIDC nên tuyến được thiết kế để truy cập không cần xác thực. Core chỉ mở tuyến trong mạng giám sát nội bộ và gateway không chuyển tiếp, nên yêu cầu qua gateway nhận `404`. Bộ đếm tính cả yêu cầu không được cấp quyền và tuyến không xác định. Bộ đếm bỏ qua `/health`, `/ready` và chính `/metrics` để lượt thu thập không tự tính vào số liệu. Nhãn tuyến dùng lại các nhóm tính năng cố định trong phần số liệu lưu lượng bên dưới. API bỏ qua chuỗi truy vấn. Phương thức khác trả `405` với `Allow: GET`. Kiểm thử đơn vị trong tests/metrics.test.mjs kiểm tra định dạng phản hồi.
- `GET /v1/identity` trả `{subject,tenantId,roles,units,unitPaths,groups}` và có thể kèm `preferredUsername` từ claim an toàn `preferred_username` của chính bên gọi (đúng định dạng, không trống, tối đa 255 điểm mã và không có ký tự điều khiển C0/DEL).
  `units` liệt kê ID đơn vị đã xác minh của bên gọi. `unitPaths` ghép mỗi ID với đường dẫn nhóm đầy đủ tại nhà cung cấp (`/{tenant}/{unit}`). `groups` dùng đường dẫn `/unit/group` tương đối theo tenant. Các mảng mặc định là `[]`.
  Với bearer token có phạm vi ứng dụng, Core xác định đơn vị áp dụng từ token đã xác minh và phân công hiện hành, rồi giới hạn cả ba mảng trong đơn vị đó. Claim `subjectId` do bên vận hành liên kết chỉ xuất hiện khi liên kết ánh xạ nó tới chủ thể đăng nhập của chính bên gọi trong tenant và bên phát hành này. Trường này khác `subject` và không được tra qua giao diện quản trị của nhà cung cấp.
- `/identity/realms/junctura/.well-known/openid-configuration` cung cấp thông tin khám phá từ upstream. Dùng các API OIDC chuẩn để cấp quyền, lấy hoặc làm mới token, lấy userinfo, lấy khóa và đăng xuất.

Yêu cầu xác thực của gateway và Core kiểm tra bearer token độc lập qua client bảo mật `junctura-core`.
Token phải đang hoạt động, còn hạn, do bên phát hành đã cấu hình cấp, có đối tượng nhận `junctura-core`, vai trò `core-reader` và `tenant_id` nằm trong `tenant_memberships` có thẩm quyền. Hệ thống bỏ qua header tenant của bên gọi. Khi nhà cung cấp gặp lỗi, hệ thống từ chối truy cập bằng `503`. Core chỉ trả các vai trò đọc và ghi được hỗ trợ. Quản trị viên quản lý tư cách thành viên nhóm và việc cấp vai trò. Chỉ có thuộc tính tenant thì chưa đủ để trở thành thành viên. Keycloak vẫn là nguồn có thẩm quyền về token đăng nhập và trạng thái người dùng.

Realm nhập vào cung cấp hai tenant có tài khoản dịch vụ, một tài khoản chỉ đọc và `local-user` của tenant-A, với thông tin xác thực ngẫu nhiên từ file `.env` được bỏ qua. Chức năng đăng ký bị tắt. Client công khai `junctura-local` yêu cầu luồng mã ủy quyền với S256 PKCE và chỉ cho phép `http://127.0.0.1:9876/callback`. Đây là dữ liệu kiểm thử cục bộ. Việc cấp tài khoản thực tế dùng quy trình riêng.
Keycloak chỉ nhập realm vào cơ sở dữ liệu trống. Hãy sửa realm hiện có qua thao tác quản trị đã rà soát và giữ nguyên volume.
`npm run setup` tạo thông tin xác thực ngẫu nhiên được bỏ qua và từ chối ghi đè `.env` hiện có. Xem [GETTING_STARTED.md](GETTING_STARTED.md).

Tuyến không xác định trả `404`. Thông tin xác thực không hợp lệ hoặc bị từ chối trả `401/403`. Nginx giới hạn yêu cầu có phiên bản theo địa chỉ nguồn ở 100 yêu cầu/giây, cho phép đột biến 50 yêu cầu (`429`). Thời gian đọc thân yêu cầu tối đa 10 giây, kết nối upstream 3 giây và gửi hoặc đọc upstream 15 giây. Sau khi xác minh định danh, Core cũng áp dụng bộ điều tiết token bucket trong tiến trình theo từng `client_id` OIDC. Gateway chỉ thấy địa chỉ nguồn, nên Core áp dụng giới hạn theo client sau khi kiểm tra token.
Mặc định là 100 yêu cầu/giây, với đột biến 1000 yêu cầu. Có thể ghi đè bằng `CLIENT_RATE_LIMIT_PER_SECOND` và `CLIENT_RATE_LIMIT_BURST` (số nguyên dương, Compose truyền cả hai vào Core). Client vượt giới hạn nhận `429` với `error: "rate_limited"` và `Retry-After` tính bằng giây. Mỗi tiến trình Core áp dụng giới hạn riêng và không chia sẻ với bản sao khác. URL upstream lấy từ cấu hình cố định. Các yêu cầu con xác thực và cổng của nhà cung cấp không được công bố.

## Truy cập ứng dụng được ủy quyền

Backend ứng dụng gửi `POST /v1/token-exchange` với access token của tài khoản dịch vụ đã ghi danh trong `Authorization: Bearer` và access token đăng nhập của người dùng trong thân JSON `{"subjectToken":"<user-access-token>"}`. Token đăng nhập phải đến từ cùng client ứng dụng và tenant. Nếu đăng nhập qua client trình duyệt công khai riêng của cùng ứng dụng, cả token đã ký và kết quả kiểm tra token hiện tại phải liệt kê ID client backend trong `aud`. Quản trị viên realm bật tính năng này bằng cách thêm audience mapper cho client backend vào client web đó. Nếu thiếu đối tượng nhận này, yêu cầu bị từ chối với `403 delegation_not_allowed`. Core xác định phân công hiện hành của người dùng và cố định đơn vị theo quy tắc truy cập ứng dụng. Nếu thông tin xác thực ứng dụng chỉ định đơn vị thì đơn vị đó phải khớp.

Dùng `access_token` trả về làm bearer token cho `/v1/identity`, `/v1/search`, các tuyến yêu cầu chấp thuận dành cho bên gửi, các tuyến bản ghi, lược đồ và đối tượng v2 mà phân công hiện hành cho phép, hoặc các tuyến thực thi một năng lực. Token chứa người dùng trong `sub`, client ứng dụng và tài khoản dịch vụ trong `act`, cùng tenant đã xác minh và đơn vị đã chọn. Thay đổi tài nguyên v2 yêu cầu cả hai token đầu vào có `core-writer` và phân công hiện hành cho phép thao tác. Bearer token có hiệu lực tối đa 60 giây và hết hạn chậm nhất khi token đầu vào hết hạn sớm hơn. Để gia hạn quyền truy cập, hãy trao đổi lại token đăng nhập và token tài khoản dịch vụ đang hoạt động. Trao đổi token chỉ nhận hai loại thông tin xác thực đó.

Core dùng Keycloak Standard Token Exchange V2 để lấy bằng chứng định danh người dùng chỉ dùng cho truy cập và kiểm tra nó ở mỗi lượt gọi được ủy quyền. Core cũng kiểm tra trạng thái hoạt động của ứng dụng, việc ghi danh, phân công và đơn vị ở mỗi lượt gọi. Với realm hiện có, áp dụng các thuộc tính trao đổi token và audience mapper trên `junctura-core` theo cấu hình realm. [Cấu hình realm](../infra/keycloak/realm.json)

Dùng bearer token đại diện cho bên thực hiện trong từng nhóm tuyến. Quyền của tuyến vẫn áp dụng.

| Nhóm tuyến | Bearer token |
| --- | --- |
| Định danh | Token đăng nhập Keycloak của người dùng, bearer token đã trao đổi đại diện người dùng thao tác qua ứng dụng, hoặc token tài khoản dịch vụ đại diện chính ứng dụng. |
| Bản ghi và đối tượng v2 | Token đăng nhập ứng dụng hoặc bearer token đã trao đổi với phân công đơn vị hiện hành cho thao tác người dùng. Dùng bearer token backend đã ghi danh cho thao tác backend. |
| Tác vụ quy trình | Token đăng nhập Keycloak thuộc đơn vị đã xác minh và nhóm ứng viên của tác vụ. Nhận và hoàn thành tác vụ còn cần quyền ghi. |
| Kiểm toán | Bearer token đã xác minh của quản trị hoặc cơ quan giám sát trong phạm vi đọc tương ứng. Bearer token của ứng dụng đã ghi danh có thể đọc sự kiện của chính ứng dụng và ghi thêm nếu có quyền ghi. |
| Gọi năng lực | Bearer token của bên sử dụng đã ghi danh, có quyền gọi đích danh và quyền ghi. |

Yêu cầu bị từ chối theo chính sách nhận `403` kèm `requestId`. `not_assigned_to_app` nghĩa là thiếu phân công hiện hành của người dùng. `unit_mismatch` nghĩa là đơn vị đã chọn không hợp lệ cho lượt gọi. `capability_not_granted` nghĩa là vai trò có hiệu lực hoặc tập tuyến được hỗ trợ không cho phép thao tác. `delegation_not_allowed` áp dụng khi cặp thông tin xác thực không được phép ủy quyền hoặc bằng chứng định danh của thông tin xác thực được ủy quyền đã mất hiệu lực, kể cả khi người dùng bị khóa. Nhật ký kiểm toán tenant ghi `delegation.exchanged`, `delegation.authorized` và `authorization.denied`, kèm ID yêu cầu trong `reason`, định danh đăng nhập trong `subject`, client ứng dụng trong `managementClient` và ID ứng dụng trong `actorAppId` khi đã xác minh ghi danh.

## Chấp thuận sử dụng năng lực theo đơn vị nhận

`POST /v1/me/consents` nhận `recipientUnit` thay cho `consumerAppId`.
Bên gọi cần `subjectId` do bên vận hành liên kết. Đơn vị phải được xác nhận trong cùng tenant.
Chấp thuận cho đơn vị bao gồm năng lực và các mục đích đã khai báo, áp dụng cho từng ứng dụng được phê duyệt độc lập để gọi năng lực đó thay mặt người có quyền ghi và có phân công hiện hành tại đơn vị. Dùng bearer token đã trao đổi để thực thi và đọc lượt thực thi đó. Đặt `context.dataSubjectKind` thành `canonical` và dùng `context.dataSubject` đã liên kết.
Core kiểm tra riêng quyền cấp trực tiếp đã phê duyệt của ứng dụng sử dụng và đơn vị có hiệu lực của người dùng.

Yêu cầu có đủ quyền nhưng không có chấp thuận khớp với đơn vị nhận `403 consent_missing`. Chấp thuận đã thu hồi hoặc hết hạn lần lượt trả `consent_revoked` và `consent_expired`. Lượt thực thi dùng chấp thuận ban đầu khi thử lại, đọc kết quả hoặc khi bên cung cấp sử dụng vé. Khi đơn vị bị xóa, các chấp thuận của đơn vị đó bị thu hồi. Chấp thuận cấp theo cơ chế cũ cho một ứng dụng vẫn chỉ áp dụng cho lượt gọi từ backend của ứng dụng đó. Chủ thể hoặc năng lực không được tiết lộ sẽ trả `404 not_found`.

## Chấp thuận truy cập tài nguyên

Dùng bearer token đăng nhập của chính bạn và `subjectId` đã xác minh để gửi `POST /v1/me/resource-consents` với `Idempotency-Key` dạng UUID và thân JSON như sau.

```json
{
  "resourceType": "record",
  "resourceId": "44444444-4444-4444-8444-444444444444",
  "recipientUnit": "unit-b",
  "purpose": "Review the selected record"
}
```

Bên nhận phải là đơn vị đã xác nhận trong danh bạ của tổ chức bạn. Khi tạo bản ghi qua ứng dụng được phân công, Core ghi định danh đăng nhập của người dùng đã xác minh làm chủ thể của bản ghi mới. Bản ghi phải có liên kết này thì mới cấp được chấp thuận. Dùng `resourceType: "object"` để cấp quyền truy cập một phiên bản cụ thể của đối tượng đính kèm bản ghi của bạn. Phiên bản đối tượng mới hoặc bản ghi được tạo lại cần chấp thuận riêng.

Để giới hạn thời gian, đặt `expiresAt` thành một thời điểm UTC trong tương lai. Bỏ qua trường này để chấp thuận có hiệu lực đến khi bị thu hồi. Thao tác tạo trả `201`. Trong 24 giờ, cùng khóa và cùng thân yêu cầu sẽ nhận lại kết quả ban đầu. `GET /v1/me/resource-consents` trả các chấp thuận của bạn cùng trạng thái trong `consents`. Chấp thuận chuyển sang `inactive` nếu đơn vị nhận bị xóa khi chấp thuận còn hiệu lực. Để thu hồi, gửi `POST /v1/me/resource-consents/{consentId}/revoke` với `{}`. Phản hồi trả `revokedAt` đã ghi nhận, kể cả với các yêu cầu thu hồi tiếp theo.

Khi truy cập theo chấp thuận, người dùng thuộc đơn vị nhận gửi bearer token đã trao đổi cho ứng dụng được phân công hiện hành cho họ tại đơn vị đó. Chấp thuận cho phép đọc đích danh qua `GET /v2/data/{collection}/{id}` hoặc `GET /v2/objects/{id}`. Quyền liệt kê, tìm kiếm và ghi của ứng dụng tuân theo quy tắc hiện có. Nếu thiếu quyền đọc thông thường và chấp thuận khớp với đơn vị đã chọn bị thu hồi hoặc hết hạn, Core trả `403` kèm `consent_revoked` hoặc `consent_expired` và `requestId`. Nếu không có chấp thuận khớp với đơn vị đó, hệ thống từ chối theo quy tắc thông thường của tài nguyên hoặc đơn vị.

`GET /v1/me/data-access` của chủ thể hiển thị lần truy cập dưới `action: "resource.read"`, kèm định danh đăng nhập của người đọc, đơn vị nhận, ứng dụng, thời điểm, tham chiếu tài nguyên, ID chấp thuận, ID yêu cầu và kết quả. Người đọc có quyền trong tenant có thể truy vấn `GET /v1/audit-events?action=resource.read` để xem mục kiểm toán Core, trong đó còn có ID chủ thể tài nguyên và ID client ứng dụng.

### Yêu cầu chấp thuận truy cập tài nguyên

Dùng bearer token đã trao đổi để gửi `POST /v1/resource-consent-requests` với loại tài nguyên (`record` hoặc `object`), ID, mục đích và thời điểm hết hạn UTC trong tương lai.

```json
{
  "resourceType": "record",
  "resourceId": "44444444-4444-4444-8444-444444444444",
  "purpose": "Review the selected record",
  "expiresAt": "2030-01-01T00:00:00Z"
}
```

Core dùng chủ thể đã xác minh của tài nguyên trong tổ chức bên gọi và đơn vị hiện hành của bên gửi. Phân công vai trò viewer là đủ. Nếu đã có yêu cầu đang chờ cho cùng tài nguyên, đơn vị và mục đích, API trả `409 consent_request_already_pending`. Yêu cầu mới trả `201` kèm `requestId` và header `Location`. Bên gửi ban đầu dùng đường dẫn đó với token đã trao đổi còn hiệu lực cho cùng đơn vị để kiểm tra các trạng thái `pending`, `accepted`, `declined`, `expired` hoặc `cancelled`. Để hủy yêu cầu đang chờ, gửi `POST /v1/resource-consent-requests/{requestId}/cancel` với `{}`.

Chủ thể dùng token đăng nhập đã xác minh của chính mình để gọi `GET /v1/me/resource-consent-requests`. Mảng `requests` chứa yêu cầu đang chờ, mới nhất trước. Gửi POST với `{}` đến `/v1/me/resource-consent-requests/{requestId}/accept` hoặc gửi POST với `{}` hay `{"reason":"The proposed duration is too long."}` đến `/v1/me/resource-consent-requests/{requestId}/decline`. Bên gửi có thể xem `declineReason` nếu trường này được cung cấp. Việc quyết định hoặc hủy sau khi yêu cầu đã được xử lý trả `409 consent_request_not_pending`. Nếu phiên bản được yêu cầu hoặc đơn vị nhận không còn khả dụng, thao tác chấp thuận có thể trả `409 consent_request_target_changed`.

Thao tác chấp thuận dùng thời điểm hết hạn được đề xuất và trả `consentId` mới. Chấp thuận truy cập tài nguyên được tạo chứa `requestId` ban đầu và tuân theo quy tắc đọc, thu hồi nêu trên. Yêu cầu vẫn ở trạng thái `accepted` sau khi chấp thuận bị thu hồi. Yêu cầu đang chờ hết hạn tại `expiresAt`. Lần kiểm tra hoặc gửi tiếp theo có đủ quyền với cùng khóa yêu cầu đang chờ sẽ ghi nhận việc hết hạn và đưa vào nhật ký kiểm toán. Khi ngừng hoạt động một đơn vị, các yêu cầu đang chờ được đóng. Nhật ký kiểm toán tenant ghi từng lần chuyển trạng thái dưới dạng `audit.resource_consent_request_<status>`, với ID yêu cầu chấp thuận trong `resourceId`. Người đọc có quyền trong tenant có thể truy vấn các sự kiện đó bằng `GET /v1/audit-events?action=audit.resource_consent_request_accepted`.

## Dữ liệu có cấu trúc

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v1/data/{collection}` | GET | `{items:[...],nextCursor}`. Tham số tùy chọn gồm `limit` 1–100 (mặc định 100), `order` (`asc` hoặc `desc`, mặc định `asc`), `cursor` |
| `/v1/data/{collection}` | POST | `{data:{...}}`. Trả `201` với UUID được sinh |
| `/v1/data/{collection}/{id}` | GET, PATCH, DELETE | Đọc, thay thế `data` hoặc xóa bản ghi của tenant. ID không được phép truy cập trả `404` |

Tên bộ sưu tập phải khớp `^[a-z][a-z0-9_-]{0,62}$`. ID là UUID viết thường. Thao tác ghi JSON cần `application/json`, tối đa 64 KiB và đúng một trường `data` có giá trị là đối tượng. API từ chối trường ngoài định dạng yêu cầu và tham số truy vấn không xác định.
Mọi truy cập cần quyền đọc. Thay đổi cần quyền ghi. Phản hồi chỉ trả ID, bộ sưu tập, dữ liệu JSON và thời điểm tạo. Bộ sưu tập v1 không có lược đồ.

V2 dùng cùng phương thức và định dạng yêu cầu dưới `/v2/data`. Máy chủ xác định ứng dụng chủ sở hữu. Chỉ chủ sở hữu được ghi và quyền đọc được chia sẻ đích danh theo tài nguyên. Hệ thống kiểm tra đăng ký đang hoạt động, liên kết backend và trạng thái hiện tại của ứng dụng. Xem [SECURITY.md](SECURITY.md).
V1 vẫn là vùng lưu trữ theo tenant, giới hạn bằng danh sách client cũ được phép. Việc chuyển quyền sở hữu không diễn ra tự động.

Cả hai tuyến danh sách đều sắp xếp theo `(created_at, id)` theo chiều được yêu cầu. Để đọc trang tiếp theo, truyền `nextCursor` khác null làm `cursor` với cùng `order`. `nextCursor: null` nghĩa là không còn hàng nào. Mốc thời gian trong con trỏ giữ nguyên độ chính xác của cơ sở dữ liệu. Con trỏ là chuỗi base64url dạng opaque, dài tối đa 512 ký tự.
Khóa truy vấn danh sách không xác định hoặc lặp lại, hay `limit`/`order` không hợp lệ, trả `400 invalid_query`. Con trỏ sai định dạng hoặc không khớp chiều sắp xếp trả `400 invalid_cursor`. GET trên một mục chỉ nhận `limit`, kiểm tra giá trị đầu tiên (1–100, mặc định 100) và chỉ trả một bản ghi dù giới hạn cao hơn. Tuyến vẫn chấp nhận khóa `limit` lặp lại và dùng giá trị đầu tiên. `order` và `cursor` trên GET một mục, cũng như mọi khóa truy vấn trên thao tác ghi, đều trả `400 invalid_query`.

Core ký thông tin xác nhận tenant có hiệu lực 30 giây cho PostgREST với đối tượng nhận `junctura-data`. Vai trò cơ sở dữ liệu là `junctura_api` cho bản ghi v1 và `junctura_record_api` cho thao tác bản ghi v2. Token của bên gọi không dùng làm thông tin xác thực cơ sở dữ liệu. PostgreSQL FORCE ROW LEVEL SECURITY kiểm tra các claim tenant và tài nguyên. Khóa bí mật dùng để ký được giữ kín. Hệ thống không mở vai trò PostgREST ẩn danh hay cổng dữ liệu hoặc cơ sở dữ liệu.
`data-migrate` áp dụng SQL theo phiên bản trong giao dịch, giữ dữ liệu và ghi giá trị kiểm tra. Migration đã áp dụng mà bị sửa sẽ bị từ chối. Hãy thêm migration đã rà soát khi đổi lược đồ. Volume có tên vẫn tồn tại sau `docker compose down`. Tuyệt đối không dùng `down -v` với dữ liệu cần giữ lâu dài.

### Bản ghi có phiên bản

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v2/data-schemas/{collection}` | PUT | Đăng ký lược đồ bộ sưu tập và các trường được lập chỉ mục, có thể tìm kiếm, nhạy cảm và duy nhất. |
| `/v2/data-masking/{collection}` | GET, PUT | Đọc hoặc thay thế chính sách che trường của ứng dụng gọi. |
| `/v2/data/{collection}` | POST | Tạo bản ghi với ID được sinh và phiên bản 1. |
| `/v2/data/{collection}/{id}` | GET, PATCH, DELETE | Đọc, thay thế, tăng giá trị hoặc xóa một bản ghi. |
| `/v2/data/{collection}/{id}:lock` | POST, DELETE | Lấy, gia hạn hoặc giải phóng khóa thuê độc quyền. |
| `/v2/data/{collection}/by-key/{key}` | PUT | Tạo hoặc thay thế có điều kiện theo khóa duy nhất phân biệt hoa thường. |
| `/v2/data:batch` | POST | Áp dụng 1–50 thao tác theo thứ tự yêu cầu trong một giao dịch. |

Lược đồ bộ sưu tập v2 dùng `type`, `required`, `properties`, `enum`, `minLength`, `maxLength`, `pattern`, `minimum`, `maximum`, `items` và `format` cho ngày và ngày giờ. Gốc là đối tượng và độ sâu tối đa của lược đồ là tám. Mẫu dài tối đa 256 ký tự và dùng biểu thức chính quy PostgreSQL với đối chiếu C. Tập con hỗ trợ ký tự ASCII nguyên văn, lớp ký tự, neo và lượng từ áp dụng cho phần tử đơn. Tập con này không hỗ trợ nhóm, phép lựa chọn hoặc tham chiếu ngược.
Trường được lập chỉ mục có kiểu vô hướng được khai báo. Ngày và ngày giờ có độ lệch múi giờ được chuẩn hóa sang UTC trong chỉ mục với độ chính xác micro giây của PostgreSQL. Thao tác ghi từ chối số ngoài ±2^53 hoặc mất độ chính xác thập phân khi phân tích HTTP. Core tính giới hạn 64 KiB của dữ liệu trên JSON UTF-8 rút gọn, sau khi bỏ khoảng trắng không cần thiết và số 0 ở cuối phần thập phân.

Khi đăng ký lược đồ, Core giữ khóa ghi bộ sưu tập để kiểm tra bản ghi hiện có và dựng lại giá trị trường được lập chỉ mục trong một giao dịch. RPC bản ghi giới hạn thời gian thực thi câu lệnh ở 4 giây và chờ khóa ở 2 giây. Nếu hết thời gian chờ, giao dịch đăng ký bị hoàn tác và yêu cầu đăng ký hoặc các yêu cầu ghi đang chờ bộ sưu tập có thể nhận `503 data_unavailable`. Lược đồ bộ sưu tập thuộc ứng dụng và độc lập với đơn vị dữ liệu. Backend đã ghi danh của ứng dụng có phân vùng có thể đăng ký mà không cần chọn đơn vị. Đăng ký không cấp quyền truy cập dữ liệu đơn vị. Hãy đăng ký lược đồ trước khi nạp dữ liệu hàng loạt. Với bộ sưu tập đã có dữ liệu, hãy đăng ký lúc ít thao tác ghi và đo thời gian với dữ liệu đại diện trước khi cập nhật bộ sưu tập lớn.

Chủ sở hữu nhận ETag mạnh dành riêng cho từng lần bản ghi được tạo khi đọc hoặc ghi một bản ghi. Hãy giữ nguyên thẻ, kể cả dấu ngoặc kép. Ở chế độ tương thích, thao tác tạo không có khóa idempotency và thao tác đọc từng bản ghi giữ nguyên thân phản hồi cũ. Tạo có khóa idempotency trả thân phản hồi có phiên bản. Để bắt buộc khóa khi tạo và điều kiện tiên quyết khi thay thế hoặc xóa, đặt `STRICT_RECORD_WRITES=true` trên mọi bản sao Core. Ở chế độ nghiêm ngặt, phạm vi danh sách mặc định là ứng dụng gọi và mỗi mục có phiên bản. Hãy phân trang lại từ đầu sau khi đổi chế độ. Với người đọc quản trị có quyền cấp rõ ràng ở cấp ứng dụng, Core bỏ các trường được lược đồ đánh dấu nhạy cảm mà chưa có quy tắc che.

Ở chế độ tương thích, `409` từ `POST /v2/data/{collection}` và `PATCH /v2/data/{collection}/{id}` trả `error: "conflict"` với mã cụ thể trong `details.code` và trường tăng giá trị, nếu có, trong `details.field`. Quy tắc áp dụng cả khi có hoặc không có khóa idempotency. Chế độ nghiêm ngặt đặt mã cụ thể trong `error` và trả trường tăng giá trị ở cấp ngoài cùng.

#### Che trường dữ liệu

`GET /v2/data-masking/{collection}` trả `{collection, fields}` cho ứng dụng gọi, mặc định `fields` rỗng. Để thay chính sách, gửi `PUT /v2/data-masking/{collection}` dưới danh nghĩa backend chủ sở hữu có `core-writer` hoặc người quản lý ứng dụng đã xác minh có quyền ghi. Ví dụ dưới đây minh họa nội dung yêu cầu.

```json
{
  "fields": {
    "nationalId": { "mask": "full", "owner": true },
    "phone": { "mask": "last4", "roles": ["manager"] }
  }
}
```

Chính sách áp dụng cho trường cấp ngoài cùng của mọi bản ghi hiện có và sau này trong bộ sưu tập của ứng dụng, kể cả bộ sưu tập không có lược đồ. `full` trả `"***"`. Với chuỗi dài hơn bốn ký tự, `last4` giữ bốn ký tự cuối và thêm `***` vào trước. Với chuỗi ngắn hơn và giá trị khác, chế độ này dùng `"***"`. Trường nào vắng mặt vẫn được bỏ qua. Gửi `{"fields":{}}` để xóa chính sách.

Sau khi người đọc được cấp quyền truy cập bản ghi, trường hiển thị đầy đủ nếu thỏa ít nhất một điều kiện đã cấu hình.

- `owner: true` cho phép backend chủ sở hữu và người dùng đã xác minh từng tạo bản ghi qua ứng dụng sở hữu.
- `roles` cho phép vai trò đã xác minh `core-reader`, `core-writer` hoặc `regulator`, hoặc vai trò `viewer`, `editor` hay `manager` đã xác minh trong ứng dụng sở hữu.
- `shareIds` cho phép người đọc có quyền qua một trong các chia sẻ bản ghi đích danh cho ứng dụng đã chỉ định cho trường đó. Tạo mỗi chia sẻ bằng `POST /v2/resource-shares` và dùng `shareId` trả về. Khi chia sẻ hết hạn hoặc bị thu hồi, quyền xem giá trị đầy đủ cũng kết thúc.

Core áp dụng chính sách khi đọc từng bản ghi, ở cả hai chế độ danh sách, khi xuất NDJSON và trong thân bản ghi trả về khi ghi hoặc phát lại theo khóa idempotency. Kết quả theo lô chứa siêu dữ liệu thao tác. Mỗi khi trả một hoặc nhiều trường nguyên vẹn thuộc chính sách, Core ghi `audit.record_fields_revealed` cùng người đọc và ID bản ghi. Mục kiểm toán không chứa giá trị trường.

Trường bị che không tham gia lọc, sắp xếp, nhóm, lập chỉ mục tìm kiếm hoặc tăng giá trị. Khóa duy nhất không thể có quy tắc che. Khi cập nhật chính sách, các con trỏ truy vấn có bộ lọc hiện có của bộ sưu tập mất hiệu lực. Bản xuất NDJSON phản ánh quyền của người đọc, nên giá trị đã che có thể không qua xác thực khi nhập vào bộ sưu tập đã đăng ký lược đồ.

#### Danh sách có bộ lọc và số liệu tổng hợp

`GET /v2/data/{collection}` lọc trường đã lập chỉ mục bằng `where[field]`. Sau `eq:` dùng giá trị JSON vô hướng, sau `in:` dùng mảng JSON không rỗng gồm các giá trị vô hướng, sau `gte:` hoặc `lte:` dùng chuỗi hoặc số JSON, và sau `prefix:` dùng chuỗi JSON. Toán hạng phải khớp kiểu của trường. Trường số nguyên từ chối giá trị có phần lẻ. Mọi toán hạng số phải giữ nguyên độ chính xác thập phân khi phân tích HTTP. Hãy mã hóa URL các toán hạng.

Đặt `sort=field.asc` hoặc `sort=field.desc` để sắp xếp theo một trường đã lập chỉ mục. Không dùng đồng thời `sort` và `order`. Khi thiếu `sort`, `order` quy định thứ tự theo thời điểm tạo. Giá trị thiếu và null nằm cuối. Khi bằng nhau, dùng `id` để phân thứ tự. Gửi lại `nextCursor` làm `cursor` với cùng chủ sở hữu, bộ lọc, thứ tự và phiên bản lược đồ. Con trỏ dạng opaque và được ký. Đổi chủ sở hữu, bộ lọc, kiểu sắp xếp hoặc phiên bản lược đồ sẽ trả `400 invalid_cursor`. Thứ tự hệ thống và thứ tự theo trường dữ liệu tên `created_at` có liên kết riêng, dù cả hai đều hiển thị `created_at`.

`GET /v2/data/{collection}/aggregate?count` đếm các bản ghi khớp mà bên gọi được phép đọc. Lặp `groupBy` để nhóm theo tối đa hai trường đã lập chỉ mục hoặc theo ngày UTC như `day(createdOn)`. Nhóm theo ngày cần trường kiểu ngày hoặc ngày giờ. Chọn `sum=field` hoặc `avg=field` cho một trường số đã lập chỉ mục. Phép tổng hợp số bỏ qua giá trị thiếu và null, và trả `null` nếu tập giá trị số rỗng. `count` toàn bộ và theo nhóm vẫn đếm mọi hàng khớp có thể đọc. Không dùng được trường bị che.
Cả tuyến danh sách và tổng hợp đều nhận `createdFrom` (bao gồm cận) và `createdTo` (không bao gồm cận) trên `created_at` hệ thống. Các cận chấp nhận độ lệch múi giờ và tối đa ba chữ số phần lẻ. Core chuẩn hóa các cận sang UTC. `source` trong kết quả tổng hợp xác định chủ sở hữu đã phân giải, bộ sưu tập, phép đo, trường, bộ lọc, nhóm và cận UTC để lặp lại truy vấn với quyền hiện hành.
Khóa nhóm bị thiếu có giá trị `null`. Truy vấn sẽ trả hơn 1.000 nhóm nhận `400 invalid_query`. Mỗi truy vấn đọc hàng khớp từ một ảnh chụp nhất quán. Core giữ nguyên lược đồ và chính sách che của bộ sưu tập trong suốt yêu cầu danh sách có bộ lọc.

Người đọc quản trị có quyền cấp rõ ràng ở cấp ứng dụng có thể liệt kê hoặc tổng hợp bộ sưu tập của ứng dụng khác với `ownerAppId`. Họ không thể lọc, sắp xếp hay nhóm theo trường được lược đồ đánh dấu nhạy cảm hoặc có quy tắc che. Phạm vi mà bên gọi không được đọc trả `404 not_found`.

Ở chế độ tương thích (`STRICT_RECORD_WRITES=false`), danh sách không có `sort`, bất kỳ `where[...]` nào, `ownerAppId` hoặc cận thời điểm tạo vẫn dùng thân phản hồi và con trỏ cũ, không có trường `version`. Chế độ nghiêm ngặt và mọi danh sách có bộ lọc trả trang có phiên bản. Hãy phân trang lại từ đầu sau khi đổi chế độ.

#### Vòng đời bản ghi chỉ đọc

`POST /v2/data/{collection}/{id}:archive` đánh dấu bản ghi thuộc quyền sở hữu là chỉ đọc và cập nhật ETag. Gửi `If-Match` với ETag hiện tại. Bên gọi được ủy quyền còn cần vai trò quản lý ứng dụng. Có thể gửi `Idempotency-Key` để nhận lại biên nhận ban đầu khi thử lại. Biên nhận và các phản hồi chi tiết, danh sách về sau chứa `archivedAt`. Cập nhật, xóa, tăng giá trị, khóa và upsert trên bản ghi đã lưu trữ trả xung đột `409`. Lô chứa thao tác như vậy sẽ bị hoàn tác.

Người đọc đã được cấp quyền vẫn có quyền đọc. Phản hồi chi tiết, danh sách, bản xuất và tham chiếu tìm kiếm tạo sự kiện `audit.archived_record_read` gồm bên thực hiện, bản ghi, thời điểm và ID yêu cầu trong trường lý do kiểm toán. Sự kiện không lưu dữ liệu bản ghi hoặc từ khóa tìm kiếm. Số liệu tổng hợp tiếp tục tính các bản ghi đã lưu trữ trong phạm vi đọc hiện có của bên gọi.

### Lưu trữ bản ghi

`GET /v2/data:export` truyền một ảnh chụp nhất quán của các bản ghi thuộc ứng dụng gọi dưới dạng NDJSON UTF-8 theo thứ tự `(collection, id)`, gồm ID bản ghi, bộ sưu tập và dữ liệu. Định dạng này không chứa định nghĩa bộ sưu tập, phiên bản sửa đổi, chia sẻ, dữ liệu nhị phân của file hay hàng kiểm toán. Hãy đăng ký lược đồ trước khi nhập dữ liệu cần xác thực. Core đọc trang đầu trước khi gửi `200`, giới hạn số byte của ảnh chụp và số ảnh chụp đồng thời, rồi xóa ảnh chụp khi truyền xong, truyền thất bại hoặc client ngắt kết nối.

`POST /v2/data:import` nhận định dạng NDJSON đó, giữ nguyên ID bản ghi, bắt đầu phiên bản mới ở 1 và kiểm tra lược đồ, tính duy nhất và hạn mức trong một giao dịch. Thân yêu cầu là bắt buộc. API từ chối dòng trống, BOM và dòng có nhiều hơn một đối tượng. Chỉ cần một dòng thất bại thì toàn bộ lượt tải lên bị hoàn tác. Lỗi lược đồ và định dạng dòng trả số dòng đầu vào đếm từ 1 trong `issues[].line`. ID bản ghi đã tồn tại gây xung đột. Dữ liệu bản ghi tối đa 64 KiB theo JSON UTF-8 rút gọn. Số bản ghi mỗi bộ sưu tập và số byte file mỗi ứng dụng chịu hạn mức đã cấu hình.

#### Chia sẻ quyền đọc cho nhóm ứng dụng

`POST /v2/resource-shares` nhận `granteeAppGroup` để chia sẻ quyền đọc một bản ghi danh mục, hoặc `granteeAppId` để chia sẻ đích danh một bản ghi hoặc đối tượng cho ứng dụng. Chia sẻ cho nhóm áp dụng cho một bản ghi và hết hạn trong vòng 24 giờ. `expiresAt` là thời điểm UTC hợp lệ kết thúc bằng `Z`, có phần giây hoặc có đúng ba chữ số phần lẻ của giây. Khi bên nhận đọc, hệ thống kiểm tra tư cách thành viên nhóm và hạn chia sẻ. Xóa tư cách thành viên, thu hồi chia sẻ, hết hạn hoặc đình chỉ ứng dụng sẽ chặn các lượt đọc tiếp theo. Dùng `DELETE /v2/resource-shares/{shareId}` để thu hồi một trong hai loại chia sẻ. Dùng lại `Idempotency-Key` với thân yêu cầu khác trả `422 idempotency_key_reused` kèm `requestId`. Chia sẻ không cấp quyền ghi hoặc quyền cấp tiếp.

Khi liệt kê bộ sưu tập của ứng dụng khác, đặt `ownerAppId` để chỉ xem bản ghi được chia sẻ rõ ràng với bên gọi, kể cả chia sẻ còn hiệu lực cho nhóm ứng dụng mà bên gọi hiện là thành viên.

## Đối tượng phi cấu trúc

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v1/objects` | POST | Tải lên với UUID được sinh. Trả `201 {id,size}` |
| `/v1/objects/{uuid}` | PUT | Tải lên hoặc thay thế với UUID do bên gọi chọn. Trả `201` khi tạo hoặc `200` khi thay thế |
| `/v1/objects/{uuid}` | GET, DELETE | Đọc hoặc xóa đối tượng của tenant. ID không truy cập được hoặc không tồn tại trả `404` |
| `/v2/objects` | POST, GET | Tải lên dạng multipart hoặc octet-stream với `recordRef` thuộc quyền sở hữu và `tags`. Liệt kê siêu dữ liệu được phép xem |
| `/v2/objects/{uuid}` | PUT, GET, DELETE | Thay thế và hợp nhất siêu dữ liệu, tải xuống hoặc xóa bằng cách đánh dấu đã xóa |

Tải lên cần quyền ghi và file có kích thước 1 byte–5 MiB. `Idempotency-Key` dạng UUID vẫn là tùy chọn để tương thích ngược. Lượt tải lên không có khóa không ghi biên nhận, nên khi thử lại sẽ công bố phiên bản mới. Yêu cầu có khóa trả lại kết quả đã ghi nhận đầu tiên trong 24 giờ. V2 nhận `multipart/form-data` (đúng một phần `file`, có thể kèm các phần JSON `recordRef` và `tags`) hoặc `application/octet-stream`. Khi thay thế, phần siêu dữ liệu vắng mặt giữ nguyên giá trị trước đó. Giá trị `null`/`[]` được gửi rõ ràng sẽ xóa siêu dữ liệu tương ứng. Giá trị băm idempotency bao gồm byte của file và thông tin có mặt của siêu dữ liệu. Nếu một phần thay đổi với cùng khóa, API trả `422 idempotency_key_reused` và không phát lại.
`recordRef` phải trỏ đến bản ghi còn tồn tại do bên gọi sở hữu. Liên kết lưu định danh của lần tạo bản ghi đó. Xóa hoặc tạo lại bản ghi làm liên kết mất hiệu lực và file vẫn tồn tại. Liên kết không cấp quyền đọc. API từ chối tham số truy vấn, đường dẫn không hợp lệ và kiểu nội dung tải lên không được hỗ trợ. API xử lý byte nguyên trạng. Tên file gốc và cách hiển thị theo MIME không phải đầu vào API. Tải xuống dùng octet-stream, chế độ đính kèm, `nosniff` và `no-store`.
V2 xác định quyền sở hữu phía máy chủ. Chỉ chủ sở hữu được ghi. Chủ sở hữu và bên có chia sẻ quyền đọc đích danh được phép liệt kê (dùng chung `recordRef[collection]` và `recordRef[id]`, dùng `tag` hoặc dùng cả hai cách lọc. Kết quả sắp theo ID đối tượng và con trỏ gắn với bên gọi). Hạn mức từng ứng dụng tính số byte của các phiên bản đang công bố dưới khóa riêng của ứng dụng. Vượt hạn mức trả `429 quota_exceeded` kèm `quota.resource: appFileBytes`, `limit` và `used`. Thay thế tính phần chênh lệch và xóa giải phóng dung lượng tương ứng.
Tác vụ đối soát nội bộ đo các phiên bản chưa được tính hạn mức dựa trên byte hiện có tại Filer. Nếu còn phiên bản chưa đo, lượt tải lên trả `503 quota_unmeasured` và danh sách bỏ qua phiên bản đó. Phiên bản bị mất dữ liệu byte vẫn không được tính. Mỗi lượt tải lên ghi nhận phiên bản dự kiến trước khi Filer lưu byte. Tác vụ đối soát chỉ xóa phiên bản tạm sau khi xác nhận cơ sở dữ liệu không còn tham chiếu. Vì vậy, việc mất phản hồi xác nhận giao dịch không làm mất dữ liệu đã công bố. Xem phân quyền tài nguyên trong [SECURITY.md](SECURITY.md).

Cả hai phiên bản đều cách ly file tải lên, quét byte bằng ClamAV và chỉ công bố nếu kết quả sạch. Khi phát hiện mã độc, API trả `422 malware_detected`. Lỗi truyền tải, giao thức hoặc hết thời gian chờ trình quét trả `503`. Hệ thống cố gắng dọn vùng cách ly trong phạm vi có thể.
Xem hướng dẫn vận hành trình quét và quản lý thông tin bí mật trong [OPERATIONS.md](OPERATIONS.md).
Dữ liệu master, volume và filer của SeaweedFS cùng siêu dữ liệu filer LevelDB được lưu bền vững trong volume có tên. Core tạo đường dẫn riêng từ tenant đã xác minh, UUID hợp lệ và chủ sở hữu, phiên bản v2. Bên gọi không thể cung cấp đường dẫn lưu trữ hoặc endpoint.
Chỉ Core kết nối tới SeaweedFS trong mạng đối tượng riêng. Cổng filer và quản trị không được công bố.
Dùng UUID cố định và nội dung byte giống hệt để có thể thử lại PUT. POST tạo ID mới và không được tự động thử lại. Hãy xác minh kết quả chưa rõ trước khi thử lại. Không có lượt gọi upstream nào được thử lại mà bỏ qua bước kiểm tra. Dữ liệu được lưu bền vững cục bộ trên một nút.

## Bộ máy quy trình

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v1/workflows/definitions` | GET | Tối đa 100 định nghĩa mới nhất của tenant, kèm ID, khóa, phiên bản và tên. |
| `/v1/workflows/definitions` | POST | Công bố một định nghĩa BPMN nghiệp vụ với `{"xml": definition}` và `Idempotency-Key` dạng UUID. Chỉ quản trị viên trực tiếp của tenant đã xác minh mới được công bố. Yêu cầu vai trò `console-admin` đã xác minh của client `junctura-console`, có thêm `core-writer` và không có bên thực hiện được ủy quyền. Người có quyền ghi ứng dụng thông thường, backend đã ghi danh và phiên Console không có quyền quản trị nhận `403 operator_required`. Lượt gọi với định danh ứng dụng được ủy quyền nhận `403 delegation_not_allowed`. Token thiếu `core-writer` nhận `403 write_forbidden`. Tenant lấy từ định danh đã xác minh và không thể do yêu cầu cung cấp. Chính sách an toàn BPMN của môi trường sản xuất áp dụng trước mọi yêu cầu tới bộ máy, gồm yêu cầu `flowable:candidateGroups` trên từng tác vụ người dùng và quy định dành riêng ID tiến trình `junctura_*`. Khi thử lại, dùng cùng UUID với XML giống hệt từng byte. Lần thử lại giống hệt trả `200` cùng khóa và phiên bản đã triển khai, kể cả khi mất phản hồi từ bộ máy (sau khi đối soát với sổ theo dõi tenant và tài nguyên đã triển khai trong bộ máy). Cùng UUID với nội dung khác trả `409 idempotency_conflict` và không được thử lại với khóa đó. `409 deployment_pending_reconciliation` nghĩa là yêu cầu khác đã giữ khóa. Hãy thử lại cùng UUID sau khi đối soát. Chỉ lần công bố chưa từng được ghi nhận mới được thử lại với UUID mới. Các lần công bố độc lập luôn dùng UUID mới riêng. Công bố cùng ID tiến trình với nội dung thay đổi và khóa mới sẽ triển khai phiên bản mới. |
| `/v1/workflows/executions` | POST | Khởi chạy theo `definitionId` chính xác, tùy chọn `input`, `unit`, `taskUnits`, `dueAt` và `taskDueAt`. Cần `Idempotency-Key` dạng UUID. Token người dùng ứng dụng được ủy quyền chỉ dùng đường dẫn ủy quyền cần bật nêu bên dưới và không thể khởi chạy checkpoint kỹ thuật. |
| `/v1/workflows/executions:aggregate` | GET | Đếm trong phạm vi bên tham gia hoặc quản trị, nhóm theo một hoặc nhiều trường `status`, `definitionKey`, `senderUnit`, `receiverUnit` và `startDay`. Có bộ lọc `from`/`to`/`status`/`definitionKey`. Trả `{rows,total,source,generatedAt}`. |
| `/v1/workflows/executions/{executionId}` | GET | `{id,definitionId,status,input,dueAt}`. Trạng thái là `running`, `completed` hoặc `cancelled`. Nếu kho lưu thời hạn không khả dụng, `dueAt` là null. Đọc được ủy quyền còn cần thông tin tham gia lượt thực thi đã lưu. |
| `/v1/workflows/tasks` | GET | `{items,nextCursor}` cho các tác vụ đang chờ trong nhóm ứng viên của bên gọi. |
| `/v1/workflows/tasks/{taskId}/claim` | POST | `{ttlSeconds}` là tùy chọn. Trả `{taskId,claimedBy,claimedUntil}`. |
| `/v1/workflows/tasks/{taskId}/release` | POST | Trả `204` khi bỏ nhận tác vụ của bên gọi hoặc khi không còn ai nhận tác vụ. |
| `/v1/workflows/executions/{executionId}/complete` | POST | Hoàn thành tác vụ nghiệp vụ bằng `{taskId,variables?,output?,records?}` với `Idempotency-Key` dạng UUID. Trả `202` và `{taskId,completionStatus:"pending",execution}`. |
| `/v1/workflows/executions/{executionId}/history` | GET | `{items,nextCursor}` cho các lần hoàn thành tác vụ đã xác nhận, mới nhất trước. Đọc được ủy quyền còn cần thông tin tham gia lượt thực thi đã lưu. |
| `/v1/workflows/executions/{executionId}` | DELETE | Hủy lượt thực thi đang chạy. Trả `204` khi hủy và khi lặp lại. Lần hoàn thành đang chờ xác nhận hoặc lượt thực thi đã hoàn thành gây xung đột `409`. |

Đọc cần `core-reader`. Ghi cần thêm `core-writer`. Định nghĩa, lượt thực thi và tác vụ của tenant khác trả `404`. Định nghĩa C4A nội bộ bị loại khỏi phạm vi. Không đưa dữ liệu riêng vào biến quy trình vì các biến này được hiển thị trong tenant. JSON khởi chạy tối đa 64 KiB và độ sâu lồng của đầu vào tối đa 32.

### Quy trình do người dùng ứng dụng thực hiện qua ủy quyền

Ứng dụng có thể dùng token người dùng được ủy quyền cho đúng năm thao tác sau.
`POST /v1/workflows/executions`, `GET /v1/workflows/executions`, `GET /v1/workflows/executions:aggregate`, `GET /v1/workflows/executions/{executionId}` và `GET /v1/workflows/executions/{executionId}/history`.
Các tuyến đó vẫn giữ quy tắc phân quyền hiện hành cho bên gọi trực tiếp. Các thao tác liệt kê và công bố định nghĩa, liệt kê lượt thực thi toàn tenant cho quản trị, tổng hợp, xem tác vụ, nhận, hoàn thành và hủy cũng giữ quy tắc hiện hành. Ngoại lệ ủy quyền chỉ áp dụng cho năm thao tác đã nêu. Công bố định nghĩa vẫn đi theo đường dẫn dành cho quản trị viên Console gọi trực tiếp như mô tả ở trên.

Chỉ cho phép khởi chạy qua ủy quyền khi đáp ứng đủ các điều kiện sau.

- Qua trao đổi token đã xác minh, Core xác định một ứng dụng đang hoạt động và đã ghi danh, cùng phân công hiện hành của người dùng tại đơn vị gửi đã xác minh. Cả hai bên đều có vai trò ghi.
- Có hàng do bên vận hành tạo trong `app_private.workflow_delegated_policies` khớp chính xác `(tenant_id, app_id, oauth_client_id, definition_id, sender_unit)`.
- Bên gọi hiện là thành viên của `sender_group` tại đơn vị gửi. Nhóm, đơn vị gửi, đơn vị mặc định và mọi đơn vị được định tuyến tác vụ đều có hàng đã xác nhận và chưa bị xóa trong danh bạ.
- Đơn vị mặc định và mọi đích `taskUnits` đều nằm trong `allowed_units` và trong danh sách đơn vị triển khai ứng dụng đã được bên vận hành phê duyệt.
- Mọi nhóm ứng viên của tác vụ BPMN được định tuyến tới các đơn vị đó đều là nhóm đã xác nhận và chưa bị xóa trong danh bạ.

Yêu cầu không cung cấp ứng dụng, tenant, đơn vị gửi, nhóm gửi hoặc đơn vị đã chọn dùng để xác định quyền. `unit` chỉ có thể ghi đè đơn vị tác vụ mặc định và vẫn phải nằm trong `allowed_units`. Chính sách của bên vận hành là căn cứ duy nhất để cấp quyền định tuyến liên đơn vị. Vai trò realm `workflow-router` và các chuỗi trong yêu cầu không cấp quyền này. Khởi chạy qua ủy quyền từ chối `junctura_checkpoint`.

Sau khi triển khai, bên vận hành tạo một hàng cho mỗi đơn vị gửi được phép. Client đã ghi danh xác định ứng dụng. Ví dụ dưới đây tạo một hàng chính sách.

```sql
INSERT INTO app_private.workflow_delegated_policies
  (tenant_id, app_id, oauth_client_id, definition_id, sender_unit,
   sender_group, default_unit, allowed_units)
SELECT a.tenant_id, a.app_id, a.oauth_client_id, 'process_a:1:42',
       'unit-a', 'reviewers', 'unit-a', ARRAY['unit-a', 'unit-b']
FROM app_private.applications a
WHERE a.tenant_id = 'tenant-a' AND a.oauth_client_id = 'workspace-app';
```

Thay đổi hoặc thu hồi chính sách, thay đổi phiên bản triển khai, phân công ứng dụng hoặc tư cách thành viên danh bạ có hiệu lực từ yêu cầu tiếp theo. Xóa đúng hàng để bỏ quyền khởi chạy qua ủy quyền. Không có tuyến công khai để sửa chính sách. Việc phát lại cũng yêu cầu đúng hàng chính sách, phân công hiện hành của bên gửi và tư cách thành viên hiện tại đối với cả nhóm gửi trong chính sách hiện hành và nhóm gửi/chủ thể gốc đã lưu. Bỏ chính sách, sửa nhóm gửi trong chính sách hoặc mất tư cách thành viên nhóm gửi gốc đều khiến lần khởi chạy trước đó không thể phát lại.

Core dùng chính xác ID ứng dụng và đơn vị đã chọn theo quyền đã xác minh cho từng yêu cầu. Trước khi lưu bền vững thông tin giữ chỗ, Core xác minh lại trạng thái ghi danh và ứng dụng, chủ thể gửi, nhóm gửi, cùng các đơn vị và nhóm nhận từng bước được định tuyến. Khóa yêu cầu ủy quyền có phạm vi theo ứng dụng/client, bên thực hiện, chủ thể gửi và đơn vị đã chọn, nên không trùng với khóa của bên gọi trực tiếp. Cùng khóa và payload đã chuẩn hóa trả `201` cùng ID thực thi ban đầu khi chính sách và điều kiện của bên gửi vẫn còn hiệu lực, kể cả khi mất phản hồi hoặc dùng bản sao Core khác. Việc tạo và xác nhận được xử lý tuần tự theo khóa. Chỉ yêu cầu giữ chỗ được khởi chạy bộ máy. Yêu cầu cạnh tranh nhận khóa nghiệp vụ đã giữ chỗ hoặc `409 execution_pending_reconciliation`.
Payload khác với cùng khóa trả `422 idempotency_key_reused`. Cùng khóa từ ứng dụng hoặc đơn vị gửi khác không phát lại kết quả.

Trước khi trả chi tiết hoặc lịch sử lượt thực thi được ủy quyền, Core đối chiếu lượt thực thi với thông tin sở hữu đã lưu, phân công ứng dụng hiện hành và tư cách thành viên nhóm trong danh bạ của bên gọi. Bên gửi khởi tạo tham gia qua chủ thể gửi đã lưu trong nhóm gửi đã cấu hình. Nhóm này có thể độc lập với mọi nhóm ứng viên tác vụ. Bên nhận tham gia qua nhóm ứng viên được định tuyến trong đơn vị đang chọn. Đơn vị ngang cấp, ứng dụng khác cùng tenant, nhóm khác không tham gia, tư cách thành viên danh bạ đã lỗi thời, tenant khác và hàng cũ không có thông tin sở hữu ủy quyền đều trả `404` trước khi lộ dữ liệu từ bộ máy thực thi. Hệ thống từ chối đọc qua ủy quyền khi kho lưu quyền sở hữu hoặc chính sách không khả dụng. Không có cơ chế dự phòng chỉ kiểm tra tenant. Lịch sử qua ủy quyền dùng RPC riêng có kiểm tra bên tham gia. RPC lịch sử tác vụ cũ và bên gọi trực tiếp, kể cả bên vận hành có `audit.read`, vẫn hoạt động trong phạm vi tenant như trước.

Khi dùng token ủy quyền với `GET /v1/workflows/executions`, bên gọi không nhận kết quả quét toàn tenant từ bộ máy thực thi. Core chọn trong PostgreSQL một trang có giới hạn, phân trang theo khóa, từ các mục giữ chỗ khởi chạy đã lưu bền vững. Core áp dụng cùng các bước kiểm tra trực tiếp như khi đọc chi tiết qua ủy quyền. Các bước này kiểm tra chính xác ứng dụng và client từ lần trao đổi đã xác minh, phân công ứng dụng hiện hành trong đơn vị đã chọn và tư cách tham gia trong danh bạ (chủ thể gửi đã lưu trong nhóm gửi hoặc nhóm ứng viên được định tuyến trong đơn vị bên gọi đã chọn). Các hàng sắp theo thời điểm tạo mục giữ chỗ, mới nhất trước. Nếu trùng thời điểm, sắp theo ID hồ sơ giảm dần. Các mục giữ chỗ có trước migration 077 dùng chung mốc epoch. Core đọc tối đa `limit` ứng viên từ Flowable và dùng thêm một hàng trong sổ theo dõi để xác định còn mục hay không.
Con trỏ dạng opaque gắn với định danh đã xác minh của bên gọi, điều kiện tra cứu chính xác và bộ lọc trạng thái. Con trỏ tiến qua cả hồ sơ bị loại, vì vậy trang rỗng vẫn có thể chứa `nextCursor`.
Mỗi hồ sơ trả `caseId` (khóa nghiệp vụ trong sổ theo dõi, giống nhau với bên gửi và bên nhận, giữ nguyên khi phát lại), ID thực thi trong bộ máy, ID, khóa, tên và phiên bản định nghĩa, trạng thái có thẩm quyền lấy từ bộ máy quy trình chỉ cho ứng viên của trang đã chọn, `dueAt` đã lưu, `startedAt` và `updatedAt` từ bộ máy, `senderUnit` và `receiverUnit`. Bên nhận là đơn vị bên ngoài duy nhất trong các tuyến tác vụ đã lưu, hoặc là đơn vị gửi nếu tất cả tác vụ được định tuyến nội bộ. Hồ sơ không có tác vụ được định tuyến hoặc có nhiều đơn vị bên ngoài trả `receiverUnit` là null. Danh sách bỏ qua đầu vào thô của quy trình.
Truy vấn theo `caseId` chính xác tra cứu một hồ sơ trong phạm vi được phép trên cùng tuyến và trả rỗng nếu bên gọi không tham gia. Danh sách quản trị gọi trực tiếp vẫn chỉ nhận `limit`/`status` và yêu cầu quyền `audit.read`. Biên nhận khởi chạy qua ủy quyền đã xác nhận và khi phát lại đều có cùng `caseId`. Chi tiết lượt thực thi qua ủy quyền trả trường này cùng `dueAt`.

`GET /v1/workflows/executions:aggregate` là tuyến tương ứng có hậu tố thao tác của danh sách hồ sơ qua ủy quyền. Có thể lặp `groupBy` cho các trường `status`, `definitionKey`, `senderUnit`, `receiverUnit` và `startDay`. Tuyến nhận `from` (bao gồm cận), `to` (không bao gồm cận), `status` và `definitionKey`. Trước khi đọc bộ máy hoặc đếm, PostgreSQL kiểm tra ứng dụng, đơn vị đã chọn và tư cách tham gia trong danh bạ như tuyến danh sách. Bên gọi qua ủy quyền không thuộc nhóm tham gia nào nhận kết quả rỗng. Ứng dụng hoặc tenant khác không đóng góp vào kết quả. Định danh quản trị gọi trực tiếp có `audit.read` nhận phạm vi toàn tenant. Mỗi hàng có các trường nhóm được yêu cầu và `count`. `total` là số lượt thực thi khớp. Lịch sử bộ máy vẫn là nguồn có thẩm quyền cho `status` và `startDay` (ngày UTC của `startedAt`). Các lượt thực thi không đọc được lịch sử bị bỏ qua, nên tổng số khớp với danh sách hồ sơ tương ứng nếu quyền truy cập không đổi. API trả tối đa 1.000 nhóm và 10.000 hàng qua ủy quyền. Nếu vượt giới hạn, cần thu hẹp bộ lọc. `source` ghi phạm vi đã xác định, tenant, ứng dụng, cách nhóm, các cận UTC đã chuẩn hóa, bộ lọc trạng thái và định nghĩa để truy vấn lại. `generatedAt` là thời điểm phản hồi. API chỉ nhận bộ tham số truy vấn đã nêu và trả phản hồi `no-store`.

### Thời hạn, định tuyến và nhận tác vụ

Bên vận hành liên kết mỗi phiên bản định nghĩa nghiệp vụ với một đơn vị mặc định và danh sách đơn vị được phép. Bên gọi cần tư cách thành viên đã xác minh của đơn vị mặc định được xác định. Ghi đè theo từng bước còn yêu cầu là thành viên đơn vị đích hoặc có vai trò realm `workflow-router` trong Keycloak. Vai trò này không cho định tuyến ra ngoài danh sách đơn vị được phép của định nghĩa và không cấp quyền nhận hay hoàn thành tác vụ.
Với realm hiện có, có thể thêm vai trò trong Keycloak và gán cho các bên gọi được chỉ định.
`taskUnits` và `taskDueAt` dùng ID phần tử tác vụ người dùng trong BPMN. ID không xác định là không hợp lệ. Mỗi bước dùng thời hạn của lượt thực thi nếu không có giá trị ghi đè, kể cả khi quay lại bước đó. Thời hạn dùng mốc thời gian tuyệt đối để đánh dấu công việc quá hạn.
Bên gọi qua ủy quyền có thể cung cấp `dueInDays` (số nguyên từ 1–90) để áp dụng SLA của gói ứng dụng. Bên gọi trực tiếp nhận `400`. PostgreSQL tính thời hạn tuyệt đối khi chèn mục giữ chỗ bền vững đầu tiên. Khi thử lại hoặc phát lại, hệ thống băm thời lượng đã cung cấp và trả thời hạn đã lưu. Chỉ dùng một trong hai trường `dueAt` và `dueInDays`.

Hộp việc hỗ trợ `definitionKey`, `unit`, `candidateGroup` và `overdue=true|false`. Để đủ điều kiện, cần đường dẫn đã xác minh của đơn vị phụ trách tác vụ và thuộc một trong các nhóm ứng viên của định nghĩa. Bộ lọc thu hẹp tập kết quả đó. Tác vụ sắp theo thời hạn tăng dần rồi theo ID, với tác vụ không có thời hạn ở cuối. Mỗi bước chạy song song có ID tác vụ riêng. Hộp việc và lịch sử đều nhận `limit` từ 1 đến 100, mặc định 20, cùng `cursor` dạng opaque từ trang trước với cùng bộ lọc.
Mỗi yêu cầu hộp việc quét tối đa 20 trang Flowable, mỗi trang gồm 100 tác vụ đang hoạt động theo thứ tự ID, rồi mới lọc theo đơn vị, nhóm ứng viên và thời hạn. Truyền `definitionKey` để giới hạn lượt quét theo khóa định nghĩa đó. Con trỏ của hộp việc phân trang trên tập đã quét.

Người có quyền ghi và đủ điều kiện có thể nhận tác vụ đang chờ trong 1800 giây theo mặc định, tối đa 28800 giây. Khi người đang giữ tác vụ nhận lại, API trả thời điểm hết hạn hiện có. Tác vụ có thể được nhận lại sau khi lượt nhận hết hạn. Nếu một người có quyền ghi khác đang giữ tác vụ, API trả `409 task_claimed` cùng tên hiển thị và thời điểm hết hạn của lượt nhận. Để hoàn thành, bên gọi phải thuộc nhóm phù hợp (`403 task_group_required` nếu không thuộc) và tác vụ phải chưa có người nhận hoặc do chính bên gọi đang giữ. Một lần thử mới để hoàn thành cùng tác vụ đã xong trả `409 task_already_completed`.

### Hoàn thành, lịch sử và thử lại

`variables` nhận chuỗi, số và giá trị boolean, tối đa 4096 byte theo JSON UTF-8 rút gọn. `input` và `__junctura_completion` là tên dành riêng. `output` nhận kết quả nghiệp vụ tùy chọn dưới dạng đối tượng JSON tối đa 65536 byte theo JSON UTF-8 rút gọn. Các khóa trở thành biến tiến trình như với `variables`. Giá trị có cấu trúc được lưu dưới dạng chuỗi JSON. Khóa trong `output` không được trùng với khóa trong `variables`. Nếu `output` không phải đối tượng JSON, API trả `400 invalid_request`. `records` có thể tạo tối đa mười bản ghi trong các bộ sưu tập thuộc ứng dụng đang hoạt động và đã ghi danh của bên gọi. Với yêu cầu có bản ghi, token còn phải mang chủ thể đã xác minh do bên vận hành liên kết. Core ghi tất cả bản ghi, mục outbox hoàn thành và biên nhận phát lại trong một giao dịch PostgreSQL. Mỗi tác vụ song song có thể được hoàn thành theo ID riêng.

Trong thời hạn biên nhận 24 giờ, cùng khóa và cùng yêu cầu về mặt logic trả lại phản hồi ban đầu, kể cả mã `202` ban đầu sau khi đã xác nhận. Hệ thống kiểm tra quyền hiện hành ở mỗi yêu cầu. Yêu cầu thay đổi về mặt logic nhưng dùng cùng khóa trả `422 idempotency_key_reused`. Worker thử lại các chuyển tiếp đang chờ trong bộ máy và kiểm tra tenant, phiên bản chạy của tiến trình, lượt thực thi, tác vụ và dấu hoàn thành cục bộ của tác vụ trong Flowable trước khi công bố lịch sử. Lịch sử hiển thị bên thực hiện, đơn vị, nhóm ứng viên khớp đầu tiên theo thứ tự BPMN, quyết định và lý do nếu có, cùng thời điểm hoàn thành từ bộ máy. Các thành viên đủ điều kiện của lượt thực thi và định danh có `audit.read` đã ghi danh có thể xem lịch sử. Checkpoint và lượt thực thi không có chính sách tác vụ hoặc không có tác vụ người dùng trả trang rỗng sau khi xác minh lượt thực thi thuộc tenant.

Khi đang hủy, một yêu cầu hủy cạnh tranh nhận `409 task_conflict`. Nếu hủy thất bại và Flowable vẫn báo lượt thực thi đang chạy, Core giải phóng khóa thuê hủy để tác vụ tiếp tục. Nếu chưa thể xác nhận, yêu cầu hủy mới có thể tiếp quản sau 60 giây.

Lượt khởi chạy nghiệp vụ phát lại mã `201` ban đầu. Mục giữ chỗ khởi chạy vĩnh viễn ngăn tạo trùng phiên bản chạy trong bộ máy kể cả sau khi biên nhận hết hạn. Nếu kết quả khởi chạy chưa rõ, hãy thử lại với cùng khóa. Core tra cứu chính xác tenant, định nghĩa và khóa nghiệp vụ trong lịch sử Flowable. API trả `409 execution_pending_reconciliation` cho đến khi tìm được kết quả duy nhất. Bên vận hành xử lý các mục giữ chỗ bị kẹt sau khi kiểm tra lịch sử bộ máy.

Checkpoint kỹ thuật `junctura_checkpoint` vẫn hỗ trợ hoàn thành bằng đối tượng rỗng với mã `200`, kể cả khi lặp lại sau lúc hoàn thành. Các lượt thực thi trước đây không có chính sách tác vụ có thể chạy nốt qua cùng đường dẫn một tác vụ. Checkpoint khởi chạy chỉ với định nghĩa và đầu vào vẫn phát lại mã `200` ban đầu. Đổi đầu vào hoặc tùy chọn và dùng lại cùng khóa khởi chạy checkpoint sẽ trả `409 idempotency_conflict`, kể cả khi dùng hai đường dẫn khởi chạy khác nhau.

## Định nghĩa quy trình nghiệp vụ

Ứng dụng quản lý BPMN nghiệp vụ bên ngoài image Core. Bên vận hành đặt `WORKFLOW_DEFINITIONS_DIR` trỏ đến thư mục của mình. Nếu biến chưa đặt hoặc rỗng, hệ thống dùng [infra/workflows](../infra/workflows/README.md), thư mục không chứa BPMN nghiệp vụ.
[Các quy trình ví dụ](../examples/workflows/README.md) mặc định không được triển khai. `workflow-init` gắn thư mục ở chế độ chỉ đọc tại `/definitions/business` và thu thập đệ quy các file `*.bpmn20.xml`. Checkpoint kỹ thuật dùng điểm gắn riêng. `WORKFLOW_TENANTS` mặc định là `demo,production,tenant-a,tenant-b`. Hệ thống tách các mục theo dấu phẩy, bỏ khoảng trắng ở hai đầu rồi kiểm tra từng mục theo `^[a-z0-9][a-z0-9-]{0,62}$`. Mục rỗng hoặc không hợp lệ làm quá trình khởi tạo dừng lại.

Mọi file nghiệp vụ phải qua [definition-policy.mjs](../src/modules/workflow/definition-policy.mjs) trước khi triển khai bất kỳ định nghĩa nghiệp vụ hoặc kỹ thuật nào.

- XML phải là chuỗi tối đa **262144 byte UTF-8**. Cấm khai báo `DOCTYPE` và `ENTITY` ở mọi vị trí.
- Chỉ cho phép đúng một tiến trình có `isExecutable="true"`, ID khớp `^[a-z][a-z0-9_]{2,63}$` và tên dài 1–120 ký tự, không chứa ký tự điều khiển C0/C1. `junctura_c4a_single` và `junctura_checkpoint` là ID dành riêng.
- Các tên cục bộ của phần tử được phép gồm `definitions`, `process`, `documentation`, `extensionElements`, `startEvent`, `endEvent`, `userTask`, `sequenceFlow`, `exclusiveGateway`, `parallelGateway`, `conditionExpression`, `laneSet`, `lane`, `flowNodeRef`.
  Cho phép các tiền tố sơ đồ `bpmndi:`, `omgdc:`, `omgdi:`, `dc:`, `di:`. `junctura:` chỉ cho phép `owner` và `group`. Danh sách này loại bỏ tác vụ dịch vụ, tác vụ script, tiến trình con, thao tác gọi và trình lắng nghe lượt thực thi hoặc tác vụ.
- Mỗi khai báo không gian tên phải dùng tiền tố đã biết và URI chuẩn. Dùng bí danh hoặc liên kết lại trả `namespace_forbidden`. Các ánh xạ được phép gồm
  mặc định/`bpmn` → `http://www.omg.org/spec/BPMN/20100524/MODEL`,
  `bpmndi` → `http://www.omg.org/spec/BPMN/20100524/DI`,
  `omgdc`/`dc` → `http://www.omg.org/spec/DD/20100524/DC`, `omgdi`/`di` → `http://www.omg.org/spec/DD/20100524/DI`,
  `flowable` → `http://flowable.org/bpmn`, `xsi` → `http://www.w3.org/2001/XMLSchema-instance`,
  `junctura` → `https://junctura.studio/schema/bpmn/1`.
- Tiền tố thuộc tính chỉ được là `flowable:` và `xsi:`, trừ khai báo không gian tên.
  Cấm `expressionLanguage`, `typeLanguage`, `language`, `flowable:class`, `flowable:expression`, `flowable:delegateExpression`, `flowable:resultVariable`, `flowable:async`, `flowable:formKey` và `flowable:skipExpression`.
  Cấm giá trị thuộc tính chứa `${` hoặc `#{`, kể cả biểu thức chỉ định người phụ trách hoặc người dùng ứng viên.
  Tham chiếu ký tự XML được giải mã trước khi kiểm tra giá trị. Điều kiện chỉ chấp nhận thuộc tính tùy chọn `xsi:type="tFormalExpression"`.
- Điều kiện so sánh một biến bằng `==` hoặc `!=`, ví dụ `${decision == 'approved'}`.
  Tên biến khớp biểu thức chính quy `[a-z][a-zA-Z0-9_]{0,40}`. Giá trị trực tiếp được phép gồm `true`, `false`, số có 1–9 chữ số với dấu trừ tùy chọn ở đầu, hoặc chuỗi 0–64 ký tự trong nháy đơn, không chứa dấu nháy đơn, dấu đô la, dấu gạch chéo ngược hoặc ngoặc nhọn.
  Cho phép khoảng trắng và lớp bọc CDATA. Cấm gọi phương thức, dùng điều kiện rỗng hoặc thiếu thẻ đóng.
- `flowable:candidateGroups` phân tách bằng dấu phẩy. Mỗi mục sau khi bỏ khoảng trắng hai đầu phải khớp `^[a-z][a-z0-9-]{1,63}$`.

Khi từ chối, hệ thống báo mỗi vấn đề trên một dòng, gồm tên file, quy tắc và chi tiết, không kèm nội dung XML. Mã thoát là 1 và lần chạy đó không triển khai gì. Bước này quét độ an toàn của thẻ và thuộc tính. Flowable vẫn xác thực lược đồ XML/BPMN.
Sau khi cấu hình `.env`, chạy `docker compose run --rm workflow-init`.
Với từng cặp khóa và tenant, trình khởi tạo truy vấn định nghĩa mới nhất. Khóa mới được triển khai. Khóa hiện có chỉ được bỏ qua khi XML của tài nguyên gốc khớp chính xác với file đã cung cấp. XML thay đổi tạo bản triển khai mới.
Dòng cuối báo số file nghiệp vụ, số file kỹ thuật, tenant và các bản triển khai. Khi bộ máy gặp lỗi, thông báo chung không tiết lộ cấu hình riêng.

Sau khi triển khai, bên vận hành chèn hoặc cập nhật một hàng trong `app_private.workflow_definition_policies` bằng đúng `(tenant_id, definition_id)` của phiên bản đã triển khai. Đặt `default_unit` và `allowed_units` thành các đơn vị danh bạ do bên vận hành quản lý. Khai báo ít nhất một mục `flowable:candidateGroups` cho mỗi tác vụ người dùng nghiệp vụ và đăng ký các nhóm đó ở từng đơn vị sẽ thực hiện bước tương ứng. Core ghi nhận các phân công khi khởi chạy. Tạo liên kết cho mỗi phiên bản mới triển khai trước khi cho phép khởi chạy nghiệp vụ trên phiên bản đó.

Flowable quản lý thực thi tiến trình và lưu bền vững lịch sử tác vụ. Core lưu thời hạn, lượt nhận tác vụ và outbox hoàn thành trong PostgreSQL. Khi đối soát các bản ghi được chấp nhận trước một thay đổi bên ngoài trong bộ máy, hãy kiểm tra các hàng `cancelled` hoặc `unconfirmed` trong outbox riêng.

### Siêu dữ liệu hiển thị quy trình

Ứng dụng cung cấp nhãn trong BPMN đã triển khai, không dùng bảng nghiệp vụ Core hoặc định nghĩa nghiệp vụ cục bộ để dự phòng.
Khai báo không gian tên `junctura` trên `definitions` và đặt siêu dữ liệu trực tiếp trong `extensionElements` của chính tiến trình.

```xml
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:flowable="http://flowable.org/bpmn"
             xmlns:junctura="https://junctura.studio/schema/bpmn/1"
             targetNamespace="https://example.invalid/workflows">
  <process id="process_a" name="Process A" isExecutable="true">
    <extensionElements>
      <junctura:owner id="group-a" name="Lead group" />
      <junctura:group id="group-a" name="Group A" />
      <junctura:group id="group-b" name="Group B" />
    </extensionElements>
    <startEvent id="start" />
    <sequenceFlow id="to_step" sourceRef="start" targetRef="step" />
    <userTask id="step" name="Step 1" flowable:candidateGroups="group-a,group-b" />
    <sequenceFlow id="to_end" sourceRef="step" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>
```

ID chủ sở hữu và nhóm khớp `^[a-z][a-z0-9-]{1,63}$`. Tên hiển thị dài 1–200 ký tự và không chứa ký tự điều khiển C0/DEL.
Khai báo tên cho từng nhóm ứng viên của tác vụ. Siêu dữ liệu chủ sở hữu hợp lệ cung cấp `application:{id,name}` trong phần tổng hợp. Nếu thiếu dữ liệu hợp lệ, giá trị là `null`. Tác vụ người dùng có tên trở thành các bước theo thứ tự trong tài liệu và được loại trùng theo tên. `owner` của bước là nhóm ứng viên đầu tiên có tên khai báo hợp lệ, hoặc `null` nếu không có. ID nhóm thô không được dùng làm nhãn.
Hệ thống bỏ qua phần mở rộng ở cấp tác vụ và siêu dữ liệu nằm ngoài phần mở rộng của chính tiến trình. Thứ tự thuộc tính có thể thay đổi và chấp nhận cả hai kiểu dấu nháy.

Core tải XML gốc qua `GET repository/process-definitions/{id}/resourcedata` của Flowable và lưu đệm kết quả phân tích thành công theo ID định nghĩa không đổi (200 mục, loại mục cũ nhất trước). Lỗi tải hoặc phân tích tài nguyên chỉ ảnh hưởng định nghĩa đó (`steps:[]`, `application:null`) và có thể thử lại sau. Định nghĩa chỉ còn trong lịch sử có siêu dữ liệu rỗng.
Hệ thống loại định nghĩa kỹ thuật. Lỗi danh sách định nghĩa hoặc lịch sử được trả tiếp cho bên gọi. Thay đổi nhãn cần một bản triển khai mới. Tiêu đề lượt thực thi ghép tên định nghĩa với `input.reference` hợp lệ theo `^[A-Z][A-Z0-9-]{0,31}$`, ví dụ `Process A REF-0002`.
Nếu không có tham chiếu hợp lệ, chỉ dùng tên. Nếu không có tên, dùng `null`. Các trường đầu vào khác không tham gia tạo tiêu đề.

## Số liệu lưu lượng

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v1/metrics/traffic` | GET | Theo tenant. Cần `audit.read`. `minutes` mặc định 60, trong khoảng 1–1440. Trả `{from,to,intervalSeconds,buckets:[{at,requests,errors4xx,errors5xx,avgLatencyMs,maxLatencyMs}],totals}` |
| `/v1/metrics/requests` | GET | Theo tenant. Cần `audit.read`. `limit` mặc định 20, trong khoảng 1–100. Mới nhất trước, trả `{items:[{at,method,path,status,durationMs}]}` |
| `/v1/metrics/features` | GET | Theo tenant. Cần `audit.read`. `minutes` có cùng giới hạn. Trả `{from,to,features:[{feature,requests,errors4xx,errors5xx,avgLatencyMs,maxLatencyMs,series:[{at,requests}]}]}` theo số yêu cầu giảm dần |

Bộ đếm ghi nhận phản hồi Core khi xử lý xong, theo tenant đã xác minh khi phân quyền và theo từng tiến trình. Số liệu đặt lại khi khởi động lại, không lưu bền vững hay tổng hợp theo cụm. Lượt đọc số liệu được cấp quyền cũng được tính. Bộ đếm bỏ qua yêu cầu không có tenant đã xác minh, yêu cầu bị gateway từ chối, `/health`, `/ready` và phản hồi `401`.
Cả ba tuyến đều yêu cầu ID client đã xác minh sau khi xác thực OIDC và quyền quản trị `audit.read` trong tenant và bên phát hành của bên gọi. Hệ thống kiểm tra qua `core.workflow_audit_access` bằng vai trò riêng `junctura_workflow_audit_api`. Thiếu quyền trả `403 metrics_permission_required`. Không có ID client trả `403 verified_client_required`. Thiếu cấu hình dữ liệu hoặc lỗi cơ sở dữ liệu trả `503 metrics_unavailable`.
Tham số không xác định, lặp lại, không phải số nguyên hoặc ngoài khoảng trả `400`. Phương thức khác trả `405` với `Allow: GET`. Phản hồi dùng `no-store`.
Các khoảng một phút theo thứ tự thời gian, kể cả phút không có yêu cầu. Tổng số tính trên khoảng thời gian được trả về. Nhật ký gần đây của mỗi tenant giữ 200 mục. Hệ thống giữ tối đa 256 kho tenant. Khi thêm kho mới, hệ thống bỏ kho lâu nhất chưa được ghi. Chỉ lưu đường dẫn đã chuẩn hóa, bỏ phần truy vấn, fragment, header, thân yêu cầu và claim định danh. Các đoạn giống UUID, số hoặc token được thay thế.
Các nhóm tính năng dùng tiền tố cố định khớp cả đoạn đường dẫn, gồm dữ liệu, file, quy trình, phê duyệt, chia sẻ (quan hệ tin cậy và chia sẻ), năng lực (sổ đăng ký, thực thi và tổ hợp), ứng dụng, chấp thuận và truy cập khẩn cấp, thông tin bí mật và kiểm toán.
Đường dẫn danh bạ, định danh, số liệu và đường dẫn không nhận diện được ánh xạ vào `other`. Kết quả chỉ có các tính năng đã được ghi nhận. Xem ánh xạ chính xác trong [metrics.mjs](../src/modules/metrics/metrics.mjs). Các chế độ xem này không làm thay đổi trạng thái quy trình.

## Danh bạ tenant

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v1/directory/accounts` | GET | `{items,nextCursor}` |
| `/v1/directory/principals` | GET | `{items:[{subject,issuer,managementClient,permissions,enabled,displayName,organization,jobTitle,kind}],truncated}` |
| `/v1/directory/organizations` | GET | `{root:{id,name,kind,children},relations:[{from,to,label}],truncated}` |

Danh sách tài khoản lấy từ lần đồng bộ đầy đủ gần nhất của đúng nhóm gốc tenant trong Keycloak. Danh sách gồm cả người chưa từng đăng nhập, tài khoản bị vô hiệu hóa và tài khoản dịch vụ. Mỗi mục chứa `subject`, `displayName` có thể null lấy từ hồ sơ tên OIDC, `kind`, `enabled`, `units: [{id,name,groups:[{id,name}]}]` và `management: [{clientId,enabled,permissions}]`. Trạng thái tài khoản và trạng thái đăng ký quản trị độc lập với nhau. Các loại theo thứ tự ưu tiên là `application`, `admin`, `staff`, `end-user` và `unclassified`. Phân loại người dùng cuối dựa trên trường Keycloak `junctura_account_kind=end-user` do quản trị viên quản lý.

Mỗi mục chứa `applications: Array<{ appId: string, clientId: string, name: string | null }>`.
Danh sách gồm các ứng dụng đang hoạt động trong tenant và bên phát hành của bên gọi mà tài khoản đã đăng ký. Tài khoản dịch vụ còn liệt kê ứng dụng đang hoạt động được liên kết qua đăng ký ghi danh đang bật. Mỗi ứng dụng xuất hiện một lần, sắp theo tên đăng ký (null ở cuối), rồi theo ID client OIDC. Tài khoản không có ứng dụng phù hợp trả `[]`.

Endpoint tài khoản cần bearer token trực tiếp có `core-reader`, client đã xác minh và đăng ký `audit.read` đang bật trong phạm vi tenant và bên phát hành của bên gọi. Endpoint trả `Cache-Control: no-store` và loại địa chỉ email cùng thông tin xác thực. Dùng `limit` (1–100, mặc định 50), `q` (tên tài khoản, đơn vị hoặc nhóm, không phân biệt hoa thường), `kind` và `unit` (ID đơn vị đã xác nhận). Gửi lại `nextCursor` làm `cursor` với cùng bộ lọc để lấy trang tiếp theo theo thứ tự chủ thể. Con trỏ null đánh dấu trang cuối. Bên gọi trực tiếp có `audit.read` cũng có thể liệt kê `/v1/directory/units` để lấy đơn vị dùng cho bộ lọc và `/v1/directory/unit-types` để xem danh mục loại đơn vị.

Các tuyến định danh và tổ chức cần quyền quản trị `audit.read` trong tenant và bên phát hành của bên gọi, từ chối tham số truy vấn và trả `no-store`. Vai trò riêng `junctura_directory_api` đọc các bảng cục bộ và không trả thông tin bí mật, token hoặc thân yêu cầu.
Tối đa 1000 định danh, sắp theo chủ thể, bên phát hành và client. Các trường hồ sơ có giới hạn độ dài và có thể null. Đây là siêu dữ liệu hiển thị do bên vận hành quản lý, độc lập với claim của nhà cung cấp. `kind` là `admin`, `application` hoặc `null`.
Gốc tổ chức là tenant (`platform`). Các mục con là ứng dụng đã đăng ký (`application`). Hệ thống không dùng bảng tổ chức riêng. Quan hệ chỉ gồm quyền cấp trực tiếp đang hoạt động và còn hạn. Nhãn lấy tiêu đề năng lực hoặc dùng đúng ID năng lực nếu thiếu tiêu đề.
Giới hạn là 1000 ứng dụng và 500 quan hệ. `truncated` cho biết kết quả vượt giới hạn. Tên ứng dụng lấy từ đăng ký. Các định danh khác dùng chủ thể. Bên gọi có thể lấy `preferredUsername` của chính mình từ tuyến định danh.

Định danh quản trị đã ghi danh có `directory.write` còn có thể quản lý tổ chức. Liệt kê `/v1/directory/unit-types` và `/v1/directory/units` bằng phân trang theo khóa với `limit`/`cursor`, rồi dùng PUT hoặc DELETE trên `/v1/directory/unit-types/{unitType}`, `/v1/directory/units/{unit}`, `/v1/directory/units/{unit}/groups/{group}` và `/v1/directory/units/{unit}/members/{subject}`. Thao tác thay đổi còn cần vai trò `core-writer`.
Các đơn vị không lồng nhau. Mọi loại đơn vị, đơn vị hoặc nhóm được tham chiếu phải tồn tại. Mảng `groups` của thành viên thay toàn bộ phân công nhóm trong đơn vị đó cho một chủ thể hiện có của tenant. Hệ thống lưu mỗi thay đổi dưới dạng trạng thái mong muốn với thế hệ riêng của hàng và áp dụng lên nhà cung cấp định danh qua tài khoản dịch vụ chuyên dụng. API chỉ báo thành công sau khi đọc lại từ nhà cung cấp và thấy đúng thế hệ đó. Thử lại cùng trạng thái mong muốn sẽ hội tụ về cùng kết quả. Mục đã xóa giữ dấu xóa bền vững cho tới khi được xác nhận, nên thế hệ không bị dùng lại khi xóa rồi tạo lại. Mọi lệnh được tuần tự hóa bằng khóa tư vấn PostgreSQL theo tenant, nên các bản sao chạy đồng thời không ghi đè lẫn nhau. PUT trả `201` cho hàng mới và `200` cho hàng cập nhật hoặc giữ nguyên. Lặp lại DELETE trả `204`. Xóa tài nguyên còn được tham chiếu trả `409 resource_conflict`. Token đã cấp có thể giữ claim thành viên cũ cho đến khi được làm mới. Realm của nhà cung cấp giữ nhóm tổ chức trong không gian tên riêng theo tenant. Đường dẫn nhóm đã xác minh có dạng `/{tenant}/{unit}/{group}` ở upstream và `/unit/group` trong phản hồi Core. Chỉ đường dẫn nhóm gốc chính xác `/{tenant}` chứng minh tư cách thành viên tenant.

## Triển khai và truy cập ứng dụng

`GET /v1/applications` lọc các đăng ký được phép xem theo `q` (chuỗi con của tên hiển thị, không phân biệt hoa thường), `state` và đơn vị triển khai `unit`. Tuyến sắp theo ID ứng dụng và trả `{items, nextCursor}`. Mỗi trang mặc định 50 mục, tối đa 100. Truyền `nextCursor` trả về làm `cursor` với cùng bộ lọc. Con trỏ null báo hết danh sách. Chủ sở hữu đã ghi danh xem được ứng dụng của mình. Người xem Console và người đọc quản trị xem được các đăng ký trong tenant và bên phát hành của mình.

`PATCH /v1/applications/{appId}` nhận `displayName`, `ownerUnit` và `deploymentUnits`, đồng thời kiểm tra `If-Match` hiện tại. Đơn vị triển khai và đơn vị sở hữu tham chiếu các đơn vị danh bạ đã xác nhận. Nếu có đơn vị triển khai thì bắt buộc có đơn vị sở hữu. Thu hồi các phân công của đơn vị trước khi xóa đơn vị đó khỏi ứng dụng. Mỗi thay đổi cập nhật phiên bản. Phê duyệt dành cho phiên bản trước phải được thực hiện lại. ID client OIDC và origin đã phê duyệt tuân theo đặc tả ghi danh và vòng đời.

### Sổ đăng ký tài khoản ứng dụng

Một tài khoản có thể đăng ký với nhiều ứng dụng. Sổ đăng ký ghi nhận các tài khoản dùng từng ứng dụng. Việc đăng ký không cấp quyền truy cập dữ liệu, tư cách thành viên đơn vị hoặc vai trò ứng dụng.

- `GET /v1/applications/{appId}/accounts` trả `{items: [{subject, createdAt}], nextCursor}` theo thứ tự chủ thể. Dùng `limit` (1–100, mặc định 50) và truyền `nextCursor` trả về làm `cursor`. Con trỏ null đánh dấu trang cuối.
- `PUT /v1/applications/{appId}/accounts/{subject}` trả `{subject, createdAt}` với 201 khi tạo hoặc 200 kèm mốc thời gian ban đầu khi phát lại. Trả 404 nếu chủ thể đăng nhập không có trong ảnh chụp tài khoản của tenant và bên phát hành của ứng dụng.
- `DELETE /v1/applications/{appId}/accounts/{subject}` trả 204, kể cả khi đăng ký đã không còn.

Các tuyến ghi lấy chủ thể từ đường dẫn và không yêu cầu thân yêu cầu. Chủ thể phải khớp `^[A-Za-z0-9:_-]{1,128}$`. Quyền đọc theo phạm vi hiển thị ứng dụng, kể cả với backend đã ghi danh và đang hoạt động của ứng dụng. Ghi cần backend đó, chủ sở hữu có `applications.register` hoặc quản trị có `applications.approve` trong cùng tenant và bên phát hành. Core ghi kiểm toán các thay đổi đăng ký.

### Truy cập dữ liệu ứng dụng

`POST /v1/applications/{appId}/assignments` nhận `unit`, `targetType`, `target` và `role`. Khi phân công cho đơn vị, lặp lại ID đơn vị trong `target`. Với các loại còn lại, dùng ID nhóm danh bạ hoặc chủ thể đăng nhập của thành viên. Ví dụ, App X có thể cấp `viewer` cho `reviewers` tại `unit-a`. `viewer` có thể đọc bản ghi và đối tượng, `editor` có thêm quyền ghi, còn `manager` có thêm quyền đăng ký lược đồ bản ghi.
Endpoint `GET` liệt kê phân công và trạng thái đồng bộ. `DELETE` thu hồi quyền trong Core trước khi xóa vai trò Keycloak. Thử lại cùng yêu cầu khi không thể đồng bộ. Worker Core thử lại các thay đổi vai trò đang chờ và xóa phân công có đối tượng đích đã bị xóa khỏi danh bạ.
Trong lúc chờ thu hồi (`enabled: false`, `synchronized: false`), việc gán lại cùng đơn vị, loại đối tượng đích, đối tượng đích và vai trò trả `409 resource_conflict`. Chờ phân công đang chờ biến mất khỏi `GET /v1/applications/{appId}/assignments`, rồi thử lại cùng `POST` với khoảng chờ tăng dần. Cấp lại thành công tạo ID phân công mới. Người được phân công cần token mới để dùng quyền đó.

Keycloak gắn luồng trình duyệt và các luồng cấp quyền trực tiếp đã bật với vai trò truy cập riêng của client. Truy cập trình duyệt dùng đúng URI chuyển hướng đã đăng ký với S256 PKCE. Vai trò tại nhà cung cấp và tư cách thành viên đơn vị lấy từ token đã xác minh. Core đối chiếu chúng với PostgreSQL ở mỗi yêu cầu. Nếu người dùng có phân công đủ điều kiện trong một đơn vị, hệ thống chọn đơn vị đó. Người có phân công ở nhiều đơn vị cần thuộc tính `junctura_unit` do bên vận hành đặt trong Keycloak. Tài khoản dịch vụ của ứng dụng có phân vùng dùng thuộc tính đó để chọn đơn vị khi cần thao tác trong đơn vị. Nếu thiếu thuộc tính, backend đã ghi danh chỉ dùng được phạm vi chung của ứng dụng, gồm lược đồ bộ sưu tập, chính sách che và bản ghi hoặc đối tượng có `resource_unit` là NULL. Backend này không thể đọc hoặc ghi hàng của bất kỳ đơn vị nào. Trong phạm vi chung của ứng dụng, backend của ứng dụng có phân vùng tìm năng lực đã được cấp bằng `GET /v1/capabilities`, gọi bằng `POST /v1/capability-executions` và đọc lại lượt gọi. Khi làm bên cung cấp, backend sử dụng vé tại `POST /v1/capability-authorizations/introspect`. Các thao tác này không cần thuộc tính đơn vị.
Các lượt thực thi đó dùng quyền cấp và chấp thuận của chủ thể dành cho chính ứng dụng, không dùng chấp thuận cấp cho đơn vị nhận, và được ghi nhận dưới tên tài khoản dịch vụ của ứng dụng. Khóa, trường trong thân yêu cầu và header do bên gọi cung cấp không cấp quyền đơn vị. Core giới hạn token của ứng dụng đã triển khai ở định danh, bản ghi, đối tượng và tìm kiếm. Chủ sở hữu đã ghi danh có `applications.register` còn có thể liệt kê đăng ký của mình và quản lý siêu dữ liệu, phân công và khóa OIDC của ứng dụng mình. Định danh có `applications.approve` có thể quản lý các tài nguyên đó trong cùng tenant và bên phát hành. PostgreSQL giới hạn quyền truy cập hàng theo đơn vị đã chọn. Token có phạm vi đơn vị không thấy các hàng có sẵn chưa gán đơn vị. Hãy di chuyển các hàng đó bằng ánh xạ được chủ sở hữu phê duyệt rõ ràng. Hàng có phạm vi đơn vị vẫn cách ly với các bên gọi cũ không phân vùng.

Console yêu cầu vai trò client được cấp rõ ràng là `console-admin`, `console-manager` hoặc `console-viewer`. Cấp các vai trò này trên client Console cho người được phép. Realm cục bộ mới nhập tài khoản dịch vụ và các vai trò của tài khoản. Client mặc định `junctura-app-sync` được bật khi nhập nếu bên vận hành cung cấp `APP_SYNC_CLIENT_SECRET`. Tài khoản dịch vụ dùng `APP_SYNC_CLIENT_ID` và `APP_SYNC_CLIENT_SECRET` của riêng mình. Với realm cục bộ hiện có hoặc ID client tùy chỉnh, `npm run directory:provision` cài thuộc tính đơn vị được quản lý và đồng bộ cấu hình các luồng Console. Đặt thông tin xác thực đồng bộ ứng dụng mới trong cấu hình triển khai của bên vận hành và gán rõ vai trò client Console trước khi bật các bước kiểm tra mới ở gateway. Core lưu đệm ánh xạ vai trò hiện tại của Console trong tối đa ba giây. Khi bộ đệm hết hạn, vai trò phải còn hiệu lực kể cả khi token chưa hết hạn. Client được quản lý cấp access token ngắn hạn và trình duyệt có thể khởi động luồng cấp quyền khác khi cần.

Khi phê duyệt, nếu đã cấu hình đồng bộ Keycloak và OpenBao, Core ghi gói thông tin kết nối của client bảo mật trước khi kích hoạt ứng dụng. Gói nằm ở `<mount>/data/tenants/<tenant>/connections/<appId>` trong API OpenBao KV v2. Bên vận hành cấp một AppRole có phạm vi đúng đường dẫn đó. Ứng dụng đọc gói trực tiếp bằng OpenBao.
Xem [Khởi tạo ứng dụng](GETTING_STARTED.md#khởi-tạo-ứng-dụng-phía-máy-chủ).

Xoay vòng thông tin xác thực OIDC dùng `POST /v1/applications/{appId}/oidc-keys` với `{}` và `Idempotency-Key` dạng UUID.
Core chuẩn bị một secret ngẫu nhiên tại `<mount>/data/tenants/<tenant>/oidc-clients/<appId>/<rotationId>`, áp dụng và xác minh secret đó trong Keycloak, cập nhật gói thông tin kết nối rồi xác nhận xoay vòng. HTTP trả ID và mốc thời gian xoay vòng. Sau gián đoạn, hãy thử lại với cùng khóa.
`GET` hiển thị 100 biên nhận mới nhất, kể cả lượt xoay vòng đang chờ với `appliedAt` là null.

Khi từ chối truy cập ứng dụng, hệ thống trả HTTP 403 với `{error, requestId}`. Sự kiện kiểm toán `authorization.denied` lưu mã trong `reasonCode` và ID yêu cầu trong `reason`. Keycloak ghi nhật ký lần đăng nhập bị từ chối và hiển thị lý do theo ngôn ngữ của giao diện đăng nhập.

| Mã | Điều kiện |
| --- | --- |
| `not_assigned_to_app` | Vai trò client và phân công hiện tại không cấp quyền truy cập ứng dụng. |
| `capability_not_granted` | Bên gọi thiếu vai trò cho thao tác được yêu cầu hoặc thiếu quyền gọi năng lực. |
| `consent_required` | Lượt gọi năng lực cần chấp thuận của chủ thể được nêu cho mục đích này. |
| `consent_revoked` | Chấp thuận phù hợp đã bị thu hồi. |
| `consent_expired` | Chấp thuận phù hợp đã hết hạn. |
| `unit_mismatch` | Đơn vị được chọn không hợp lệ hoặc tài nguyên được gọi trực tiếp thuộc đơn vị khác. |

Chạy `npm run test:app-access` trên hệ thống phát triển riêng biệt đã áp dụng migration và cấu hình cả hai tài khoản đồng bộ. Bộ kiểm thử tự cấp người dùng và client Keycloak, ghi danh hai ứng dụng, tạo đơn vị danh bạ, kiểm tra đăng nhập trình duyệt và cách ly đơn vị, rồi xoay vòng secret của client kiểm thử trong OpenBao.

## Thống kê ứng dụng

`GET /v1/applications/stats` cần ID client đã xác minh và quyền quản trị `audit.read` trong tenant và bên phát hành của bên gọi. Tuyến từ chối mọi chuỗi truy vấn (`400 invalid_query`) và phương thức ngoài GET (`405`), trả `Cache-Control: no-store` và báo lỗi `403 stats_permission_required` hoặc `503 application_stats_unavailable`. Kết quả chỉ bao gồm tenant và bên phát hành của bên gọi, với số lượng, mốc thời gian, tên hiển thị, trạng thái và ID.

Thân phản hồi chứa `generatedAt`, `totals` và `applications`. `totals` chứa `applications`, `activeApplications`, `activeLast24h`, `activeLast7d` và `activeConnections`. Mỗi ứng dụng chứa `id`, `name`, `state`, `registeredAt`, `lastActivityAt`, `calls.outgoing.last24h`, `calls.outgoing.last7d`, `calls.incoming.last24h`, `calls.incoming.last7d`, `capabilities.published`, `connections.given`, `connections.received`, `data.collections`, `data.records` và `files` (`count`, `bytes`, hoặc `null` nếu chưa cấu hình kho đối tượng).

`lastActivityAt` lấy mốc mới nhất trong các mốc kiểm toán của bên thực hiện hoặc mốc tạo lượt thực thi với vai trò bên sử dụng hay bên cung cấp. `activeLast24h`/`activeLast7d` đếm ứng dụng có hoạt động trong khoảng tương ứng. `calls` đếm lượt thực thi được tạo trong khoảng đó. `connections` đếm quyền cấp đang hoạt động và còn hạn. `data` đếm bản ghi thuộc quyền sở hữu và các bộ sưu tập riêng biệt. API không trả nội dung bản ghi, tên bộ sưu tập, khóa đối tượng, tên file, manifest năng lực, đề xuất cấp quyền, chủ thể hoặc lý do kiểm toán.

## Tổng quan lưu trữ và lịch sử quy trình

| Tuyến | Phương thức | Đặc tả |
| --- | --- | --- |
| `/v1/storage/summary` | GET | `{applications:[{id,name,state,collections:[{name,records,updatedAt}],files:{count,bytes,quarantined,updatedAt}}],totals:{collections,files}}` |
| `/v1/storage/files` | GET | Bắt buộc có `application`, có thể thêm `path` (mặc định là gốc). Trả `{application:{id,name},path,folders:[{name,files,bytes,updatedAt}],files:[{name,extension,bytes,status,updatedAt}],truncated}` |
| `/v1/storage/collections` | GET | Bắt buộc có `application`. Trả `{application:{id,name},collections:[{name,records,updatedAt,fields:[{name,type,fillRate}]}]}` |
| `/v1/workflows/executions` | GET | `{items:[{id,definition:{id,key,name,version},status,startedAt,updatedAt,title,currentStep}],limit}`. `limit` 1–100 (mặc định 20), tùy chọn `status=running\|completed\|cancelled` |
| `/v1/workflows/summary` | GET | `{definitions:[{key,name,application:{id,name}\|null,steps:[{name,owner}],counts:{running,completed,cancelled},updatedAt}],totals:{definitions,running,completed,cancelled}}` |

Các tuyến chỉ đọc này cần quyền quản trị `audit.read` và trả `no-store`. API từ chối tham số truy vấn không xác định hoặc lặp lại. Các tuyến tổng quan không nhận tham số nào. SQL ràng buộc tenant và quyền qua các vai trò riêng `junctura_storage_api`, `junctura_storage_collections_api` và `junctura_workflow_audit_api`. Core xác nhận các vai trò này độc lập với token của bên gọi.
Tổng lưu trữ tính cả `core.app_records` của ứng dụng và `core.records` theo cơ chế cũ. Số liệu tổng hợp file lấy từ siêu dữ liệu filer riêng. Tổng quan không trả ID đối tượng, phiên bản, tên gốc, đường dẫn tải xuống hoặc nội dung. Nếu chưa cấu hình filer, `files` là `null`. Nếu đã cấu hình nhưng filer không khả dụng, tuyến trả `503`. Số file cách ly theo từng ứng dụng là 0. Tổng số theo tenant đếm file cách ly riêng.

Trình duyệt file đọc một cấp thư mục dưới tiền tố ứng dụng, bỏ qua tên không an toàn và mục có khóa đối tượng dạng UUID. Trình duyệt hiển thị tên thư mục và che phần tên file trước phần mở rộng (giữ ba cụm ký tự đầu và hai cụm cuối, ngăn bằng `…`. Với tên có tối đa năm cụm, chỉ giữ cụm đầu). Phần mở rộng được giữ nguyên. Cách tách cụm ký tự giữ nguyên dấu kết hợp. Đường dẫn đã công bố có trạng thái `clean`, đường dẫn cách ly là `quarantined` và đường dẫn chưa phân loại là `unknown`. API không trả nội dung file, khóa đối tượng, phiên bản hoặc đường dẫn filer nội bộ.
Hệ thống suy ra các trường từ tối đa 200 bản ghi mới nhất mỗi bộ sưu tập, không trả bản ghi, mẫu dữ liệu hoặc đường dẫn JSON. Các kiểu gồm `string`, `number`, `boolean`, `object`, `array`, `mixed`, `null`. `fillRate` nằm trong khoảng 0–100, tính theo tần suất trường có mặt và khác null. Trường có nhiều kiểu khác null được ghi là `mixed`. Trường có toàn giá trị null là `null`. Chỉ hiển thị bộ sưu tập của ứng dụng đã chọn.

Lịch sử quy trình đọc lịch sử bộ máy theo tenant, mới nhất trước, bỏ `junctura_c4a_single` và trả tên bước đang chạy, người được giao và các nhóm ứng viên, không kèm toàn bộ biến. Tuyến quét tối đa 20 trang, mỗi trang 100 mục lịch sử.
Tổng quan tổng hợp tối đa 100 trang, mỗi trang 100 mục, và tìm tối đa 100 định nghĩa mới nhất. Tuyến bỏ cả hai khóa kỹ thuật `junctura_checkpoint` và `junctura_c4a_single`. Số liệu chỉ phân biệt running/completed/cancelled.
Tổng quan không trả biến, tham chiếu hồ sơ hoặc ID tác vụ và không thể thay đổi lượt thực thi. Quy tắc về nhãn, bộ đệm, xử lý lỗi và tiêu đề hồ sơ nằm ở mục Siêu dữ liệu hiển thị quy trình phía trên. Lỗi quyền hay lỗi nhà cung cấp được trả nguyên mã, kể cả `503`.

## Nguồn gốc và lịch sử bản ghi

`GET /v1/lineage/records/{collection}/{id}?ownerAppId=<uuid>` trả siêu dữ liệu nguồn gốc và lịch sử của một bản ghi `core.app_records` do `ownerAppId` sở hữu. Tuyến cần quyền quản trị `audit.read` với bên phát hành và ID client đã xác minh, trả `no-store` và không nhận tham số truy vấn khác. Bộ sưu tập, ID hoặc ownerAppId sai định dạng trả `400`. Bản ghi không tồn tại trả `404`. Thiếu quyền trả `403`. Thân phản hồi chứa `record` (`id`, `collection`, `ownerAppId`, `ownerAppName`, `resourceUnit`, `createdAt`, `version`, `archivedAt`, `hasConsentSubject`), `shares` (lịch sử chia sẻ bản ghi với tên bên nhận và thời điểm tạo nếu có), `consents` (chấp thuận truy cập bản ghi và chấp thuận của chủ thể cho các năng lực do chủ sở hữu bản ghi cung cấp, kèm `consumerAppId` hoặc `recipientUnit` và `status`), `accesses` (tối đa 200 sự kiện kiểm toán mới nhất có `resourceId` là bản ghi này, trong phần trường cấu trúc dành cho quản trị), `audit` (`verifyHint`) và `generatedAt`.
Hàm không trả `data` của bản ghi hoặc định danh chủ thể chấp thuận. SQL kiểm tra tenant và quyền bằng vai trò riêng `junctura_lineage_api`. Core ký token nội bộ với định danh và tenant đã xác minh của bên gọi.

`GET /v1/lineage/records/{collection}?ownerAppId=<uuid>` liệt kê tham chiếu bản ghi của một bộ sưu tập do `ownerAppId` sở hữu, mới nhất trước, để người dùng chọn bản ghi mà không cần biết UUID. Có thể dùng `limit` (1–100, mặc định 50). `createdFrom` (bao gồm cận) và `createdTo` (không bao gồm cận) nhận mốc giờ UTC kết thúc bằng `Z`. `cursor` là `nextCursor` dạng opaque của trang trước và tiếp tục theo cùng thứ tự (`createdAt`, rồi `id`, cả hai đều giảm dần). Thân phản hồi chứa `ownerAppId`, `ownerAppName`, `collection`, `items` và `nextCursor` (`null` sau trang cuối). Mỗi mục chỉ chứa `id`, `createdAt`, `version`, `archivedAt`, `resourceUnit` và `hasConsentSubject`. Tuyến cần quyền quản trị `audit.read` với bên phát hành và ID client đã xác minh, trả `no-store` và không nhận tham số truy vấn khác. Bộ sưu tập, `ownerAppId`, `limit`, mốc thời gian hoặc con trỏ sai định dạng trả `400`. Ứng dụng thuộc tenant khác trả `404`. Thiếu quyền trả `403`. Hàm không trả `data` của bản ghi hoặc định danh chủ thể chấp thuận. SQL kiểm tra tenant và quyền qua cùng vai trò riêng `junctura_lineage_api` (migration 085).

## Đặc tả kiểm toán nội bộ được bảo vệ

Thay đổi quyền và thay đổi ở lớp điều khiển ghi thêm sự kiện `app_private.audit` trong giao dịch. Nếu ghi sự kiện thất bại, giao dịch thay đổi bị hoàn tác.
Migration 005 suy ra siêu dữ liệu bên thực hiện và tenant, kiểm tra sự kiện và kết quả, rồi che văn bản tự do. Vai trò ứng dụng không thể đọc hoặc ghi trực tiếp vào bảng. Vai trò riêng `junctura_audit_api` thực thi các RPC kiểm toán.
`POST /v1/audit-events/verify` nhận một đối tượng JSON rỗng và yêu cầu quyền quản trị `audit.read`.
Thao tác xác minh kiểm tra chuỗi SHA-256 theo tenant. Các thao tác đã triển khai được mô tả trong [Capability OpenAPI](contracts/capability-api-v1.openapi.json). Xem [SECURITY.md](SECURITY.md).

## Đăng ký ứng dụng và năng lực

Đăng ký, phê duyệt độc lập, các phiên bản trong sổ đăng ký, tìm năng lực theo quyền và quan hệ tin cậy trực tiếp dùng phạm vi phân quyền SQL riêng và các quyền tenant đã ghi danh. Tương thích C3 là mô-đun ngoại tuyến. Thực thi C4A/C4B cần bật chủ động và mặc định bị tắt. Các tuyến HTTP ủy quyền người dùng và phân giải chưa được triển khai. Các tuyến hủy và tiếp tục lượt thực thi mới có thiết kế và chưa phục vụ yêu cầu. [CAPABILITIES.md](CAPABILITIES.md) mô tả đăng ký, quan hệ tin cậy, thực thi, tổ hợp và các quy tắc về phiên bản và phê duyệt.

## Ví dụ HTTP cho backend đã kiểm thử

[foundation-http.mjs](../examples/foundation-http.mjs) tải gói thông tin kết nối và dùng HTTP thông thường để xác thực, thao tác với bản ghi riêng, tải dữ liệu nhị phân lên và xuống, chia sẻ quyền đọc trong mười phút và chạy quy trình checkpoint kỹ thuật. `npm run test:applications` chạy quy trình HTTP với dữ liệu kiểm thử được phê duyệt độc lập và kiểm tra việc đọc qua chia sẻ và từ chối cập nhật. `npm run test:app-bootstrap` kiểm tra cách ly và xoay vòng gói thông tin kết nối, rồi chạy ví dụ SDK độc lập với thông tin xác thực AppRole.

Với backend đang hoạt động và đã được bên vận hành ghi danh, đặt riêng các biến môi trường dưới đây và chạy `npm run example:foundation`.

```text
JUNCTURA_OPENBAO_URL=<OpenBao origin>
JUNCTURA_OPENBAO_ROLE_ID=<application role ID>
JUNCTURA_OPENBAO_SECRET_ID=<privately provisioned secret ID>
JUNCTURA_GRANTEE_APP_ID=<different active same-tenant registered app UUID>
```

Để kiểm thử quyền đọc của bên nhận, hãy cung cấp đồng thời `JUNCTURA_GRANTEE_OPENBAO_ROLE_ID` và `JUNCTURA_GRANTEE_OPENBAO_SECRET_ID` của bên nhận. Gói thông tin của bên nhận cung cấp ID ứng dụng tương ứng.
Chỉ dùng dữ liệu kiểm thử tenant-a/tenant-b thì chưa có quyền truy cập v2. CLI giữ các bản ghi, đối tượng và chia sẻ có hạn dưới quyền sở hữu của backend, rồi in ID mà không in thông tin xác thực hoặc token. Hãy đối soát kết quả POST thất bại trước khi chạy lại. Giữ thông tin bí mật của backend ngoài frontend, kho mã và nhật ký shell.

## API dự kiến (chưa triển khai)

Mỗi Operation Object dự kiến mang `x-junctura-status: planned`.
[Foundation OpenAPI](contracts/foundation-api.openapi.json) bao gồm lưu trữ bản ghi, quy trình, định danh, danh bạ, file, sự kiện và tìm kiếm. [Capability OpenAPI](contracts/capability-api-v1.openapi.json) bao gồm chấp thuận, lịch sử truy cập của chủ thể, phản hồi, báo cáo lượt truy cập và kiểm toán ứng dụng.
Một số đề xuất mở rộng phương thức HTTP hiện có trên cùng URL. Khi đó, `x-junctura-planned-operation` trên thao tác hiện có chứa toàn bộ Operation Object dự kiến. Để tạo tài liệu API mô phỏng, thay từng thao tác có phần mở rộng đó bằng giá trị của phần mở rộng và giữ các thao tác dự kiến ở cấp cao nhất. Đặt hai file đặc tả cạnh nhau để phân giải được tham chiếu tương đối. Khi gọi Core đã triển khai, dùng danh mục tuyến hiện tại.

### Ghi đồng thời và thử lại

Trước khi thay thế hoặc xóa bản ghi, dùng GET để đọc bản ghi đó rồi sao chép nguyên văn `ETag` vào `If-Match`. Chế độ nghiêm ngặt yêu cầu điều này cho PATCH có `data` và DELETE, kể cả với bộ sưu tập không có lược đồ. PUT theo khóa duy nhất luôn cần điều kiện này khi thay thế. Cung cấp `ifMatch` cho từng thao tác thay thế hoặc xóa theo lô. Thiếu điều kiện tiên quyết bắt buộc trả `428`. Khi nhận `412`, đọc lại bản ghi, đối chiếu các chỉnh sửa và gửi điều kiện tiên quyết mới.

Để điều chỉnh tương đối trường số đã lập chỉ mục, gửi PATCH với `operations` và dùng `increment` với `by` dương hoặc âm. Core thực hiện phép tính trong một câu lệnh cơ sở dữ liệu. Hai trường tùy chọn `min` và `max` giới hạn kết quả và cho phép giá trị bằng cận. Trong chế độ nghiêm ngặt, thao tác tăng giá trị có thể bỏ qua `If-Match` vì áp dụng trên giá trị hiện tại.

Dùng `POST /v2/data/{collection}/{id}:lock` để giữ bản ghi trong lúc chỉnh sửa. Khóa hết hạn sau 5 phút theo mặc định và có thể kéo dài tối đa 30 phút cho mỗi yêu cầu. Gia hạn bằng `lockId` trả về và khóa idempotency mới. Để giải phóng, gửi DELETE đến cùng URL với header `Lock-Id`. Bên gọi khác nhận `423` khi sửa hoặc xóa. Bên giữ khóa tuân theo cùng quy tắc `If-Match` như người có quyền ghi khác. Chỉ bên giữ khóa mới có thể giải phóng khóa đang hiệu lực. Dùng thao tác nhận tác vụ để giữ một bước quy trình trong lúc có người xử lý.

Gửi `Idempotency-Key` dạng UUID khi tạo bản ghi, ghi theo lô, nhập bản ghi, upsert theo khóa duy nhất, tăng giá trị bằng PATCH, lấy hoặc gia hạn khóa bản ghi, khởi chạy quy trình hoặc hoàn thành một bước, ghi thêm sự kiện kiểm toán, tải file lên theo cách có thể phát lại khi thử lại, tạo chia sẻ hoặc cấp chấp thuận. Tải lên bằng `application/octet-stream` thông thường và tạo bản ghi không kèm khóa vẫn tương thích và không ghi biên nhận. Core giữ kết quả đầu tiên đã ghi nhận trong 24 giờ, theo phạm vi tenant, bên gọi, phương thức và đường dẫn URL đã xác minh. Lần thử lại dùng cùng khóa và cùng yêu cầu về mặt logic, kể cả điều kiện tiên quyết khi ghi, sẽ phát lại mã trạng thái, thân phản hồi và header tài nguyên ban đầu. Yêu cầu đã thay đổi nhưng dùng cùng khóa trả `422 idempotency_key_reused`. Dùng khóa mới cho mỗi thao tác mới.

Thao tác ghi bản ghi lưu biên nhận cho `2xx`, `409`, `412`, `422` và `429`. Khi nhận `423`, có thể thử lại với cùng khóa sau khi khóa bản ghi hết hạn hoặc được giải phóng. Sau `400` hoặc `428`, sửa yêu cầu rồi thử lại với cùng khóa.

Nếu một phép tăng giá trị theo lô tạo dữ liệu vi phạm lược đồ bộ sưu tập, thông tin lỗi trỏ tới trường kết quả tại `/operations/N/data/<field>`, dùng chỉ số lô đếm từ 0 và quy tắc thoát ký tự JSON Pointer.

Sau khi đăng ký `quantity` là trường số đã lập chỉ mục, gửi thân yêu cầu dưới đây kèm `Idempotency-Key` tới `POST /v2/data:batch` để giảm tồn kho của hai mặt hàng cùng lúc. Nếu một trong hai số lượng sẽ xuống dưới 0, Core trả `409 limit_exceeded` và giữ nguyên cả hai số lượng.

```json
{
  "operations": [
    {
      "op": "increment",
      "collection": "inventory",
      "id": "44444444-4444-4444-8444-444444444444",
      "operations": [{"op": "increment", "field": "quantity", "by": -10, "min": 0}]
    },
    {
      "op": "increment",
      "collection": "inventory",
      "id": "55555555-5555-4555-8555-555555555555",
      "operations": [{"op": "increment", "field": "quantity", "by": -3, "min": 0}]
    }
  ]
}
```

### Định danh và danh bạ

Định danh đã ghi danh có `directory.write` quản lý `/v1/directory/unit-types`, `/v1/directory/units` và `groups`, `members` của từng đơn vị. Liệt kê từng bộ sưu tập rồi dùng PUT hoặc DELETE tại URL của mục. Core lấy khóa thuê PostgreSQL theo tenant trước khi thay đổi trạng thái mong muốn. Thao tác ghi cạnh tranh có thể trả `409 resource_conflict`. Thay đổi tại nhà cung cấp gia hạn khóa thuê. Việc xác nhận cần cả khóa thuê hiện hành và thế hệ hiện tại của hàng. Danh sách GET hiển thị các giá trị đã xác nhận gần nhất. Nếu chưa cấu hình client đồng bộ, thao tác ghi qua nhà cung cấp trả `503` trước khi lưu thay đổi. Nếu nhà cung cấp gián đoạn sau khi lưu, tác vụ đối soát nền sẽ tiếp tục xử lý. Mỗi bản sao đều có thể chạy tác vụ và khóa thuê theo tenant điều phối bản sao thực hiện từng công việc. Lượt quét định kỳ cũng đọc lại các hàng đã xác nhận và dấu xóa, nên thao tác ghi muộn vào Keycloak sau khi khóa thuê hết hạn sẽ được sửa mà client không cần thử lại. Làm mới token để cập nhật claim thành viên.

Khi triển khai trên realm hiện có, chạy `npm run directory:provision` trước. Lệnh tìm các client dùng mẫu mapper Junctura và điều chỉnh thông tin thành viên tenant của chúng về đường dẫn nhóm đầy đủ. Truyền `--clients` cho các client đã ghi danh có bố cục mapper tùy chỉnh. Cấu hình secret đồng bộ thay thế trước khi bật client. Lập danh sách các client đã ghi danh, làm mới token và kiểm tra từng token chứa đúng đường dẫn gốc `/{tenant}`. Sau đó triển khai Core với migration 036–038. Bên vận hành có thể tạo trước liên kết một-một đã xác minh sau migration 036 để migration 038 bổ sung dữ liệu cũ. Nếu tạo sau đó, trigger chèn sẽ ánh xạ các chấp thuận hiện có của định danh đăng nhập. Làm mới token mỗi người dùng sau khi gán `subject_id` để dùng `subjectId` đã xác minh. Chủ tài khoản không thể chỉnh sửa thuộc tính được quản lý này.

`GET /v1/identity` trả `units` đã xác minh và đường dẫn nhóm dạng `/unit/group`. `subjectId` đã liên kết là tùy chọn. Các tuyến chấp thuận và lịch sử hiện có giữ tương thích bằng cách tra định danh đăng nhập đã xác thực trong tenant và bên phát hành tương ứng. Yêu cầu chấp thuận có claim `subjectId` không khớp trả `403 verified_subject_required`. Các tuyến dự kiến dành cho báo cáo và phản hồi cần liên kết đã xác minh. Cấp chấp thuận cần `Idempotency-Key` dạng UUID. Kết quả được ghi nhận đầu tiên có thể phát lại trong 24 giờ.

Bên gọi năng lực có thể chỉ định định danh đăng nhập bằng `dataSubject` hoặc đặt `dataSubjectKind: "canonical"` để chỉ định ID chủ thể do bên vận hành liên kết. Chấp thuận chưa ánh xạ nằm trong không gian tên đăng nhập cho tới khi bên vận hành đối soát. Nhật ký truy cập dùng liên kết cho sự kiện có định danh chuẩn và dùng định danh đăng nhập cho sự kiện theo tài khoản đăng nhập. Bên vận hành đối chiếu các mục lịch sử chưa rõ với lượt thực thi và chấp thuận ban đầu trước khi gán loại định danh. Khóa liên kết không đổi trong vận hành thông thường.
Kiểm toán ứng dụng chấp nhận token người dùng được ủy quyền của client đã ghi danh khi bên vận hành đã liên kết chủ thể đăng nhập với ứng dụng và xác minh ID chủ thể. Với lượt đọc theo chấp thuận truy cập tài nguyên, Core xác định người đọc và ứng dụng thực hiện từ token đã trao đổi rồi ghi cả hai vào chuỗi kiểm toán.

### File, tìm kiếm và quyền riêng tư

- Tải lên `/v2/objects` bằng `multipart/form-data` để đính kèm `recordRef` thuộc quyền sở hữu và `tags`. Giữ nguyên file và siêu dữ liệu khi thử lại với khóa ban đầu.
  Vẫn có thể tải lên theo dạng octet-stream. File phải qua quét mã độc trước khi công bố. Dùng `GET /v2/objects` với cặp `recordRef[collection]` và `recordRef[id]`, với `tag` hoặc với cả hai cách lọc để liệt kê siêu dữ liệu file được phép xem. Hạn mức ứng dụng chỉ tính byte của đối tượng hiện đang công bố.
- `GET /v1/search?q=…&limit=…&cursor=…` tìm trong các trường đã khai báo và file văn bản sạch, theo quyền đọc hiện hành. Typesense giữ một bộ sưu tập cho mỗi thế hệ và chỉ xếp hạng các kết quả sơ bộ. API trả tham chiếu đã đối chiếu với PostgreSQL tại thời điểm truy vấn. Quản trị viên và người xem có quyền thấy dữ liệu bản ghi đã bỏ các trường nhạy cảm. `cursor` là khóa phân trang được ký, gắn với truy vấn, bên gọi, phạm vi đọc hiện hành và thế hệ chỉ mục. Nếu bên khác dùng lại con trỏ hoặc dùng lại sau khi xây lại chỉ mục, API từ chối bằng `400 invalid_cursor`.
- `GET /v1/me/data-access` hợp nhất các lượt gọi năng lực và sự kiện ứng dụng được khai báo là có thể hiển thị cho chủ thể liên kết của bên gọi tại lúc ghi. Kết quả mới nhất trước và dùng `accessId` để phân thứ tự ổn định khi trùng thời điểm. Con trỏ gắn với bên gọi. Hành động bị hạn chế và kết quả chưa xác định vẫn bị ẩn. Mỗi yêu cầu đều đối chiếu lại trang kết quả với các liên kết hiện hành. Lượt truy cập năng lực ngoại lệ vào dữ liệu của chủ thể chứa `justification` đã lưu, giới hạn ở 500 ký tự đầu. Lượt truy cập năng lực thông thường và sự kiện ứng dụng bỏ trường này.
- `POST /v1/me/emergency-accesses/{id}/feedback` ghi phản hồi của chủ thể dữ liệu về lượt truy cập khẩn cấp vào dữ liệu của mình. `POST /v1/me/data-access/{id}/flag` đánh dấu một sự kiện truy cập được phép xem bằng `accessId`. Thử lại cùng lý do trả báo cáo ban đầu. Đổi lý do trả `409 resource_conflict`. Cả hai thao tác lưu báo cáo riêng theo khóa sự kiện truy cập, không ghi đè chuỗi kiểm toán hoặc kết quả rà soát của quản trị. Mục nằm ngoài lịch sử mà bên gọi được phép xem trả `404`.

### Sự kiện trực tiếp

`GET /v1/events` truyền tác vụ mới của nhóm, thay đổi trạng thái bản ghi và việc thu hồi chấp thuận dưới dạng Server-Sent Events. Dùng header bearer và để trống chuỗi truy vấn. Thay đổi `status` ở cấp ngoài cùng của bản ghi sẽ công bố một tham chiếu, kể cả khi tạo bản ghi có trường đó. Thông báo tác vụ đến từ tác vụ Flowable đang hoạt động trên các lượt thực thi đã xác nhận.
Tác vụ quét nền công bố `workflow.task.due_soon` và `workflow.task.overdue` kèm `taskId`, `executionId` và `dueAt` cho nhóm tác vụ đủ điều kiện. Thời gian báo trước mặc định là 3600 giây, có thể cấu hình qua `WORKFLOW_REMINDER_LEAD_SECONDS`. Mỗi tác vụ đang hoạt động có thể tạo một nhắc nhở cho mỗi mốc và phiên bản thời hạn. Nếu lượt quét thấy tác vụ lần đầu sau thời hạn, hệ thống chỉ công bố sự kiện quá hạn. Khi gửi, hệ thống kiểm tra tác vụ còn hoạt động, tư cách thành viên nhóm và phiên bản thời hạn hiện tại. Core kiểm tra lại bearer token và quyền trên tài nguyên trước mỗi lần gửi. Luồng không có ID sự kiện hoặc cơ chế phát lại. Hãy làm mới danh sách nguồn sau khi kết nối lại.
Core gửi tín hiệu duy trì kết nối dưới dạng dòng chú thích và đóng luồng khi thông tin xác thực hết hạn, bên nhận không theo kịp hoặc nhật ký có khoảng trống.

### Hàng đợi tin nhắn

Hàng đợi lưu công việc nền trong dịch vụ PostgreSQL Data hiện có. Khi cấp quyền xử lý tạm thời, hệ thống khóa hàng bằng `SKIP LOCKED` để các bản sao Core có thể chuyển giao công việc đồng thời. Mỗi công việc được giao ít nhất một lần. Hãy bảo đảm trình xử lý có thể chạy lại an toàn khi hết thời hạn giữ công việc hoặc worker dừng trước khi xác nhận.

Chủ sở hữu hàng đợi có thể gửi `DELETE /v1/queues/{queue}` với `Idempotency-Key` dạng UUID. Hàng đợi còn tin nhắn hoặc thư lỗi trả `409 queue_not_empty`.

Tên hàng đợi là duy nhất trong mỗi tenant và phải khớp `^[a-z][a-z0-9-]{0,62}$`. Backend đầu tiên cấu hình tên sẽ sở hữu hàng đợi. Chỉ chủ sở hữu được thay chính sách. Chủ sở hữu cũng có thể gửi, nhận và quản lý thư lỗi. Mọi bên gọi dùng tài khoản dịch vụ đã ghi danh, đang hoạt động và có `core-reader`. `POST` và `PUT` còn cần `core-writer`.

Chủ sở hữu cấu hình `producerAppIds` và `consumerAppIds` độc lập. Hàng đợi cũng có thể cho phép bên sử dụng một số năng lực qua `producerCapabilityVersionIds` và `consumerCapabilityVersionIds`. Mỗi mục chỉ định UUID phiên bản năng lực do chủ hàng đợi sở hữu. Bên gọi cần quyền `invoke` còn hiệu lực cho đúng phiên bản theo chính sách tin cậy hiện có. Cấu hình hàng đợi thay thế chính sách hiện hành. Danh sách không được cung cấp mặc định rỗng. Mỗi danh sách nhận tối đa 100 UUID. Thu hồi, hết hạn quyền và thay đổi chính sách áp dụng cho các thao tác tiếp theo, kể cả ack và nack. Thao tác không đủ quyền trên hàng đợi trả `403 queue_forbidden`.

| Phương thức và tuyến | Thân yêu cầu hoặc truy vấn | Kết quả |
| --- | --- | --- |
| `PUT /v1/queues/{queue}` | Các danh sách chính sách và `maxAttempts` (1–10, mặc định 5) | `200` với `queueId`, `name`, `ownerAppId` và `maxAttempts` |
| `POST /v1/queues/{queue}/messages` | Header `Idempotency-Key` dạng UUID và `{"payload":{"task":"refresh-index"},"delaySeconds":5}` | `201` với `messageId` |
| `POST /v1/queues/{queue}/lease` | `{"visibilityTimeoutSeconds":30}` hoặc `{}` | `200` với `{ "message": null }` hoặc tin nhắn có `messageId`, `payload`, `attempt`, `leaseToken` và `leaseExpiresAt` |
| `POST /v1/queues/{queue}/messages/{messageId}/ack` | `{"leaseToken":"<uuid>"}` | `204` và xóa payload |
| `POST /v1/queues/{queue}/messages/{messageId}/nack` | `{"leaseToken":"<uuid>"}` | `204` và lên lịch thử lại hoặc chuyển ngay sang thư lỗi |
| `GET /v1/queues/{queue}/dead-letters` | Tùy chọn `limit` (1–50, mặc định 20) và `cursor` lấy từ `nextCursor` | `200` với `{ items, nextCursor }`, sắp theo UUID tin nhắn. Mỗi mục gồm `messageId`, `payload`, `attempt`, `deadLetteredAt` và `reason` (`nack` hoặc `lease_expired`). |
| `POST /v1/queues/{queue}/dead-letters/{messageId}/replay` | `{}` | `204` và có thể nhận lại ngay với cùng ID tin nhắn. Số lần thử được đặt lại và áp dụng giới hạn số lần thử hiện tại. Trả `404 dead_letter_not_found` nếu công việc không còn trong danh sách thư lỗi. |

Payload có thể là bất kỳ giá trị JSON nào, tối đa 64 KiB theo JSON UTF-8 rút gọn. Toàn bộ thân yêu cầu gửi giới hạn ở 65 KiB. `delaySeconds` là tùy chọn, từ 0–86,400 và mặc định là 0. Khóa idempotency có phạm vi theo ứng dụng gửi và hàng đợi. Cùng khóa, payload và độ trễ trả ID ban đầu kể cả sau ack. Đổi payload hoặc độ trễ trả `409 idempotency_key_reused`. Tin nhắn đã xác nhận vẫn giữ biên nhận idempotency.

Thời gian ẩn tin nhắn là 1–3,600 giây, mặc định 30. Token giữ quyền xử lý là duy nhất cho mỗi lần giao và gắn với ứng dụng nhận. Token cũ hoặc hết hạn trả `409 queue_lease_lost`. Khi cấp quyền xử lý tạm thời, hệ thống tăng số lần thử trước khi giao. Nack lên lịch thử lại sau `2^(attempt - 1)` giây. Khi lượt giữ hết hạn, bên nhận khác có thể nhận ngay. Ở lần thử cuối, nack hoặc hết hạn chuyển công việc thành thư lỗi. Lượt giữ ở lần thử cuối vẫn có hiệu lực đến thời hạn của nó. Công việc giữ giới hạn số lần thử được đặt khi gửi hoặc phát lại.

Core ghi thao tác và lượt từ chối quyền hàng đợi vào chuỗi kiểm toán với các hành động thuộc `audit.queue_*`. Nhật ký gồm cả lượt thăm dò không có kết quả và lượt đọc thư lỗi. Sự kiện thao tác hàng đợi chứa siêu dữ liệu bên thực hiện và tài nguyên, không chứa payload, token giữ quyền xử lý hoặc khóa idempotency. Lượt giữ cuối ghi số lần thử khi được cấp. Thời hạn của lượt giữ quyết định khi nào thư lỗi xuất hiện.

### Nhật ký kiểm toán ứng dụng

Đăng ký danh mục `auditActions` cho toàn ứng dụng bằng thao tác lược đồ bộ sưu tập. Khi cung cấp danh mục, hệ thống thay thế các mục hiện có. Mỗi khai báo quy định độ nhạy và việc chủ thể có được xem sự kiện hay không. Sự kiện đã lưu giữ các giá trị đó kể cả khi danh mục thay đổi. Chủ thể không thấy các mục bị hạn chế.

- `POST /v1/audit-events` cần ứng dụng đang hoạt động, đã ghi danh, có vai trò ghi và `Idempotency-Key` dạng UUID. Hành động chưa khai báo trả `422 unknown_action`. Dùng tham chiếu tài nguyên dạng opaque, mã mục đích và tối đa 2 KiB siêu dữ liệu vô hướng ở dạng rút gọn. Core ghi bên thực hiện, ứng dụng, đơn vị và thời điểm. Lần thử lại giống hệt trong 24 giờ trả cùng biên nhận đã ghi nhận. Mỗi ứng dụng có thể ghi thêm tối đa 120 mục mới mỗi phút.
- Thông tin xác thực ứng dụng lấy đơn vị từ liên kết `app_private.audit_app_units` của bên vận hành nếu có. Token người dùng được ủy quyền phải xác định client đã ghi danh, ID chủ thể do bên vận hành liên kết và định danh đăng nhập được liệt kê trong `app_private.audit_app_delegates`. Bên thực hiện được ủy quyền có đúng một đơn vị đã xác minh sẽ dùng đơn vị đó. Sự kiện không xác định được đơn vị mang giá trị `null`.
- `GET /v1/audit-events?app=self` hiển thị sự kiện của ứng dụng đang hoạt động. Cơ quan giám sát thấy các mục của ứng dụng thuộc đơn vị được phân công. Chế độ xem hạn chế của họ ẩn bên thực hiện, chủ thể, tài nguyên, mục đích và siêu dữ liệu. Bộ lọc chủ thể chỉ tìm trong các mục thông thường. Quản trị có `audit.read` xem được sự kiện nền tảng và phần trường cấu trúc của sự kiện ứng dụng trong tenant của mình sau khi đối chiếu bên phát hành và client đã xác minh. `unit` giới hạn chế độ xem đó ở siêu dữ liệu ứng dụng của đơn vị chỉ định. Cơ quan giám sát chỉ lọc được các đơn vị được phân công. Bộ lọc `actor` khớp định danh đăng nhập hoặc định danh dịch vụ đã thực hiện thao tác. Bộ lọc áp dụng cho sự kiện nền tảng với quản trị, sự kiện ứng dụng thông thường với cơ quan giám sát và sự kiện của chính bên gọi với `app=self`. `subjectId` vẫn lọc theo chủ thể dữ liệu. Dùng `from` và `to` cho cận thời gian bao gồm cả hai đầu. Tuyến danh sách cũng nhận các tên cũ `since` và `until`. Giữ nguyên bộ lọc và phạm vi bên gọi giữa các trang.
- `GET /v1/audit-events:export` truyền ảnh chụp được phép xuất dưới dạng NDJSON với cùng bộ lọc kiểm toán. Dòng đầu trả đầu chuỗi của tenant kể cả khi kết quả rỗng. Chuỗi rỗng trả số thứ tự 0 và giá trị băm gồm 64 chữ số 0, được trình xác minh chuỗi chấp nhận làm giá trị đứng trước phần tử đầu tiên. Mỗi dòng sự kiện gồm số thứ tự và giá trị băm của sự kiện đó. Chế độ xem giới hạn theo phạm vi có thể có khoảng trống trong dãy số thứ tự. Một tenant có thể có hai lượt xuất đang chạy, mỗi lượt tối đa 10,000 sự kiện. Lượt xuất vượt giới hạn trả `400 audit_export_too_large` và không dùng lỗi giới hạn tần suất. Hãy thu hẹp khoảng thời gian rồi thử lại. Endpoint xác minh có đặc quyền kiểm tra toàn bộ chuỗi tenant, gồm cả giá trị băm lịch sử của nền tảng và sự kiện ứng dụng.

### Phản hồi lỗi

Các lỗi Core dự kiến đặt mã trong `error` và liên kết yêu cầu qua `requestId` và `X-Request-Id`. Gateway có thể trả HTML. Lỗi vi phạm lược đồ bổ sung mảng `issues` chứa đường dẫn JSON Pointer tới vị trí trong yêu cầu và số dòng đếm từ 1 đối với NDJSON.

| Mã | HTTP | Khi nào xảy ra | Cách xử lý ở client |
| --- | --- | --- | --- |
| `invalid_request`, `invalid_query`, `invalid_schema` | 400 | Cấu trúc bao ngoài, tham số hoặc khai báo lược đồ không hợp lệ, hoặc khóa idempotency bắt buộc bị thiếu hay sai định dạng | Sửa yêu cầu rồi gửi lại. |
| `invalid_cursor` | 400 | Con trỏ sai định dạng hoặc thuộc bộ lọc hay phạm vi khác | Bắt đầu lại từ trang đầu với bộ lọc mong muốn. |
| `audit_export_too_large` | 400 | Bản xuất được cấp quyền khớp hơn 10,000 sự kiện kiểm toán | Thu hẹp khoảng thời gian hoặc chia nhỏ lượt xuất. |
| `forbidden`, `verified_subject_required` | 403 | Bên gọi thiếu quyền hoặc claim chủ thể bắt buộc | Dùng định danh được cấp quyền hoặc lấy token có claim đã xác minh theo yêu cầu. |
| `task_group_required` | 403 | Bên gọi không thuộc nhóm ứng viên nào tại đơn vị của tác vụ | Làm mới hộp việc và chuyển tác vụ tới thành viên nhóm đủ điều kiện. |
| `unique_key_conflict`, `resource_conflict` | 409 | Khóa, ID bản ghi hoặc tài nguyên danh bạ xung đột với trạng thái hiện tại | Kiểm tra tài nguyên hiện có và đối chiếu thay đổi trước khi thử lại. |
| `limit_exceeded` | 409 | Phép tăng nguyên tử sẽ đưa kết quả ra ngoài khoảng cho phép, tính cả hai cận | Dùng `field` trả về để xác định số lượng và điều chỉnh thay đổi đã yêu cầu. |
| `task_conflict` | 409 | Chuyển tiếp quy trình không khả dụng, chẳng hạn khi đang chờ xác nhận hoàn thành | Làm mới lượt thực thi và lịch sử trước khi thao tác. |
| `task_claimed` | 409 | Bên gọi khác đang giữ tác vụ | Hiển thị `claimedBy` và `claimedUntil`, rồi làm mới hộp việc khi tác vụ được trả lại hoặc hết hạn giữ. |
| `task_already_completed` | 409 | Lần thử mới nhắm đến tác vụ đã hoàn thành | Làm mới hộp việc hoặc lịch sử thực thi. |
| `precondition_failed` | 412 | ETag của bản ghi đã thay đổi | Lấy bản ghi mới nhất và đối chiếu chỉnh sửa trước khi gửi lại với ETag mới. |
| `body_too_large` | 413 | Thân yêu cầu, bản ghi, file, đối tượng biến hoặc siêu dữ liệu kiểm toán vượt giới hạn byte | Giảm payload hoặc chia nhỏ lượt nhập hay lô khi phù hợp. |
| `schema_violation` | 422 | Dữ liệu bản ghi vi phạm lược đồ đã đăng ký | Sửa các trường được chỉ ra trong `issues`, rồi gửi lại thao tác ghi. |
| `unknown_action` | 422 | Hành động kiểm toán không có trong danh mục của ứng dụng | Dùng hành động đã khai báo hoặc đăng ký hành động trước khi gửi sự kiện. |
| `malware_detected` | 422 | File không qua bước quét | Chọn file sạch. |
| `idempotency_key_reused` | 422 | Khóa còn hạn gắn với một yêu cầu khác về mặt logic | Thử lại yêu cầu ban đầu với cùng khóa hoặc dùng khóa mới cho thao tác mới. |
| `locked` | 423 | Bên gọi khác đang giữ khóa bản ghi còn hiệu lực | Hiển thị `lockedBy` và `lockedUntil`. Làm mới bản ghi sau khi khóa được giải phóng hoặc hết hạn trước khi thử sửa lại. |
| `precondition_required` | 428 | Thao tác thay thế hoặc xóa thiếu `If-Match` hoặc thiếu `ifMatch` bắt buộc cho thao tác theo lô | Lấy ETag của bản ghi và đưa vào thao tác ghi. |
| `rate_limited` | 429 | Gateway, bộ điều tiết từng client của Core hoặc ứng dụng đã chạm giới hạn tần suất yêu cầu tạm thời | Tuân theo `Retry-After` nếu có và lùi thời điểm thử lại. |
| `quota_exceeded` | 429 | Thao tác sẽ vượt hạn mức bản ghi của bộ sưu tập hoặc file của ứng dụng | Dùng chi tiết `quota` trả về để giải phóng dung lượng hoặc xin hạn mức cao hơn. |

## Giới hạn

Hệ thống chạy cục bộ trên một nút, chưa có cấu hình TLS và triển khai cho môi trường sản xuất hoặc cấu hình lưu trữ sao chép.
Kho lưu trữ dùng chung không có lược đồ nghiệp vụ. Tài nguyên cũ v1 và tài nguyên riêng v2 vẫn tách biệt.
Đặc tả và phạm vi kiểm thử các thao tác thành công không chứng minh đã bao quát mọi lỗi, hiệu ứng bên ngoài đúng một lần hoặc mức độ tuân thủ đầy đủ của nhà cung cấp.
