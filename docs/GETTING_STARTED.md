<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Chạy Junctura trên máy cục bộ

Tài liệu này dành cho nhà phát triển ứng dụng. Bạn cần Git, Node 24 và Docker
Engine chạy được container Linux. Docker Desktop cũng dùng được. Bạn không cần
máy chủ, tên miền hay TLS công khai. Các bài kiểm tra bản phát hành cục bộ chạy
trên Windows PowerShell với Docker Desktop ở chế độ container Linux. CI chạy
kiểm tra trên Ubuntu 24.04. Quy trình này chưa kiểm chứng các nền tảng khác.

## Cài đặt, khởi động, kiểm tra trạng thái và dừng

Cách nhanh nhất chỉ cần Docker với Compose 2.20 trở lên.

```sh
curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
```

Trình cài đặt tải bản phát hành mới nhất vào `junctura` và dùng Node.js 24 nếu
máy đã có. Nếu chưa có, nó tải một bản vào `.junctura/node` rồi kiểm tra checksum.
Tiếp theo, nó kéo image Core và Console của bản phát hành đó, hoặc tự build nếu
chưa có image. Sau đó, nó tạo `.env`, khởi động hệ thống, cấp tài khoản và dữ
liệu demo, kiểm tra tình trạng hệ thống rồi in địa chỉ Console.
Đặt `JUNCTURA_VERSION`, `JUNCTURA_DIR`, `JUNCTURA_PORT`, `JUNCTURA_CONSOLE_PORT`,
`JUNCTURA_BUILD=1` hoặc `JUNCTURA_NODE=portable` để thay đổi các lựa chọn trên.
Nếu đã clone kho mã nguồn, chạy `bash install.sh`. Trên Windows, chạy lệnh này trong WSL2.

Nếu muốn tự chạy từng bước, mở PowerShell hoặc shell ở thư mục gốc của kho mã
nguồn rồi chạy các lệnh sau.

```sh
git clone https://github.com/vku2-open-source-2026/junctura-dxos.git
cd junctura-dxos
npm run setup
npm run doctor
npm run local:bootstrap
npm run healthcheck
```

Bước thiết lập dùng mẫu biến môi trường trong kho mã nguồn để tạo các bí mật
256 bit độc lập. Nếu đã có `.env`, bước này từ chối ghi đè. Giữ lại tệp đó và
các volume cơ sở dữ liệu. Sửa mật khẩu trong tệp không đổi mật khẩu của tài
khoản cơ sở dữ liệu hay realm Keycloak đã có. Trên Windows, lưu kho mã nguồn
trong tài khoản người dùng riêng tư và kiểm tra quyền truy cập trên hệ thống tệp.
Quyền 0600 của Unix không bảo đảm quyền tương ứng trong ACL của Windows.

### Dùng image đã phát hành

Quy trình phát hành đẩy image `ghcr.io/vku2-open-source-2026/junctura-core` và
`ghcr.io/vku2-open-source-2026/junctura-console` lên GitHub Container Registry
theo tag. Sau khi chạy `npm run setup`, bạn có thể dùng image theo tag để khỏi
phải build Core và Console trên máy.

```sh
export JUNCTURA_IMAGE_PREFIX=ghcr.io/vku2-open-source-2026/junctura
export JUNCTURA_IMAGE_TAG=v0.3.0
export JUNCTURA_PULL_POLICY=missing
docker compose --profile console pull
docker compose --profile console up --detach --wait
```

`JUNCTURA_IMAGE_PREFIX` và `JUNCTURA_IMAGE_TAG` chọn cả hai image đã phát hành.
`JUNCTURA_PULL_POLICY=missing` ngăn Compose build các image đó. Nếu bạn chưa đặt
các biến này, Compose vẫn build `junctura-core:local` và `junctura-console:local`
từ bản mã nguồn đang dùng. Khi cài theo tag, tránh dùng `npm run local:up` vì
lệnh này yêu cầu build cục bộ. Các dịch vụ bên thứ ba vẫn dùng đúng digest đã
ghim trong `compose.yaml`.

Trước khi khởi động, doctor cho biết cổng nào còn trống và dịch vụ nào đang dừng.
Sau khi khởi động, lệnh cho biết Gateway và Console đã sẵn sàng chưa. Lệnh chỉ
in tên các khóa cấu hình và giữ kín giá trị bí mật. Bạn có thể bỏ qua phần chẩn
đoán Python/OpenSSL vì phần này chỉ dùng cho kiểm thử tích hợp. Kết quả phải
báo cả C4A và C4B đang tắt.

`local:bootstrap` chỉ chạy `setup` nếu chưa có `.env`. Tiếp theo, lệnh chạy
`local:up` (build, khởi động, chạy migration và chờ tối đa 300 giây), rồi chạy
`directory:provision`, `env:provision`, `local:seed` và `local:console` trước
khi in URL của Console.

Bước cấp tài khoản tạo tài khoản chỉ đọc `demo` trong tenant `demo`. Bước này
cũng tạo các tài khoản `admin1`–`admin3` và tài khoản giám khảo chỉ đọc
`giamkhao` trong tenant `production`. Lệnh tạo mật khẩu lúc chạy và lưu vào
`.junctura/demo-accounts.json` (quyền 0600). Đầu ra không in mật khẩu. Gợi ý đăng
nhập công khai chỉ hiển thị `demo`. Tài khoản giám khảo mặc định hết hạn vào
ngày 2026-12-15. Hệ thống chỉ áp dụng thời hạn khi bạn chạy lại `env:provision`.
Nếu muốn bỏ qua tài khoản và dữ liệu mô phỏng, dùng `local:up`. Xem [Vận hành](OPERATIONS.md#máy-chủ-demo-công-khai).

`healthcheck` đọc `.env` để kiểm tra tiến trình có đang chạy và Foundation đã
cấu hình có sẵn sàng hay không. Khi cả hai đều đạt, lệnh in dòng sau ở cuối.

```text
Gateway liveness and configured Foundation readiness passed
```

Mở [Junctura Console](http://127.0.0.1:3000/#/getting-started). Origin của API là
`http://127.0.0.1:8080`. Console mở ở chế độ PREVIEW với dữ liệu mô phỏng. Chế
độ LIVE cần token hợp lệ. Console báo rõ nếu thiếu thông tin xác thực hoặc nếu
thông tin đó bị từ chối. Trình duyệt chỉ giữ token trong bộ nhớ. Đừng dán client
secret của OAuth client loại confidential vào Console. API Explorer liệt kê các
thao tác của Foundation. Khi cần quản trị Capability, hãy dùng hợp đồng HTTP
riêng trong tài liệu. Đừng suy đoán Console có chức năng quản trị Capability.

```sh
npm run local:status
npm run local:down
```

Khi dừng, hệ thống giữ lại các volume có tên của cơ sở dữ liệu và kho đối tượng.
Đừng dùng `down -v`, dọn volume hoặc dùng cờ chấp nhận migration đã có để sửa
lỗi khởi động. Nếu phát triển trực tiếp trên máy và chỉ chạy tiến trình
(`npm start` không có nhà cung cấp), dùng `node scripts/check-health.mjs`.
Lệnh `npm run healthcheck` kiểm tra toàn hệ thống nên còn yêu cầu `/ready`.

## Tác vụ vận hành để cấp và đăng ký thông tin xác thực cho ứng dụng

### Đăng ký nhanh trên hệ thống phát triển hoặc demo cục bộ

Khi làm nguyên mẫu Tầng 2/3 trên máy, bạn có thể dùng một lệnh để chạy toàn bộ
quy trình đăng ký bên dưới.

```sh
docker compose -f compose.yaml -f infra/openbao/compose.bootstrap.yaml up -d --wait
npm run app:enroll -- lichhop --display-name "Lịch họp"
node --env-file=.env.app.lichhop.local examples/sdk-foundation.mjs --enrolled
```

Lệnh tạo Keycloak client loại confidential `app-lichhop` và tài khoản dịch vụ
của client trong tenant. Lệnh cũng tạo danh tính demo cho chủ sở hữu và người
phê duyệt độc lập (`junctura-demo-owner-<tenant>`, `junctura-demo-approver-<tenant>`),
mỗi bên có quyền riêng. Sau khi tạo bản ghi đăng ký SQL gắn với subject đã xác
minh của tài khoản dịch vụ, lệnh đăng ký, phê duyệt và kích hoạt ứng dụng. Cuối
cùng, lệnh cấp AppRole và ghi cấu hình khởi tạo vào `.env.app.lichhop.local`.
Git bỏ qua tệp này.

Cấu hình ghi đè của Compose mở OpenBao trên cổng loopback 18200 để phát triển
cục bộ. Các tùy chọn gồm `--tenant`, `--origin https://exact.origin` và
`--display-name`. Chỉ chạy lệnh này trên hệ thống phát triển hoặc demo. Với
production, dùng quy trình thủ công đã được rà soát bên dưới.

### Quy trình thủ công đã được rà soát

Các client `tenant-a`, `tenant-b` và `reader` là dữ liệu định danh mô phỏng
dùng để kiểm tra xác thực Foundation. Chúng không có trạng thái ứng dụng đã
đăng ký và đang hoạt động, nên không truy cập được tài nguyên v2 riêng của ứng
dụng. Quyền `core-writer` không cho phép quản trị, đăng ký hay phê duyệt ứng dụng.

Quy trình sau đã được rà soát và phải do người vận hành cục bộ đáng tin cậy thực
hiện.

1. Tạo một Keycloak client loại confidential cho backend và tạo tài khoản dịch
   vụ cho client đó. Dùng chức năng quản trị đã xác thực để đọc lại cấu hình.
   Kiểm tra client đã bật, issuer khớp chính xác, thuộc tính tenant đúng và tài
   khoản thuộc nhóm tenant do quản trị viên quản lý.
2. Xác minh danh tính của chủ sở hữu và người phê duyệt. Hai vai trò này phải do
   hai người riêng biệt đảm nhiệm. Xác minh cả client quản lý của họ. Đăng ký
   chủ sở hữu và người phê duyệt độc lập với đúng các quyền cần thiết, dùng SQL
   trong mục [Đăng ký ứng dụng](CAPABILITIES.md#đăng-ký-ứng-dụng).
3. Đăng ký đúng OAuth client, chủ sở hữu và origin HTTPS chuẩn của nhà cung cấp.
   Gắn `resource_subject` với ID người dùng đã xác minh của tài khoản dịch vụ
   theo mục [đăng ký tài nguyên](SECURITY.md#phân-quyền-tài-nguyên). Đừng suy
   ra giá trị này từ tên người dùng hoặc cho phép ứng dụng ghi đè tenant hay chủ
   sở hữu.
4. Chủ sở hữu gửi POST đến `/v1/applications`. Người phê duyệt độc lập tạo phê
   duyệt ứng dụng tại `/v1/approvals`, gắn với digest và revision. Sau đó người
   này gửi POST đến `/v1/applications/{appId}/approve` kèm phê duyệt và giá trị
   `If-Match` chính xác. Làm theo [quy trình API đầy đủ](CAPABILITIES.md#đăng-ký-ứng-dụng).
5. Sau khi Core kích hoạt ứng dụng và ghi gói kết nối, cấp AppRole giới hạn trong
   phạm vi ứng dụng theo hướng dẫn bên dưới. Chuyển origin của OpenBao, RoleID và
   SecretID qua kênh cấu hình riêng của môi trường triển khai. Ghi lại thay đổi
   do người vận hành thực hiện.

Người thực hiện tác vụ quản lý và người phê duyệt độc lập dùng luồng
authorization code với PKCE. Token client credentials của backend chỉ xác thực
tài khoản dịch vụ đã đăng ký tương ứng. Phía máy chủ, Core xác minh issuer,
kiểm tra token còn hiệu lực, xác minh tenant, nhóm và vai trò, rồi đối chiếu
chính xác cặp client và subject. Core dùng cơ chế phân quyền SQL riêng để kiểm
tra lại quyền sở hữu và các quyền đã cấp.

Lệnh `npm run test:applications` dành riêng cho người vận hành chạy thử quy
trình. Lệnh tự tạo người dùng và client mô phỏng, thực hiện phê duyệt thật qua
PKCE rồi chạy ví dụ về bản ghi, đối tượng, quy trình và chia sẻ. Sau đó, lệnh
xóa dữ liệu định danh kiểm thử mà nó đã tạo. Chỉ chạy trên hệ thống phát triển
có thể bỏ đi sau khi thử. Lệnh không trả về thông tin xác thực đặc quyền có thể
dùng lại và không cấp quyền tự đăng ký cho ứng dụng thông thường.

## Khởi tạo ứng dụng phía máy chủ

Bạn cần cấu hình cho Core tài khoản đồng bộ ứng dụng Keycloak và OpenBao. Dùng
danh tính người vận hành OpenBao để bật AppRole tại `auth/approle` và cài chính
sách Core cho điểm gắn KV v2 của môi trường triển khai. Trong Compose cục bộ,
`secrets-init` làm cả hai việc. Khi ứng dụng đang hoạt động, người vận hành có
thể cấp RoleID và SecretID bằng
`sh scripts/provision-app-bootstrap.sh issue "$TENANT" "$APP_ID"`.
Chạy lệnh trong shell tin cậy của người vận hành rồi chuyển đầu ra vào cấu hình
triển khai được bảo vệ. Nếu dùng điểm gắn tùy chỉnh, đặt `SECRETS_MOUNT` cho cả
Core và lệnh của người vận hành, rồi chỉnh đường dẫn trong
[chính sách Core](../infra/openbao/junctura-core.hcl).

AppRole chỉ đọc được `<mount>/data/tenants/<tenant>/connections/<appId>`. SDK
dựa vào metadata `junctura_bundle` mà người vận hành cung cấp trong phản hồi
đăng nhập AppRole để biết đường dẫn cần đọc. Xem [API AppRole của OpenBao](https://openbao.org/docs/api/auth/approle/#generate-new-secret-id).
Gói kết nối chứa ID ứng dụng và tenant, origin của Gateway, issuer và realm
OIDC, các endpoint token và discovery, cùng thông tin xác thực client hiện hành.

Lệnh khởi tạo cấp token OpenBao có hiệu lực 2 phút và SecretID có hiệu lực
24 giờ. Nhờ người vận hành cấp lại SecretID trước khi hết hạn. Nếu đã ngừng
dùng một bản triển khai, xác minh danh tính của bản đó rồi chạy
`sh scripts/provision-app-bootstrap.sh revoke "$TENANT" "$APP_ID"`. Nếu ứng
dụng đã được kích hoạt trước khi có cơ chế cấp gói kết nối, hãy đổi bí mật
OIDC của ứng dụng một lần qua [Core](CORE_API.md#triển-khai-và-truy-cập-ứng-dụng).

Cung cấp các thiết lập riêng sau cho tiến trình backend. Dùng HTTPS nếu OpenBao
chạy từ xa. Giữ SecretID và gói kết nối trong cấu hình và bộ nhớ phía máy chủ.

```text
JUNCTURA_OPENBAO_URL=https://openbao.example.org
JUNCTURA_OPENBAO_ROLE_ID=<app role ID>
JUNCTURA_OPENBAO_SECRET_ID=<app secret ID>
```

```sh
node --env-file=.env.app.lichhop.local examples/sdk-foundation.mjs --enrolled
```

Ví dụ in danh tính đã xác minh và xác nhận ứng dụng đã tạo, đọc và xóa bản ghi
riêng của mình. [Ví dụ HTTP](../examples/foundation-http.mjs) có thêm phần về
đối tượng, quy trình và cách chia sẻ quyền đọc có thời hạn. Xem các thiết lập
bắt buộc cho bên nhận quyền trong
[DEVELOPING](DEVELOPING.md#dữ-liệu-demo-và-quy-trình-cho-nhà-phát-triển).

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

Mặc định, bộ nạp cache gói kết nối trong 30 giây và gộp các yêu cầu đọc đồng
thời. Đặt `cacheMs: 0` để tải gói mỗi lần gọi bộ nạp. Dùng `refresh: true` để
tải ngay sau khi đổi thông tin xác thực. Nếu tải lại thất bại, lời gọi bộ nạp
trả về lỗi. Để dùng thông tin xác thực mới, tạo lại Gateway client từ gói mới
nhất. Xem [mã lỗi SDK](../sdk/node/README.md#lỗi-khởi-tạo).

Bạn có thể dùng SDK để truy vấn danh tính, thao tác với bản ghi và đối tượng v2,
truy cập định nghĩa quy trình và khởi động quy trình. SDK cũng hỗ trợ khám phá
Capability được cấp quyền, yêu cầu thực thi Capability hoặc kế hoạch phối hợp
và thăm dò trạng thái trong giới hạn cho phép. Với các API
Foundation/Registry/Trust khác có trong tài liệu, `request(path, options)` trả
về `Response` chuẩn, bao gồm ETag và phản hồi phê duyệt. Bạn vẫn phải đăng ký,
cấp quyền và phê duyệt riêng. Hợp đồng OpenAPI là nguồn chuẩn. Bộ khai báo nhỏ
này không cam kết bao quát toàn bộ mô hình sinh tự động.

Tiến trình giữ token OAuth client credentials trong bộ nhớ. SDK làm mới token
cho các yêu cầu tiếp theo mà ứng dụng chủ động gửi. SDK không tự thử lại thao
tác thay đổi dữ liệu. Trước khi gửi, lưu khóa chống xử lý trùng và nội dung yêu
cầu gốc. Nếu hết thời gian chờ, máy chủ vẫn có thể đã nhận công việc.
`JuncturaError` cung cấp `status`, `code` và `requestId` nếu có, sau khi lọc
thông tin nhạy cảm. Lỗi không đưa lại nội dung phản hồi thô từ dịch vụ nguồn.
Đừng ghi cấu hình client hoặc nội dung yêu cầu vào log.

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
4. Chủ sở hữu bên cung cấp gửi POST đến `/v1/trust/grants`. Gắn quyền với đúng
   bên cung cấp, một bên sử dụng khác, phiên bản và digest của Capability, các
   quyền đã khai báo, thời hạn và subject trực tiếp. Yêu cầu riêng `discover`
   và `invoke`. Một quản trị viên khác ghi nhận phê duyệt cấp quyền rồi kích
   hoạt quyền qua `/v1/trust/grants/{grantId}/activate`.
5. Bên sử dụng gọi `junctura.discover()` để xem metadata mà mình đang có quyền
   truy cập. Quyền chỉ cho phép invoke không bao gồm quyền khám phá. URL bên
   cung cấp hay header tenant do bên sử dụng gửi không thể mở rộng quyền.
6. Gửi tham chiếu Capability khi cấu hình vận hành đã qua rà soát, C4A đã bật
   và các origin HTTPS khớp chính xác với danh sách đã phê duyệt.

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
qua `/v1/capability-authorizations/introspect` trước khi thực thi. Cả đầu vào
và đầu ra đều phải khớp với schema đã phát hành. SDK cung cấp client cho bên
sử dụng và không triển khai máy chủ cho bên cung cấp. SDK không chuyển thông
tin xác thực Core cho bên cung cấp.

7. Với C4B, bên sử dụng phải đăng ký và được cấp rõ quyền `compositions.write`
   trước khi tạo kế hoạch tại `/v1/compositions`. Dùng 1–16 bước theo thứ tự.
   Ghim chính xác Capability cho từng bước. Khi liên kết dữ liệu, dùng toàn bộ
   giá trị đầu ra của bước trước và tuân theo các quy tắc tương thích mà C3 hỗ
   trợ. Xác thực đúng phiên bản bằng ETag. Một người khác có quyền
   `compositions.approve` phải phê duyệt digest và revision của kế hoạch. Sau
   đó, người có quyền phát hành công bố kế hoạch. Mỗi bước cần một quyền
   invoke riêng, khớp chính xác và còn hiệu lực. Xem các liên kết đến nội dung
   POST, PUT, phê duyệt và dữ liệu mẫu về kế hoạch trong mục
   [phối hợp có giới hạn](CAPABILITIES.md#phối-hợp-năng-lực).

```js
const accepted = await junctura.execute({
  kind: 'composition', compositionId, version: '1.0.0', compositionDigest,
}, { value: 'synthetic input' }, originalPersistedUuid);
const result = await junctura.waitForExecution(accepted.executionId);
```

SDK dừng thăm dò khi gặp `auth_required` hoặc bất kỳ trạng thái kết thúc nào.
Trong quá trình thăm dò, SDK không cấp quyền lại, khởi động lại hay điều phối
lại công việc. Nếu gặp `outcome_unknown`, bạn chưa biết hệ thống bên ngoài đã
nhận công việc hay chưa. C4B không hỗ trợ tiếp tục công việc, đồ thị có hướng
không chu trình (DAG), vòng lặp tùy ý, thử lại hay thông tin xác thực HA. C4B
cũng không bảo đảm tác động bên ngoài chỉ xảy ra đúng một lần. Khi bạn thu hồi
đúng quyền đã cấp, hệ thống chặn các lần điều phối hoặc đổi vé sau đó. Quyền
thay thế dù đã được phê duyệt cũng không khôi phục được lượt giữ chỗ đã ghim
vào quyền cũ.

## Chạy thử Capability (tùy chọn)

Cài các công cụ xác thực dành riêng cho môi trường phát triển và bảo đảm máy
chủ có OpenSSL.

```sh
python -m pip install -r requirements-contracts.txt
npm run test:capabilities
npm run test:compositions
```

Các bộ minh họa và kiểm thử hồi quy này dành cho người vận hành. Bạn không cần
chạy chúng khi thiết lập ứng dụng thông thường. Chạy lần lượt các bộ kiểm thử
trên hệ thống cục bộ có thể bỏ đi sau khi thử. Các bộ kiểm thử tạo quyền mô
phỏng, các danh tính người dùng độc lập, hai bên cung cấp kỹ thuật riêng tư
và một bên sử dụng. Chúng dùng HTTP/OIDC, PostgreSQL và Flowable chạy thật để
kiểm tra quy trình từ đăng ký, phát hành manifest, phê duyệt độc lập và cấp
đúng quyền đến khám phá, gọi thực thi, phối hợp theo thứ tự và thu hồi quyền.

Các bản Core chạy riêng cho kiểm thử chủ động bật C4A/C4B. Gateway thông
thường vẫn tắt cả hai. Các bộ kiểm thử giữ lại bằng chứng mô phỏng trong SQL
và nhật ký kiểm toán, rồi dọn danh tính và container do chúng tạo. Dùng thông
tin xác thực kiểm thử của người vận hành. Đừng chạy trên dữ liệu người dùng
thật.

Khi tích hợp bên cung cấp của bạn, làm theo thứ tự gọi HTTP trong
[Capability Registry](CAPABILITIES.md#sổ-đăng-ký-năng-lực),
[Direct Trust](CAPABILITIES.md#cấp-quyền-trust-trực-tiếp),
[gọi thực thi có kiểm soát](CAPABILITIES.md#thực-thi-năng-lực) và
[phối hợp có giới hạn](CAPABILITIES.md#phối-hợp-năng-lực).
Dùng [Capability OpenAPI](contracts/capability-api-v1.openapi.json) làm nguồn
chuẩn khi tra nội dung chính xác của yêu cầu, các quyền độc lập, ETag và trạng
thái được hỗ trợ.

## Tra cứu lệnh

| Lệnh | Tác dụng |
| --- | --- |
| `npm run setup` | Tạo `.env` với mật khẩu ngẫu nhiên (chạy một lần) |
| `npm run local:bootstrap` | Khởi tạo demo cục bộ bằng `setup` (nếu cần), `local:up`, `env:provision`, `local:seed`, `local:console` |
| `npm run local:up` / `local:down` / `local:status` | Khởi động, dừng (giữ lại dữ liệu) và kiểm tra trạng thái hệ thống |
| `npm run healthcheck` · `npm run doctor` | Kiểm tra trạng thái sẵn sàng · kiểm tra cấu hình |
| `npm run app:enroll -- <name>` | Đăng ký và phê duyệt ứng dụng mới |
| `npm run trust:graph` · `-- token` | Tạo dữ liệu demo cho đồ thị tin cậy (4 ứng dụng, 3 Capability, 5 lượt cấp quyền) · in token của người phê duyệt để dùng trong Console |
| `npm run audit:chain` · `-- tamper` · `-- restore` | Minh họa tính toàn vẹn của chuỗi kiểm toán qua các bước xác minh, can thiệp vào một sự kiện và khôi phục |
| `npm run provider:pki -- <name>…` | Tạo CA và chứng chỉ TLS cho các bên cung cấp Capability nội bộ ở Tầng 2/3 |
| `npm run backup` · `npm run restore -- <directory> --yes` | Sao lưu · khôi phục toàn bộ dữ liệu |
| `npm run console` | Chạy Console ở chế độ phát triển |
| `npm run env:provision` | Tạo hoặc cập nhật tài khoản `demo`/`production`, quyền trên Console và gợi ý đăng nhập (chỉ cho `demo`) |
| `npm run local:seed` | Nạp dữ liệu mô phỏng qua API thật. Lệnh từ chối chạy với `production`, `tenant-a` và `tenant-b` |
| `npm run local:console` | Build lại Console kèm gợi ý đăng nhập ([hướng dẫn](OPERATIONS.md#máy-chủ-demo-công-khai)) |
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
| Migration bị từ chối do sai tổng kiểm tra hoặc do cơ sở dữ liệu bị lệch | Giữ lại dữ liệu và làm theo [hướng dẫn gỡ lỗi migration](DEVELOPING.md#migration-cơ-sở-dữ-liệu). Tuyệt đối tránh sửa SQL đã áp dụng. |
| Endpoint C4 trả về 404 | Tính năng thực thi mặc định tắt và cần bật chủ động. Dùng dữ liệu kiểm thử riêng hoặc cấu hình vận hành đã được rà soát. |
| `auth_required` / `outcome_unknown` | Dừng thăm dò vì không thể tiếp tục xem công việc là đang chạy. Kiểm tra giới hạn khôi phục trong tài liệu. Đừng gửi lại yêu cầu tạo tác động bên ngoài. |

Cấu hình Compose sau khi phân giải và log của bên cung cấp có thể chứa thông tin
bí mật. Kiểm tra trên máy trước khi chia sẻ. Xem các giới hạn vận hành còn lại
trong [Vận hành](OPERATIONS.md), [hướng dẫn nâng cấp và phát hành](RELEASE.md) và
[tài liệu rà soát bảo mật](SECURITY.md).
