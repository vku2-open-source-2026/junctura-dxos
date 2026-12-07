<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Hướng dẫn vận hành

Chạy hệ thống Compose Tầng 1 trên một máy chủ và thao tác từ thư mục gốc của kho mã. Các quyết định nghiệp vụ thuộc về ứng dụng Tầng 3.

## Khởi động, kiểm tra và dừng

Dùng Node.js 24 và Docker có Compose, với container Linux.

```sh
npm run setup
npm run check
npm test
docker compose config --quiet
npm run local:up
npm run healthcheck
docker compose exec -T core node scripts/check-health.mjs
npm run local:status
npm run local:down
```

`local:up` dựng Core và Console, sau đó chạy các bước khởi tạo và migration. Để chạy mà không có Console,
dùng `docker compose up --build --detach --wait --wait-timeout 900`. Kiểm tra bằng
`docker compose ps` và dừng bằng `docker compose down`. Gateway lắng nghe tại `127.0.0.1:${PORT:-8080}`.
Profile `console` mở cổng `127.0.0.1:${CONSOLE_PORT:-3000}`. Các cổng của dịch vụ cung cấp không mở ra máy chủ.

Bước thiết lập tạo thông tin xác thực riêng trong `.env` và từ chối ghi đè nếu tệp đã tồn tại. Hãy bổ sung
các cấu hình còn thiếu bằng tay. Sửa mật khẩu trong tệp không đổi mật khẩu của các tài khoản hiện có. Chỉ cấp quyền
truy cập Docker và `.env` cho người vận hành đáng tin cậy. Cấu hình Compose sau khi nội suy chứa thông tin bí mật.
Dùng `config --quiet` và tránh để thông tin xác thực xuất hiện trong nhật ký, issue hoặc sản phẩm đầu ra của CI.

`/health` kiểm tra tiến trình còn chạy. `/ready` kiểm tra các dịch vụ phụ thuộc đã cấu hình và có thể trả về `503`
ngay cả khi tiến trình vẫn chạy. `healthcheck` yêu cầu cả hai phép kiểm tra đều đạt. Kiểm tra trạng thái sẵn sàng có giới hạn
và không bảo đảm giao dịch thành công. Gateway dùng DNS của Docker để phân giải địa chỉ khi container Core hoặc Identity được tạo lại.

Các dịch vụ chạy liên tục dùng `restart: unless-stopped`. Các tác vụ `data-migrate`, `secrets-init` và `workflow-init`
không tự khởi động lại. Sau khi máy chủ khởi động lại, OpenBao có thể bị niêm phong. Chạy `npm run local:up` để khởi tạo lại.

Chạy lần lượt các bộ kiểm thử sau trên một hệ thống dùng riêng cho kiểm thử, có thể xóa bỏ và không có lưu lượng ứng dụng.

```sh
npm run test:integration
npm run test:applications
npm run test:capabilities
npm run test:compositions
npm run test:malware-scan
npm run test:secrets
npm run test:recovery
npm run test:audit
```

Các bộ kiểm thử dùng chung cơ sở dữ liệu nguồn. Kiểm thử tích hợp dừng các dịch vụ phụ thuộc và tạo lại
container. Kiểm thử nhật ký kiểm toán khởi động lại PostgreSQL, nên chạy sau các bộ kiểm thử phụ thuộc vào phiên.

## Kiểm tra cấu hình được quản lý và khả năng tự phục hồi

Chạy `npm run reconcile -- --check` trên hệ thống đang hoạt động để báo cáo sai lệch và trả về mã thoát khác 0
khi có sai lệch. Lệnh kiểm tra cấu hình máy khách Console đã khai báo, các phạm vi quyền bắt buộc, realm, vai trò
và trình ánh xạ của Console, chính sách OpenBao `junctura-core`, phiên bản và giá trị kiểm tra của migration,
cùng dấu vân tay của lược đồ đã cài đặt. Kết quả nêu tên cấu hình bị ảnh hưởng. Dùng thông tin xác thực của người vận hành hệ thống đó.

`npm run reconcile -- --apply` bổ sung mục còn thiếu trong Keycloak và cập nhật chính sách OpenBao được quản lý.
Xem lại các thiết lập Keycloak hiện có bị sai lệch trước khi chỉnh sửa. Nếu cơ sở dữ liệu có sai lệch, dùng
trình chạy migration theo hướng dẫn trong [Migration cơ sở dữ liệu](DEVELOPING.md#database-migrations).

Core, Data, SeaweedFS và các dịch vụ chạy liên tục khác tuân theo chính sách khởi động lại của Compose.
Chạy `test:self-heal` trên hệ thống phát triển biệt lập hoặc trong CI. Kiểm thử kết thúc tiến trình Core đang chạy,
rồi kiểm tra chính container đó khởi động lại và Gateway trả lại trạng thái sẵn sàng qua `/ready` trong vòng 45 giây.

## Dữ liệu lưu bền vững và nâng cấp

| Volume | Dữ liệu cần giữ |
| --- | --- |
| `postgres-data` | Cơ sở dữ liệu định danh, dữ liệu có cấu trúc và quy trình |
| `object-data` | Các khối dữ liệu SeaweedFS, trạng thái master và siêu dữ liệu LevelDB của filer |
| `clamav-signatures` | Chữ ký mã độc |
| `openbao-data` | Trạng thái Raft của OpenBao |
| `openbao-operator` | Khóa giải niêm phong và mã thông báo gốc trong `init.json` |
| `openbao-init` | Mã thông báo Core dùng khi chạy, lưu trong `core-token` |

`local:down` và lệnh `docker compose down` thông thường giữ lại các volume. Tuyệt đối không dùng `down -v`,
dọn volume hoặc đặt lại theo cách xóa dữ liệu trên hệ thống cần giữ. Migration chỉ tiến về phía trước.
Giữ lại các tệp đã áp dụng và lịch sử cấp quyền. Xem [Hướng dẫn phát triển](DEVELOPING.md) về cách đánh số, giá trị
kiểm tra, cách phát hiện sai lệch và khôi phục trình chạy migration. Keycloak chỉ dùng cấu hình import realm để
khởi tạo realm trống. Sửa JSON không di chuyển realm hiện có. Flowable tự khởi tạo lược đồ cơ sở dữ liệu.

Trước khi đổi phiên bản đã ghim trong [compose.yaml](../compose.yaml), hãy xem hướng dẫn migration, thông báo
giấy phép và bảo mật của dự án nguồn. Sao lưu đồng bộ các kho dữ liệu và giữ lại thông tin ghim cũ. Image cũ có thể không đọc được cơ sở dữ liệu đã migration.

## Thông tin bí mật (OpenBao)

| Loại | Ví dụ | Cách lưu trữ và xử lý |
| --- | --- | --- |
| Dùng khi khởi tạo | Thông tin xác thực cơ sở dữ liệu, Keycloak và Flowable, cùng mã thông báo gốc và khóa giải niêm phong của OpenBao | Do `setup` / `secrets-init` tạo, lưu trong `.env` riêng và `openbao-operator` |
| Dùng khi chạy | Thông tin xác thực dùng để tích hợp ứng dụng | OpenBao KV v2, theo đường dẫn tenant và ứng dụng do máy chủ tạo |

`secrets` lưu trạng thái Raft tại `/openbao/file` và không mở cổng trên máy chủ. `secrets-init` chỉ khởi tạo
một lần, với một phần khóa và ngưỡng là một. Tác vụ này giải niêm phong, bật KV v2 tại `secret/` và bật AppRole,
áp dụng chính sách `junctura-core`, rồi dùng lại mã thông báo Core còn hiệu lực hoặc tạo mã mới. Core gắn
`openbao-init` ở chế độ chỉ đọc và đọc `/run/junctura/core-token` theo biến `SECRETS_TOKEN_FILE`. Mã thông báo gốc và khóa giải niêm phong được lưu riêng.

`/v2/secrets/{name}` yêu cầu định danh ứng dụng đã đăng ký và đang hoạt động.

- `PUT` yêu cầu quyền ghi và chỉ nhận `{ "value": "..." }` (không rỗng, tối đa 8 KiB UTF-8).
  Yêu cầu thành công trả về siêu dữ liệu (`201`). Gửi lại yêu cầu để luân chuyển sang phiên bản mới.
- `GET` trả về `{ name, version, present }` (`200`) và không bao giờ trả về dữ liệu dạng rõ. Tên không tồn tại trả về `404`.
- `DELETE` yêu cầu quyền ghi và xóa vĩnh viễn siêu dữ liệu cùng mọi phiên bản (`204`).

Tên phải khớp với `[a-z][a-z0-9_-]{0,62}`. Máy chủ tạo đường dẫn theo mẫu `secret/data/tenants/{tenant}/apps/{app}/{name}`.
Bên gọi không thể tự chọn đường dẫn. Hệ thống từ chối truy cập nếu không xác minh được quyền hoặc không kết nối được OpenBao.
Bộ điều hợp nội bộ có thể dùng `readSecretValue` trong cùng tiến trình. Tuyệt đối không cung cấp hàm này cho trình duyệt hoặc máy khách HTTP.
Không đưa các giá trị dùng khi chạy vào nhật ký, dữ liệu gửi tới Console hoặc nội dung bản ghi kiểm toán. Xem [Bảo mật](SECURITY.md).

Các bộ thông tin kết nối của ứng dụng nằm dưới `secret/data/tenants/<tenant>/connections/<appId>`.
Sau khi kích hoạt, cấp AppRole chỉ đọc để khởi tạo kết nối, đúng theo UUID ứng dụng và tenant.
Với bản triển khai Compose hiện có, chạy lại `secrets-init` để áp dụng ACL mới của Core và bật
AppRole trước khi phê duyệt hoặc luân chuyển máy khách ứng dụng. Nhà phát triển ứng dụng chạy cục bộ có thể
bật cổng lắng nghe trên loopback qua `infra/openbao/compose.bootstrap.yaml`. Xem
[Khởi tạo kết nối ứng dụng](GETTING_STARTED.md#bootstrap-a-server-side-application).

Để luân chuyển mã thông báo Core, dùng thông tin xác thực của người vận hành để thu hồi mã cũ, xóa `core-token`
khỏi `openbao-init`, chạy `docker compose run --rm secrets-init`, rồi chạy
`docker compose up -d --force-recreate core`. Chỉ xóa tệp sẽ không thu hồi mã thông báo.
Giữ bản sao khôi phục ngoại tuyến đã mã hóa của trạng thái OpenBao và `openbao-operator/init.json`.
Chỉ có thông tin khởi tạo thì không thể khôi phục dữ liệu đã mất. Tuyệt đối không gắn thông tin này vào Core.
Quản trị viên máy chủ và Docker vẫn phải là người đáng tin cậy.

## Quét mã độc trong đối tượng (ClamAV)

Bên gọi đã xác thực và có quyền ghi gửi `application/octet-stream` (tối đa 5 MiB) đến `/v1/objects` hoặc
`/v2/objects`. Core lưu dữ liệu nhị phân dưới `junctura-quarantine/` rồi dùng ClamAV INSTREAM quét chính
dữ liệu đó trong bộ nhớ. Nếu dữ liệu sạch, Core đưa dữ liệu vào SeaweedFS. Với v2, `object_commit`
chạy sau khi dữ liệu được đưa vào kho. Không thể đọc hoặc chia sẻ đối tượng có `version = NULL`. Nếu yêu cầu thay thế bị từ chối, phiên bản sạch trước đó vẫn được giữ lại.

| Điều kiện | Phản hồi HTTP của Core và kết quả lưu |
| --- | --- |
| Kết quả quét sạch | `201` nếu tạo mới, `200` nếu thay thế. Core trả về mã định danh và kích thước đối tượng, đồng thời đưa dữ liệu vào kho. |
| Phát hiện mã độc / EICAR FOUND | `422 malware_detected`. Không tạo phiên bản mới. |
| Trình quét không khả dụng hoặc kết quả không hợp lệ | `503 malware_scanner_unavailable`. Không tạo phiên bản mới. |
| Quét quá thời gian chờ | `503 malware_scan_timeout`. Không tạo phiên bản mới. |
| Nội dung yêu cầu vượt quá 5 MiB | Core trả về `413 body_too_large`. Không đưa dữ liệu vào kho. |
| Nội dung yêu cầu rỗng | `400 empty_object`. Không đưa dữ liệu vào kho. |
| Sai loại nội dung | `415 binary_required`. Không đưa dữ liệu vào kho. |
| Kho đối tượng không khả dụng | `503 objects_unavailable`. Yêu cầu thất bại. |

Compose ghim `clamav/clamav-debian:1.5.4` theo digest. Dịch vụ chỉ dùng mạng nội bộ `scanner` và
không mở cổng 3310 ra máy chủ. Các chữ ký được lưu trong `clamav-signatures`. FreshClam chạy bên trong image.
Kiểm tra độ mới của chữ ký và bảo đảm có cách cập nhật được phê duyệt, vì dịch vụ dùng mạng nội bộ.
Giới hạn bộ nhớ là `2G`. Nếu khởi tạo chậm, xem `docker compose logs clamav` và `npm run local:status`.
Khi đã cấu hình kho đối tượng, Core yêu cầu trình quét phản hồi `PING` để báo sẵn sàng. Compose kiểm tra bằng
`clamdscan --ping`. `CLAMAV_TIMEOUT_MS` mặc định là `30000`. Hệ thống cố xóa dữ liệu cách ly sau mỗi lần xử lý,
dù thành công hay thất bại. Sau sự cố, kiểm tra các đường dẫn còn sót dưới `junctura-quarantine/` trước khi dọn.
Gateway có thời gian chờ đọc phản hồi từ dịch vụ phía sau là 15 giây, nên có thể trả về `504` trước khi hết thời gian quét mặc định 30 giây.

## Giao diện trang đăng nhập

Compose gắn `infra/keycloak/themes/junctura/` vào `identity`. Giao diện `login/` kế thừa các mẫu `keycloak.v2`
và có CSS, thông báo cùng script ngôn ngữ (`vi` mặc định, có hỗ trợ `en`). Realm mới tự nhập giao diện này.
Với realm hiện có, chạy các lệnh sau.

```sh
docker compose up -d identity
npm run login-theme:apply
```

Script dùng `PUBLIC_URL` để quản trị. Nếu các tuyến quản trị công khai bị chặn, dùng
`PUBLIC_URL=http://127.0.0.1:8080 npm run login-theme:apply` và chỉnh cổng cho phù hợp.

## Sao lưu và khôi phục

Migration 061 lưu yêu cầu truy cập năng lực trong `trust_private.access_requests`, dưới RLS theo tenant.
Bản sao lưu dữ liệu có cấu trúc của PostgreSQL chứa các yêu cầu cùng các quyền tin cậy liên kết với chúng.
RPC cho danh mục và yêu cầu truy cập dùng các vai trò hiện có của hệ thống năng lực và hệ thống tin cậy.

```sh
npm run backup                          # backups/<YYYYMMDD-HHMMSS>/
npm run restore -- backups/20261103-220000 --yes
npm run healthcheck
```

[backup.mjs](../scripts/backup.mjs) tạo bản dump định dạng custom cho `junctura_identity`, `junctura_data` và
`junctura_workflow`, cùng tệp `objects.tar.gz` và bản kê ghi giá trị SHA-256 và commit nguồn. Script dừng
`objects` để đóng gói volume, rồi khởi động lại. Hãy tạm dừng các thao tác ghi vì từng cơ sở dữ liệu được dump riêng,
không tạo thành một snapshot đồng bộ. Git bỏ qua `backups/`. Thư mục này chứa dữ liệu định danh và dữ liệu riêng tư, nên cần bảo vệ như `.env`.

Lệnh sao lưu ba cơ sở dữ liệu PostgreSQL và kho đối tượng. Phải lưu riêng OpenBao, `.env` và
thông tin xác thực để có thể khôi phục toàn bộ hệ thống. Khi toàn bộ trạng thái ứng dụng đã chuyển sang Tầng 1,
bản sao lưu đồng bộ các kho của Tầng 1 sẽ bao gồm trạng thái đó. Hướng dẫn này mô tả đầy đủ phạm vi sao lưu và
các thành phần cần sao lưu riêng.

Quy trình khôi phục kiểm tra giá trị kiểm tra trước khi thay đổi dữ liệu, yêu cầu `--yes` và tạo bản sao lưu dự phòng tại
`backups/pre-restore-*` trừ khi chỉ định `--no-safety-backup`. Quy trình dừng các dịch vụ ứng dụng,
xóa rồi tạo lại ba cơ sở dữ liệu với chủ sở hữu, ACL và RLS ban đầu, thay thế volume đối tượng,
sau đó khởi động hệ thống với `--wait`. Dùng lại cùng tệp `.env` và các vai trò PostgreSQL đã khởi tạo.
Bản sao lưu không chứa mật khẩu của các vai trò, `.env` hoặc các volume chứa dữ liệu, thông tin vận hành và mã thông báo của OpenBao.
Với bản dump tạo sau khi áp dụng migration 052, cụm PostgreSQL đích phải có sẵn vai trò
`junctura_consent_lookup` (`NOLOGIN NOBYPASSRLS`), là chủ sở hữu của `app_private.resource_consent_target`.

## Sao lưu và khôi phục ứng dụng

```sh
npm run app-backup -- <appId> [--out path]
npm run app-restore -- <archive-directory> --yes [--replace]
```

Gói sao lưu chứa lược đồ bộ sưu tập, bản ghi, siêu dữ liệu đối tượng và dữ liệu nhị phân theo phiên bản, hạn mức
đối tượng, chia sẻ tài nguyên, các chính sách đọc và kiểm toán do ứng dụng sở hữu, cùng các hàng đợi và thông điệp
thuộc ứng dụng đó. Thông điệp được giới hạn theo tenant và hàng đợi chứa chúng. Hệ thống từ chối sao lưu nếu còn quyền
giữ thông điệp đang hiệu lực và không bao giờ xuất thông tin xác thực của quyền giữ đó.
Ứng dụng gửi thông điệp trong quá khứ vẫn được chấp nhận. Khi khôi phục, hệ thống kiểm tra ứng dụng gửi và nhận
có tồn tại trong cùng tenant và các phiên bản năng lực được tham chiếu có tồn tại trong ứng dụng sở hữu hàng đợi.
Bước này không đối chiếu danh sách cấp quyền hiện tại. Quy trình khôi phục khóa các hàng dữ liệu của hàng đợi
thuộc ứng dụng để lệnh thao tác hàng đợi không thể xen vào. Nếu đích còn quyền giữ đang hiệu lực, hệ thống từ chối
khôi phục và giữ nguyên quyền đó. Gói sao lưu phiên bản 1 không thể thay thế trạng thái nằm ngoài phạm vi của gói.
Siêu dữ liệu JSON lấy từ một snapshot PostgreSQL. Mỗi đối tượng được tải theo phiên bản trong snapshot đó.
Bản kê ghi tenant, ứng dụng, phiên bản migration, thời điểm tạo và giá trị kiểm tra của từng mục.
Khi gói sao lưu được xác minh, hệ thống ghi một sự kiện kiểm toán sao lưu. Các hàng kiểm toán nguồn được lưu làm bằng chứng.

Hệ thống đích phải có ứng dụng và đăng ký tương ứng. Các thư mục dùng chung, chủ thể bảo mật và ứng dụng
được cấp quyền phải tồn tại ở đích. Tạm dừng hoạt động của ứng dụng trong lúc khôi phục. Core kiểm tra và quét
dữ liệu nhị phân đã đưa vào vùng tạm trước khi giao dịch SQL chuyển siêu dữ liệu đối tượng sang dữ liệu mới.
Giao dịch lưu bằng chứng kiểm toán nguồn tách khỏi chuỗi đích và ghi một sự kiện khôi phục. Nếu giao dịch thất bại,
các phiên bản đối tượng trước đó vẫn dùng được. Các gói sao lưu hiện có tiếp tục tuân theo vòng đời chỉ đọc.

Gói sao lưu ghi lại các hàng và nội dung kiểm toán thuộc ứng dụng để làm bằng chứng nguồn. Quy trình khôi phục
không bao giờ chép chúng vào chuỗi đích. Gói không chứa thông tin xác thực đăng ký, thông tin bí mật của hệ thống
định danh, phiên Keycloak đang hoạt động hoặc trạng thái thực thi của Flowable.

### Phạm vi trạng thái thuộc ứng dụng

Gói chỉ chứa trạng thái có thể dựng lại với cùng quyền sở hữu. Nếu ứng dụng có trạng thái ngoài phạm vi của gói,
lệnh sao lưu dừng trước khi tạo thư mục đầu ra hoặc ghi bất kỳ mục nào. Lệnh khôi phục dừng trước khi đưa dữ liệu
nhị phân của đối tượng vào vùng tạm hoặc bắt đầu giao dịch khôi phục. Thông báo từ chối có định dạng cố định.

```text
app_backup_unsupported_state: app_assignment=2, workflow_execution=1
```

Phần sau mã lỗi liệt kê mọi loại có số hàng khác 0, kèm số hàng, theo thứ tự tên loại. Một lượt thực thi Flowable
đang chạy, một lượt giữ chỗ đang chờ hoặc một lượt thực thi không có lịch sử tương ứng đều được tính là
`workflow_execution`. Nếu yêu cầu tra lịch sử thất bại, lệnh báo
`workflow_execution=unknown` cùng những số đếm đã biết. Các lượt thực thi đã hoàn tất và có lịch sử tương ứng
trong tenant không còn chặn lệnh. Khi khôi phục, hệ thống khóa sổ theo dõi quy trình và kiểm tra lại trạng thái SQL
trước khi chuyển dữ liệu. Lịch sử quy trình đã hoàn tất vẫn nằm ở đích.

| Trạng thái ứng dụng | Nơi lưu | Khóa xác định chủ sở hữu | Có trong gói | Khôi phục |
| --- | --- | --- | --- | --- |
| Bản ghi ứng dụng và đăng ký | `app_private.applications`, `app_private.enrollments` | `app_id`, `oauth_client_id` | Không | Phải có sẵn ở đích |
| Chủ thể quản lý | `app_private.principals` | `management_client` | Không | Phải có sẵn ở đích |
| Lược đồ bộ sưu tập | `app_private.record_collections` | `owner_app_id` | Có | Thay thế hoặc chèn |
| Bản ghi | `core.app_records` | `owner_app_id` | Có | Thay thế hoặc chèn |
| Dữ liệu chiếu theo trường | `app_private.record_field_values` | `owner_app_id` | Dữ liệu dẫn xuất | Dựng lại từ bản ghi |
| Quyền đọc | `app_private.record_read_grants` | `owner_app_id` | Có | Thay thế hoặc chèn |
| Danh mục hành động kiểm toán bản ghi | `app_private.app_audit_actions` | `app_id` | Có | Thay thế hoặc chèn |
| Siêu dữ liệu, dữ liệu nhị phân và hạn mức đối tượng | `app_private.resource_objects`, kho đối tượng, `app_private.object_quotas` | `owner_app_id` | Có | Đưa vào vùng tạm rồi chuyển sang dữ liệu mới trong một giao dịch |
| Chia sẻ tài nguyên | `app_private.resource_shares` | `owner_app_id` | Có | Thay thế hoặc chèn chia sẻ do ứng dụng sở hữu. Chia sẻ nhận từ ứng dụng khác vẫn thuộc ứng dụng đã chia sẻ. |
| Hàng đợi và thông điệp | `app_private.message_queues`, `app_private.queue_messages` | `owner_app_id`, hàng đợi chứa thông điệp | Có | Thay thế hoặc chèn hàng đợi do ứng dụng sở hữu. Các ứng dụng khác giữ nguyên hàng đợi và thông điệp của mình. |
| Quyền giữ thông điệp đang hiệu lực | `app_private.queue_messages` | Hàng đợi chứa thông điệp hoặc `lease_app_id` | Không | Từ chối (`queue_lease`), kể cả ở lần thử cuối được phép |
| Bằng chứng và nội dung kiểm toán | `app_private.audit`, `app_private.audit_app_payloads` | `actor_app_id` | Có, chỉ làm bằng chứng | Không bao giờ ghi vào chuỗi đích |
| Đơn vị kiểm toán và chính sách ủy quyền | `app_private.audit_app_units`, `app_private.audit_app_delegates` | `app_id` | Có | Thay thế hoặc chèn |
| Phê duyệt vòng đời ứng dụng | `app_private.approvals` | `app_id` | Không | Từ chối nếu còn phê duyệt có thể sử dụng và chưa hết hạn (`app_approval`). Lịch sử quyết định vẫn nằm ở đích. |
| Phân công trong danh bạ | `app_private.app_assignments` | `app_id` | Không | Từ chối (`app_assignment`) |
| Định nghĩa nhóm ứng dụng và tư cách thành viên | `app_private.app_groups`, `app_private.app_group_memberships` | `app_group`, `app_id` | Không | Từ chối nếu có tư cách thành viên (`app_group_membership`). Định nghĩa được tham chiếu phải có sẵn ở đích. |
| Lượt tải lên chưa xử lý xong | `app_private.object_upload_staging` | `owner_app_id` | Không | Từ chối (`object_upload_staging`) |
| Con trỏ truy vấn, khóa bản ghi và lượt xuất đang mở | `app_private.record_query_cursors`, `app_private.record_locks`, `app_private.record_export_snapshots`, `app_private.record_export_lines` | `owner_app_id` hoặc snapshot xuất dữ liệu | Không | Từ chối khi còn hiệu lực (`record_query_cursor`, `record_lock`, `record_export`) |
| Phiên bản năng lực và phê duyệt công bố | `app_private.capability_versions`, `app_private.capability_publication_approvals` | `provider_app_id`, `requester_app_id` | Không | Từ chối (`capability_version`, `capability_publication_approval`) |
| Lượt thực thi năng lực, ngữ cảnh, chấp thuận và xét duyệt khẩn cấp | `execution_private.executions`, `execution_private.execution_contexts`, `execution_private.subject_consents`, `execution_private.emergency_reviews`, `execution_private.exceptional_review_tasks`, `app_private.emergency_feedback` | `consumer_app_id`, `provider_app_id` | Không | Từ chối (`capability_execution`, `capability_execution_consent`) |
| Quyền tin cậy, phê duyệt và yêu cầu truy cập | `trust_private.grants`, `trust_private.approvals`, `trust_private.access_requests` | `provider_app_id`, `consumer_app_id` hoặc quyền cấp cha | Không | Từ chối (`trust_grant`, `trust_approval`, `trust_access_request`) |
| Tổ hợp, phiên bản, phê duyệt, lượt thực thi và các bước | `composition_private.*` | `owner_app_id`, `consumer_app_id`, `provider_app_id` | Không | Từ chối (`composition`, `composition_version`, `composition_publication_approval`, `composition_execution`) |
| Chấp thuận và yêu cầu chấp thuận đối với tài nguyên | `app_private.resource_consents`, `app_private.resource_consent_requests` | Bản ghi hoặc đối tượng được tham chiếu | Không | Từ chối đối với tài nguyên thuộc ứng dụng hoặc đang được khôi phục (`resource_consent`, `resource_consent_request`) |
| Chính sách quy trình được ủy quyền | `app_private.workflow_delegated_policies` | `app_id` | Không | Từ chối (`workflow_delegated_policy`) |
| Sổ theo dõi lượt thực thi quy trình | `app_private.workflow_executions`, trạng thái thực thi Flowable | `delegated_app_id`, phạm vi bên gọi theo đăng ký | Không | Từ chối nếu đang chạy hoặc đang chờ (`workflow_execution`). Giữ nguyên lịch sử đã hoàn tất. |
| Quyền nhận tác vụ quy trình | `app_private.workflow_task_claims` | Lượt thực thi quy trình | Không | Từ chối khi chưa hết hạn (`workflow_task_assignment`) |
| Outbox ghi nhận hoàn tất quy trình | `app_private.workflow_completion_outbox` | Lượt thực thi quy trình | Không | Từ chối khi ở trạng thái `pending` hoặc `unconfirmed` (`workflow_completion`) |
| Nhắc việc trong quy trình | `app_private.workflow_reminders` | Lượt thực thi quy trình | Dữ liệu dẫn xuất | Thuộc hệ thống đích và được giữ nguyên |
| Biên nhận chống xử lý lặp | `app_private.idempotency_results` | Giá trị băm của `caller_scope` | Không | Từ chối nếu còn biên nhận chưa hết hạn nhận diện được qua phạm vi bên gọi của ứng dụng (`idempotency_result`). Biên nhận cấp tenant và biên nhận không xác định được ứng dụng vẫn nằm ở đích. |
| Tần suất kiểm toán và trạng thái xuất dữ liệu kiểm toán | `app_private.audit_app_rate`, `app_private.audit_export_snapshots`, `app_private.audit_export_lines` | `app_id`, phạm vi dữ liệu được xem khi xuất hoặc snapshot xuất dữ liệu | Không | Từ chối nếu ứng dụng có lượt xuất còn hiệu lực (`audit_app_export`). Bộ đếm tần suất và lượt xuất cấp tenant vẫn nằm ở đích. |
| Quyền giữ lượt đồng bộ ứng dụng và luân chuyển OIDC | `app_private.app_sync_leases`, `app_private.app_oidc_rotations` | `app_id` | Không | Từ chối nếu còn quyền giữ lượt đồng bộ đang hiệu lực hoặc có lượt luân chuyển đang chờ (`app_sync_lease`, `app_oidc_rotation`). Lượt luân chuyển đã hoàn tất vẫn nằm ở đích. |
| Dữ liệu chiếu phục vụ tìm kiếm và quyền giữ của tiến trình xử lý | Bộ sưu tập Typesense, `app_private.search_index_jobs`, `app_private.search_generations`, `app_private.search_worker_leases` | Tenant hoặc tiến trình xử lý | Dữ liệu dẫn xuất | Dựng lại dữ liệu chiếu từ bản ghi và đối tượng. Trạng thái tiến trình xử lý vẫn nằm ở đích. |
| Dữ liệu chiếu từ sự kiện | `app_private.event_heads`, `app_private.event_notifications`, `app_private.event_observed_tasks` | Tenant | Dữ liệu dẫn xuất | Thuộc hệ thống đích |
| Đầu chuỗi kiểm toán | `app_private.audit_chain_heads` | Tenant | Không | Thuộc hệ thống đích |
| Báo cáo truy cập của chủ thể | `app_private.subject_access_reports` | `access_kind`, `access_id` | Không | Thuộc hệ thống đích |
| Trạng thái danh bạ và liên kết chủ thể | `app_private.directory_*`, `app_private.subject_bindings`, `app_private.subject_binding_scopes`, `app_private.exceptional_review_groups` | Tenant | Không | Phải có sẵn ở đích |
| Định nghĩa và chính sách quy trình | `app_private.workflow_definition_policies`, định nghĩa Flowable | Tenant | Không | Phải có sẵn ở đích |
| Sổ theo dõi yêu cầu của tenant | `core.workflow_requests`, `core.records` | Tenant | Không | Nằm ngoài phạm vi ứng dụng |
| Kho định danh và thông tin bí mật | Keycloak, OpenBao | Hệ thống bên ngoài | Không | Nằm ngoài gói sao lưu |

Cơ chế kiểm tra biên nhận trong 24 giờ dựng lại giá trị băm của bên gọi từ đăng ký, các mục danh bạ được giữ lại
và các chủ thể được ứng dụng ủy quyền kiểm toán. Nếu thiếu dữ liệu định danh lịch sử, chỉ dựa vào giá trị băm
thì không xác định được biên nhận thuộc về ai. Khi những dữ liệu đầu vào này thay đổi, hãy tạm dừng lưu lượng và đợi
hết thời hạn hiệu lực của biên nhận. Dùng phương án khôi phục toàn hệ thống khi cần mang theo lịch sử thử lại,
trạng thái quy trình của tenant hoặc trạng thái quy trình đang hoạt động của ứng dụng.

Để khôi phục phân công, phải xác nhận các đối tượng danh bạ ở đích và đối soát Keycloak để xóa các ánh xạ
nhà cung cấp đã lỗi thời. Gói sao lưu có thể chứa dữ liệu ứng dụng và cần được kiểm soát truy cập như dữ liệu nguồn.

## Nhật ký truy cập Gateway

Gateway ghi mỗi sự kiện thành một dòng JSON gồm `time`, `request_id`, `client`, `method`, `path`, `status`, `bytes`,
`duration_s` và `upstream_s`. Nhật ký loại trừ chuỗi truy vấn, tiêu đề HTTP, phần nội dung và các lượt kiểm tra `/health`/`/ready`.
Đối chiếu `request_id` với tiêu đề phản hồi `X-Request-ID` bằng lệnh `docker compose logs gateway --since 10m`.

## Giám sát (Prometheus và Grafana)

Core cung cấp `GET /metrics` theo định dạng văn bản của Prometheus (phiên bản 0.0.4). Các chỉ số gồm bộ đếm
yêu cầu theo phương thức, nhóm tuyến và mã trạng thái, tổng thời gian xử lý yêu cầu, cùng thời gian đã chạy,
thời điểm khởi động và mức dùng bộ nhớ của tiến trình. Điểm cuối này được thiết kế không yêu cầu xác thực vì
Prometheus không hỗ trợ OIDC. Chỉ có thể truy cập qua mạng Compose nội bộ `monitoring`. Gateway không chuyển
tiếp điểm cuối này, nên yêu cầu qua Gateway nhận `404`. Các yêu cầu đến `/health`, `/ready` và chính `/metrics`
không được tính, nên việc thu thập chỉ số không làm tăng bộ đếm.

Profile `monitoring` thêm hai dịch vụ tùy chọn. Cả hai đều được ghim theo tag và digest, có volume dữ liệu
riêng, có kiểm tra tình trạng và chỉ mở cổng trên loopback của máy chủ. `PROMETHEUS_PORT` mặc định là `9090`,
còn `GRAFANA_PORT` mặc định là `3300` để tránh trùng cổng `3000` của Console.

```sh
docker compose --profile monitoring up --detach --wait prometheus grafana
```

Cả hai dịch vụ tham gia mạng nội bộ `monitoring`, nơi Prometheus thu thập chỉ số của Core, và mạng riêng
`monitoring-ui` không đặt ở chế độ nội bộ. Docker cần có mạng không đặt ở chế độ nội bộ để mở cổng
trên máy chủ, kể cả khi chỉ lắng nghe trên loopback.

Prometheus thu thập chỉ số của chính nó và của `core:8080/metrics` mỗi 15 giây
([infra/monitoring/prometheus.yml](../infra/monitoring/prometheus.yml)). Grafana được cấu hình ở chế độ chỉ đọc
với nguồn dữ liệu `Prometheus` và bảng điều khiển “Core overview” (tốc độ yêu cầu, lỗi 5xx, độ trễ trung bình,
thời gian hoạt động, bộ nhớ) từ
[infra/monitoring/grafana/provisioning](../infra/monitoring/grafana/provisioning). Đăng nhập tại
`http://127.0.0.1:3300` bằng tài khoản `admin`. Grafana đọc `GRAFANA_ADMIN_PASSWORD` từ môi trường.
Compose tự nạp `.env`. Nếu không đặt biến này, mật khẩu mặc định `admin` chỉ dùng cho môi trường cục bộ,
như ghi trong [.env.example](../.env.example). Phải đổi mật khẩu đó nếu bản triển khai được dùng chung hoặc mở ra ngoài.

Dừng các dịch vụ bằng `docker compose --profile monitoring down`. Chỉ thêm `--volumes` khi có thể xóa các
chuỗi dữ liệu đã lưu và trạng thái Grafana. `scripts/dev-stack.sh` không bật profile này. Prometheus giữ
mẫu thu thập trong 15 ngày ở volume `prometheus-data`. Các chỉ số Core nằm trong bộ nhớ và được đặt lại khi
Core khởi động lại. Chỉ số `process_start_time_seconds` giúp nhận biết các lần khởi động lại.

## Phạm vi khôi phục và cách xác minh

Giữ cùng nhau các bản ghi, dữ liệu thẩm quyền của ứng dụng và đăng ký, phiên bản Registry, phê duyệt, quyền đã cấp,
trạng thái thực thi và tổ hợp, cùng dữ liệu Audit. Giữ siêu dữ liệu đối tượng v2 cùng dữ liệu nhị phân. Xóa logic vẫn
giữ dấu xóa và dữ liệu nhị phân. Xem [Bảo mật](SECURITY.md) và [Năng lực](CAPABILITIES.md) để đánh giá việc thu hồi dung lượng.

`npm run test:recovery` nạp dữ liệu kiểm thử và truyền trực tiếp bản dump `junctura_data` vào một PostgreSQL
biệt lập với phiên bản đã ghim. PostgreSQL này không có mạng hoặc cổng trên máy chủ và dùng bộ nhớ tạm để lưu dữ liệu.
Kiểm thử kiểm tra quyền sở hữu, ACL, RLS theo tenant và ứng dụng, cùng các truy vấn kiểm toán. Sau đó, nó xóa
dữ liệu kiểm thử và container mà không khôi phục đè lên cơ sở dữ liệu dự án.
Các bộ kiểm thử năng lực và tổ hợp cũng gọi lệnh này với dữ liệu thẩm quyền đang dùng trong kiểm thử. Lệnh không xác minh
phiên hoặc khóa Keycloak, lịch sử Flowable, đối tượng, OpenBao hay tính nhất quán giữa các kho. Bản triển khai cần
kho sao lưu mã hóa có kiểm soát truy cập, chính sách lưu giữ và quy trình khôi phục đồng bộ đã diễn tập cho mọi kho và vai trò.

## Đăng nhập bằng Console đóng gói

Image Console chỉ chuyển tiếp `/api/*` đến `gateway:8080`. Nginx đi kèm không có khối xử lý `/identity/`.
Danh sách cho phép chỉ cấp quyền đọc quy trình và không cho phép bắt đầu, hoàn tất hoặc hủy quy trình.
Gateway ([infra/nginx/default.conf](../infra/nginx/default.conf)) phục vụ `/identity/` tại
`127.0.0.1:${PORT:-8080}`. Với đường dẫn cơ sở tương đối mặc định `/api`, trình duyệt gửi yêu cầu OIDC đến
cùng origin với Console. Để đăng nhập, đặt một origin chung ở phía trước, định tuyến `/identity/` đến
Gateway và mọi đường dẫn khác đến Console, như cấu hình Nginx bên dưới cho demo công khai.
Máy chủ phát triển Vite chuyển tiếp cả `/identity` và `/api`. Xem
[Quy ước proxy của Console đóng gói](CONSOLE.md#packaged-proxy-contract).

## Máy chủ demo công khai

Dùng máy chủ riêng với dữ liệu giả lập, Node 24, Docker Compose, tên miền và proxy HTTPS.
Quy trình cấp phát tạo hai tenant cho các môi trường sau.

- `demo` có các tài khoản chỉ đọc `demo` và `audit-inspector` (`core-reader`, `audit.read`).
  Tài khoản kiểm tra dùng để đọc và xác minh nhật ký kiểm toán trong tenant `demo`. Gợi ý đăng nhập công khai chỉ có `demo`.
  Quy trình cấp phát khôi phục các phạm vi quyền `basic` và `roles` của Console trên realm hiện có để Core nhận được
  chủ thể đăng nhập và vai trò khi tra cứu thông tin mã thông báo.
- `production` có `admin1`–`admin3` và tài khoản giám khảo chỉ đọc `giamkhao`. Các tài khoản này không bao giờ
  được công khai. Quản trị viên chưa có thông tin xác thực OTP sẽ nhận hành động bắt buộc `CONFIGURE_TOTP` để
  thiết lập OTP trước khi truy cập Console.

`tenant-a`/`tenant-b` vẫn là dữ liệu dùng cho kiểm thử và CI, nằm ngoài các tenant của môi trường. Quy trình
cấp phát cũng vô hiệu hóa tài khoản chỉ đọc cũ và gỡ các tài khoản đã chuyển khỏi nhóm của các tenant khác,
bao gồm `tenant-a` và `tenant-b`.

| Thành phần được tạo lại | Cách tạo lại |
| --- | --- |
| Tài khoản của tenant `demo` và các tài khoản của tenant `production` | `npm run env:provision` |
| Quyền Console trong `app_private.principals` | `npm run env:provision` |
| `console/public/login-hints.json` (Git bỏ qua, chế độ `0644`, chỉ có `demo`) | `npm run env:provision` khi chọn `demo` |
| `.junctura/demo-accounts.json` (Git bỏ qua, chế độ `0600`, chứa mọi mật khẩu của các môi trường) | `npm run env:provision` |
| Ứng dụng, năng lực, quyền, bản ghi, ghi chú và tệp giả lập | `npm run local:seed` |
| Kịch bản riêng của Tầng 3 | Script thiết lập của cấu hình ngành Tầng 3 hoặc của kho mã ứng dụng |

```sh
git clone https://github.com/vku2-open-source-2026/junctura-dxos.git
cd junctura-dxos
npm run setup
```

Trước lần khởi động đầu tiên, sửa `.env`. Các cổng phải khớp với proxy bên dưới.

```dotenv
PUBLIC_URL=https://demo.example
PORT=8080
CONSOLE_PORT=3000
WORKFLOW_TENANTS=demo,production,tenant-a,tenant-b
```

`PUBLIC_URL` là origin HTTPS công khai, không có dấu gạch chéo cuối hoặc `/identity`. Đổi giá trị này không
di chuyển dữ liệu thẩm quyền hiện có gắn với bên phát hành. `WORKFLOW_TENANTS` hiện mặc định là
`demo,production,tenant-a,tenant-b`. Chỉnh lại nếu muốn `workflow-init` triển khai các định nghĩa nghiệp vụ
cho các tenant khác.

```sh
npm run local:up
npm run env:provision
npm run local:seed
npm run local:console
curl -fsS https://demo.example/healthz
curl -fsS -H 'Accept: application/json' https://demo.example/login-hints.json
```

Mở `https://demo.example/`. Gợi ý công khai điền sẵn tài khoản `demo` (`core-reader`, `audit.read`).
Core không cho tài khoản này đăng ký, phê duyệt hoặc thu hồi. Nhập mật khẩu trong
`.junctura/demo-accounts.json` cho `audit-inspector`, `admin1`–`admin3` và `giamkhao`. Mã thông báo Console
chỉ nằm trong bộ nhớ của tab. Tải lại trang sẽ đăng xuất.

`local:seed` ghi dữ liệu giả lập qua Gateway thật dưới danh tính của các ứng dụng backend demo.
Lệnh mặc định dùng `--tenant demo`, có thể chạy lại mà không tạo dữ liệu trùng và từ chối `production`, `tenant-a` và
`tenant-b`. Chỉ dùng lệnh với các tenant kiểu demo. Đối tượng tải lên vẫn đi qua các bước cách ly, quét
và xác nhận lưu như thông thường. Nếu trình quét gặp lỗi, lệnh dừng trước khi ghi siêu dữ liệu.

Console chuyển tiếp `/api` đến Gateway và không chuyển tiếp `/identity/`. Thêm chứng chỉ và khóa TLS vào cấu hình proxy Nginx công khai sau.

```nginx
server {
    listen 443 ssl;
    server_name demo.example;
    location ^~ /identity/admin/         { return 404; }
    location ^~ /identity/realms/master/ { return 404; }
    location /identity/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

Dưới đây là cấu hình tương đương cho Caddy. Gateway cũng chặn các đường dẫn này khi có `X-Forwarded-For`, tạo thêm một lớp bảo vệ.

```caddyfile
demo.example {
    header {
        Strict-Transport-Security "max-age=31536000"
        -Server
    }
    @kcadmin path /identity/admin /identity/admin/* /identity/realms/master /identity/realms/master/*
    respond @kcadmin 404
    @gateway path /v1/* /v2/* /identity/* /health /ready
    handle @gateway {
        reverse_proxy 127.0.0.1:8080
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```

HSTS chỉ dùng `max-age=31536000`. Chỉ thêm `includeSubDomains` hoặc `preload` khi mọi tên miền phụ đã phục vụ HTTPS, vì khó hoàn tác preload.

Quy trình cấp phát mặc định dùng `--admin-base http://127.0.0.1:${PORT:-8080}`, độc lập với `PUBLIC_URL`.
Dùng `--tenants demo,production` để chọn môi trường. Nếu Gateway ở địa chỉ khác, chạy
`npm run env:provision -- --admin-base http://<reachable-gateway>:<port>`.
Biểu mẫu đăng nhập bằng mật khẩu không cần đổi chuyển hướng PKCE. Các URI chuyển hướng SSO hiện chỉ trỏ đến loopback cần được cấu hình cho địa chỉ công khai.

### Tài khoản giám khảo

`giamkhao` chỉ có quyền đọc trong `production`. Khi chạy, script cấp phát so sánh ngày hết hạn với ngày hiện tại
theo UTC. Tài khoản chỉ được bật nếu ngày hết hạn là hôm nay hoặc muộn hơn. Mặc định là
2026-12-15. Dùng `--judge-expires YYYY-MM-DD` để đổi ngày. Keycloak không lưu ngày này vì cấu hình hồ sơ người dùng
đã ghim loại bỏ thuộc tính chưa khai báo `access_expires_at`. Chỉ cờ bật tài khoản có hiệu lực. Hạn truy cập chỉ
được áp dụng khi script chạy. Chạy lại `npm run env:provision -- --tenants production` vào hoặc sau ngày đó để vô hiệu hóa
tài khoản. Tài khoản đã khóa hoặc hết hạn vẫn bị vô hiệu hóa sau các lần chạy tiếp theo. Chỉ bật lại được bằng cách
chỉ định rõ `--judge-expires <future-date>`.

Để khóa tài khoản giám khảo ngay, chạy `npm run env:provision -- --disable-judge`. Script vô hiệu hóa người dùng
Keycloak, kết thúc các phiên của tài khoản và vô hiệu hóa chủ thể tương ứng trong Console. Sau đó script thoát
mà không cấp phát các tài khoản khác. Để cấp lại quyền truy cập có thời hạn sau khi khóa, chạy lại script cấp phát với
`--judge-expires <future-date>`.

Khi cập nhật, hãy sao lưu, cập nhật bản mã nguồn đã lấy về, rồi chạy `local:up`, `env:provision`, `local:seed` và
`local:console`. Quy trình cấp phát có thể chạy lại an toàn và thường giữ nguyên mật khẩu trong tệp riêng.
Để đổi mật khẩu của các tenant đã chọn và tạo lại gợi ý đăng nhập, chạy các lệnh sau.

```sh
npm run env:provision -- --reset-passwords
npm run local:console
```

Chỉ đặt lại theo cách này nếu có thể xóa demo. Giữ `.env`, chạy `docker compose --profile console down -v`,
rồi chạy `npm run local:up`, `npm run env:provision`, `npm run local:seed`, `npm run local:console`
và bước thiết lập Tầng 3. Thao tác này xóa mọi volume có tên, bao gồm toàn bộ cơ sở dữ liệu, các đối tượng
và trạng thái OpenBao.

Danh sách kiểm tra bảo mật cho demo

- Chỉ công khai `demo`. Giữ kín mật khẩu của `admin1`–`admin3` và `giamkhao`, đồng thời chia sẻ qua kênh riêng.
- Đổi mật khẩu production đã lộ bằng `--reset-passwords` và dựng lại Console. Quy trình cấp phát có thể dùng lại tệp mật khẩu riêng.
- Khóa tài khoản giám khảo bằng `--disable-judge` khi cần kết thúc quyền truy cập. Ngày hết hạn không tự thu hồi quyền của tài khoản đang hoạt động.
- Duy trì HTTPS và cả hai quy tắc chặn đường dẫn quản trị trên proxy. Đăng nhập bằng mật khẩu gửi thông tin xác thực trong mỗi lần đăng nhập.
- Không commit gợi ý đăng nhập hoặc `.junctura/`. Sau sự kiện, đổi mật khẩu thực tế của quản trị viên Keycloak
  (chỉ sửa `.env` là chưa đủ) và tắt quyền truy cập trực tiếp của `junctura-console`.

| Vấn đề | Cách kiểm tra và xử lý |
| --- | --- |
| Không có tài khoản điền sẵn | Dựng lại Console sau khi chạy `env:provision`. Lấy gợi ý với `Accept: application/json`. |
| `401` / `login_failed` | Định tuyến `/identity/` đến Gateway. Đặt `PUBLIC_URL` khớp với origin công khai. |
| Trang Users báo `missing` | Chạy `env:provision` để tạo hoặc cập nhật các chủ thể của môi trường theo bên phát hành hiện tại. |
| Các trang dữ liệu trống | Chạy `local:seed` hoặc script thiết lập của kho mã kịch bản Tầng 3 trên hệ thống đang hoạt động. |
| Tài khoản giám khảo vẫn hoạt động sau ngày hết hạn | Chạy lại `env:provision -- --tenants production` hoặc dùng `--disable-judge`. Hạn truy cập chỉ được áp dụng khi script chạy. |
| Sai bên phát hành sau khi đổi `PUBLIC_URL` | Nếu có thể xóa dữ liệu, đặt lại như trên rồi cấp phát lại. Để giữ dữ liệu thật, xem [Đổi `PUBLIC_URL` trên hệ thống đang chạy](#đổi-public_url-trên-hệ-thống-đang-chạy). |

### Đổi `PUBLIC_URL` trên hệ thống đang chạy

`PUBLIC_URL` xác định bên phát hành mà Keycloak ghi vào mã thông báo đã ký (`<PUBLIC_URL>/identity/realms/junctura`)
và Core chấp nhận (`OIDC_ISSUER`). Đăng nhập qua chuyển hướng trên trình duyệt chỉ hoạt động khi giá trị đó là
origin HTTPS công khai. Nếu không, biểu mẫu đăng nhập Keycloak sẽ gửi đến địa chỉ cũ. Core dùng
`(tenant, issuer, …)` làm khóa cho chủ thể bảo mật, đăng ký, ứng dụng, quyền đã cấp, lượt thực thi và chấp thuận của chủ thể.
Nếu chỉ đổi bên phát hành, Core sẽ không nhận ra bất kỳ định danh hiện có nào. Để chuyển một bản triển khai mà vẫn giữ dữ liệu thật, làm theo các bước sau.

1. Sao lưu và ghi lại bên phát hành cũ.

   ```sh
   npm run backup
   curl -fsS http://127.0.0.1:8080/identity/realms/junctura/.well-known/openid-configuration | grep -o '"issuer":"[^"]*"'
   ```

2. Dừng Core để ngăn việc ghi thông tin bên phát hành trong lúc chuyển đổi. Dùng `docker compose stop core`.
3. Dùng quyền của chủ sở hữu cơ sở dữ liệu để cập nhật bên phát hành trong một giao dịch trên `junctura_data`.

   ```sql
   \set old 'http://127.0.0.1:8080/identity/realms/junctura'
   \set new 'https://junctura.example/identity/realms/junctura'
   BEGIN;
   UPDATE app_private.principals            SET issuer = :'new' WHERE issuer = :'old';
   UPDATE app_private.enrollments           SET issuer = :'new' WHERE issuer = :'old';
   UPDATE app_private.applications          SET issuer = :'new' WHERE issuer = :'old';
   UPDATE trust_private.grants              SET issuer = :'new' WHERE issuer = :'old';
   UPDATE execution_private.executions      SET issuer = :'new' WHERE issuer = :'old';
   UPDATE execution_private.subject_consents SET issuer = :'new' WHERE issuer = :'old';
   UPDATE composition_private.executions    SET issuer = :'new' WHERE issuer = :'old';
   COMMIT;
   ```

   Giữ nguyên `app_private.audit` vì bảng này chỉ cho phép ghi nối tiếp và bên phát hành là một phần của giá trị
   băm cho từng mục. Các mục cũ giữ bên phát hành cũ làm lịch sử. Truy vấn kiểm toán có phạm vi theo tenant
   nên vẫn thấy chúng. Phần hoạt động ứng dụng trong Console tính các sự kiện kể từ khi dùng bên phát hành mới.

4. Đặt `PUBLIC_URL=https://junctura.example` trong `.env` (không có dấu gạch chéo cuối và không có `/identity`).
   Tạo lại hai dịch vụ đọc biến này bằng `docker compose up -d identity core`.
5. Cho phép origin công khai dùng đăng nhập một lần của Console. Trong phần quản trị Keycloak, thêm
   `https://junctura.example/*` vào các URI chuyển hướng đăng nhập và sau đăng xuất của máy khách
   `junctura-console`. Thêm `https://junctura.example` vào danh sách web origin của máy khách đó.
   Tệp cấu hình realm chỉ được nhập một lần, nên các thay đổi này không được nạp từ `infra/keycloak/realm.json`.
6. Kiểm tra tài liệu khám phá ở trên trả về bên phát hành mới và `npm run healthcheck` chạy thành công.
   Kiểm tra Console hiển thị dữ liệu khi đăng nhập bằng mật khẩu và đăng nhập qua chuyển hướng hoàn tất trên
   origin công khai. Mã thông báo và phiên hiện có mang thông tin bên phát hành cũ nên bị từ chối. Người dùng phải đăng nhập lại.

Các script quản trị gọi Keycloak vẫn có thể dùng Gateway cục bộ, ví dụ
`PUBLIC_URL=http://127.0.0.1:8080 npm run env:provision`. Keycloak quyết định bên phát hành của mã thông báo mà
script nhận được, bất kể script gọi địa chỉ nào. Để quay lui, dùng lại giá trị `.env` cũ và khôi phục bản sao lưu.

## Điều kiện triển khai

Trước khi triển khai ngoài hệ thống cục bộ, hãy phê duyệt môi trường đích và kiểm tra các mục sau.

- TLS, tên máy chủ, proxy, giao diện riêng của các dịch vụ cung cấp và việc xóa tài khoản kiểm thử.
- Việc lưu trữ và luân chuyển thông tin bí mật, quyền được cấp rõ ràng và các phê duyệt độc lập. Xem [Bảo mật](SECURITY.md) và [Năng lực](CAPABILITIES.md).
- Giới hạn tài nguyên, cập nhật chữ ký, các lỗ hổng đã phát hiện và thông báo giấy phép đầy đủ cho phần mềm nhị phân.
- Bản sao lưu đồng bộ của mọi kho, thông tin xác thực và vai trò được giữ lại, cùng quy trình khôi phục và quay lui đã kiểm thử.

## Giới hạn

- OpenBao dùng HTTP nội bộ không có TLS và giải niêm phong bằng một phần khóa cho môi trường cục bộ. Không có cơ chế tự giải niêm phong hoặc tính sẵn sàng cao.
- Quét dữ liệu tải lên chạy đồng bộ. Người vận hành cần theo dõi năng lực xử lý và độ mới của chữ ký.
- Hệ thống cố gắng dọn vùng cách ly. Lượt tải lên bị gián đoạn có thể để lại dữ liệu nhị phân không còn tham chiếu.
- `test:recovery` chỉ kiểm tra dữ liệu có cấu trúc. Lệnh sao lưu bỏ qua OpenBao và các vai trò toàn cục.
- Chưa cấu hình triển khai production, xuất bản lên registry container hoặc phát hành Core tự động. Chỉ Node SDK được xuất bản tự động. Khi đẩy tag `sdk-v*`, quy trình xuất bản `sdk/node` lên npm (`.github/workflows/publish-sdk.yml`).


## Tự động ghi kiểm toán khi thao tác được xác nhận

| Thao tác | Sự kiện | Chủ thể thực hiện | Bằng chứng và cách xử lý khi thử lại |
| --- | --- | --- | --- |
| Xử lý lô bản ghi | `audit.record_batch` | Bên gọi đã xác minh | Giao dịch thay đổi dữ liệu và biên nhận chống xử lý lặp |
| Đăng ký lược đồ | `audit.record_schema_registered` | Bên gọi đã xác minh | Giao dịch lược đồ và khóa chống xử lý lặp tùy chọn |
| Đổi cách che dữ liệu | `audit.record_masking_changed` | Bên gọi đã xác minh | Hàng chính sách đã thay đổi và bản sửa đổi lược đồ |
| Nhập NDJSON | `audit.records_imported` | Bên gọi đã xác minh | Giao dịch nhập và biên nhận chống xử lý lặp |
| Xuất NDJSON | `audit.records_exported` | Bên gọi đã xác minh | Trang cuối được tạo và việc xóa snapshot của trang đó |
| Hoàn tất quy trình | `audit.workflow_completed` | Người hoàn tất tác vụ đã được xác minh | Kết quả Flowable đã xác nhận và dấu ghi hoàn tất trong outbox |
| Tạo, xóa và chuyển giao trong hàng đợi | `audit.queue_*` | Ứng dụng đã xác minh | Giao dịch hàng đợi và biên nhận xóa thành công |
| Sao lưu ứng dụng | `application.backed_up` | Người vận hành Compose | Bản kê và giá trị kiểm tra của từng tệp đã được xác minh |
| Thay đổi phân công | Các sự kiện kiểm toán ứng dụng hiện có | Chủ thể quản lý đã đăng ký | Giao dịch phân công |
| Khôi phục ứng dụng | `application.restored` | Người vận hành Compose | Giao dịch khôi phục siêu dữ liệu |

Các sự kiện thao tác mới lưu thông tin liên kết với yêu cầu trong trường lý do của bản ghi kiểm toán.
Khi hoàn tất quy trình, outbox giữ lại chủ thể thực hiện ban đầu cho đến khi kết quả được xác nhận.
