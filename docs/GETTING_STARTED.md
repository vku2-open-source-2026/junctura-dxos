<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Chạy Junctura trên máy cục bộ

Đây là tài liệu bắt đầu dành cho nhà phát triển ứng dụng. Bạn cần Git, Node 24 và
Docker Engine chạy container Linux. Docker Desktop cũng dùng được. Bạn không cần
máy chủ, tên miền hay TLS công khai. Các bài kiểm tra bản phát hành cục bộ chạy
trên Windows PowerShell với Docker Desktop ở chế độ container Linux. CI kiểm tra
trên Ubuntu 24.04. Các nền tảng chạy hệ thống khác chưa được kiểm chứng trong quy trình này.

## Cài đặt, khởi động, kiểm tra trạng thái và dừng

Cách nhanh nhất chỉ cần Docker với Compose 2.20 trở lên.

```sh
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
```

Trình cài đặt tải bản phát hành mới nhất vào `junctura`. Nếu đã có Node.js 24, trình
cài đặt sẽ dùng bản đó. Nếu chưa có, trình cài đặt tải một bản vào `.junctura/node`
và xác minh tổng kiểm tra. Trình cài đặt kéo các image Core và Console đã phát hành
cho phiên bản đó. Nếu chưa có image, trình cài đặt sẽ tự build. Sau đó, trình cài
đặt tạo `.env`, khởi động hệ thống, cấp tài khoản và dữ liệu demo, chạy kiểm tra
tình trạng rồi in địa chỉ Console.
Đặt `JUNCTURA_VERSION`, `JUNCTURA_DIR`, `JUNCTURA_PORT`, `JUNCTURA_CONSOLE_PORT`,
`JUNCTURA_BUILD=1` hoặc `JUNCTURA_NODE=portable` để thay đổi các lựa chọn trên.
Nếu đã clone kho mã nguồn, chạy `bash install.sh`. Trên Windows, chạy lệnh này trong WSL2.

Để tự thực hiện từng bước, chạy các lệnh sau từ thư mục gốc của kho mã nguồn bằng
PowerShell hoặc shell.

```sh
git clone https://github.com/vku2-open-source-2026/junctura-dxos.git
cd junctura-dxos
npm run setup
npm run doctor
npm run local:bootstrap
npm run healthcheck
```

Bước thiết lập dựa trên mẫu biến môi trường có sẵn trong kho mã nguồn để tạo các
bí mật 256 bit độc lập. Bước này sẽ từ chối ghi đè `.env` nếu tệp đã tồn tại.
Hãy giữ lại tệp đó và các volume cơ sở dữ liệu. Sửa mật khẩu trong tệp không đổi
mật khẩu của tài khoản cơ sở dữ liệu hay realm Keycloak đã có. Trên Windows, lưu
kho mã nguồn trong tài khoản người dùng riêng tư và kiểm tra quyền truy cập trên
hệ thống tệp. Quyền 0600 của Unix không bảo đảm quyền tương ứng trong ACL của Windows.

### Dùng image đã phát hành

Các tag phát hành đưa `ghcr.io/vku2-open-source-2026/junctura-core` và
`ghcr.io/vku2-open-source-2026/junctura-console` lên GitHub Container Registry. Sau
khi chạy `npm run setup`, dùng các image theo tag để thay cho việc build Core và
Console trên máy cục bộ.

```sh
export JUNCTURA_IMAGE_PREFIX=ghcr.io/vku2-open-source-2026/junctura
export JUNCTURA_IMAGE_TAG=v0.3.0
export JUNCTURA_PULL_POLICY=missing
docker compose --profile console pull
docker compose --profile console up --detach --wait
```

`JUNCTURA_IMAGE_PREFIX` và `JUNCTURA_IMAGE_TAG` chọn cả hai image đã phát hành.
`JUNCTURA_PULL_POLICY=missing` ngăn Compose build các image đó. Khi các biến này
chưa được đặt, Compose build `junctura-core:local` và `junctura-console:local` từ
bản mã nguồn đang dùng, giống như trước đây. Khi cài theo tag, tránh dùng
`npm run local:up` vì lệnh này yêu cầu build cục bộ. Các dịch vụ bên thứ ba còn
lại vẫn dùng đúng digest đã ghim trong `compose.yaml`.

Trước khi khởi động, doctor báo các cổng còn trống và dịch vụ đang dừng. Sau khi
khởi động, lệnh báo Gateway và Console đã sẵn sàng hay chưa. Lệnh chỉ in tên các
khóa cấu hình và luôn giữ kín giá trị bí mật. Các bước chẩn đoán Python/OpenSSL là
tùy chọn và chỉ phục vụ kiểm thử tích hợp. Cả C4A và C4B đều phải báo đang tắt.

`local:bootstrap` chỉ chạy `setup` khi thiếu `.env`. Sau đó, lệnh chạy `local:up`
(build, khởi động, chạy migration và chờ tối đa 300 giây), `directory:provision`,
`env:provision`, `local:seed` và `local:console` rồi in URL của Console. Bước cấp
tài khoản tạo tài khoản chỉ đọc `demo` trong tenant `demo`, cùng các tài khoản
`admin1`–`admin3` và tài khoản giám khảo chỉ đọc `giamkhao` trong tenant
`production`. Mật khẩu được tạo lúc chạy, luôn được giữ kín trên đầu ra và được
lưu trong `.junctura/demo-accounts.json` (quyền 0600). Chỉ `demo` xuất hiện trong
gợi ý đăng nhập công khai. Tài khoản giám khảo mặc định hết hạn vào ngày 2026-12-15.
Thời hạn chỉ được áp dụng khi chạy lại `env:provision`. Nếu muốn bỏ qua tài khoản
và dữ liệu mô phỏng, dùng `local:up`. Xem [Vận hành](OPERATIONS.md#public-demo-server).
`healthcheck` đọc `.env` và yêu cầu cả tiến trình đang hoạt động lẫn Foundation
đã cấu hình ở trạng thái sẵn sàng. Dòng cuối dự kiến của phép kiểm tra như sau.

```text
Gateway liveness and configured Foundation readiness passed
```

Mở [Junctura Console](http://127.0.0.1:3000/#/getting-started). Origin của API là
`http://127.0.0.1:8080`. Console khởi động ở chế độ PREVIEW với dữ liệu mô phỏng.
Chế độ LIVE cần token hợp lệ và báo rõ khi thiếu thông tin xác thực hoặc thông
tin đó bị từ chối. Token trên trình duyệt chỉ nằm trong bộ nhớ. Tuyệt đối tránh
dán client secret của OAuth client loại confidential vào Console. API Explorer liệt kê các
thao tác của Foundation. Để quản trị Capability, hãy dùng hợp đồng HTTP riêng
đã được ghi trong tài liệu, không tự suy diễn các chức năng điều khiển trên Console.

```sh
npm run local:status
npm run local:down
```

Khi dừng, hệ thống giữ lại các volume có tên dành cho cơ sở dữ liệu và đối tượng.
Đừng dùng `down -v`, dọn volume hay dùng các cờ chấp nhận migration đã có để sửa
lỗi khởi động. Khi phát triển trực tiếp trên máy và chỉ chạy tiến trình
(`npm start` không có nhà cung cấp), dùng `node scripts/check-health.mjs`.
Lệnh `npm run healthcheck` dành cho toàn hệ thống và cố ý yêu cầu thêm `/ready`.

## Tác vụ vận hành để cấp và đăng ký thông tin xác thực cho ứng dụng

### Đăng ký nhanh trên hệ thống phát triển hoặc demo cục bộ

Khi làm nguyên mẫu Tầng 2/3 trên hệ thống cục bộ, một lệnh thực hiện toàn bộ quy
trình đăng ký bên dưới.

```sh
docker compose -f compose.yaml -f infra/openbao/compose.bootstrap.yaml up -d --wait
npm run app:enroll -- lichhop --display-name "Lịch họp"
node --env-file=.env.app.lichhop.local examples/sdk-foundation.mjs --enrolled
```

Lệnh tạo Keycloak client loại confidential `app-lichhop` và tài khoản dịch vụ của client
trong tenant. Lệnh cũng tạo danh tính chủ sở hữu demo và người phê duyệt độc lập
(`junctura-demo-owner-<tenant>`, `junctura-demo-approver-<tenant>`) với quyền tách
riêng. Sau khi tạo bản ghi đăng ký SQL gắn với subject đã xác minh của tài khoản
dịch vụ, lệnh đăng ký, phê duyệt và kích hoạt ứng dụng. Lệnh cấp AppRole và ghi
cấu hình khởi tạo vào `.env.app.lichhop.local`, tệp được Git bỏ qua.
Cấu hình ghi đè của Compose mở OpenBao trên cổng loopback 18200 để phát triển
cục bộ. Các tùy chọn gồm `--tenant`, `--origin https://exact.origin` và
`--display-name`. Chỉ chạy lệnh trên hệ thống phát triển hoặc demo. Môi trường
production áp dụng quy trình thủ công đã được rà soát bên dưới.

### Quy trình thủ công đã được rà soát

Các client `tenant-a`, `tenant-b` và `reader` được tạo làm dữ liệu định danh mô phỏng
để kiểm chứng xác thực Foundation. Chúng **không** có trạng thái ứng dụng đã đăng ký và đang hoạt động. Vì vậy, chúng không thể truy cập tài nguyên v2 riêng của ứng dụng. Quyền
`core-writer` không cấp quyền quản trị, đăng ký hay phê duyệt ứng dụng.

Người vận hành cục bộ đáng tin cậy phải thực hiện quy trình đã được rà soát sau đây.

1. Tạo một Keycloak client loại confidential cho backend và tài khoản dịch vụ. Dùng chức
   năng quản trị đã xác thực để đọc lại và kiểm tra client đã được bật, issuer
   khớp chính xác, thuộc tính tenant đúng và tài khoản thuộc nhóm tenant do quản
   trị viên quản lý.
2. Xác minh danh tính của chủ sở hữu và người phê duyệt. Hai vai trò này phải do
   hai người riêng biệt đảm nhiệm. Xác minh cả client quản lý của họ. Đăng ký
   chủ sở hữu và người phê duyệt độc lập với đúng các quyền cần thiết, dùng SQL
   trong mục [Đăng ký ứng dụng](CAPABILITIES.md#application-registration).
3. Đăng ký đúng OAuth client, chủ sở hữu và origin HTTPS chuẩn của nhà cung cấp.
   Gắn `resource_subject` với ID người dùng đã xác minh của tài khoản dịch vụ
   theo mục [đăng ký tài nguyên](SECURITY.md#resource-authorization). Tuyệt đối
   tránh suy ra giá trị này từ tên người dùng hoặc chấp nhận tenant hay chủ sở
   hữu bị ứng dụng ghi đè.
4. Chủ sở hữu gửi POST đến `/v1/applications`. Người phê duyệt độc lập tạo phê
   duyệt ứng dụng tại `/v1/approvals`, gắn với digest và revision. Sau đó người
   này gửi POST đến `/v1/applications/{appId}/approve` kèm phê duyệt và giá trị
   `If-Match` chính xác. Làm theo [quy trình API đầy đủ](CAPABILITIES.md#application-registration).
5. Sau khi Core kích hoạt ứng dụng và ghi gói kết nối, cấp AppRole giới hạn trong
   phạm vi ứng dụng theo hướng dẫn bên dưới. Chuyển origin của OpenBao, RoleID và
   SecretID qua kênh cấu hình riêng của môi trường triển khai. Ghi lại thay đổi
   do người vận hành thực hiện.

Người thực hiện tác vụ quản lý và phê duyệt độc lập dùng luồng authorization code
kết hợp PKCE. Token client credentials của backend chỉ xác thực tài khoản dịch
vụ đã đăng ký tương ứng. Phía máy chủ, Core xác minh issuer, kiểm tra token còn
hiệu lực, xác minh tenant, nhóm và vai trò, rồi đối chiếu chính xác cặp client và
subject. Quyền sở hữu và các quyền đã cấp được kiểm tra lại qua cơ chế phân quyền SQL riêng.

Lệnh `npm run test:applications` dành riêng cho người vận hành để chạy thử quy
trình. Lệnh tự tạo người dùng và client mô phỏng, thực hiện phê duyệt thật qua
PKCE, chạy ví dụ về bản ghi, đối tượng, quy trình và chia sẻ, rồi xóa dữ liệu định
danh kiểm thử do lệnh tạo. Chỉ chạy trên hệ thống phát triển có thể bỏ đi sau khi
thử. Lệnh không trả về thông tin xác thực đặc quyền có thể dùng lại và không cấp
quyền tự đăng ký cho các ứng dụng thông thường.

## Khởi tạo ứng dụng phía máy chủ

Core cần được cấu hình tài khoản đồng bộ ứng dụng Keycloak và OpenBao. Dùng danh
tính người vận hành OpenBao để bật AppRole tại `auth/approle` và cài chính sách
Core cho điểm gắn KV v2 của môi trường triển khai. Trong Compose cục bộ,
`secrets-init` làm cả hai việc. Với ứng dụng đang hoạt động, người vận hành có thể
cấp RoleID và SecretID bằng `sh scripts/provision-app-bootstrap.sh issue "$TENANT" "$APP_ID"`.
Chạy lệnh trong shell tin cậy của người vận hành và chuyển đầu ra vào cấu hình
triển khai được bảo vệ. Nếu dùng điểm gắn tùy chỉnh, đặt `SECRETS_MOUNT` cho cả
Core và lệnh của người vận hành, rồi điều chỉnh đường dẫn trong
[chính sách Core](../infra/openbao/junctura-core.hcl).

AppRole chỉ đọc `<mount>/data/tenants/<tenant>/connections/<appId>`. Metadata
`junctura_bundle` do người vận hành cung cấp trong phản hồi đăng nhập AppRole cho
SDK biết đường dẫn cần đọc. Xem [API AppRole của OpenBao](https://openbao.org/docs/api/auth/approle/#generate-new-secret-id).
Gói kết nối chứa ID ứng dụng và tenant, origin của Gateway, issuer và realm OIDC,
các endpoint token và discovery, cùng thông tin xác thực client hiện hành.
Lệnh khởi tạo cấp token OpenBao có hiệu lực 2 phút và SecretID có hiệu lực 24 giờ.
Yêu cầu người vận hành cấp lại SecretID trước khi hết hạn. Nếu một bản triển khai
đã ngừng sử dụng, xác minh danh tính của bản đó rồi chạy
`sh scripts/provision-app-bootstrap.sh revoke "$TENANT" "$APP_ID"`. Nếu ứng dụng
được kích hoạt từ trước khi triển khai cơ chế cấp gói kết nối, hãy đổi bí mật
OIDC của ứng dụng một lần qua [Core](CORE_API.md#application-deployment-and-access).

Cung cấp các thiết lập riêng sau đây cho tiến trình backend. Dùng HTTPS nếu dịch
vụ OpenBao chạy từ xa. Giữ SecretID và gói kết nối trong cấu hình và bộ nhớ phía
máy chủ.

```text
JUNCTURA_OPENBAO_URL=https://openbao.example.org
JUNCTURA_OPENBAO_ROLE_ID=<app role ID>
JUNCTURA_OPENBAO_SECRET_ID=<app secret ID>
```

```sh
node --env-file=.env.app.lichhop.local examples/sdk-foundation.mjs --enrolled
```

Ví dụ in danh tính đã xác minh và xác nhận rằng ứng dụng đã tạo, đọc và xóa
bản ghi riêng của mình. [Ví dụ HTTP](../examples/foundation-http.mjs) đầy đủ hơn
trình bày đối tượng, quy trình và cách chia sẻ quyền đọc có thời hạn. Xem các
thiết lập bắt buộc cho bên nhận quyền trong
[DEVELOPING](DEVELOPING.md#developer-journey-and-cleanup).

Máy chủ của một ứng dụng độc lập có thể dùng client trực tiếp.

```js
import { createAppBootstrap, createJuncturaClient } from './sdk/node/index.mjs';
const loadBundle = createAppBootstrap({
  url: process.env.JUNCTURA_OPENBAO_URL,
  roleId: process.env.JUNCTURA_OPENBAO_ROLE_ID,
  secretId: process.env.JUNCTURA_OPENBAO_SECRET_ID,
});
let junctura = createJuncturaClient(await loadBundle());
const identity = await junctura.identity();
const record = await junctura.createRecord('documents', { synthetic: true });
const read = await junctura.getRecord('documents', record.id);

// After the operator confirms an OIDC rotation, replace the runtime client.
junctura = createJuncturaClient(await loadBundle({ refresh: true }));
```

Theo mặc định, bộ nạp lưu gói kết nối trong bộ nhớ đệm 30 giây và gộp các yêu cầu
đọc đồng thời. Đặt `cacheMs: 0` để tải gói ở mỗi lần gọi bộ nạp. Dùng
`refresh: true` để tải ngay sau khi đổi thông tin xác thực. Nếu làm mới thất bại,
lời gọi bộ nạp trả về lỗi. Tạo lại Gateway client bằng gói mới nhất để dùng thông
tin xác thực đã cập nhật. Xem [mã lỗi SDK](../sdk/node/README.md#bootstrap-errors).

SDK có các phương thức để truy vấn danh tính, thao tác với bản ghi và đối tượng
v2, truy cập định nghĩa và khởi động quy trình, khám phá Capability được cấp quyền,
gửi yêu cầu thực thi Capability hoặc kế hoạch phối hợp, và thăm dò trạng thái có giới
hạn. `request(path, options)` trả về một `Response` chuẩn cho các API
Foundation/Registry/Trust khác đã được ghi trong tài liệu, bao gồm ETag và phản
hồi phê duyệt. Việc đăng ký, cấp quyền hoặc phê duyệt đều phải thực hiện riêng.
Hợp đồng OpenAPI vẫn là nguồn chuẩn. Bộ khai báo nhỏ này không cam kết bao quát
toàn bộ mô hình được sinh tự động.

Token OAuth client credentials nằm trong bộ nhớ của tiến trình và được làm mới
cho các yêu cầu tiếp theo mà ứng dụng chủ động gửi. SDK không tự thử lại các thao
tác thay đổi dữ liệu. Lưu khóa chống xử lý trùng và nội dung yêu cầu gốc trước
khi gửi. Nếu hết thời gian chờ, máy chủ vẫn có thể đã nhận công việc.
`JuncturaError` cung cấp `status`, `code` và `requestId` nếu có, sau khi đã lọc
thông tin nhạy cảm. Lỗi không lặp lại nội dung phản hồi thô từ dịch vụ nguồn.
Tuyệt đối tránh ghi cấu hình client hoặc nội dung yêu cầu vào log.

## Phát hành, cấp quyền, khám phá và thực thi

1. Người vận hành đăng ký bên cung cấp và bên sử dụng theo hướng dẫn ở trên.
   Chủ sở hữu bên cung cấp cần được cấp quyền Registry và Trust rõ ràng. Người
   phê duyệt độc lập cần có các quyền phê duyệt tương ứng.
2. Chủ sở hữu gửi POST đến `/v1/capabilities/{encodedCapabilityId}/versions` với
   một manifest dạng đóng. Dùng phiên bản chính xác, schema giới hạn, bên cung cấp
   đã đăng ký, quyền được khai báo và `sideEffects=none`. Gửi POST đến route
   `/validate` của phiên bản đó với ETag vừa nhận.
3. Người phê duyệt độc lập gửi POST đến `/v1/approvals` với
   `resourceType=capability-version`, ID và phiên bản chính xác của tài nguyên,
   digest, revision và thời hạn có giới hạn. Người có quyền phát hành gửi POST
   đến route `/publish` của phiên bản đó, kèm phê duyệt và ETag.
4. Chủ sở hữu bên cung cấp gửi POST đến `/v1/trust/grants` để gắn quyền với đúng
   bên cung cấp, một bên sử dụng khác, phiên bản và digest của Capability, các
   quyền khai báo, thời hạn và subject trực tiếp. Yêu cầu `discover` và `invoke`
   riêng. Một quản trị viên khác ghi nhận phê duyệt cấp quyền rồi kích hoạt quyền
   qua `/v1/trust/grants/{grantId}/activate`.
5. Bên sử dụng gọi `junctura.discover()`. Chỉ metadata hiện đang được cấp quyền
   mới hiển thị. Quyền chỉ cho phép invoke không cấp quyền khám phá. URL của bên
   cung cấp hay header tenant do bên sử dụng gửi không thể mở rộng quyền.
6. Với cấu hình vận hành đã được rà soát, có bật C4A và có các origin HTTPS khớp
   chính xác với danh sách đã phê duyệt, hãy gửi một tham chiếu Capability.

```js
// `reference` comes from currently authorized, published discovery metadata.
const accepted = await junctura.execute(
  { kind: 'capability', capability: reference },
  { value: 'synthetic input' },
  originalPersistedUuid,
);
const result = await junctura.waitForExecution(accepted.executionId);
```

Bên cung cấp phải tự xác thực rồi đổi vé dùng một lần gắn với dữ liệu đầu vào
qua `/v1/capability-authorizations/introspect` trước khi thực thi. Dữ liệu đầu vào
và đầu ra phải khớp với schema đã phát hành. SDK cung cấp client cho bên sử dụng
và không triển khai máy chủ cho bên cung cấp. SDK tuyệt đối không chuyển thông
tin xác thực Core cho bên cung cấp.

7. Với C4B, bên sử dụng đã đăng ký và được cấp rõ quyền `compositions.write` tạo
   kế hoạch tại `/v1/compositions`. Dùng 1–16 bước có thứ tự. Ghim chính xác
   Capability cho từng bước, dùng toàn bộ giá trị đầu ra của bước trước khi
   liên kết dữ liệu và tuân theo khả năng tương thích C3 được hỗ trợ. Xác thực
   đúng phiên bản với ETag. Một người khác có quyền `compositions.approve` phải
   phê duyệt digest và revision của kế hoạch. Sau đó, người có quyền phát hành
   công bố kế hoạch. Mỗi bước cần một quyền invoke riêng, khớp chính xác và còn
   hiệu lực. Xem liên kết đến nội dung POST, PUT, phê duyệt và dữ liệu mẫu về kế
   hoạch trong mục [phối hợp có giới hạn](CAPABILITIES.md#composition).

```js
const accepted = await junctura.execute({
  kind: 'composition', compositionId, version: '1.0.0', compositionDigest,
}, { value: 'synthetic input' }, originalPersistedUuid);
const result = await junctura.waitForExecution(accepted.executionId);
```

Việc thăm dò dừng khi gặp `auth_required` hoặc bất kỳ trạng thái kết thúc nào.
Quá trình này không cấp quyền lại, khởi động lại hay điều phối lại công việc.
Khi gặp `outcome_unknown`, chưa thể xác định hệ thống bên ngoài đã nhận công
việc hay chưa. C4B không hỗ trợ tiếp tục công việc, đồ thị có hướng không chu
trình (DAG) hoặc vòng lặp tùy ý, thử lại hay thông tin xác thực HA. C4B cũng không
bảo đảm tác động bên ngoài chỉ xảy ra đúng một lần. Thu hồi đúng quyền đã cấp
sẽ chặn các lần điều phối hoặc đổi vé sau đó. Một quyền thay thế đã được phê duyệt
không thể khôi phục lượt giữ chỗ hiện có đã ghim vào quyền cũ.

## Chạy thử Capability (tùy chọn)

Cài các công cụ xác thực chỉ dùng khi phát triển và bảo đảm máy chủ có OpenSSL.

```sh
python -m pip install -r requirements-contracts.txt
npm run test:capabilities
npm run test:compositions
```

Các bộ minh họa và kiểm thử hồi quy này dành cho người vận hành. Quy trình thiết
lập ứng dụng thông thường không dùng đến chúng. Chạy tuần tự trên hệ thống cục
bộ có thể bỏ đi sau khi thử. Các bộ kiểm thử tạo quyền mô phỏng, các danh tính
người dùng độc lập, hai bên cung cấp kỹ thuật riêng tư và một bên sử dụng. HTTP/OIDC,
PostgreSQL và Flowable chạy thật để kiểm chứng việc đăng ký, phát hành manifest,
phê duyệt độc lập, cấp đúng quyền, khám phá, gọi thực thi, phối hợp theo thứ tự
và thu hồi quyền. Các bản chạy Core dành riêng cho kiểm thử chủ động bật C4A/C4B.
Gateway thông thường vẫn tắt cả hai. Các bộ kiểm thử giữ lại bằng chứng mô phỏng
trong SQL và nhật ký kiểm toán, rồi dọn các danh tính và container do chúng tạo.
Chúng cần thông tin xác thực kiểm thử của người vận hành. Tuyệt đối tránh chạy
trên dữ liệu người dùng thật.

Khi tích hợp bên cung cấp của riêng bạn, làm theo trình tự gọi HTTP trong
[Capability Registry](CAPABILITIES.md#capability-registry),
[Direct Trust](CAPABILITIES.md#direct-trust-grants),
[gọi thực thi có kiểm soát](CAPABILITIES.md#capability-execution) và
[phối hợp có giới hạn](CAPABILITIES.md#composition).
Dùng [Capability OpenAPI](contracts/capability-api-v1.openapi.json) làm nguồn chuẩn
để xác định chính xác nội dung yêu cầu, các quyền độc lập, ETag và trạng thái được
hỗ trợ.

## Tra cứu lệnh

| Lệnh | Tác dụng |
| --- | --- |
| `npm run setup` | Tạo `.env` với mật khẩu ngẫu nhiên (chạy một lần) |
| `npm run local:bootstrap` | Khởi tạo demo cục bộ bằng `setup` (nếu cần), `local:up`, `env:provision`, `local:seed`, `local:console` |
| `npm run local:up` / `local:down` / `local:status` | Khởi động, dừng (giữ lại dữ liệu) và kiểm tra trạng thái hệ thống |
| `npm run healthcheck` · `npm run doctor` | Kiểm tra trạng thái sẵn sàng · chẩn đoán cấu hình |
| `npm run app:enroll -- <name>` | Đăng ký và phê duyệt ứng dụng mới |
| `npm run trust:graph` · `-- token` | Tạo dữ liệu demo cho đồ thị tin cậy (4 ứng dụng, 3 Capability, 5 lượt cấp quyền) · in token của người phê duyệt để dùng trong Console |
| `npm run audit:chain` · `-- tamper` · `-- restore` | Minh họa tính toàn vẹn của chuỗi kiểm toán qua các bước xác minh, can thiệp vào một sự kiện và khôi phục |
| `npm run provider:pki -- <name>…` | Tạo CA và chứng chỉ TLS cho các bên cung cấp Capability nội bộ ở Tầng 2/3 |
| `npm run backup` · `npm run restore -- <directory> --yes` | Sao lưu · khôi phục toàn bộ dữ liệu |
| `npm run console` | Chạy Console ở chế độ phát triển |
| `npm run env:provision` | Tạo hoặc cập nhật tài khoản `demo`/`production`, quyền trên Console và gợi ý đăng nhập (chỉ cho `demo`) |
| `npm run local:seed` | Nạp dữ liệu mô phỏng qua API thật. Lệnh từ chối chạy với `production`, `tenant-a` và `tenant-b` |
| `npm run local:console` | Build lại Console kèm gợi ý đăng nhập ([hướng dẫn](OPERATIONS.md#public-demo-server)) |
| `npm test` · `npm run test:integration` | Kiểm thử đơn vị · kiểm thử tích hợp |

## Xử lý sự cố

| Triệu chứng | Cách xử lý |
| --- | --- |
| Docker Engine chạy container Linux chưa sẵn sàng | Khởi động Docker Engine (trên Windows/macOS, dùng Docker Desktop ở chế độ container Linux), rồi chạy lại doctor. |
| `.env already exists` | Giữ lại tệp và đối chiếu tên các khóa với `.env.example`. Đừng chạy lại bước thiết lập để ghi đè tệp. |
| Cổng đã bị chiếm hoặc đang chạy sai dịch vụ | Chạy `local:status`. Dừng dự án gây xung đột hoặc chọn cổng khác trước khi cài mới. |
| 401 | Kiểm tra issuer, thời hạn, trạng thái bật của OAuth client và thông tin xác thực. Đừng thử lại thao tác ghi khi chưa rõ nguyên nhân. |
| 403 / `verified_client_required` | Nhờ người vận hành xác minh đăng ký, subject của tài khoản dịch vụ và quyền được cấp rõ ràng. |
| 404 với dữ liệu riêng của ứng dụng hoặc Capability | Xác nhận quyền sở hữu và quyền được cấp hiện tại. Tài nguyên thuộc bên khác bị ẩn cũng trả về 404. |
| 412 / 428 | Đọc tài nguyên hiện tại và gửi chính xác ETag của tài nguyên trong `If-Match`. |
| 409 do xung đột khóa chống xử lý trùng | Dùng lại yêu cầu gốc với khóa gốc. Nếu chủ đích là tạo công việc mới, dùng khóa mới. |
| 503 / chưa sẵn sàng | Chạy doctor và `local:status`. Chỉ xem log của dịch vụ đang lỗi và giữ kín nội dung. |
| Migration bị từ chối do sai tổng kiểm tra hoặc do cơ sở dữ liệu bị lệch | Giữ lại dữ liệu và làm theo [hướng dẫn chẩn đoán migration](DEVELOPING.md#database-migrations). Tuyệt đối tránh sửa SQL đã áp dụng. |
| Endpoint C4 trả về 404 | Tính năng thực thi mặc định tắt và cần bật chủ động. Dùng dữ liệu kiểm thử riêng hoặc cấu hình vận hành đã được rà soát. |
| `auth_required` / `outcome_unknown` | Dừng thăm dò vì không thể tiếp tục xem công việc là đang chạy. Kiểm tra giới hạn khôi phục trong tài liệu. Đừng gửi lại yêu cầu tạo tác động bên ngoài. |

Cấu hình Compose sau khi phân giải và log của bên cung cấp có thể chứa thông tin
bí mật. Kiểm tra cục bộ trước khi chia sẻ. Xem các giới hạn vận hành còn lại trong
[Vận hành](OPERATIONS.md), [hướng dẫn nâng cấp và phát hành](RELEASE.md) và
[tài liệu rà soát bảo mật](SECURITY.md).
