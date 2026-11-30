<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Nâng cấp ứng dụng Tầng 3 từ 0.2.0 lên 0.3.0

Tài liệu này dành cho các ứng dụng Tầng 3 đang chạy trên Junctura Core `v0.2.0`.
Nó liệt kê các thay đổi phá vỡ hoặc cần chú ý giữa tag `v0.2.0` và `HEAD` của
nhánh phát hành `0.3.0`, kèm ví dụ request, cách sửa trong ứng dụng và lỗi thường gặp.

Nguồn đối chiếu: `git log v0.2.0..HEAD`, mục `0.3.0` trong
[CHANGELOG](../CHANGELOG.md), các migration `030`–`078` trong `infra/postgres/`,
và diff của [Foundation OpenAPI](contracts/foundation-api.openapi.json) cùng
[Capability OpenAPI](contracts/capability-api-v1.openapi.json) giữa hai tag.

> Đọc kỹ mục 1–8 trước khi nâng cấp. Mục 9 là thay đổi cộng thêm, không bắt buộc
> ứng dụng phải dùng ngay, nhưng cần biết để tránh hiểu sai hợp đồng; mục 10 là
> checklist smoke test.

## 0. Tóm tắt nhanh

| Nhóm | Trạng thái trên 0.3.0 | Ảnh hưởng tới ứng dụng 0.2.0 |
| --- | --- | --- |
| Ủy quyền người dùng qua ứng dụng | Bắt buộc dùng `POST /v1/token-exchange` nếu ứng dụng gọi Core thay mặt người dùng | Ứng dụng chỉ dùng token backend thì vẫn chạy; luồng người dùng cần thêm bước đổi token |
| Cách ly bản ghi/tệp theo đơn vị | `resource_unit` trên bản ghi và tệp; RLS bổ sung | Bản ghi cũ chưa gán đơn vị sẽ vô hình với token có đơn vị; khóa duy nhất đổi phạm vi |
| Đồng thuận theo đơn vị nhận | `recipientUnit` thay cho hoặc bổ sung `consumerAppId` | Ứng dụng tạo đồng thuận theo app cũ vẫn được giữ; đồng thuận mới nên theo đơn vị |
| Quy trình BPMN | Tenant tự đăng qua API; Core không còn deploy sẵn quy trình nghiệp vụ | Cài mới không có quy trình mặc định; phải publish và gắn policy đơn vị |
| Hoàn thành tác vụ quy trình | Bắt buộc `taskId` cho quy trình nghiệp vụ; trả `202` chờ xác nhận | Request `{}` cũ chỉ còn dùng cho checkpoint kỹ thuật |
| Danh sách/tổng hợp execution | Có `GET /v1/workflows/executions` cho người tham gia và `:aggregate` | Trả về hình dạng case khác với danh sách quản trị cũ |
| Route | Không xoá path nào giữa hai tag | `/v1/emergency-accesses*` thành alias deprecated của `/v1/exceptional-accesses*` |
| Mã lỗi | Nhiều mã 403/409/422/429 mới | Ứng dụng nên xử lý theo `error`, không chỉ theo HTTP status |

## 1. Token exchange và ủy quyền ứng dụng–người dùng

### Trước 0.3.0

Ứng dụng backend dùng token dịch vụ của chính mình, hoặc chuyển tiếp token đăng
nhập của người dùng. Core chưa có khái niệm assignment theo đơn vị và chưa có
đường đổi token dành riêng cho ứng dụng.

### Sau 0.3.0

Ứng dụng đã đăng ký gửi token dịch vụ của mình và token đăng nhập của người dùng
tới `POST /v1/token-exchange`. Core kiểm tra:

- token dịch vụ thuộc ứng dụng đang hoạt động, có enrollment còn hiệu lực;
- token người dùng được cấp cho **cùng client và cùng tenant** với ứng dụng;
- người dùng có assignment hiện tại cho ứng dụng trong đơn vị được chọn;
- nếu token dịch vụ ghi đơn vị thì đơn vị đó phải trùng đơn vị được chọn.

Kết quả là bearer ngắn hạn (tối đa 60 giây, không có refresh token) mang danh tính
người dùng trong `sub`, ứng dụng trong `act`, cùng tenant và đơn vị đã chọn. Các
request ghi cần `core-writer` trong **cả hai** token đầu vào.

```http
POST /v1/token-exchange
Authorization: Bearer <service-account-access-token>
Content-Type: application/json

{"subjectToken":"<user-login-access-token>"}
```

```json
{"access_token":"<delegated-token>","token_type":"Bearer","expires_in":60}
```

Bearer trả về dùng được cho:

- `GET /v1/identity`;
- `GET /v1/search`;
- các route yêu cầu đồng thuận tài nguyên của người yêu cầu;
- các route `/v2/data*`, `/v2/data-schemas*`, `/v2/data-masking*`, `/v2/objects*`
  trong phạm vi assignment hiện tại;
- các route thực thi một năng lực (C4A).

Token này **không** mở danh sách quản trị tenant, không thay đổi quyền quản trị và
không dùng được cho tác vụ quy trình trực tiếp.

Với realm Keycloak hiện có, phải bật Standard Token Exchange, thêm client role và
audience mapper cho `junctura-core` theo `infra/keycloak/realm.json`. Thiếu cấu
hình này, token exchange trả `403 delegation_not_allowed` hoặc `503
identity_unavailable` dù ứng dụng đã đăng ký.

### Cách sửa trong ứng dụng

1. Thêm endpoint backend nhận token đăng nhập từ phiên người dùng và đổi sang
   bearer ủy quyền; không đưa token ủy quyền xuống trình duyệt nếu không cần.
2. Cache token theo người dùng/phiên và làm mới trước khi hết 60 giây bằng cách
   đổi lại từ token đăng nhập còn hiệu lực.
3. Gọi Core bằng bearer ủy quyền cho thao tác của người dùng; giữ token dịch vụ
   cho thao tác backend thuần túy.
4. Bảo đảm người dùng có assignment `viewer`/`editor`/`manager` trong đơn vị và
   ứng dụng có `deploymentUnits` nếu dùng cách ly theo đơn vị (mục 2).

### Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `401 invalid_token` | Token đầu vào hết hạn, sai issuer/audience, hoặc token người dùng không cùng client/tenant | Đăng nhập lại và kiểm tra client đăng nhập của ứng dụng |
| `403 delegation_not_allowed` | Cặp token không hợp lệ, ứng dụng bị treo/thu hồi, hoặc người dùng không còn assignment | Kiểm tra trạng thái ứng dụng, enrollment, assignment và đơn vị |
| `403 not_assigned_to_app` | Người dùng chưa được gán cho ứng dụng trong đơn vị được chọn | Tạo assignment đúng `targetType`, `target`, `role` rồi lấy token mới |
| `403 unit_mismatch` | Token dịch vụ ghi đơn vị khác đơn vị được chọn | Đặt thuộc tính `junctura_unit` của service account trùng đơn vị |
| `403 capability_not_granted` | Thiếu role ghi hoặc thiếu grant invocation | Cấp quyền ghi/grant đúng rồi đổi token mới |
| `503 identity_unavailable` | Keycloak không sẵn sàng | Thử lại có backoff; không coi là lỗi quyền |

## 2. Cách ly bản ghi và tệp theo `resource_unit` (migration 048)

### Trước 0.3.0

Bản ghi `/v2/data` và tệp `/v2/objects` được cách ly theo tenant và ứng dụng sở
hữu. Chưa có cột đơn vị trên dữ liệu, chưa có RLS theo đơn vị và khóa duy nhất chỉ
tính trong phạm vi ứng dụng.

### Sau 0.3.0

Migration `048` thêm `resource_unit` vào `core.app_records` và
`app_private.resource_objects`, đồng thời thêm policy RLS bắt buộc:

- token có đơn vị chỉ thấy bản ghi/tệp có cùng `resource_unit`;
- token không có đơn vị (backend chưa phân vùng, hoặc backend của ứng dụng đã
  phân vùng nhưng chỉ dùng phạm vi toàn ứng dụng) vẫn thấy hàng có `resource_unit`
  là `NULL`;
- ứng dụng đã khai báo `deploymentUnits`: token có đơn vị phải nằm trong danh
  sách đó. Token backend không đơn vị chỉ thấy và ghi phạm vi toàn ứng dụng
  (`resource_unit` NULL), không thấy hàng của bất kỳ đơn vị nào; route cần đơn vị
  như thực thi quy trình hoặc năng lực vẫn trả `unit_mismatch`;
- khóa duy nhất của bản ghi đổi thành
  `(tenant_id, owner_app_id, collection, resource_unit, unique_key_value)`;
  hai đơn vị có thể dùng cùng một khóa duy nhất;
- con trỏ phân trang, truy vấn và tổng hợp đều gắn với đơn vị của người gọi.

Hệ quả quan trọng: **hàng cũ có `resource_unit = NULL` sẽ không hiện với token có
đơn vị**. Core không tự đoán đơn vị cho dữ liệu cũ.

### Trước/sau ở mức request

Trước, ứng dụng backend tạo bản ghi mà không cần đơn vị:

```http
POST /v2/data/ho-so
Authorization: Bearer <backend-token>
Content-Type: application/json

{"data":{"reference":"A-01","status":"draft"}}
```

Sau, thao tác của người dùng dùng bearer ủy quyền đã chọn đơn vị; không gửi đơn vị
trong body hay header:

```http
POST /v2/data/ho-so
Authorization: Bearer <delegated-token>
Content-Type: application/json
Idempotency-Key: 6f1c2f7e-6f8a-4f2b-9c4e-2a1b3c4d5e6f

{"data":{"reference":"A-01","status":"draft"}}
```

Bản ghi được gắn `resource_unit` từ claim của token. Đọc bản ghi bằng token của
đơn vị khác trả `404`; ghi vào bản ghi của đơn vị khác bị từ chối.

### Cách sửa trong ứng dụng

1. Khai báo `ownerUnit` và `deploymentUnits` cho ứng dụng bằng
   `PATCH /v1/applications/{appId}` nếu ứng dụng cần phân vùng theo đơn vị.
2. Tạo assignment cho người dùng hoặc nhóm trong từng đơn vị.
3. Đặt thuộc tính `junctura_unit` cho service account nếu backend cần gọi trực
   tiếp trong một đơn vị cụ thể.
4. Rà soát dữ liệu cũ trước khi chuyển sang token có đơn vị. Đội vận hành phải lập
   bản đồ đơn vị rõ ràng cho từng hàng `NULL` và chạy sau khi đã sao lưu; Core không
   có API tự gán lại đơn vị. Ví dụ rà soát (không chạy trực tiếp trên production):

```sql
-- Chỉ dùng sau khi đã xác nhận chủ sở hữu và đơn vị cho từng hàng.
UPDATE core.app_records
SET resource_unit = 'unit-a'
WHERE tenant_id = 'tenant-a'
  AND owner_app_id = '<app-uuid>'
  AND resource_unit IS NULL;

UPDATE app_private.resource_objects
SET resource_unit = 'unit-a'
WHERE tenant_id = 'tenant-a'
  AND owner_app_id = '<app-uuid>'
  AND resource_unit IS NULL;
```

5. Kiểm tra lại bằng chính token của từng đơn vị: đọc, ghi, tìm kiếm, xuất dữ liệu
   và tải tệp. Nhớ rằng dữ liệu đã gán đơn vị sẽ không còn thấy bởi backend không
   có đơn vị.

### Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `403 unit_mismatch` | Token chọn đơn vị không hợp lệ hoặc tài nguyên thuộc đơn vị khác | Chọn đúng đơn vị từ assignment; không gửi đơn vị trong body |
| `404` khi đọc bản ghi cũ | Hàng có `resource_unit` là `NULL` | Lập bản đồ đơn vị và cập nhật có kiểm soát |
| `403 not_assigned_to_app` | Người dùng không có assignment trong đơn vị | Tạo assignment và đổi token mới |
| `409 unique_key_conflict` | Khóa duy nhất đã tồn tại **trong cùng đơn vị** | Đọc bản ghi hiện có hoặc dùng khóa khác |
| `409 resource_conflict` | Ứng dụng/đơn vị đang ở trạng thái chờ đồng bộ | Chờ worker đồng bộ rồi thử lại |
| `422 schema_violation` | Dữ liệu không khớp schema đã đăng ký | Sửa trường theo `issues` rồi gửi lại |

## 3. Đồng thuận theo đơn vị nhận (migration 052, 053, 067)

### Trước 0.3.0

Đồng thuận năng lực gắn với `consumerAppId`. Chưa có đồng thuận tài nguyên theo
đơn vị nhận và chưa có luồng yêu cầu/đồng ý giữa người dùng với đơn vị.

### Sau 0.3.0

Có hai loại đồng thuận, đều hướng tới **đơn vị nhận**:

1. **Đồng thuận năng lực**: `POST /v1/me/consents` nhận `recipientUnit` thay cho
   `consumerAppId`; kiểu theo app cũ vẫn được chấp nhận cho ứng dụng đang hoạt
   động. Đồng thuận theo đơn vị cần người dùng có `subjectId` đã được xác minh
   (migration 036, 038) và áp dụng cho từng ứng dụng được duyệt gọi năng lực đó
   thay mặt người dùng có assignment trong đơn vị.
2. **Đồng thuận tài nguyên**: người dùng đồng ý cho một đơn vị đọc một bản ghi hoặc
   một phiên bản tệp cụ thể. Đơn vị nhận đọc bằng bearer ủy quyền của ứng dụng đang
   được gán cho người đọc trong đơn vị đó.

```http
POST /v1/me/consents
Authorization: Bearer <user-login-token>
Idempotency-Key: 2b7c9e10-3d4f-4a5b-8c6d-7e8f9a0b1c2d
Content-Type: application/json

{
  "recipientUnit": "unit-b",
  "capabilityId": "urn:junctura:capability:11111111-1111-4111-8111-111111111111:tra-cuu",
  "purposes": ["review"],
  "expiresAt": "2030-01-01T00:00:00Z"
}
```

```http
POST /v1/me/resource-consents
Authorization: Bearer <user-login-token>
Idempotency-Key: 3c8d0f21-4e5a-4b6c-9d7e-8f9a0b1c2d3e
Content-Type: application/json

{
  "resourceType": "record",
  "resourceId": "44444444-4444-4444-8444-444444444444",
  "recipientUnit": "unit-b",
  "purpose": "Review the selected record"
}
```

Người dùng cũng có thể **đề nghị** đơn vị cấp đồng thuận. Ứng dụng gửi yêu cầu
bằng bearer ủy quyền của người đề nghị; người dùng quyết định bằng token đăng nhập
của chính họ:

```http
POST /v1/resource-consent-requests
Authorization: Bearer <delegated-token>
Content-Type: application/json

{"resourceType":"record","resourceId":"44444444-4444-4444-8444-444444444444",
 "purpose":"Review the selected record","expiresAt":"2030-01-01T00:00:00Z"}
```

```http
GET  /v1/resource-consent-requests/{requestId}
POST /v1/resource-consent-requests/{requestId}/cancel
GET  /v1/me/resource-consent-requests
POST /v1/me/resource-consent-requests/{requestId}/accept
POST /v1/me/resource-consent-requests/{requestId}/decline
```

### Cách sửa trong ứng dụng

1. Thay `consumerAppId` bằng `recipientUnit` cho đồng thuận năng lực mới; giữ
   `consumerAppId` chỉ khi cần tương thích với grant cũ.
2. Bảo đảm người dùng có subject binding trước khi gọi các route `/v1/me/*`.
3. Với đồng thuận tài nguyên, tạo đồng thuận trước rồi đọc bằng token ủy quyền của
   người đọc trong đúng đơn vị nhận.
4. Khi đơn vị bị xoá hoặc chuyển sang trạng thái xoá, đồng thuận đang hiệu lực bị
   thu hồi; ứng dụng phải xử lý lại và không cache kết quả đọc.
5. Không dùng đồng thuận để thay thế quyền đọc thông thường: danh sách, tìm kiếm và
   ghi vẫn theo quyền của ứng dụng/đơn vị.

### Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `403 verified_subject_required` | Token không có `subjectId` đã xác minh | Đăng nhập bằng tài khoản đã gắn binding, hoặc nhờ vận hành tạo binding |
| `403 consent_missing` | Không có đồng thuận khớp đơn vị/năng lực/mục đích | Tạo đồng thuận mới hoặc kiểm tra lại đơn vị nhận |
| `403 consent_revoked` / `403 consent_expired` | Đồng thuận đã bị thu hồi hoặc hết hạn | Xin đồng thuận mới; không thử lại vô hạn |
| `409 consent_request_already_pending` | Đã có yêu cầu cùng tài nguyên, đơn vị, mục đích | Dùng lại `requestId` đang chờ |
| `409 consent_request_not_pending` | Yêu cầu đã được xử lý/huỷ | Đọc trạng thái trước khi quyết định |
| `409 consent_request_target_changed` | Phiên bản tệp hoặc đơn vị nhận đã thay đổi | Tạo yêu cầu mới với tài nguyên hiện tại |
| `404 not_found` | Đơn vị chưa được xác nhận hoặc năng lực không công khai | Kiểm tra danh mục đơn vị và trạng thái công bố |

## 4. Quy trình BPMN do tenant đăng

### Trước 0.3.0

Core ship sẵn một số quy trình nghiệp vụ mẫu trong image và deploy chúng khi khởi
động. Ứng dụng có thể bắt đầu các definition mặc định mà không cần publish.

### Sau 0.3.0

Core **không còn deploy sẵn quy trình nghiệp vụ**. Thư mục mặc định
`infra/workflows` rỗng; chỉ còn quy trình kỹ thuật `junctura_checkpoint` (và
`junctura_c4a_single` do runtime năng lực tự deploy khi thực thi). Quy trình
nghiệp vụ do tenant tự đăng:

```http
POST /v1/workflows/definitions
Authorization: Bearer <console-admin-token>
Idempotency-Key: 0f1e2d3c-4b5a-4968-8776-655443322110
Content-Type: application/json

{"xml":"<definitions ...><process id=\"process_a\" name=\"Quy trình A\" isExecutable=\"true\">...</process></definitions>"}
```

Chỉ tài khoản quản trị trực tiếp của tenant mới đăng được: role `console-admin` của
client `junctura-console` cộng `core-writer`, không có actor ủy quyền. Request
không được chứa tenant; tenant lấy từ danh tính đã xác minh.

Sau khi deploy, vận hành phải gắn policy cho **đúng definition version**:
`default_unit`, `allowed_units`, và mọi user task phải có
`flowable:candidateGroups`. Không có policy thì quy trình nghiệp vụ không nhận
start. Đây là bước vận hành có chủ đích; không có route công khai để sửa policy.

### Cách sửa trong ứng dụng

1. Đóng gói file BPMN trong repo ứng dụng, không dựa vào `src/modules/workflow/definitions/`.
2. Gọi `POST /v1/workflows/definitions` bằng phiên quản trị tenant; dùng
   `Idempotency-Key` UUID và giữ nguyên XML khi retry.
3. Ghi lại `definitionId` trả về; dùng đúng ID đó khi start.
4. Phối hợp vận hành gắn policy đơn vị và nhóm ứng viên cho version mới.
5. Khi đổi XML, publish bằng key mới; engine tạo version mới. Đừng sửa file đã deploy.
6. Chỉ dùng `junctura_checkpoint` cho kiểm tra kỹ thuật, không dùng cho nghiệp vụ.

### Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `403 operator_required` | Không phải quản trị tenant trực tiếp | Dùng phiên `console-admin` của đúng tenant |
| `403 delegation_not_allowed` | Dùng token ủy quyền để publish | Publish bằng phiên quản trị trực tiếp |
| `403 write_forbidden` | Thiếu `core-writer` | Cấp role ghi và lấy token mới |
| `400 definition_invalid` | Vi phạm policy BPMN (namespace, service task, điều kiện, nhóm ứng viên…) | Sửa XML theo danh sách `problems` |
| `409 idempotency_conflict` | Cùng key nhưng XML khác | Dùng key mới cho nội dung mới |
| `409 deployment_pending_reconciliation` | Request khác đang giữ key | Chờ đối soát rồi retry cùng key |
| `400 invalid_query` | Gửi query string không được phép | Bỏ query string |
| `503 workflow_unavailable` | Engine/DB không sẵn sàng | Thử lại có backoff |

## 5. Quy trình liên đơn vị và danh sách/tổng hợp execution

### Trước 0.3.0

Start và đọc execution chỉ theo tenant. Danh sách execution là danh sách quản trị
theo tenant; chưa có khái niệm người tham gia, đơn vị gửi/nhận, `caseId` hay tổng
hợp theo trạng thái/đơn vị.

### Sau 0.3.0

Ứng dụng có thể start **thay mặt người dùng** qua token ủy quyền, với điều kiện:

- có policy vận hành cho đúng
  `(tenant, app, oauth client, definition version, sender unit)`;
- người gửi là thành viên nhóm `sender_group` trong đơn vị gửi;
- đơn vị mặc định và mọi `taskUnits` nằm trong `allowed_units` và trong
  `deploymentUnits` của ứng dụng;
- mọi nhóm ứng viên của task được định tuyến tồn tại, đã xác nhận và không chờ xoá;
- cả hai token đầu vào có quyền ghi.

```http
POST /v1/workflows/executions
Authorization: Bearer <delegated-token>
Idempotency-Key: 7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d
Content-Type: application/json

{
  "definitionId": "process_a:1:42",
  "input": {"reference": "REF-0001"},
  "unit": "unit-a",
  "taskUnits": {"review": "unit-b"},
  "dueInDays": 5
}
```

`dueInDays` (1–90) chỉ dành cho bearer ủy quyền; caller trực tiếp dùng `dueAt` tuyệt
đối. `dueAt` và `dueInDays` loại trừ nhau. Request không được cung cấp tenant, ứng
dụng, đơn vị gửi hay nhóm gửi để dùng làm thẩm quyền.

Đọc execution:

```http
GET /v1/workflows/executions?limit=20&status=running
GET /v1/workflows/executions/{executionId}
GET /v1/workflows/executions/{executionId}/history
GET /v1/workflows/executions:aggregate?groupBy=status&groupBy=senderUnit&from=2026-11-01T00:00:00Z&to=2026-12-01T00:00:00Z
```

Với bearer ủy quyền, `GET /v1/workflows/executions` trả về **case** mà người gọi
tham gia, sắp xếp mới nhất trước. Mỗi case có `caseId`, `executionId`,
`definition.id/key/name/version`, `status`, `dueAt`, `senderUnit`, `receiverUnit`,
`startedAt`, `updatedAt`; không trả input thô. `caseId` ổn định giữa người gửi và
người nhận, và giữ nguyên khi replay.

`GET /v1/workflows/executions:aggregate` trả:

```json
{
  "rows": [{"status": "running", "senderUnit": "unit-a", "count": 2}],
  "total": 2,
  "source": {"resource": "workflow_executions", "scope": "delegated-participant",
    "tenantId": "tenant-a", "appId": "11111111-1111-4111-8111-111111111111",
    "groupBy": ["status", "senderUnit"], "from": "2026-11-01T00:00:00.000Z",
    "to": "2026-12-01T00:00:00.000Z", "status": null, "definitionKey": null},
  "generatedAt": "2026-11-30T10:00:00.000Z"
}
```

Tối đa 1.000 nhóm và 10.000 hàng delegated; vượt giới hạn trả
`400 invalid_query` hoặc `400 workflow_aggregate_too_large` với danh sách quản trị.
Nếu người gọi không còn là người tham gia, kết quả rỗng; không rò dữ liệu của đơn vị
khác.

### Cách sửa trong ứng dụng

1. Thêm màn hình danh sách công việc theo case, dùng `caseId` làm khóa hiển thị và
   liên kết chi tiết/history.
2. Đọc đơn vị gửi/nhận từ response; không suy ra từ input.
3. Gọi aggregate với `groupBy` cố định và lưu `source` để tái lập báo cáo.
4. Không dùng danh sách quản trị tenant cho người dùng cuối; kiểm tra bearer là
   token ủy quyền và người dùng có assignment.
5. Xử lý đơn vị bị xoá: policy, assignment và membership được kiểm tra lại mỗi
   request; người dùng có thể mất quyền ngay lập tức.

### Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `403 workflow_unit_required` | Token thiếu đơn vị đã xác minh | Dùng token ủy quyền có đơn vị hoặc assignment đúng |
| `403 delegation_not_allowed` | Bearer ủy quyền không đủ điều kiện cho quy trình này | Kiểm tra app, client, assignment, nhóm gửi và policy |
| `404` khi đọc case | Người gọi là người ngoài cuộc hoặc dữ liệu legacy không có delegated ownership | Chỉ hiển thị case người dùng tham gia; không fallback sang tenant |
| `409 execution_pending_reconciliation` | Lần start trước chưa xác định được kết quả | Retry cùng key; không tạo key mới cho cùng payload |
| `422 idempotency_key_reused` | Cùng key với payload khác | Dùng key mới cho payload mới |
| `400 invalid_query` | Tham số list/aggregate ngoài tập đóng | Chỉ dùng `limit`, `status`, `caseId`, `cursor`, `groupBy`, `from`, `to`, `definitionKey` |
| `503 workflow_unavailable` | Engine hoặc DB không sẵn sàng | Thử lại có backoff |

## 6. Route đổi tên, route mới và thay đổi hình dạng response

### Không có path bị xoá

Giữa `v0.2.0` và `HEAD`, không có path hay method nào bị xoá khỏi hai hợp đồng
OpenAPI. Các thay đổi route là bổ sung hoặc đổi tên có alias.

### Đổi tên

| 0.2.0 | 0.3.0 | Ghi chú |
| --- | --- | --- |
| `GET /v1/emergency-accesses` | `GET /v1/exceptional-accesses` | Route cũ vẫn tồn tại nhưng `deprecated: true` |
| `POST /v1/emergency-accesses/{executionId}/review` | `POST /v1/exceptional-accesses/{executionId}/review` | Route cũ deprecated |
| (không có trong 0.2.0) | `POST /v1/me/exceptional-accesses/{id}/feedback` | 0.3.0 thêm route này; alias `POST /v1/me/emergency-accesses/{id}/feedback` cũng được thêm nhưng `deprecated` |
| `POST /v1/audit-events/verify` | giữ nguyên | Thêm `GET /v1/audit-events:export` và `POST /v1/audit-events` |
| Danh sách execution quản trị | thêm `GET /v1/workflows/executions:aggregate` | Action suffix mới, không thay route cũ |

Các `operationId` sau đổi tên dù path giữ nguyên. Nếu ứng dụng sinh client từ
OpenAPI, cần sinh lại; nếu gọi HTTP trực tiếp thì không ảnh hưởng:

| Path | operationId cũ | operationId mới |
| --- | --- | --- |
| `GET /v1/identity` | `getIdentity` | `getVerifiedIdentity` |
| `GET /v2/data/{collection}` | `v2ListRecords` | `listFilteredRecords` |
| `POST /v2/data/{collection}` | `v2CreateRecord` | `createVersionedRecord` |
| `GET /v2/data/{collection}/{id}` | `v2GetRecord` | `getVersionedRecord` |
| `PATCH /v2/data/{collection}/{id}` | `v2ReplaceRecordData` | `replaceVersionedRecord` |
| `DELETE /v2/data/{collection}/{id}` | `v2DeleteRecord` | `deleteVersionedRecord` |
| `POST /v2/objects` | `v2UploadObject` | `uploadObjectWithMetadata` |
| `PUT /v2/objects/{id}` | `v2PutObject` | `replaceObjectWithMetadata` |
| `POST /v2/resource-shares` | `createReadShare` | `shareResourceWithAppOrGroup` |
| `POST /v1/workflows/executions` | `startWorkflow` | `startWorkflowWithDeadlines` |
| `GET /v1/workflows/executions/{executionId}` | `getWorkflow` | `getWorkflowWithDeadline` |
| `POST /v1/workflows/executions/{executionId}/complete` | `completeWorkflow` | `completeWorkflowTask` |
| `DELETE /v1/workflows/executions/{executionId}` | `cancelWorkflow` | `cancelWorkflowWithPendingCheck` |
| `GET /v1/audit-events` | `listAuditEvents` | `queryAppAuditEvents` |
| `GET /v1/me/consents` | `listSubjectConsents` | `listConsentsBySubjectId` |
| `POST /v1/me/consents` | `createSubjectConsent` | `createConsentBySubjectId` |
| `POST /v1/me/consents/{consentId}/revoke` | `revokeSubjectConsent` | `revokeConsentBySubjectId` |
| `GET /v1/me/data-access` | `getSubjectAccessLog` | `listSubjectAccessEvents` |

### Thay đổi hình dạng response cần chú ý

- **Bản ghi v2**: compatibility mode (mặc định) vẫn trả hình dạng cũ cho create
  không key, read và replace; create có key hoặc strict mode trả thêm `version`.
  `GET /v2/data/{collection}/{id}` và write trả `ETag` mạnh. Nếu bật
  `STRICT_RECORD_WRITES=true`, create bắt buộc `Idempotency-Key`, replace/delete bắt
  buộc `If-Match`, và list mặc định chỉ trong app của người gọi kèm `version`.
  Đây là thay đổi phá vỡ nếu ứng dụng chưa gửi key/precondition.
- **Tệp v2**: response upload/replace thêm `recordRef` và `tags`. Client cũ chỉ đọc
  `id`/`size` vẫn dùng được nếu bỏ qua trường lạ; client kiểm tra schema chặt cần
  cập nhật. `Idempotency-Key` vẫn tùy chọn cho upload octet-stream.
- **Quyền đọc quản trị**: response có thể lược bỏ trường nhạy cảm chưa có quy tắc
  che; đừng giả định mọi trường luôn hiện.
- **Execution**: danh sách quản trị vẫn là `{items,limit}`; danh sách ủy quyền trả
  `{items,limit,nextCursor}` với hình dạng case. Đừng dùng chung một parser cho hai
  ngữ cảnh.
- **Lỗi**: cấu trúc là `{error, requestId}` (một số lỗi có `details`/`issues`);
  gateway có thể trả HTML. Luôn đọc `error` trước khi quyết định retry.

## 7. Mã lỗi mới và cách xử lý

Các mã dưới đây là mã mới trong 0.3.0 hoặc mã đã có nhưng nay xuất hiện ở nhiều
luồng hơn. Mã cũ vẫn giữ nguyên nghĩa trừ khi có ghi chú.

| Mã | HTTP | Khi nào | Cách xử lý |
| --- | --- | --- | --- |
| `not_assigned_to_app` | 403 | Thiếu assignment hiện tại | Tạo assignment, đổi token |
| `unit_mismatch` | 403 | Đơn vị không hợp lệ hoặc tài nguyên khác đơn vị | Chọn đúng đơn vị; không gửi đơn vị trong body |
| `capability_not_granted` | 403 | Thiếu role/grant cho thao tác | Cấp quyền rồi đổi token |
| `delegation_not_allowed` | 403 | Cặp token/ủy quyền không hợp lệ | Kiểm tra app, client, assignment, policy |
| `verified_subject_required` | 403 | Thiếu binding `subjectId` | Dùng tài khoản đã bind hoặc nhờ vận hành |
| `operator_required` | 403 | Publish BPMN không phải quản trị tenant | Dùng phiên `console-admin` |
| `workflow_unit_required` | 403 | Token thiếu đơn vị xác minh | Dùng token ủy quyền/assignment đúng |
| `task_group_required` | 403 | Không thuộc nhóm ứng viên của task | Làm mới inbox; giao cho thành viên nhóm |
| `consent_missing` | 403 | Không có đồng thuận khớp | Tạo/xin đồng thuận mới |
| `consent_revoked` / `consent_expired` | 403 | Đồng thuận bị thu hồi/hết hạn | Xin đồng thuận mới |
| `consent_request_already_pending` | 409 | Đã có yêu cầu trùng | Dùng lại `requestId` |
| `consent_request_not_pending` | 409 | Yêu cầu đã xử lý | Đọc trạng thái trước |
| `consent_request_target_changed` | 409 | Tài nguyên/đơn vị đã đổi | Tạo yêu cầu mới |
| `record_archived` | 409 | Sửa bản ghi đã lưu trữ | Chỉ đọc; không ghi |
| `unique_key_conflict` | 409 | Khóa duy nhất trùng trong đơn vị | Đọc bản ghi hiện có hoặc đổi khóa |
| `resource_conflict` | 409 | Xung đột tài nguyên/đơn vị/assignment | Đối soát trạng thái rồi thử lại |
| `limit_exceeded` | 409 | Tăng/giảm vượt biên | Dùng `field` để sửa |
| `task_conflict` | 409 | Chuyển trạng thái task không khả dụng | Làm mới execution/history |
| `task_claimed` | 409 | Task đang bị người khác giữ | Hiển thị `claimedBy`/`claimedUntil` |
| `task_already_completed` | 409 | Task đã hoàn thành | Làm mới inbox/history |
| `deployment_pending_reconciliation` | 409 | Key publish đang được giữ | Retry cùng key sau đối soát |
| `execution_pending_reconciliation` | 409 | Start chưa xác định kết quả | Retry cùng key |
| `precondition_failed` | 412 | `If-Match`/ETag đã cũ | Đọc lại bản ghi, hợp nhất, gửi lại |
| `precondition_required` | 428 | Thiếu `If-Match` hoặc batch `ifMatch` | Gửi precondition |
| `body_too_large` | 413 | Body vượt giới hạn | Giảm kích thước hoặc chia lô |
| `schema_violation` | 422 | Dữ liệu sai schema | Sửa theo `issues` |
| `unknown_action` | 422 | Audit action không có trong catalog | Đăng ký action trước khi gửi |
| `malware_detected` | 422 | Tệp nhiễm mã độc | Chọn tệp sạch |
| `idempotency_key_reused` | 422 | Key cũ gắn payload khác | Retry payload cũ hoặc dùng key mới |
| `locked` | 423 | Bản ghi đang bị khoá | Hiển thị `lockedBy`/`lockedUntil` |
| `rate_limited` | 429 | Vượt giới hạn tần suất | Tôn trọng `Retry-After`, backoff |
| `quota_exceeded` | 429 | Vượt hạn mức bản ghi/tệp | Dùng `quota` để giải phóng hoặc xin tăng |
| `quota_unmeasured` | 503 | Chưa đo xong dung lượng phiên bản | Thử lại sau khi worker đối soát |
| `staging_conflict` | 409 | Upload staging bị worker vô hiệu | Retry với key mới |
| `audit_export_too_large` | 400 | Export vượt 10.000 sự kiện | Thu hẹp khoảng thời gian |
| `invalid_cursor` | 400 | Cursor sai hoặc khác bộ lọc | Bắt đầu lại từ trang đầu |
| `invalid_schema` | 400 | Khai báo schema không hợp lệ | Sửa schema và đăng ký lại |
| `queue_forbidden` | 403 | Ứng dụng không có quyền hàng đợi | Kiểm tra cấu hình quyền |
| `queue_not_empty` | 409 | Xoá hàng đợi còn thư/dead letter | Xử lý hết thư trước |
| `queue_lease_lost` | 409 | Lease đã hết hoặc bị thu hồi | Không ack; xử lý lại theo lease mới |

## 8. Bảng migration 030–078 và ảnh hưởng

Các số `054`–`059` và `072` không tồn tại trong khoảng này; migration không cần
liên tục. Bảng dưới đây chỉ nêu thay đổi có thể ảnh hưởng tới ứng dụng.

| Migration | Nội dung chính | Ảnh hưởng ứng dụng |
| --- | --- | --- |
| 030 | Bản ghi có version, schema bộ sưu tập, chỉ mục, quyền đọc quản trị | Hình dạng response/ETag mới; strict mode tùy chọn |
| 031 | Truy vấn có chỉ mục, tổng hợp, cursor | Route list/aggregate mới; cursor gắn bộ lọc |
| 032 | Khoá độc quyền và tăng số nguyên nguyên tử | Mã `locked`, `limit_exceeded` |
| 033 | Upsert theo khóa duy nhất, batch | Route by-key/batch; `unique_key_conflict` |
| 034 | Export/import NDJSON, snapshot | Route export/import; lỗi kích thước |
| 035 | Nhóm ứng dụng và chia sẻ đọc theo nhóm | `POST /v2/resource-shares` hỗ trợ nhóm |
| 036 | Binding `subjectId` đã xác minh | Điều kiện cho consent và `/v1/me/*` |
| 037 | Quản lý danh mục đơn vị/nhóm/thành viên | Route `/v1/directory/*`; assignment dựa trên đơn vị |
| 038 | Đồng thuận theo subject đã xác minh | Consent cũ được ánh xạ qua binding |
| 039 | Policy đơn vị theo definition version, reservation, deadline | Start nghiệp vụ cần policy; `unit`, `taskUnits`, `dueAt` |
| 040 | Claim hết hạn, completion outbox, history | Claim/release; complete trả `202`; history mới |
| 041 | Lease huỷ và tương thích checkpoint | `task_conflict`; checkpoint giữ `200` |
| 042 | Audit ứng dụng có version | `POST /v1/audit-events` |
| 043 | Metadata tệp, liên kết bản ghi, hạn mức dung lượng | Response object thêm `recordRef`/`tags`; `quota_exceeded` |
| 044 | Chỉ mục tìm kiếm theo job | `GET /v1/search`; `search_unavailable` |
| 045 | Sự kiện trực tiếp có phân quyền | `GET /v1/events` |
| 046 | Báo cáo truy cập chủ thể | `/v1/me/data-access`, flag/feedback |
| 047 | Ứng dụng có đơn vị sở hữu, deployment units, assignment | Toàn bộ mục 1 và 2 |
| 048 | `resource_unit` trên bản ghi/tệp và RLS | Cách ly theo đơn vị; hàng cũ `NULL` |
| 049 | Lý do từ chối chi tiết | `unit_mismatch`, `consent_revoked`, `consent_expired` |
| 050 | Tương thích `app_access_check` | Giữ hành vi cũ trong giai đoạn chuyển |
| 051 | Ủy quyền ứng dụng và audit delegation | `delegation_not_allowed`; token exchange |
| 052 | Đồng thuận tài nguyên theo đơn vị | `/v1/me/resource-consents` |
| 053 | Yêu cầu đồng thuận tài nguyên | `/v1/resource-consent-requests`, `/v1/me/resource-consent-requests` |
| 060 | Mức hiển thị danh mục năng lực | Mặc định `hidden`; `PUT …/visibility` |
| 061 | Yêu cầu truy cập năng lực | `/v1/trust/access-requests` |
| 062 | Che trường bản ghi theo người đọc | `/v2/data-masking`; trường bị che không lọc/sắp xếp |
| 063 | Response đã che trường | Audit `record_fields_revealed` |
| 064 | Lease bootstrap ứng dụng | Không ảnh hưởng hợp đồng công khai |
| 065 | Hàng đợi thư theo ứng dụng | Route `/v1/queues/*` |
| 066 | Bộ lọc audit | `GET /v1/audit-events` mở rộng |
| 067 | Đồng thuận năng lực theo đơn vị nhận | `recipientUnit`; `consent_missing` |
| 068 | Nhắc hạn và định tuyến task | `workflow-router`, `due_soon`, `overdue` |
| 069 | Vòng đời bản ghi chỉ đọc/lưu trữ | `archivedAt`, `record_archived` |
| 070 | Nguồn tổng hợp bản ghi có thể tái lập | `GET /v2/data/{collection}/aggregate` |
| 071 | Nhóm hậu kiểm truy cập ngoại lệ | `/v1/exceptional-accesses*` |
| 073 | Audit tự động cho thao tác dữ liệu và hoàn thành quy trình | Thêm sự kiện audit, không đổi request |
| 074 | Audit thao tác xoá hàng đợi rỗng | `queue_not_empty`; audit tương ứng |
| 075 | Tương quan request trong audit cấp quyền/assignment | `reason` chứa requestId; schema v3 |
| 076 | Start/đọc quy trình ủy quyền liên đơn vị | Policy, `caseId`, participant checks |
| 077 | Danh sách case theo người tham gia, deadline bền | `GET /v1/workflows/executions` |
| 078 | Tổng hợp execution ủy quyền | `GET /v1/workflows/executions:aggregate` |

## 9. Thay đổi cộng thêm (không bắt buộc nhưng nên biết)

Các phần sau có từ 0.3.0 nhưng không phá vỡ ứng dụng 0.2.0 nếu không dùng:

- **Bản ghi có version**: schema, unique key, khoá, tăng số nguyên, batch, export/
  import, lưu trữ vĩnh viễn, aggregate có `source`.
- **Che trường**: policy theo ứng dụng; trường bị che bị loại khỏi lọc/sắp xếp/tìm
  kiếm và có audit khi trả giá trị rõ.
- **Tệp**: metadata `recordRef`/`tags`, danh sách theo bộ lọc, hạn mức theo ứng
  dụng.
- **Quản trị ứng dụng**: danh sách/lọc, `PATCH` metadata, assignment, OIDC key
  rotation qua OpenBao, thống kê ứng dụng.
- **Danh mục năng lực**: catalog công khai theo tenant/đơn vị/ứng dụng, yêu cầu
  truy cập và chấp nhận/thu hồi có audit.
- **Vận hành**: hàng đợi thư, sự kiện trực tiếp, tìm kiếm, audit export/verify,
  Prometheus metrics, sao lưu theo ứng dụng có kiểm tra trạng thái không hỗ trợ.
- **Workflow**: nhiệm vụ có claim, output, records, candidate group; nhắc hạn;
  danh sách/tổng hợp execution.

## 10. Checklist smoke test cho một ứng dụng sau nâng cấp

Chạy trên stack thử đã cô lập, với dữ liệu giả lập. Đánh dấu từng mục và ghi lại
mã lỗi nếu thất bại.

- [ ] **Sao lưu và migration**: `npm run backup`, chạy `data-migrate`, xác nhận
  `Migrations current at version 078` và `npm run check:schema-drift` báo khớp.
- [ ] **Đăng nhập**: đăng nhập SSO của người dùng thử; `GET /v1/identity` trả đúng
  `tenantId`, `roles`, `units`, `unitPaths`, `groups`.
- [ ] **Assignment**: `GET /v1/applications/{appId}/assignments` thấy assignment
  `enabled: true`, `synchronized: true` cho đơn vị thử.
- [ ] **Token exchange**: đổi service token + login token; nhận `expires_in` 1–60;
  gọi `/v1/identity` bằng bearer ủy quyền thành công.
- [ ] **Bản ghi trong đơn vị**: tạo bản ghi bằng bearer ủy quyền, đọc lại, sửa với
  `If-Match`; kiểm tra `version`/ETag và `resource_unit` đúng.
- [ ] **Cách ly**: dùng token đơn vị khác đọc bản ghi → `404`/`403`; ghi → bị từ chối.
- [ ] **Dữ liệu cũ**: nếu có hàng `resource_unit = NULL`, xác nhận kế hoạch ánh xạ
  và kiểm tra đọc được sau khi gán; ghi lại số hàng đã xử lý.
- [ ] **Tệp**: upload tệp mới kèm `recordRef`/`tags` (hoặc octet-stream), tải lại
  byte-identical; kiểm tra `GET /v2/objects` và hạn mức.
- [ ] **Đồng thuận**: tạo đồng thuận tài nguyên cho đơn vị nhận, đọc bằng bearer ủy
  quyền của người đọc; thu hồi → `consent_revoked`.
- [ ] **Đồng thuận năng lực**: tạo consent `recipientUnit`, gọi năng lực bằng ứng
  dụng được cấp grant; thiếu consent → `consent_missing`.
- [ ] **Publish BPMN**: publish definition bằng phiên `console-admin`, gắn policy
  đơn vị, start execution; xác nhận danh sách definition có version mới.
- [ ] **Task**: claim/release task, complete bằng `taskId` + `output`, nhận `202`,
  chờ history xác nhận; hoàn thành lặp lại trả `task_already_completed`.
- [ ] **Liên đơn vị**: start với `taskUnits` sang đơn vị nhận; người gửi và người
  nhận thấy cùng `caseId`; người ngoài nhận `404`.
- [ ] **Danh sách/tổng hợp**: `GET /v1/workflows/executions` và `:aggregate` trả
  `total`/`source` khớp với case list; thử bộ lọc `status`, `from`, `to`.
- [ ] **Audit**: gọi `POST /v1/audit-events/verify` và xác nhận chuỗi tenant còn
  toàn vẹn; `GET /v1/audit-events:export` trả header/sự kiện đúng.
- [ ] **Lỗi**: thử ít nhất một 403 (`unit_mismatch`), một 409 (`task_claimed` hoặc
  `idempotency_key_reused`) và một 422 (`schema_violation`) để chắc ứng dụng đọc
  `error`/`requestId` đúng.
- [ ] **Khôi phục**: khôi phục bản sao lưu vào môi trường cô lập và lặp lại các mục
  đăng nhập, quyền, bản ghi, tệp, workflow, audit.

## 11. Liên kết

- [Core API](CORE_API.md) — hợp đồng chi tiết và route index.
- [Bảo mật](SECURITY.md) — cách ly tài nguyên, đồng thuận và audit.
- [Vận hành](OPERATIONS.md) — sao lưu, khôi phục và chuyển tenant.
- [Phát hành](RELEASE.md) — quy trình nâng cấp và quay lui.
- [CHANGELOG](../CHANGELOG.md) — lịch sử thay đổi.
