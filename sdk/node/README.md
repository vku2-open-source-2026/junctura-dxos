<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# @junctura/server-client

Thư viện Node.js phía máy chủ cho [Junctura DX-OS](https://github.com/vku2-open-source-2026/junctura-dxos).
Đây là nền tảng không có giao diện người dùng, cho phép các ứng dụng độc lập chia sẻ dữ liệu
và chức năng theo cơ chế quản lý sự đồng ý và kiểm toán.

- Không có thư viện phụ thuộc khi chạy. Dùng Node.js 24.
- Thông tin xác thực máy khách OIDC chỉ được giữ trong bộ nhớ. Token không được lưu lâu dài hay ghi vào nhật ký.
- Các thao tác ghi không bao giờ được tự động thử lại. Thông báo lỗi không chứa nội dung phản hồi hay thông tin bí mật.

## Cài đặt

```sh
npm install @junctura/server-client
```

## Dùng với vai trò ứng dụng sử dụng chức năng

```js
import { createAppBootstrap, createJuncturaClient } from "@junctura/server-client";

const loadBundle = createAppBootstrap({
  url: process.env.JUNCTURA_OPENBAO_URL,
  roleId: process.env.JUNCTURA_OPENBAO_ROLE_ID,
  secretId: process.env.JUNCTURA_OPENBAO_SECRET_ID,
});
const junctura = createJuncturaClient(await loadBundle());

// Call a capability another application shares, stating why and for whom.
const subjectId = "<person's identity-provider subject>";
const execution = await junctura.execute(target, { requestId: "R-001" }, undefined, {
  purpose: "service_delivery",
  dataSubject: subjectId,
});
const result = await junctura.waitForExecution(execution.executionId);
```

Core lưu origin của Gateway, bên phát hành và các điểm cuối OIDC, cùng thông tin xác thực
máy khách của ứng dụng trong OpenBao. Lấy cấu hình AppRole riêng của ứng dụng từ người vận hành.
Theo mặc định, trình nạp giữ gói cấu hình trong bộ nhớ đệm trong 30 giây. Dùng `cacheMs: 0`
để đăng nhập và đọc lại dữ liệu mỗi lần nạp. Sau khi xác nhận đã xoay vòng, tạo máy khách mới bằng
`createJuncturaClient(await loadBundle({ refresh: true }))`.

### Lỗi khởi tạo

| `JuncturaError.code` | Điều kiện |
| --- | --- |
| `openbao_unavailable` | Kết nối OpenBao thất bại, hết thời gian chờ, chạm giới hạn tần suất hoặc trả về lỗi máy chủ. |
| `openbao_login_failed` | Yêu cầu đăng nhập bằng AppRole bị từ chối. Kiểm tra vai trò, thời hạn của SecretID và điểm gắn phương thức xác thực. |
| `connection_bundle_forbidden` | OpenBao từ chối yêu cầu đọc KV. Kiểm tra chính sách AppRole và thời hạn của token. |
| `connection_bundle_missing` | Không tìm thấy mục KV. Kiểm tra trạng thái kích hoạt ứng dụng và điểm gắn đã cấu hình. |
| `invalid_openbao_response` | Nội dung phản hồi hoặc siêu dữ liệu đăng nhập AppRole không hợp lệ. |
| `invalid_connection_bundle` | Các trường trong gói, danh tính ứng dụng hoặc các điểm cuối OIDC không hợp lệ. |

Tùy chọn cục bộ không hợp lệ sẽ làm phát sinh `TypeError`. Không đưa gói cấu hình trả về
hay thông tin xác thực dùng để khởi tạo vào nhật ký hoặc mã frontend.

`dataSubject` là mã định danh của người đó do nhà cung cấp danh tính cấp. Junctura kiểm tra
sự đồng ý của người này, niêm phong bản ghi cuộc gọi trong chuỗi kiểm toán và hiển thị cho
họ xem sau. Khi cần truy cập khẩn cấp, thêm `emergency: true` và `justification`.
Lượt truy cập sẽ được xem xét sau.

Dùng `listCapabilityCatalog({ limit, cursor })` để xem các phiên bản đã công bố và trạng thái
`myAccess` của từng phiên bản. Để yêu cầu quyền truy cập một phiên bản, gọi
`createCapabilityAccessRequest({ capabilityId, version, purpose }, idempotencyKey)`.
Dùng lại khóa UUID nếu gửi lại cùng một yêu cầu. Dùng `listCapabilityAccessRequests`,
`getCapabilityAccessRequest` và `withdrawCapabilityAccessRequest` để theo dõi các yêu cầu.
Chủ ứng dụng cung cấp có thể truyền token OIDC của mình dưới dạng `{ userToken }` để liệt kê,
từ chối hoặc chấp nhận các yêu cầu gửi đến. Khi chấp nhận, hệ thống trả về ID của quyền
truy cập đang chờ người phê duyệt độc lập xem xét.

## Dùng với vai trò ứng dụng cung cấp chức năng

Junctura gọi ứng dụng cung cấp bằng vé dùng một lần. Đổi vé trước khi xử lý yêu cầu.

```js
const redeemed = await junctura.redeemTicket({
  authorization: request.headers.authorization,
  invocationId: body.invocationId,
  input: body.input,
});
if (!redeemed.active) return reply(403);
const { purpose, dataSubject, emergency } = redeemed.context;
```

## Thao tác thay mặt người dùng đã đăng nhập

Gọi `exchangeToken(subjectToken)` với token truy cập có được khi người dùng đăng nhập.
SDK gửi token đó trong nội dung yêu cầu `POST /v1/token-exchange` và xác thực yêu cầu bằng
tài khoản dịch vụ của ứng dụng. Kết quả chứa `access_token`, `token_type: "Bearer"`
và `expires_in` tính bằng giây. Bearer token được ủy quyền có hiệu lực tối đa 60 giây.
Đổi lại token đăng nhập khi cần bearer token mới.

```js
const { access_token: userToken } = await junctura.exchangeToken(loginAccessToken);
const records = await junctura.listRecords("entries", { limit: 25, userToken });
const matches = await junctura.searchReadableResources("entry", { userToken });
const bytes = await junctura.getObject(objectId, { userToken });
```

Các phương thức xử lý bản ghi, đối tượng, tìm kiếm và danh bạ nhận `userToken` trong phần
tùy chọn. Truyền bearer token được phép dùng với tuyến API đó. Ví dụ, truyền bearer token
đăng nhập của người vận hành có quyền vào `listDirectoryUnits({ limit: 25, userToken })`.
Gateway vẫn kiểm tra quyền trên tuyến API và mọi phân công áp dụng cho ứng dụng hoặc đơn vị.
Khi không có `userToken`, các phương thức này dùng bearer token của tài khoản dịch vụ
của ứng dụng.

Với `putObject`, `uploadObject` và `shareResourceWithAppOrGroup`, truyền tùy chọn sau
đối số khóa chống lặp. Truyền `undefined` ở vị trí của khóa để SDK tự tạo khóa.
Ví dụ, gọi `putObject(objectId, bytes, undefined, { userToken })`.
Phương thức tổng quát `request` dùng `bearer` để thay token theo cách tương tự.
Phương thức này nhận `stream: true` để SDK chỉ áp dụng giới hạn thời gian chờ cho đến
khi nhận được các header phản hồi.

Dùng token đăng nhập của người dùng để liệt kê lịch sử truy cập của chính họ.
Trường tùy chọn `justification` chứa tối đa 500 ký tự của lý do đã lưu cho một lượt
truy cập chức năng theo ngoại lệ.

```js
const { entries } = await junctura.subjectAccess(loginAccessToken).list({ limit: 25 });
const reasons = entries.flatMap(entry =>
  entry.source === "capability" && entry.justification !== undefined
    ? [{ accessId: entry.accessId, justification: entry.justification }]
    : []);
```

## API

| Phương thức | Công dụng |
| --- | --- |
| `identity({ userToken }?)` | Trả về danh tính đã xác minh của bên gọi, gồm ID các đơn vị và đường dẫn đầy đủ của các nhóm nhà cung cấp. Truyền bearer token người dùng có được khi đăng nhập hoặc đổi token để đọc phạm vi quyền của người dùng. Bỏ qua token để đọc danh tính ứng dụng. |
| `sendMessage(queue, payload, { idempotencyKey, delaySeconds })` | Đưa tác vụ vào hàng đợi và trả về `{ messageId }`. Dùng lại khóa UUID và dữ liệu đầu vào ban đầu khi gửi lại. |
| `leaseMessage(queue, { visibilityTimeoutSeconds })` | Kiểm tra hàng đợi để lấy một tác vụ. Phản hồi là `{ message }` kèm token và thời điểm hết hạn giữ tác vụ, hoặc `{ message: null }`. |
| `ackMessage(queue, id, leaseToken)`, `nackMessage(queue, id, leaseToken)` | Hoàn tất hoặc từ chối tác vụ bằng token giữ chỗ hiện tại của tác vụ đó. |
| `createRecord(collection, data)`, `getRecord(collection, id)` | Tạo và đọc bản ghi của ứng dụng. |
| `listRecords(collection, { limit, order, cursor })` | Trả về các bản ghi của ứng dụng dưới dạng `{ items, nextCursor }`. Giới hạn từ 1–100 (mặc định 100). Thứ tự là `asc` (mặc định) hoặc `desc`. Truyền lại `nextCursor` với cùng thứ tự cho đến khi giá trị này là null. |
| `registerCollectionSchema(collection, schema)` | Đăng ký hoặc thay thế lược đồ bộ sưu tập và cấu hình chỉ mục của ứng dụng. |
| `createVersionedRecord(collection, data, { idempotencyKey })`, `getVersionedRecord(collection, id)` | Trả về bản ghi có phiên bản dưới dạng `{ record, etag }`. Giữ nguyên `etag` cho lần ghi tiếp theo. |
| `replaceVersionedRecord(collection, id, data, { ifMatch, idempotencyKey })` | Thay thế toàn bộ dữ liệu bản ghi. Bắt buộc có `If-Match`. |
| `incrementRecord(collection, id, operations, { ifMatch, idempotencyKey })` | Tăng giá trị số bằng thao tác nguyên tử. Có thể bỏ qua `ifMatch`. |
| `deleteVersionedRecord(collection, id, ifMatch)` | Xóa có điều kiện. Bắt buộc có `If-Match`. |
| `upsertRecordByKey(collection, key, data, { ifMatch, idempotencyKey })` | Tạo hoặc thay thế bản ghi theo khóa duy nhất đã đăng ký. Trả về `{ record, etag, created }`. |
| `writeRecordBatch(operations, { idempotencyKey })` | Thực hiện nguyên tử một lô thao tác tạo, thay thế, xóa và tăng giá trị. |
| `listFilteredRecords(collection, { limit, order, cursor, sort, where, ownerAppId })` | Lọc theo các trường có chỉ mục và sắp xếp theo một trường có chỉ mục. |
| `aggregateRecords(collection, { groupBy, where, ownerAppId })` | Đếm, tính tổng hoặc tính trung bình trên các bản ghi có quyền đọc. Hỗ trợ nhóm, giới hạn thời điểm tạo theo UTC và siêu dữ liệu nguồn. |
| `lockRecord(collection, id, { ttlSeconds, lockId, idempotencyKey })`, `releaseRecordLock(collection, id, lockId)` | Đặt, gia hạn hoặc gỡ khóa bản ghi có thời hạn. |
| `exportAppRecords({ collection })` | Xuất các bản ghi của chủ sở hữu dưới dạng luồng NDJSON. |
| `importAppRecords(ndjson, { idempotencyKey })` | Nhập bản ghi NDJSON trong một giao dịch. |
| `shareResourceWithAppOrGroup(target, idempotencyKey?)` | Chia sẻ một bản ghi với một nhóm ứng dụng hoặc một ứng dụng cụ thể. |
| `putObject(id, bytes)`, `getObject(id)` | Lưu trữ đối tượng có quét mã độc. |
| `workflowDefinitions()`, `startWorkflow(id, input, key?)` | Quy trình BPMN. |
| `startWorkflowWithDeadlines(body, options?)`, `getWorkflowWithDeadline(id, options?)` | Hạn chót của quy trình và tùy chọn chỉ định đơn vị riêng cho từng bước. |
| `listWorkflowTasks(filters?)`, `claimWorkflowTask(taskId, options?)`, `releaseWorkflowTask(taskId, options?)` | Hộp thư tác vụ của nhóm và việc nhận tác vụ có thời hạn. |
| `completeWorkflowTask(id, body, options)`, `listWorkflowTaskHistory(id, page?)`, `cancelWorkflowWithPendingCheck(id, options?)` | Hoàn tất tác vụ đã chọn, đọc lịch sử đã xác nhận hoặc hủy một lượt thực thi. |

Tạo một UUID cho mỗi lần hoàn tất tác vụ và truyền vào `options.idempotencyKey`.
Dùng lại khóa đó và cùng nội dung yêu cầu mỗi khi thử lại để nhận phản hồi đã ghi nhận lần đầu.
| `discover({ limit, cursor })` | Các chức năng mà ứng dụng này được phép gọi. |
| `execute(target, input, key?, context?)`, `execution(id)`, `waitForExecution(id)` | Các cuộc gọi chức năng. |
| `redeemTicket({ authorization, invocationId, input })` | Đổi vé dành cho ứng dụng cung cấp. |
| `inputDigest(input)` | Mã băm SHA-256 của dữ liệu đầu vào JSON ở dạng chuẩn. |
| `request(path, options)` | Mọi đường dẫn API công khai có phiên bản khác. |

Các thao tác ghi có phiên bản trả về `ETag` đúng như máy chủ gửi trong phản hồi.
Khi thay thế hoặc xóa bản ghi, truyền lại nguyên giá trị đó. Không tự tạo hoặc đổi định dạng.

```js
const { record, etag } = await junctura.getVersionedRecord("entries", id);
const updated = await junctura.replaceVersionedRecord("entries", id, { ...record.data, status: "closed" }, { ifMatch: etag });
await junctura.deleteVersionedRecord("entries", id, updated.etag);
```

Xem đặc tả đầy đủ trong [OpenAPI](https://github.com/vku2-open-source-2026/junctura-dxos/tree/main/docs/contracts).

## Giấy phép

Apache-2.0. Xem `LICENSE` và `NOTICE`.


### Quyền truy cập ứng dụng

Dùng `userToken` có quyền quản lý với `listApplications`, `getApplication`, `updateApplication`,
`listApplicationAssignments`, `assignApplicationAccess` và `revokeApplicationAccess`.
Khi cập nhật siêu dữ liệu, truyền ETag từ `getApplication` vào `ifMatch`.
Dùng `listApplicationOidcKeys` để xem lịch sử xoay vòng khóa và `rotateApplicationOidcKey` để xoay vòng khóa.
Truyền lại `idempotencyKey` ban đầu nếu thử lại thao tác xoay vòng. Phản hồi của thao tác
xoay vòng chứa biên nhận. Ứng dụng có thể nạp lại gói cấu hình kết nối đã cập nhật từ OpenBao.
