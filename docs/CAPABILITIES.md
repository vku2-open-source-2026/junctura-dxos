<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Năng lực và ứng dụng

Tầng 1 đăng ký ứng dụng, công bố các phiên bản năng lực, cấp quyền truy cập đúng phạm vi giữa các ứng dụng,
gọi nhà cung cấp thông qua Core và phối hợp các bước theo kế hoạch tuần tự. Đăng ký, công bố, cấp quyền
và rà soát truy cập khẩn cấp đều thuộc phạm vi **phê duyệt quyền truy cập nền tảng**. Core không phê duyệt
công việc nghiệp vụ. Các ứng dụng tự quyết định những việc đó. Xem [ARCHITECTURE.md](ARCHITECTURE.md).
Tính năng thực thi và phối hợp mặc định tắt và phải được bật chủ động. Xem hợp đồng
[Foundation API](contracts/foundation-api.openapi.json) và [API năng lực](contracts/capability-api-v1.openapi.json).
Hợp đồng thứ hai còn mô tả các phần thiết kế ngoài phạm vi tài liệu này.

## Khái niệm

| Thuật ngữ | Ý nghĩa |
| --- | --- |
| Ứng dụng | Liên kết trong một tenant giữa máy khách OAuth, chủ sở hữu và origin HTTPS chuẩn hóa của nhà cung cấp. Trạng thái có thể là chờ duyệt, đang hoạt động, bị đình chỉ hoặc đã bị thu hồi. |
| Ghi danh | Bản ghi do người vận hành xác nhận, gồm bên phát hành, máy khách, chủ sở hữu và origin. Trường `resource_subject` liên kết subject đã xác minh của tài khoản dịch vụ phía backend. |
| Quyền của chủ thể | Quyền được cấp rõ ràng trong cơ sở dữ liệu, gắn với tenant, bên phát hành, subject và máy khách quản trị. |
| Phiên bản năng lực | URN chính xác của năng lực kèm phiên bản `major.minor.patch`, thuộc sở hữu của ứng dụng cung cấp. |
| Manifest / mã băm | Hợp đồng JSON có phiên bản và mã băm SHA-256 theo RFC 8785 JCS, viết dưới dạng `sha256:<lowercase hex>`. |
| Bản cấp quyền | Đề xuất bất biến liên kết một nhà cung cấp, một bên sử dụng và một tham chiếu năng lực chính xác. Đề xuất giới hạn thao tác, quyền, subject và thời hạn. |
| Phê duyệt | Quyết định độc lập về quyền truy cập nền tảng, gắn với mã băm tài nguyên, bản sửa đổi, người yêu cầu, ứng dụng và thời hạn cụ thể. |
| Lượt thực thi | Bản ghi đặt chỗ được lưu bền vững, gắn với backend khởi tạo, yêu cầu, bản cấp quyền ban đầu, hạn chót và khóa chống lặp. |
| Vé | Thông tin ủy quyền dạng mờ dành cho nhà cung cấp, có thời hạn ngắn và chỉ dùng một lần. Vé gắn với lượt gọi và mã băm đầu vào đã chuẩn hóa. |
| Kế hoạch phối hợp | Kế hoạch có phiên bản do bên sử dụng sở hữu. Các bước gọi năng lực chạy tuần tự và liên kết toàn bộ giá trị đầu vào hoặc đầu ra. |

## Quyền hạn

Core kiểm tra thông tin xác thực OIDC theo thời gian thực và yêu cầu `core-reader`, tenant đã xác minh
cùng tư cách thành viên khớp với tenant đó. Vai trò `core-writer` còn là điều kiện để thay đổi dữ liệu Trust,
gọi năng lực, đổi vé phía nhà cung cấp và ghi kết quả rà soát truy cập khẩn cấp. Các vai trò cơ bản
không tự cấp quyền quản trị. Người vận hành tạo và bật các bản ghi trong `app_private.principals`.
Không có quyền nào dưới đây được cấp mặc định.

| Quyền của chủ thể | Người giữ quyền và phạm vi |
| --- | --- |
| `applications.register` | Chủ sở hữu là người dùng đã ghi danh. Được đăng ký ứng dụng khớp chính xác với bản ghi ghi danh. |
| `applications.approve` | Quản trị viên là người dùng. Được quản trị ứng dụng. Kích hoạt và ra quyết định còn cần `trust.approve`. |
| `capabilities.write` | Chủ sở hữu nhà cung cấp đã ghi danh. Được tạo bản nháp và quản lý các phiên bản mình sở hữu. Người được phép công bố cũng có thể tạo bản nháp nếu có quyền này. |
| `capabilities.publish` | Quản trị viên năng lực của tenant. Được xem và thay đổi dữ liệu quản trị. Đây là quyền bắt buộc để công bố. |
| `capabilities.approve` | Người dùng độc lập đã ghi danh. Được quyết định việc công bố năng lực. |
| `trust.write` | Chủ sở hữu nhà cung cấp là người dùng đã ghi danh. Được đề xuất, đọc và thu hồi bản cấp quyền trực tiếp của mình. |
| `trust.approve` | Quản trị viên độc lập là người dùng. Được quyết định và kích hoạt bản cấp quyền, đọc và thu hồi bản cấp quyền trong tenant, xem đồ thị Trust của tenant và rà soát quyền truy cập khẩn cấp. |
| `compositions.write` | Backend của bên sử dụng được ghi danh rõ ràng. Được tạo kế hoạch. Chủ sở hữu và bên có quyền ghi được phép quản lý bản nháp và vòng đời. |
| `compositions.publish` | Quản trị viên kế hoạch phối hợp của tenant. Được đọc dữ liệu quản trị và công bố kế hoạch. |
| `compositions.approve` | Người phê duyệt độc lập đã ghi danh. Được quyết định việc công bố kế hoạch phối hợp. |
| `audit.read` | Chủ thể quản trị đã ghi danh. Được đọc và xác minh dữ liệu kiểm toán của tenant. Xem [SECURITY.md](SECURITY.md#kiểm-toán). |

Ghi danh người dùng quản trị và ghi danh subject của backend là hai xác nhận riêng. Việc đăng ký,
chia sẻ và sử dụng Console không cấp quyền. Kết quả kiểm tra theo thời gian thực cung cấp bên phát hành,
subject, máy khách và tenant. Nội dung yêu cầu không thể chỉ định danh tính hay vai trò SQL.

## Đăng ký ứng dụng

Trước khi ghi danh, dùng quyền quản trị Keycloak đã xác thực để kiểm tra các thông tin sau.

- Kiểm tra chính xác bên phát hành của realm, máy khách của nhà cung cấp đã bật và chủ sở hữu dự kiến.
  Xác minh quyền sở hữu origin TLS và các đích mạng qua một kênh riêng. Dùng origin HTTPS chuẩn hóa
  theo tên máy chủ, không kèm đường dẫn, truy vấn, phân đoạn, thông tin xác thực hay địa chỉ IP trực tiếp.
- Kiểm tra tài khoản người dùng của chủ sở hữu và của một người phê duyệt riêng biệt đều đang bật và không có
  `serviceAccountClientId`. Xác minh thuộc tính tenant hiện tại và tư cách thành viên trong nhóm tenant
  do quản trị viên sở hữu.
- Kiểm tra máy khách quản trị đã bật cho luồng authorization-code + PKCE. Đặt các thuộc tính tenant
  trong hồ sơ người dùng dưới quyền quản lý của quản trị viên. Đọc lại bản ghi người dùng và nhóm,
  rồi thử `GET /v1/identity` trước khi cấp quyền truy cập.

Chạy SQL đã được rà soát qua kênh quản trị cơ sở dữ liệu đáng tin cậy. Thay mọi giá trị giữ chỗ bằng giá trị đã xác minh.

```sql
BEGIN;
INSERT INTO app_private.principals
  (tenant_id,issuer,subject,management_client,permissions)
VALUES
  ('VERIFIED_TENANT','EXACT_ISSUER','VERIFIED_OWNER_SUBJECT','VERIFIED_MANAGEMENT_CLIENT',
   ARRAY['applications.register']);
INSERT INTO app_private.principals
  (tenant_id,issuer,subject,management_client,permissions)
VALUES
  ('VERIFIED_TENANT','EXACT_ISSUER','DIFFERENT_HUMAN_SUBJECT','VERIFIED_MANAGEMENT_CLIENT',
   ARRAY['applications.approve','trust.approve']);
INSERT INTO app_private.enrollments
  (tenant_id,issuer,oauth_client_id,owner_subject,provider_origin)
VALUES
  ('VERIFIED_TENANT','EXACT_ISSUER','VERIFIED_PROVIDER_CLIENT','VERIFIED_OWNER_SUBJECT',
   'https://verified-provider.example.invalid');
COMMIT;
```

Gắn ID người dùng đã xác minh của tài khoản dịch vụ phía backend vào `resource_subject` để tra cứu,
gọi năng lực, đổi vé và sử dụng v2. Xem [ủy quyền theo tài nguyên](SECURITY.md#phân-quyền-tài-nguyên).
Ghi lại thay đổi của người vận hành theo quy trình kiểm soát thay đổi. Chủ thể có `enabled=false`
không thể quản trị qua API. Khi bản ghi ghi danh bị vô hiệu hóa, ứng dụng không thể đăng ký mới hoặc kích hoạt.

| Phương thức | Đường dẫn | Tác vụ |
| --- | --- | --- |
| POST | `/v1/applications` | Đăng ký ứng dụng ở trạng thái chờ duyệt. |
| GET | `/v1/applications/{appId}` | Đọc ứng dụng mình sở hữu hoặc được phép xem theo quyền quản trị. |
| POST | `/v1/applications/{appId}/approve` | Kích hoạt bằng `{approvalId}` và `If-Match`. |
| POST | `/v1/applications/{appId}/state` | Đình chỉ, kích hoạt lại hoặc thu hồi bằng `If-Match`. |
| POST | `/v1/approvals` | Ra quyết định về quyền truy cập ứng dụng, phiên bản năng lực, bản cấp quyền hoặc phiên bản kế hoạch phối hợp khi tính năng này được bật. |
| GET | `/v1/approvals/{approvalId}` | Đọc quyết định nếu có quyền. |
| POST | `/v1/approvals/{approvalId}/revoke` | Thu hồi quyết định bằng `{reason}` và `If-Match`. |

1. Chủ sở hữu chỉ gửi `{displayName, oauthClientId, providerOrigin}` qua POST. Các giá trị phải khớp
   chính xác với bản ghi ghi danh. Phản hồi trả về **201**, `Location`, `ETag`, `appId` do máy chủ cấp,
   tenant, chủ sở hữu, trạng thái `pending`, bản sửa đổi và mã băm.
2. Quản trị viên độc lập dùng GET để đọc ứng dụng, rồi gửi POST đến `/v1/approvals` với
   `resourceType: "application"`. Đặt `resourceId` và `requesterAppId` bằng `appId`, dùng chủ sở hữu
   đã lưu cho `requesterSubject` và điền đúng `resourceDigest` và `resourceRevision`.
   Đặt `decision: "approve"` hoặc `"deny"` và `expiresAt` là thời điểm trong tương lai, ở dạng UTC-Z
   và cách hiện tại tối đa mười phút.
3. Chính quản trị viên đó gửi POST đến `/approve` với `{approvalId}` và `If-Match` khớp chính xác.
   Core kiểm tra lại chủ sở hữu và bản ghi ghi danh còn hiệu lực, rồi sử dụng quyết định phê duyệt, kích hoạt
   và ghi kiểm toán trong cùng một giao dịch. Không thể kích hoạt nếu quyết định lệch bản sửa đổi,
   đã hết hạn, là quyết định từ chối, đã bị thu hồi hoặc đã được sử dụng.
4. Quản trị viên gửi POST đến `/state` với `{action, reason}` và `If-Match` khớp chính xác.
   Thao tác `reactivate` yêu cầu `approvalId` mới cho bản sửa đổi đang bị đình chỉ. Hai thao tác
   `suspend` và `revoke` từ chối trường này. Thu hồi là trạng thái cuối.
5. Chủ sở hữu hoặc quản trị viên có thể đọc quyết định qua GET. Quản trị viên đã ra quyết định
   có thể thu hồi phê duyệt ứng dụng chưa dùng bằng ETag của quyết định. Để hủy quyền đã kích hoạt,
   hãy đình chỉ hoặc thu hồi ứng dụng.

| Trạng thái / lỗi | Ý nghĩa |
| --- | --- |
| 400 `invalid_json`, `invalid_application_body`, `invalid_application_path` | JSON, trường dữ liệu hoặc đường dẫn không hợp lệ. Tham chiếu phê duyệt sai định dạng cũng trả về 400. |
| 400 `invalid_application_approval`, `invalid_approval_expiry` | Nội dung phê duyệt hoặc thời hạn sai định dạng, hoặc thời hạn đã qua hay vượt giới hạn mười phút. |
| 401 `bearer_token_required`, `invalid_token` | Xác thực thất bại. |
| 403 `application_permission_required`, `provider_not_enrolled`, `owner_not_enrolled` | Thiếu quyền bắt buộc của chủ thể hoặc quyền theo bản ghi ghi danh. |
| 403 `independent_approver_required` | Không đáp ứng yêu cầu phân tách nhiệm vụ. |
| 404 `not_found` | Tài nguyên không tồn tại, thuộc tenant khác, hoặc thuộc chủ sở hữu khác trong cùng tenant và bị ẩn. |
| 409 `application_conflict`, `invalid_transition`, `approval_stale` | Liên kết máy khách bị trùng, thay đổi vòng đời không hợp lệ hoặc không thể dùng quyết định phê duyệt. |
| 428 `if_match_required` / 412 `revision_mismatch` | Thiếu `If-Match` hoặc giá trị không còn khớp chính xác. |
| 413 `body_too_large` / 415 `json_required` | Nội dung vượt 64 KiB hoặc kiểu dữ liệu không phải `application/json`. |
| 503 `identity_unavailable`, `applications_unavailable`, `approvals_unavailable` | Một thành phần phụ thuộc bắt buộc bị lỗi. |

Nội dung yêu cầu về ứng dụng không chấp nhận khóa trùng hoặc không xác định, giá trị lồng nhau,
Unicode không hợp lệ hay giá trị ghi đè danh tính hoặc trạng thái. Khi băm đề xuất, hệ thống dùng
tập con JCS cho đối tượng và chuỗi, có cả tenant và chủ sở hữu. Thay đổi vòng đời làm tăng số bản
sửa đổi mà không đổi nội dung đề xuất. Coi ETag trả về là giá trị mờ.
Lỗi ứng dụng và phê duyệt có `error` và `requestId`. Lỗi xác thực ở gateway giữ nguyên định dạng.
Liên kết máy khách vẫn bị giữ chỗ sau khi thu hồi, nên không thể đăng ký trùng.

## Sổ đăng ký năng lực

| Phương thức | Đường dẫn | Tác vụ |
| --- | --- | --- |
| GET | `/v1/capabilities` | Liệt kê phiên bản được phép xem. Dùng `limit` từ 1–100 và `cursor` nếu cần. |
| POST | `/v1/capabilities/{capabilityId}/versions` | Đăng ký bản nháp manifest chính xác. Trả về 201. |
| GET | `/v1/capabilities/{capabilityId}/versions/{version}` | Đọc phiên bản được phép xem. |
| PUT | `/v1/capabilities/{capabilityId}/versions/{version}` | Thay bản nháp manifest bằng `If-Match`. |
| POST | `/v1/capabilities/{capabilityId}/versions/{version}/validate` | Ghi báo cáo kiểm tra bằng `{}` và `If-Match`. |
| POST | `/v1/capabilities/{capabilityId}/versions/{version}/publish` | Công bố bằng `{approvalId}` và `If-Match`. |
| POST | `/v1/capabilities/{capabilityId}/versions/{version}/deprecate` | Đánh dấu phiên bản đã công bố là không còn được khuyến nghị bằng `{reason}` và `If-Match`. |
| POST | `/v1/capabilities/{capabilityId}/versions/{version}/revoke` | Thu hồi vĩnh viễn bằng `{reason}` và `If-Match`. |
| PUT | `/v1/capabilities/{capabilityId}/versions/{version}/visibility` | Đặt phạm vi hiển thị trong danh mục bằng `{visibility, units?, applications?}` và `If-Match`. |

Để tạo phiên bản, bên gọi phải có `capabilities.write` cùng quyền của chủ sở hữu hoặc `capabilities.publish`.
Ứng dụng cung cấp và bản ghi ghi danh phải đang hoạt động. Chủ sở hữu nhà cung cấp đã ghi danh
phải tiếp tục có `capabilities.write`. ID năng lực có dạng `urn:junctura:capability:<provider-app-id>:<slug>`.
URN quyền có dạng `urn:junctura:permission:<provider-app-id>:<slug>`. Nhà cung cấp trong manifest phải
khớp với đường dẫn yêu cầu. Để đọc hoặc thay đổi dữ liệu quản trị, bên gọi phải là chủ sở hữu có quyền
ghi hoặc quản trị viên có `capabilities.publish`.

Dùng [lược đồ manifest](contracts/capability-manifest-v1.schema.json) và
[phần triển khai](../src/modules/capability/registry/manifest.mjs). Manifest khai báo danh tính, phiên bản,
tiêu đề, mô tả, lược đồ đầu vào và đầu ra, cách gọi, quyền, tác dụng phụ, thời gian chờ tối đa và điều kiện
tiên quyết. Bộ phân tích cú pháp nghiêm ngặt giới hạn dữ liệu ở 64 KiB, từ chối khóa trùng, UTF-8 hoặc
Unicode sai định dạng và số không hữu hạn. Bước kiểm tra từ chối trường lạ, tham chiếu ngoài, từ khóa
không được hỗ trợ và giới hạn số nguyên không an toàn trong lược đồ. Lược đồ dùng đối tượng, mảng,
chuỗi, số và số nguyên có giới hạn, cùng giá trị boolean và null. Đối tượng phải có
`additionalProperties: false`. Hệ thống băm toàn bộ manifest theo RFC 8785 JCS. Khi đăng ký,
hệ thống không liên hệ nhà cung cấp.

Thay bản nháp tăng số bản sửa đổi và xóa kết quả kiểm tra, khiến các phê duyệt trước đó mất hiệu lực.
Kết quả kiểm tra gắn với mã băm, bản sửa đổi và chính sách, đồng thời giữ nguyên số bản sửa đổi nội dung.
Để công bố, cần có báo cáo đạt yêu cầu cho bản sửa đổi hiện tại và quyết định độc lập của người có
`capabilities.approve` qua `/v1/approvals` với `resourceType: "capability-version"`. Dùng `versionId`
hoặc `capabilityId@version` làm `resourceId`. Nếu dùng bí danh chỉ gồm ID, bí danh đó phải xác định
duy nhất một cặp mã băm và bản sửa đổi. Gắn `requesterSubject` với `createdBy` và `requesterAppId`
với nhà cung cấp. Thời hạn là một thời điểm trong tương lai, ở dạng UTC-Z và cách hiện tại tối đa mười phút.
Người phê duyệt phải khác người tạo, chủ sở hữu nhà cung cấp và bên gọi để công bố. Bên công bố cần
`capabilities.publish`. Mỗi phê duyệt chỉ dùng được một lần.

Công bố, đánh dấu không còn được khuyến nghị và thu hồi đều tăng số bản sửa đổi.
Nội dung đã công bố là bất biến. Thu hồi là trạng thái cuối. Xung đột trả về 409 với
`capability_conflict`, `immutable_version`, `validation_required` hoặc `approval_stale`.
Manifest không hợp lệ trả về 422 `invalid_manifest` kèm các lỗi phát hiện được.
Các bản ghi kiểm toán bắt buộc, gồm báo cáo kiểm tra và việc sử dụng quyết định phê duyệt, được ghi trong
cùng giao dịch với thay đổi. Xem [SECURITY.md](SECURITY.md#kiểm-toán) để biết cách truy cập dữ liệu kiểm toán.

### Phạm vi hiển thị trong danh mục

Mỗi phiên bản có một mức hiển thị trong danh mục. Bản ghi mới đăng ký và bản ghi đã chuyển đổi dữ liệu
mặc định là `hidden`. Có bốn mức: `tenant` cho toàn tổ chức, `units` chỉ cho bên gọi có nhóm trong
token trùng đơn vị được chỉ định, `applications` chỉ cho ứng dụng gọi được chỉ định, và `hidden`.
Ở mức hiển thị theo ứng dụng, hệ thống đối chiếu với ứng dụng được gán cho người dùng hoặc liên kết backend đã xác minh.
Đặt `tenant` hoặc `hidden` sẽ xóa cả hai danh sách chỉ định. Kết quả liệt kê và đọc chỉ gồm các
phiên bản bên gọi được phép xem. Quyền tra cứu theo đúng bản cấp quyền và phạm vi xem theo quyền quản
trị giữ nguyên. Phiên bản đã công bố còn có thể xuất hiện theo mức hiển thị được đặt. Phạm vi hiển
thị giới hạn trong tenant. Để đặt mức hiển thị, bên gọi cần `capabilities.publish` hoặc cần cả
`capabilities.write` và quyền sở hữu ứng dụng cung cấp. Yêu cầu phải có `If-Match` khớp chính xác.
Các đơn vị và ứng dụng cùng tenant trong danh sách chỉ định phải được xác nhận, mỗi danh sách từ
1–64 mục. Tham chiếu không xác định trả về 404. Nội dung sai định dạng trả về 400
`invalid_capability_visibility`. Thiếu hoặc sai `If-Match` trả về 428/412. Mọi thay đổi đều được
kiểm toán dưới sự kiện `capability.visibility_changed`, lấy mức đã chọn làm mã lý do. Các trường
hợp từ chối hiện có giữ nguyên. Ứng dụng chưa được phê duyệt quyền gọi vẫn bị từ chối với 403
`capability_not_granted` và có bản ghi kiểm toán `authorization.denied`.

`GET /v1/capabilities/catalog` chọn phiên bản ngữ nghĩa cao nhất của mỗi năng lực trong số các phiên
bản đã công bố mà bên gọi được phép xem. Kết quả gồm tiêu đề, mô tả, siêu dữ liệu của đúng phiên bản,
mức hiển thị và `myAccess`. Chỉ khi bản cấp quyền `discover` cho đúng phiên bản còn hiệu lực thì kết quả
mới có manifest, gồm cả lược đồ đầu vào và đầu ra. Danh sách xếp theo thời điểm công bố, mới nhất
trước. Dùng `limit` (1–100, mặc định 100), rồi truyền `nextCursor` vào `cursor` ở yêu cầu tiếp theo.
Mỗi trang đều kiểm tra lại tenant, bên gọi và quyền xem.

Hệ thống tính `myAccess` theo bên gọi và phiên bản được liệt kê. Bản cấp quyền `discover` hoặc `invoke`
còn hiệu lực cho kết quả `granted`. Yêu cầu đang chờ xử lý hoặc đã được chấp nhận nhưng có quyền
cấp đang chờ duyệt và chưa hết hạn cho kết quả `requested`. Các trường hợp còn lại trả về `none`.

## Yêu cầu quyền truy cập năng lực

Ứng dụng backend đang hoạt động và có `core-writer` có thể xin dùng một phiên bản đã công bố mà mình
được phép xem. Yêu cầu cố định phiên bản đó và mã băm manifest của nó. Bên gửi và chủ thể sở hữu
nhà cung cấp có `trust.write` xem được yêu cầu. Bên gọi không liên quan nhận 404 khi truy cập một
yêu cầu cụ thể. Mọi thao tác ghi đều cần `core-writer`.

| Phương thức và đường dẫn | Yêu cầu và kết quả |
| --- | --- |
| POST `/v1/trust/access-requests` | Gửi `{capabilityId, version, purpose}` với `Idempotency-Key` dạng UUID. Trả về 201 và `Location`. Cùng ứng dụng, cùng khóa và cùng nội dung sẽ nhận yêu cầu hiện tại với 200. Dùng lại khóa với nội dung khác sẽ nhận 409. |
| GET `/v1/trust/access-requests` | Liệt kê theo các bộ lọc tùy chọn `direction=incoming\|outgoing`, `state=pending\|withdrawn\|declined\|accepted`, `limit` và `cursor`. Bỏ hướng để xem cả yêu cầu đến và đi. Con trỏ gắn với bên gọi và bộ lọc. |
| GET `/v1/trust/access-requests/{requestId}` | Đọc yêu cầu, gồm trạng thái, lý do từ chối và ID bản cấp quyền liên kết nếu có. |
| POST `/v1/trust/access-requests/{requestId}/withdraw` | Ứng dụng gửi rút lại yêu cầu đang chờ xử lý. |
| POST `/v1/trust/access-requests/{requestId}/decline` | Chủ sở hữu nhà cung cấp có `trust.write` từ chối yêu cầu đang chờ xử lý và cung cấp `{reason}`. |
| POST `/v1/trust/access-requests/{requestId}/accept` | Chủ sở hữu nhà cung cấp có `trust.write` chấp nhận yêu cầu đang chờ xử lý và nhận `grantId`. |

Khi chấp nhận yêu cầu, hệ thống tạo một bản cấp quyền trực tiếp ở trạng thái chờ duyệt trong cùng giao
dịch. Đề xuất bao gồm `discover` và `invoke` cho đúng phiên bản đã chọn, các quyền mà phiên bản đó
yêu cầu và subject backend đã xác minh của bên sử dụng. Đề xuất hết hạn sau 30 ngày kể từ khi chấp
nhận. Quản trị viên độc lập có `trust.approve` phải phê duyệt và kích hoạt bản cấp quyền. Chủ sở hữu
nhà cung cấp đã chấp nhận yêu cầu là người đề xuất bản cấp quyền nên không thể phê duyệt. Mỗi lần đổi
trạng thái yêu cầu đều ghi sự kiện kiểm toán `capability.access_request_*` trong cùng giao dịch.
Chuyển tiếp từ trạng thái cuối trả về 409 `invalid_transition`.

## Cấp quyền Trust trực tiếp

Đề xuất đúng một bộ `{capabilityId, version, manifestDigest}` giữa hai ứng dụng khác nhau, đang hoạt động
trong cùng tenant. Trường `operations` nhận `discover`, `invoke` hoặc cả hai. Trường `permissions`
là một tập con không rỗng của các quyền trong manifest. Trường `subjectIds` chỉ chứa
`resource_subject` đã xác minh trong bản ghi ghi danh của bên sử dụng. Đặt `delegationAllowed` và
`acceptDelegation` thành false. Muốn tăng quyền, phải tạo đề xuất bất biến mới và phê duyệt lại.
Mọi thao tác thay đổi đều cần `core-writer`.

| Thao tác | Quyền cần có | Kiểm soát đồng thời / kết quả |
| --- | --- | --- |
| POST `/v1/trust/grants` | Chủ sở hữu nhà cung cấp có `trust.write`. | Mã băm khớp chính xác với bản đã công bố và các đối tượng đích còn hoạt động. Trả về 201 ở trạng thái chờ duyệt. |
| GET `/v1/trust/grants/{grantId}` | Chủ sở hữu nhà cung cấp có quyền ghi hoặc quản trị viên có `trust.approve`. | Phạm vi xem giới hạn trong tenant và có thời điểm hết hạn thực tế. |
| POST `/v1/approvals` (`resourceType: "grant"`) | Người dùng độc lập có `trust.approve`, khác người tạo và chủ sở hữu nhà cung cấp. | Gắn ID bản cấp quyền, mã băm, bản sửa đổi, người tạo và nhà cung cấp. Trả về quyết định với 201. |
| POST `/v1/trust/grants/{grantId}/activate` | Chính quản trị viên có `trust.approve` đã ra quyết định. | Dùng `{approvalId}` và `If-Match` khớp chính xác. Sử dụng quyết định phê duyệt đúng một lần và kích hoạt trong cùng giao dịch. |
| POST `/v1/trust/grants/{grantId}/revoke` | Chủ sở hữu nhà cung cấp có quyền ghi hoặc quản trị viên có `trust.approve`. | Dùng `{reason}` và `If-Match` khớp chính xác. Chuyển sang trạng thái cuối từ trạng thái chờ duyệt, đang hoạt động hoặc thực tế đã hết hạn. |
| GET phiên bản / danh sách năng lực | Chủ sở hữu có quyền ghi trong sổ đăng ký, người có quyền công bố hoặc bên sử dụng có quyền `discover` đúng phiên bản. | Lọc quyền xem trước khi phân trang. |

Phê duyệt bản cấp quyền có thời hạn tối đa mười phút và không thể hết hạn sau bản cấp quyền. Thời điểm hết
hạn của phê duyệt được dùng là hạn chót để kích hoạt bản cấp quyền. Sau khi kích hoạt, hiệu lực quyền
truy cập được tính theo thời hạn của bản cấp quyền. Bản cấp quyền đang chờ duyệt hoặc đang hoạt động mà
đã quá hạn theo giờ máy chủ được đọc là `expired`. Thu hồi vẫn giữ lại lịch sử. ETag thiếu hoặc
không còn khớp trả về 428/412. Quyết định không dùng được trả về 409 `approval_stale`. Đối tượng đích
ngoài tenant bị ẩn. Đề xuất của bên không sở hữu nhà cung cấp trả về 403 `provider_owner_required`.

Bên sử dụng chỉ xem được manifest và siêu dữ liệu của phiên bản đã công bố. Báo cáo riêng, dữ liệu
về người tạo, phê duyệt và OAuth đều bị ẩn. Riêng `invoke` không cấp quyền tra cứu. Con trỏ của
bên sử dụng gắn với tenant và ứng dụng, không duy trì quyền khi có thay đổi.
[Hàm kiểm tra điều kiện truy cập](../src/modules/capability/trust/trust.mjs) nội bộ kiểm tra lại thông tin
xác thực theo thời gian thực rồi gọi hàm riêng `core.trust_eligibility`, chỉ trả về `{allowed, reason}`.
Tra cứu và kiểm tra điều kiện truy cập dùng chung một điều kiện SQL đánh giá dữ liệu hiện tại.
Điều kiện này kiểm tra liên kết danh tính, ứng dụng và bản ghi ghi danh còn hoạt động, mã băm khớp chính xác
với bản đã công bố, bản cấp quyền chưa hết hạn, thao tác, subject, phê duyệt độc lập đã sử dụng và quyền hiện tại
của người tạo và người phê duyệt. Một bản cấp quyền phải bao đủ các quyền bắt buộc trong manifest.
Hệ thống không gộp nhiều bản cấp quyền riêng lẻ để đáp ứng yêu cầu. Thao tác `invoke` còn cần `core-writer`.
Các lần kiểm tra sau sẽ thất bại nếu phiên bản bị đánh dấu không còn được khuyến nghị hoặc bị thu hồi,
quyền bị vô hiệu hóa, subject được gắn lại hoặc ứng dụng ngừng hoạt động. Thao tác đọc dùng ảnh chụp
dữ liệu tại thời điểm câu lệnh chạy. Lượt đọc đã được cấp quyền và đang diễn ra có thể hoàn tất.

`GET /v1/trust/graph` không nhận tham số truy vấn. Quyền `trust.approve` hoặc `audit.read` cho phép xem
trong phạm vi tenant. Chỉ có `trust.write` thì chỉ thấy nhà cung cấp mình sở hữu. Kết quả trả về
các nút ứng dụng và tối đa 500 cạnh bản cấp quyền mới nhất, gồm trạng thái thực tế, thao tác, bản sửa đổi
và dấu thời gian. Trường `truncated` cho biết còn dữ liệu. Trường `readOnly` là `true` khi bên gọi
không có cả `trust.write` lẫn `trust.approve`, tức chỉ xem bằng `audit.read`, và là `false` trong các
trường hợp còn lại. Mã băm, quyền, liên kết subject và phê duyệt vẫn được giữ riêng.
Trong môi trường cục bộ, `npm run trust:graph` ghi danh `app-danhba`, `app-vanban`, `app-lichhop`,
`app-thongbao`, công bố `contact-lookup`, `document-summary`, `availability` và tạo các bản cấp quyền đang
hoạt động, chờ duyệt hoặc đã thu hồi. Lệnh `npm run trust:graph -- token` in token phê duyệt chỉ dùng
cục bộ cho chế độ LIVE của Console.

## Thực thi năng lực

Đặt `C4A_ENABLED=true` và cấu hình các origin đã được phê duyệt trước khi khởi động Core.
Phải cấu hình đầy đủ danh tính, quyền truy cập và cơ chế ký cho dữ liệu riêng, cùng Flowable.
Core không khởi động nếu thiếu origin đã được phê duyệt. Origin lấy từ bản ghi ghi danh ứng dụng
và phải khớp với danh sách cho phép do người vận hành quản lý.
Khi cả hai bộ thực thi đều tắt, các tuyến thực thi trả về 404. Nếu chỉ bật bộ thực thi kế hoạch phối hợp,
yêu cầu thực thi một năng lực trả về 422 `capability_runtime_disabled`.
Khi bật thực thi năng lực, Core chuyển yêu cầu cho nhà cung cấp kèm vé dùng một lần. Nếu lượt gọi
chỉ định chủ thể dữ liệu, Core kiểm tra sự đồng ý theo chính sách hiện hành.

| Biến môi trường | Giá trị |
| --- | --- |
| `C4A_ENABLED` / `C4B_ENABLED` | `true` bật bộ thực thi tương ứng cho một năng lực hoặc cho kế hoạch phối hợp. Mặc định là false. |
| `C4A_PROVIDER_ORIGINS` / `C4B_PROVIDER_ORIGINS` | Mảng JSON chứa các origin HTTPS công khai chính xác đã được phê duyệt, ví dụ `["https://provider.example.org"]`. |
| `C4A_INTERNAL_PROVIDER_ORIGINS` / `C4B_INTERNAL_PROVIDER_ORIGINS` | Mảng JSON chứa các origin HTTPS `.internal` chính xác, viết thường. |
| `PROVIDER_CA_FILE` | Tệp CA định dạng PEM, bắt buộc khi cấu hình origin nội bộ. |

| Phương thức | Đường dẫn | Tác vụ |
| --- | --- | --- |
| POST | `/v1/capability-executions` | Đặt chỗ thực thi bằng `Idempotency-Key` dạng UUID. |
| GET | `/v1/capability-executions/{executionId}` | Đọc bằng đúng tenant, ứng dụng, bên phát hành, subject và máy khách ban đầu, với quyền gọi còn hiệu lực. |
| POST | `/v1/capability-authorizations/introspect` | Nhà cung cấp tự xác thực và đổi vé. |

Yêu cầu thực thi một năng lực gồm `target`, `input` và `context` nếu cần.

```json
{
  "target": {"kind": "capability", "capability": {
    "capabilityId": "urn:junctura:capability:<provider-app-id>:text-normalize",
    "version": "1.0.0", "manifestDigest": "sha256:<manifest-hex>"
  }},
  "input": {"text": "example"}
}
```

Thay các giá trị giữ chỗ và bảo đảm đầu vào đúng lược đồ. Yêu cầu đặt chỗ mới trả về **202** và
`Location`. Yêu cầu gửi lại giống hệt và còn quyền trả về **200**. Đổi nội dung hoặc ngữ cảnh
trả về 409 `idempotency_conflict`. Thiếu khóa hoặc khóa không phải UUID trả về 400
`uuid_idempotency_key_required`. Đầu vào vi phạm lược đồ trả về 422 `invalid_execution_input`.
Lượt thực thi vẫn gắn với bản cấp quyền ban đầu ngay cả khi có bản cấp quyền thay thế đủ điều kiện.
Hạn chót bị giới hạn bởi `timeoutMs` của manifest (100–10000 ms) và thời hạn của bản cấp quyền ban đầu.
Thời hạn giữ chỗ trong bộ nhớ cũng kết thúc khi thông tin xác thực hết hạn.

Core gửi POST với `{invocationId, capability, input}`, vé Bearer dạng mờ và
`Idempotency-Key: <stable operation UUID>`. **Trước khi thực thi**, nhà cung cấp dùng thông tin xác thực
OIDC đã ghi danh của mình để gửi POST với `{ticket, invocationId, inputDigest}` đến điểm cuối kiểm tra vé.
`inputDigest` là mã băm SHA-256 của đầu vào theo JCS. Đổi vé hợp lệ trả về `active: true`, thời hạn và
ngữ cảnh bên gọi. Vé không hợp lệ hoặc được dùng lại trả về 200 `{active: false}` và không kèm ngữ cảnh.
Vé có 256 bit entropy và chỉ được lưu dưới dạng mã băm. Vé hết hạn trong vòng 30 giây và không vượt quá
thời hạn giữ chỗ, thời hạn bản cấp quyền hay hạn chót thực thi. Để thành công, nhà cung cấp phải đổi vé,
trả HTTP **200** với đúng `{output: ...}` và đầu ra phải qua kiểm tra lược đồ. Giới hạn cứng cho JSON
truyền qua mạng là 64 KiB.

Flowable chạy một [quy trình cố định](../infra/flowable/capability-single.bpmn20.xml). Core xác minh
nội dung theo từng byte của quy trình đã triển khai và đối chiếu công việc với lượt thực thi đã đặt chỗ.
Các biến của bộ máy quy trình lưu ID lượt thực thi, mã băm đầu vào và hạn chót. Chúng không lưu đầu vào
hay thông tin xác thực. Bộ hẹn giờ theo hạn chót dừng công việc đang chờ.

Nếu có `context`, trường `purpose` phải khớp `^[a-z][a-z0-9_]{1,62}$`, ví dụ `verification`.
Trường tùy chọn `dataSubject` là subject do nhà cung cấp danh tính cấp, dài 1–255 đơn vị mã UTF-16
và không chứa ký tự điều khiển. Vi phạm trả về 422 `invalid_execution_context`.
Ngữ cảnh gắn với mã băm yêu cầu, được lưu riêng và trả về khi đổi vé. Nhật ký kiểm toán ghi mục đích
và mã băm của subject.

| Phương thức / đường dẫn | Tác vụ về sự đồng ý hoặc truy cập khẩn cấp |
| --- | --- |
| GET / POST `/v1/me/consents` | Liệt kê các bản ghi đồng ý của mình hoặc tạo bằng `{consumerAppId, capabilityId, purposes, expiresAt}`. Tạo thành công trả về 201. |
| POST `/v1/me/consents/{consentId}/revoke` | Thu hồi sự đồng ý của mình bằng `{}`. Trả về 200. |
| GET `/v1/me/data-access` | Xem 200 lượt gọi gần nhất có chỉ định mình làm chủ thể dữ liệu. Kết quả gồm mục đích, ứng dụng, năng lực, trạng thái và cờ khẩn cấp hoặc rà soát. |
| GET `/v1/emergency-accesses` | Quản trị viên có `trust.approve` liệt kê các lượt rà soát. |
| POST `/v1/emergency-accesses/{executionId}/review` | Cần `trust.approve` và `core-writer`. Gửi `{decision: "justified" or "unjustified", note}`. Trả về 200. |

Khi chỉ định chủ thể dữ liệu, cần có sự đồng ý cho đúng bên sử dụng, năng lực và mục đích.
Nếu thiếu, đã thu hồi hoặc đã hết hạn, yêu cầu trả về 403 với `consent_required`, `consent_revoked`
hoặc `consent_expired`. Mỗi bản ghi đồng ý cho phép 1–8 mục đích, với thời điểm hết hạn trong tương lai
và tối đa 366 ngày. Mỗi chủ thể có tối đa 200 bản ghi đồng ý còn hiệu lực. Vượt giới hạn trả về 429
`consent_limit_reached`. Hệ thống kiểm tra lại khi đổi vé. Nội dung yêu cầu về sự đồng ý và rà soát
giới hạn ở 16 KiB.
Ngữ cảnh khẩn cấp bổ sung `emergency: true`, `dataSubject` và `justification` dài 10–500 ký tự.
Cơ chế này bỏ qua yêu cầu về sự đồng ý, vẫn kiểm tra Trust, ghi sự kiện kiểm toán
`execution.emergency_access` và niêm phong sự kiện ở lần xác minh chuỗi tiếp theo. Hệ thống đánh dấu
lượt truy cập trong chế độ xem của nhà cung cấp và chủ thể dữ liệu, rồi đưa vào hàng đợi rà soát.
Khi bên sử dụng có năm lượt chờ rà soát, yêu cầu trả về 429 `emergency_review_backlog`.
Ghi chú rà soát dài 1–500 ký tự. Gửi quyết định lần thứ hai trả về 409 `already_reviewed`.

Với nhà cung cấp nội bộ, chạy `npm run provider:pki -- unit-a unit-b`, cấu hình
`C4A_INTERNAL_PROVIDER_ORIGINS` (hoặc biến tương ứng cho kế hoạch phối hợp), ví dụ
`https://unit-a.provider.internal:8443`, rồi chạy `docker compose -f compose.yaml -f compose.providers.yaml up -d`.
Công cụ chỉ dùng Node tạo chứng chỉ CA, chứng chỉ nhà cung cấp và khóa có quyền tệp 0600 trong
`.junctura/pki`. Cấu hình ghi đè chỉ gắn `ca.crt` vào Core qua `PROVIDER_CA_FILE`.
Kết nối các nhà cung cấp vào mạng biệt lập `providers` với bí danh tương ứng.

[Cơ chế kết nối nhà cung cấp](../src/modules/capability/execution/provider-network.mjs) áp dụng các quy tắc sau.

- Origin phải khớp chính xác và dùng HTTPS. Đường dẫn trong manifest dài tối đa 256 ký tự.
  Mỗi đoạn chỉ chứa chữ cái, chữ số, `_` hoặc `-`. Chuyển hướng, truy cập vượt thư mục bằng ký tự
  mã hóa, truy vấn và phân đoạn đều bị từ chối.
- Kiểm tra mọi kết quả DNS và cố định địa chỉ được chấp thuận đầu tiên, giữ nguyên tên máy chủ và SNI.
  Chính sách công khai chặn các đích riêng và đích dành cho mục đích đặc biệt. Chính sách nội bộ chỉ
  cho phép địa chỉ IPv4 theo RFC 1918 hoặc IPv6 unique-local, với TLS đã xác minh và chứng chỉ khớp tên,
  do CA của người vận hành cấp.
- Origin nội bộ không được trùng với origin công khai hoặc dùng cho kiểm thử. Hệ thống vẫn chặn địa chỉ
  loopback, link-local, NAT cấp nhà mạng và các đích cung cấp siêu dữ liệu.
- Dùng bộ tiêu đề cố định, một hạn chót chung cho phân giải DNS, kết nối và gửi yêu cầu, cùng giới hạn
  kích thước nội dung JSON. Hệ thống không chuyển tiếp thông tin xác thực hay tiêu đề của bên gọi
  và không dùng biến môi trường proxy. Trước khi mở socket, hệ thống kiểm tra thời hạn giữ chỗ và
  quyền Trust theo trạng thái hiện tại, rồi ghi kiểm toán việc gửi yêu cầu.

Các trạng thái gồm `accepted`, `running`, `succeeded`, `failed`, `auth_required`, `timed_out` và
`outcome_unknown`. Chỉ trạng thái thành công mới cho xem đầu ra. Nếu nhà cung cấp có thể đã nhận
yêu cầu nhưng phản hồi hoặc kết quả lưu bị mất, trạng thái là `outcome_unknown`. Các lỗi gồm
`invalid_execution_output`, `provider_failed` và `provider_authorization_required`.
Khi tiến trình bị mất, thao tác đọc sẽ đối soát và đặt công việc chưa bắt đầu thành `auth_required`
(hoặc `timed_out` nếu đã quá hạn). Công việc có thể đã được gửi chuyển thành `outcome_unknown`.
Trước hạn chót, chỉ bên khởi tạo ban đầu mới có thể gửi lại yêu cầu cho công việc chưa bắt đầu
để xác thực lại và dùng lại quy trình. Các lỗi gồm 403 `invoke_not_authorized`, 409
`execution_deadline_expired`, 409 `result_expired` và 429 `execution_capacity_exceeded`
(mặc định mỗi bộ thực thi có 1.000 lượt giữ chỗ còn hiệu lực).

## Phối hợp năng lực

Bật tính năng này riêng bằng `C4B_ENABLED=true` và các thiết lập origin công khai, nội bộ tương ứng.
Dùng [lược đồ kế hoạch phối hợp](contracts/composition-v1.schema.json).

| Phương thức | Đường dẫn | Tác vụ |
| --- | --- | --- |
| POST | `/v1/compositions` | Tạo kế hoạch và phiên bản nháp đầu tiên. Trả về 201. |
| POST | `/v1/compositions/{compositionId}/versions` | Thêm đúng phiên bản nháp được chỉ định. Trả về 201. |
| GET | `/v1/compositions/{compositionId}/versions/{version}` | Đọc phiên bản nếu có quyền. |
| PUT | `/v1/compositions/{compositionId}/versions/{version}` | Thay bản nháp bằng `If-Match`. |
| POST | `/v1/compositions/{compositionId}/versions/{version}/validate` | Kiểm tra bằng `{}` và `If-Match`. |
| POST | `/v1/compositions/{compositionId}/versions/{version}/publish` | Công bố bằng `{approvalId}` và `If-Match`. |
| POST | `/v1/compositions/{compositionId}/versions/{version}/deprecate` | Đánh dấu phiên bản không còn được khuyến nghị bằng `{reason}` và `If-Match`. |
| POST | `/v1/compositions/{compositionId}/versions/{version}/revoke` | Thu hồi vĩnh viễn bằng `{reason}` và `If-Match`. |

Để tạo kế hoạch, backend đã ghi danh cần `compositions.write`. Liên kết tài nguyên của bên sử dụng
là chủ sở hữu kế hoạch. Thay đổi bản nháp hoặc vòng đời cần `compositions.write`. Công bố cần
`compositions.publish`, kết quả kiểm tra đạt yêu cầu và quyết định độc lập từ người có `compositions.approve`.
Dùng lại `/v1/approvals` với `resourceType: "composition-version"`, ID kế hoạch, mã băm và bản sửa đổi,
người tạo và ứng dụng sở hữu. Thời hạn phê duyệt tối đa mười phút. Chủ sở hữu ứng dụng và người tạo
không thể phê duyệt. Bên công bố phải khác người phê duyệt, và người phê duyệt vẫn phải được bật.
Việc kiểm tra tăng số bản sửa đổi. Dùng ETag và bản sửa đổi mới khi phê duyệt.
Thay bản nháp sẽ xóa kết quả kiểm tra. Nội dung đã công bố là bất biến.

Kế hoạch gồm `compositionFormat: "1.0"`, tên, phiên bản chính xác, lược đồ đầu vào và đầu ra,
`deadlineMs` (100–60000) và 1–16 bước riêng biệt. Mỗi bước cố định đúng năng lực và mã băm tương ứng.
Đầu vào của bước đầu là `{source: "composition-input"}`. Các bước sau dùng
`{source: "step-output", stepId: "<immediately-previous-step>"}`. Phải chứng minh tính tương thích
ở mọi liên kết truyền toàn bộ giá trị, gồm cả đầu vào của kế hoạch và đầu ra cuối cùng. Nếu không
xác định được tính tương thích, bước kiểm tra thất bại. SQL yêu cầu tổng thời gian chờ tối đa của
các nhà cung cấp cộng thêm 300 ms cho mỗi bước phải nằm trong hạn chót của kế hoạch thực thi.
Vượt hạn trả về 422 `composition_deadline_exceeded`.

Gửi POST đến `/v1/capability-executions` với đúng `{target, input}` và `Idempotency-Key` dạng UUID.
Đích có dạng `{kind: "composition", compositionId, version, compositionDigest}`. Chỉ bên sử dụng
sở hữu kế hoạch mới được thực thi. Mỗi bước cần quyền gọi trực tiếp còn hiệu lực. Đặt chỗ, gửi lại
và xung đột lần lượt trả về 202/200/409. Mỗi bước có một ID thao tác cố định, một vé và tối đa một lần
thử. Mã băm đầu vào của các bước sau gắn với đầu ra đã chuẩn hóa của bước trước. Bản cấp quyền thay thế
không thể khôi phục bản cấp quyền đã dùng để đặt chỗ nếu quyền đó đã bị thu hồi.

| Chuyển tiếp | Bằng chứng bắt buộc / trạng thái kết quả |
| --- | --- |
| Đặt chỗ → đặt chỗ và liên kết trong bộ máy quy trình | `accepted`. Tuần tự hóa thao tác theo khóa, ghi kiểm toán, lưu bền vững dấu khởi chạy và đối chiếu chính xác quy trình. |
| Chuẩn bị → gửi yêu cầu → đổi vé | `running`. Cần bước hiện tại đang chờ, lượt giữ chỗ và quyền còn hiệu lực, vé khớp đúng nhà cung cấp và đầu vào. Ghi kiểm toán ý định gửi trước khi mở socket. Việc đánh dấu vé đã dùng diễn ra trong một giao dịch nguyên tử. |
| Đầu ra của bước | Đầu ra hợp lệ và vé đã được sử dụng. Tăng chỉ số đúng một đơn vị. Trạng thái chung vẫn là `running`. |
| Bộ máy quy trình hoàn tất | Mọi bước thành công và lịch sử Flowable tương ứng cho thấy quy trình hoàn tất bình thường. Ghi đầu ra cuối cùng và trạng thái `succeeded`. |
| Lỗi / quan sát trạng thái | `failed`, `timed_out`, `auth_required` hoặc `outcome_unknown`. Dừng gửi các bước sau và giữ lại bằng chứng. |
| Thay đổi trạng thái cuối | `succeeded`, `failed`, `timed_out`, `outcome_unknown` và trạng thái `cancelled` đã lưu không thể quay về trạng thái hoạt động hoặc chuyển lại sang thành công. |

- Flowable là bộ máy quy trình duy nhất. Core xác minh từng byte BPMN được tạo, tenant, định nghĩa và
  phiên chạy quy trình, khóa nghiệp vụ, hoạt động và chủ đề, ID lượt thực thi, mã băm đầu vào và các
  biến hạn chót. Bước nhận công việc không lọc theo tenant. Công việc không khớp có số lần thử lại bằng 0.
- Khi chưa rõ quy trình đã khởi chạy hay chưa, đối soát với dữ liệu đang chạy và lịch sử bằng dấu
  khởi chạy đã lưu và khóa nghiệp vụ duy nhất. Chỉ được liên kết đúng một phiên chạy quy trình.
  Nếu không, trả về 409 `execution_pending_reconciliation`. Không thử khởi chạy lần hai khi chưa
  xác minh kết quả lần đầu.
- Khởi động lại làm mất các lượt giữ chỗ. Khi quan sát trạng thái, hệ thống đánh dấu công việc chưa
  bắt đầu là `auth_required` (`timed_out` sau hạn chót) và công việc có thể đã gửi nhưng chưa hoàn tất
  là `outcome_unknown`. Gửi lại yêu cầu không thể khôi phục lượt giữ chỗ của kế hoạch phối hợp.
  Các bộ hẹn giờ theo hạn chót của BPMN tự dừng công việc.
- Core kết thúc các phiên chạy thất bại, mất lượt giữ chỗ hoặc đã quá hạn. Nếu chưa xác nhận được việc
  dọn dẹp, hệ thống trả về 503 `workflow_termination_unconfirmed`. Khi đọc trạng thái, hệ thống thử
  dọn dẹp lại và giữ nguyên kết quả đã lưu bền vững. Mất xác nhận hoàn tất có thể khiến kết quả không xác định.

## Lưu trữ và khôi phục

Các lược đồ `app_private`, `trust_private`, `execution_private` và `composition_private` dùng vai trò
`junctura_app_owner` không có quyền đăng nhập và bắt buộc áp dụng RLS theo tenant. Các vai trò API
`junctura_app_api`, `junctura_capability_api`, `junctura_trust_api`, `junctura_execution_api`,
`junctura_composition_api`, `junctura_subject_api` và `junctura_audit_api` gọi các RPC do chủ sở hữu
kiểm soát. Các vai trò này không truy cập bảng riêng. Core ký các xác nhận. Ứng dụng không nhận
thông tin xác thực SQL hay PostgREST.

Các bản chuyển đổi cơ sở dữ liệu liên quan gồm 003 (quyền của ứng dụng), 004 (subject của tài nguyên),
005 (kiểm toán được bảo vệ), 006 (sổ đăng ký), 007–009 (Trust và tra cứu), 010–011 (thực thi và kiểm tra
sổ đăng ký), 012–017 (quyền và hoàn tất kế hoạch phối hợp), 018 (niêm phong kiểm toán), 019 (đồ thị Trust),
020 (truy cập theo mục đích và subject), 021 (sự đồng ý và truy cập khẩn cấp).
Chạy `docker compose run --rm data-migrate` từ bản mã nguồn hiện tại trước khi khởi động Core.
Trình chạy áp dụng các bản chuyển đổi còn chờ và đối chiếu nội dung theo từng byte của bản đã áp dụng,
danh mục và dấu vân tay quyền hạn. Tuân theo [quy tắc chuyển đổi cơ sở dữ liệu](DEVELOPING.md).
Sao lưu cùng lúc các lược đồ, phê duyệt, bản cấp quyền, bằng chứng về lượt thực thi, từng bước và vé,
cùng dữ liệu kiểm toán. Giữ nguyên vai trò, quyền sở hữu, ACL và RLS. Khi quay về phiên bản mã cũ,
giữ lại quyền hạn và lịch sử. Không có bản chuyển đổi ngược làm mất dữ liệu.
Xem [OPERATIONS.md](OPERATIONS.md).

## Kiểm chứng

Dùng môi trường phát triển Node 24 biệt lập, đã cấu hình các thành phần phụ thuộc và trình kiểm tra
hợp đồng. Chạy các bộ kiểm thử tích hợp **tuần tự** vì chúng dùng chung các thành phần phụ thuộc
và có thao tác khởi động lại. Kiểm thử mạng nhà cung cấp cần OpenSSL trên máy chủ.

```sh
npm run check
npm test
npm run check:docs
npm run check:contracts
npm run test:contract-validator
npm run test:applications
npm run test:capabilities
npm run test:compositions
npm run test:execution-ledger
npm run test:provider-network
npm run test:flowable-worker
npm run test:audit
npm run test:recovery
```

## Giới hạn

- Cấp quyền trực tiếp và thực thi chỉ áp dụng cho quyền backend trong cùng tenant. Hệ thống chưa hỗ trợ
  ủy quyền cho người dùng, chuyển tiếp giữa các tenant, danh mục công khai hay điểm cuối HTTP phân giải.
  Kiểm tra tính tương thích giữa các lược đồ chỉ chứng minh được cấu trúc.
- Thực thi yêu cầu `sideEffects.kind: "none"` và `preconditions.approval: "none"`. Vi phạm trả về 422
  `unsupported_execution_precondition`. Hệ thống chưa hỗ trợ phê duyệt từng lượt gọi, URL hay BPMN
  tùy ý của nhà cung cấp, thử lại, hủy qua giao diện công khai hoặc tiếp tục thực thi trong trường hợp
  tổng quát. Kế hoạch phối hợp không nhận ngữ cảnh.
- Lượt giữ chỗ thuộc về một tiến trình Core. Hệ thống chưa hỗ trợ định tuyến HA, tự động làm mới
  thông tin xác thực khi không có người giám sát, hoặc dùng quản trị viên hay tài khoản dịch vụ thay thế.
  Kế hoạch phối hợp chỉ được khôi phục khi có thao tác quan sát trạng thái. Hệ thống không quét khi
  khởi động lại hay tự động tiếp tục. Các bản ghi chưa được quan sát có thể vẫn mang trạng thái hoạt động.
- Bên khởi tạo đã bị thu hồi quyền không thể đọc hoặc hoàn tất bản ghi. Một số bản ghi có thể chưa đạt
  trạng thái cuối. Nếu thiếu lịch sử hoặc có nhiều bản ghi lịch sử khớp, cần điều tra.
- Hạn chót và đối soát bộ hẹn giờ không có bảo đảm thời gian thực cứng. Kết quả được lưu ít nhất 24 giờ.
  Hệ thống không tự động xóa dữ liệu hoặc tái sử dụng khóa chống lặp. Hãy giữ lại các bản ghi đánh dấu đã xóa.
- Nhà cung cấp phải tuân thủ quy trình đổi vé và các cam kết về tác dụng phụ. Core không thể xác minh
  hành vi bên ngoài, bảo đảm tác dụng phụ xảy ra đúng một lần hay kiểm chứng subject do bên sử dụng
  khai báo có chính xác hay không. Nhà cung cấp phải kiểm tra đầu vào theo subject và mục đích đã khai báo.
- Đình chỉ hoặc thu hồi ứng dụng chặn bên sử dụng tra cứu, gọi năng lực và dùng v2. Chủ sở hữu và
  người có quyền công bố vẫn quản lý được sổ đăng ký. Thao tác này không vô hiệu hóa máy khách OAuth
  hay thay đổi quyền truy cập chung vào các bản ghi cũ. Không có API để chuyển quyền sở hữu hoặc xóa
  vật lý. Siêu dữ liệu đã trả về không thể thu hồi.
- Vẫn cần người vận hành cơ sở dữ liệu và máy chủ đáng tin cậy. Chỉ khôi phục `junctura_data` sẽ thiếu
  dữ liệu danh tính, lịch sử bộ máy quy trình và dữ liệu đối tượng. Dùng `npm run backup`/`restore`
  cho tất cả kho dữ liệu.


### Rà soát truy cập ngoại lệ

Dùng `context.exceptionalAccess: true` với ngữ cảnh, chủ thể và lý do đã được xác minh.
Core ghi một tác vụ rà soát sau khi nhà cung cấp đổi vé truy cập. Người có quyền `audit.read`
và là thành viên nhóm rà soát đã cấu hình có thể liệt kê tác vụ tại `GET /v1/exceptional-accesses`.
Để ghi kết quả, gửi quyết định `valid` hoặc `invalid` kèm lý do đến
`POST /v1/exceptional-accesses/{executionId}/review`. Nếu cùng người rà soát gửi lại quyết định
giống hệt, hệ thống trả về xác nhận ban đầu.

Người vận hành liên kết mỗi tenant với một nhóm đang hoạt động trong dịch vụ thư mục qua
`app_private.exceptional_review_groups`. Liên kết này áp dụng cho mọi tác vụ trong tenant đó.
Cờ ngữ cảnh `emergency`, tuyến `/v1/emergency-accesses` và tuyến rà soát tương ứng vẫn khả dụng
trong một bản phát hành. Liên kết rà soát mới và cũ dùng chung trạng thái cuối.
