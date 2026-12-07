<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Hướng dẫn vận hành

Chạy hệ thống Compose Tầng 1 trên một máy chủ. Chạy các lệnh từ thư mục gốc của kho mã. Ứng dụng Tầng 3 quyết định nghiệp vụ.

## Khởi động, kiểm tra và dừng

Dùng Node.js 24 và Docker có Compose để chạy các container Linux.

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

`local:up` build Core và Console, rồi chạy các bước khởi tạo và migration. Nếu không cần chạy Console,
dùng `docker compose up --build --detach --wait --wait-timeout 900`. Dùng `docker compose ps` để xem trạng thái
và `docker compose down` để dừng. Gateway lắng nghe tại `127.0.0.1:${PORT:-8080}`.
Profile `console` mở cổng `127.0.0.1:${CONSOLE_PORT:-3000}`. Compose không mở cổng của các dịch vụ cung cấp ra máy chủ.

Lệnh setup tạo thông tin xác thực riêng trong `.env`. Nếu tệp đã có, lệnh từ chối ghi đè. Hãy tự bổ sung các cấu hình
còn thiếu. Sửa mật khẩu trong tệp không đổi mật khẩu của tài khoản hiện có. Chỉ cấp quyền truy cập Docker và `.env`
cho người vận hành đáng tin cậy. Cấu hình Compose chứa thông tin bí mật sau khi thay các biến bằng giá trị thực.
Dùng `config --quiet` và tránh để lộ thông tin xác thực trong log, issue hoặc đầu ra của CI.

Dùng `/health` để kiểm tra tiến trình còn chạy hay không. `/ready` kiểm tra các dịch vụ phụ thuộc đã cấu hình và có thể
trả về `503` ngay cả khi tiến trình vẫn chạy. `healthcheck` chỉ báo thành công khi cả hai phép kiểm tra đều đạt. Phép kiểm tra
sẵn sàng có phạm vi giới hạn, nên kết quả đạt không bảo đảm giao dịch sẽ thành công. Khi container Core hoặc Identity
được tạo lại, Gateway dùng DNS của Docker để phân giải địa chỉ.

Các dịch vụ chạy liên tục dùng `restart: unless-stopped`. Các tác vụ `data-migrate`, `secrets-init` và `workflow-init`
không tự khởi động lại. Sau khi máy chủ khởi động lại, OpenBao có thể bị niêm phong. Chạy `npm run local:up` để khởi tạo lại.

Chạy lần lượt các bộ kiểm thử sau trên hệ thống riêng, không phục vụ lưu lượng ứng dụng và có thể xóa bỏ sau khi thử.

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

Các bộ kiểm thử dùng chung cơ sở dữ liệu nguồn. Bộ kiểm thử tích hợp dừng các dịch vụ phụ thuộc và tạo lại
container. Chạy bộ kiểm thử nhật ký kiểm toán sau các bộ kiểm thử cần giữ phiên vì nó khởi động lại PostgreSQL.

## Kiểm tra cấu hình được quản lý và khả năng tự phục hồi

Dùng thông tin xác thực của người vận hành để chạy `npm run reconcile -- --check` trên hệ thống đang hoạt động.
Nếu có sai lệch, lệnh nêu tên các cấu hình bị ảnh hưởng và trả về mã thoát khác 0. Lệnh đối chiếu cấu hình client
Console đã khai báo, các phạm vi quyền bắt buộc, realm, vai trò và mapper của Console. Lệnh cũng kiểm tra chính sách
OpenBao `junctura-core`, phiên bản và giá trị kiểm tra của migration, cùng dấu vân tay của lược đồ đã cài đặt.

`npm run reconcile -- --apply` bổ sung mục còn thiếu trong Keycloak và cập nhật chính sách OpenBao được quản lý.
Xem lại các thiết lập Keycloak hiện có bị sai lệch trước khi chỉnh sửa. Nếu cơ sở dữ liệu có sai lệch, dùng
trình chạy migration theo hướng dẫn trong [Migration cơ sở dữ liệu](DEVELOPING.md#migration-cơ-sở-dữ-liệu).

Core, Data, SeaweedFS và các dịch vụ chạy liên tục khác tuân theo chính sách khởi động lại của Compose.
Chạy `test:self-heal` trên hệ thống phát triển biệt lập hoặc trong CI. Bộ kiểm thử kết thúc tiến trình Core đang chạy.
Sau đó, nó kiểm tra xem chính container đó có khởi động lại và Gateway có báo sẵn sàng qua `/ready` trong vòng 45 giây hay không.

## Dữ liệu lưu bền vững và nâng cấp

| Volume | Dữ liệu cần giữ |
| --- | --- |
| `postgres-data` | Cơ sở dữ liệu định danh, dữ liệu có cấu trúc và quy trình |
| `object-data` | Các khối dữ liệu SeaweedFS, trạng thái master và siêu dữ liệu LevelDB của filer |
| `clamav-signatures` | Chữ ký mã độc |
| `openbao-data` | Trạng thái Raft của OpenBao |
| `openbao-operator` | Khóa giải niêm phong và mã thông báo gốc trong `init.json` |
| `openbao-init` | Mã thông báo Core dùng khi chạy, lưu trong `core-token` |

`local:down` và lệnh `docker compose down` thông thường giữ lại các volume. Trên hệ thống cần giữ dữ liệu,
tuyệt đối không dùng `down -v`, dọn volume hoặc reset theo cách xóa dữ liệu. Migration chỉ chạy theo chiều tiến.
Giữ lại các tệp migration đã áp dụng và lịch sử cấp quyền. Xem cách đánh số, dùng giá trị kiểm tra, phát hiện sai lệch
và khôi phục trình chạy migration trong [Hướng dẫn phát triển](DEVELOPING.md). Keycloak chỉ dùng cấu hình import realm
để khởi tạo realm trống. Sửa JSON không di chuyển realm hiện có. Flowable tự khởi tạo lược đồ cơ sở dữ liệu.

Trước khi đổi phiên bản đã ghim trong [compose.yaml](../compose.yaml), đọc hướng dẫn migration và các thông báo
về giấy phép, bảo mật của dự án nguồn. Sao lưu đồng bộ các kho dữ liệu và giữ thông tin ghim cũ. Image cũ có thể
không đọc được cơ sở dữ liệu đã chạy migration.

## Thông tin bí mật (OpenBao)

| Loại | Ví dụ | Cách lưu trữ và xử lý |
| --- | --- | --- |
| Dùng khi khởi tạo | Thông tin xác thực cơ sở dữ liệu, Keycloak và Flowable, cùng mã thông báo gốc và khóa giải niêm phong của OpenBao | Do `setup` / `secrets-init` tạo, lưu trong `.env` riêng và `openbao-operator` |
| Dùng khi chạy | Thông tin xác thực dùng để tích hợp ứng dụng | OpenBao KV v2, theo đường dẫn tenant và ứng dụng do máy chủ tạo |

`secrets` lưu trạng thái Raft tại `/openbao/file` và không mở cổng trên máy chủ. `secrets-init` chỉ khởi tạo
một lần, với một phần khóa và ngưỡng là một. Tác vụ giải niêm phong OpenBao, bật KV v2 tại `secret/` và bật AppRole.
Sau đó, nó áp dụng chính sách `junctura-core` và dùng lại token Core còn hiệu lực hoặc tạo token mới. Core gắn
`openbao-init` ở chế độ chỉ đọc. Core dùng biến `SECRETS_TOKEN_FILE` để đọc `/run/junctura/core-token`.
Token gốc và khóa giải niêm phong nằm ở nơi lưu riêng.

Bên gọi `/v2/secrets/{name}` phải dùng định danh của ứng dụng đã đăng ký và đang hoạt động.

- `PUT` yêu cầu quyền ghi và chỉ nhận `{ "value": "..." }` (không rỗng, tối đa 8 KiB UTF-8).
  Nếu thành công, API trả về siêu dữ liệu (`201`). Gửi lại yêu cầu để tạo phiên bản mới.
- `GET` trả về `{ name, version, present }` (`200`) và không bao giờ trả về dữ liệu dạng rõ. Nếu tên không tồn tại, API trả về `404`.
- `DELETE` yêu cầu quyền ghi và xóa vĩnh viễn siêu dữ liệu cùng mọi phiên bản (`204`).

Tên phải khớp với `[a-z][a-z0-9_-]{0,62}`. Máy chủ tạo đường dẫn theo mẫu `secret/data/tenants/{tenant}/apps/{app}/{name}`.
Bên gọi không thể tự chọn đường dẫn. Hệ thống từ chối truy cập nếu không xác minh được quyền hoặc không kết nối được OpenBao.
Bộ điều hợp nội bộ có thể dùng `readSecretValue` trong cùng tiến trình. Tuyệt đối không mở hàm này cho trình duyệt
hoặc client HTTP. Không đưa các giá trị dùng khi chạy vào log, dữ liệu gửi tới Console hoặc nội dung bản ghi kiểm toán.
Xem [Bảo mật](SECURITY.md).

Thông tin kết nối của ứng dụng nằm dưới `secret/data/tenants/<tenant>/connections/<appId>`.
Sau khi kích hoạt ứng dụng, cấp AppRole chỉ đọc theo đúng UUID ứng dụng và tenant để khởi tạo kết nối.
Với bản triển khai Compose hiện có, chạy lại `secrets-init` để áp dụng ACL mới của Core và bật AppRole.
Làm bước này trước khi phê duyệt hoặc luân chuyển client ứng dụng. Nếu chạy ứng dụng cục bộ, nhà phát triển có thể
mở cổng trên loopback qua `infra/openbao/compose.bootstrap.yaml`. Xem
[Khởi tạo kết nối ứng dụng](GETTING_STARTED.md#khởi-tạo-ứng-dụng-phía-máy-chủ).

Để luân chuyển token Core, dùng thông tin xác thực của người vận hành để thu hồi token cũ, xóa `core-token`
khỏi `openbao-init`, chạy `docker compose run --rm secrets-init`, rồi chạy
`docker compose up -d --force-recreate core`. Xóa tệp không thu hồi token.
Giữ bản sao khôi phục đã mã hóa của trạng thái OpenBao và `openbao-operator/init.json` ở nơi lưu ngoại tuyến.
Thông tin khởi tạo không đủ để khôi phục dữ liệu đã mất. Tuyệt đối không gắn thông tin này vào Core.
Chỉ giao quyền quản trị máy chủ và Docker cho người đáng tin cậy.

## Quét mã độc trong đối tượng (ClamAV)

Bên gọi phải xác thực và có quyền ghi để gửi `application/octet-stream` (tối đa 5 MiB) đến `/v1/objects` hoặc
`/v2/objects`. Core lưu dữ liệu nhị phân dưới `junctura-quarantine/` rồi dùng ClamAV INSTREAM quét chính
dữ liệu đó trong bộ nhớ. Nếu dữ liệu sạch, Core đưa dữ liệu vào SeaweedFS. Với v2, `object_commit` chạy sau khi
dữ liệu đã vào kho. Bên gọi không thể đọc hoặc chia sẻ đối tượng có `version = NULL`. Nếu Core từ chối yêu cầu
thay thế, phiên bản sạch trước đó vẫn dùng được.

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
không mở cổng 3310 ra máy chủ. Dịch vụ lưu chữ ký trong `clamav-signatures`. FreshClam chạy trong image.
Vì dịch vụ dùng mạng nội bộ, hãy kiểm tra độ mới của chữ ký và bảo đảm có cách cập nhật đã được phê duyệt.
Giới hạn bộ nhớ là `2G`. Nếu khởi tạo chậm, chạy `docker compose logs clamav` và `npm run local:status` để kiểm tra.
Khi đã cấu hình kho đối tượng, Core chỉ báo sẵn sàng nếu trình quét phản hồi `PING`. Compose kiểm tra bằng
`clamdscan --ping`. `CLAMAV_TIMEOUT_MS` mặc định là `30000`. Dù xử lý thành công hay thất bại, hệ thống đều
thử xóa dữ liệu cách ly. Sau sự cố, kiểm tra các đường dẫn còn sót dưới `junctura-quarantine/` trước khi dọn.
Gateway chờ đọc phản hồi từ dịch vụ phía sau trong 15 giây, nên có thể trả về `504` trước khi hết thời gian quét mặc định 30 giây.

## Giao diện trang đăng nhập

Compose gắn `infra/keycloak/themes/junctura/` vào `identity`. Giao diện `login/` kế thừa các mẫu `keycloak.v2`
và có CSS, thông báo và script ngôn ngữ (`vi` mặc định, có hỗ trợ `en`). Keycloak tự nhập giao diện này khi tạo realm mới.
Với realm hiện có, chạy các lệnh sau.

```sh
docker compose up -d identity
npm run login-theme:apply
```

Script dùng `PUBLIC_URL` để truy cập các tuyến quản trị. Nếu các tuyến này bị chặn ở địa chỉ công khai, dùng
`PUBLIC_URL=http://127.0.0.1:8080 npm run login-theme:apply` và chỉnh cổng cho phù hợp.

## Sao lưu và khôi phục

Migration 061 lưu yêu cầu truy cập năng lực trong `trust_private.access_requests` và áp dụng RLS theo tenant.
Bản sao lưu dữ liệu có cấu trúc của PostgreSQL chứa cả yêu cầu lẫn quyền tin cậy gắn với yêu cầu đó.
RPC của danh mục và yêu cầu truy cập dùng các vai trò hiện có của hệ thống năng lực và hệ thống tin cậy.

```sh
npm run backup                          # backups/<YYYYMMDD-HHMMSS>/
npm run restore -- backups/20261103-220000 --yes
npm run healthcheck
```

[backup.mjs](../scripts/backup.mjs) tạo bản dump định dạng custom cho ba cơ sở dữ liệu PostgreSQL
`junctura_identity`, `junctura_data` và `junctura_workflow`. Script cũng sao lưu kho đối tượng vào
`objects.tar.gz` và tạo bản kê có giá trị SHA-256 và commit nguồn. Để đóng gói volume, script dừng
`objects` rồi khởi động lại sau khi đóng gói xong. Hãy tạm dừng các thao tác ghi vì script dump từng cơ sở dữ liệu
riêng, không tạo snapshot đồng bộ. Git bỏ qua `backups/`. Hãy bảo vệ thư mục này như `.env` vì nó chứa dữ liệu
định danh và dữ liệu riêng tư.

Để khôi phục toàn bộ hệ thống, lưu riêng OpenBao, `.env` và thông tin xác thực. Khi toàn bộ trạng thái ứng dụng
đã chuyển sang Tầng 1, bản sao lưu đồng bộ các kho Tầng 1 sẽ chứa cả trạng thái đó.

Lệnh khôi phục yêu cầu `--yes` và đối chiếu các giá trị kiểm tra trước khi thay đổi dữ liệu. Lệnh tạo bản sao lưu
dự phòng tại `backups/pre-restore-*` trừ khi bạn chỉ định `--no-safety-backup`. Sau đó, lệnh dừng các dịch vụ
ứng dụng, xóa rồi tạo lại ba cơ sở dữ liệu với chủ sở hữu, ACL và RLS ban đầu. Cuối cùng, lệnh thay volume đối tượng
và khởi động hệ thống với `--wait`. Dùng lại cùng tệp `.env` và các vai trò PostgreSQL đã khởi tạo.
Bản sao lưu không chứa mật khẩu của các vai trò, `.env` hoặc các volume chứa dữ liệu, thông tin vận hành và token của OpenBao.
Với bản dump tạo sau khi áp dụng migration 052, cụm PostgreSQL đích phải có sẵn vai trò
`junctura_consent_lookup` (`NOLOGIN NOBYPASSRLS`), là chủ sở hữu của `app_private.resource_consent_target`.

## Sao lưu và khôi phục ứng dụng

```sh
npm run app-backup -- <appId> [--out path]
npm run app-restore -- <archive-directory> --yes [--replace]
```

Gói sao lưu chứa lược đồ bộ sưu tập, bản ghi, siêu dữ liệu và dữ liệu nhị phân theo phiên bản của đối tượng, hạn mức
đối tượng và chia sẻ tài nguyên. Gói cũng chứa các chính sách đọc và kiểm toán do ứng dụng sở hữu, cùng hàng đợi
và thông điệp của ứng dụng đó. Phạm vi của mỗi thông điệp giới hạn theo tenant và hàng đợi chứa nó.
Hệ thống từ chối sao lưu nếu còn quyền giữ thông điệp đang hiệu lực. Hệ thống không bao giờ xuất thông tin xác thực của quyền giữ đó.

Hệ thống vẫn chấp nhận các ứng dụng đã gửi thông điệp trước đây. Khi khôi phục, hệ thống kiểm tra xem ứng dụng
gửi và nhận có cùng tồn tại trong một tenant hay không, và các phiên bản năng lực được tham chiếu có tồn tại
trong ứng dụng sở hữu hàng đợi hay không. Bước này bỏ qua danh sách cấp quyền hiện tại. Trong lúc khôi phục,
hệ thống khóa các hàng dữ liệu của hàng đợi thuộc ứng dụng để lệnh thao tác hàng đợi không xen vào. Nếu đích còn
quyền giữ đang hiệu lực, hệ thống từ chối khôi phục và giữ nguyên quyền đó. Gói sao lưu phiên bản 1 không thể
thay thế trạng thái ngoài phạm vi của gói.

Hệ thống lấy siêu dữ liệu JSON từ một snapshot PostgreSQL và tải từng đối tượng theo phiên bản trong snapshot đó.
Bản kê ghi tenant, ứng dụng, phiên bản migration, thời điểm tạo và giá trị kiểm tra của từng mục.
Sau khi xác minh gói sao lưu, hệ thống ghi một sự kiện kiểm toán sao lưu.

Hệ thống đích phải có ứng dụng và đăng ký tương ứng. Đích cũng phải có các thư mục dùng chung, chủ thể bảo mật
và ứng dụng được cấp quyền. Tạm dừng hoạt động của ứng dụng trong lúc khôi phục. Core kiểm tra và quét dữ liệu
nhị phân trong vùng tạm trước khi giao dịch SQL cập nhật siêu dữ liệu đối tượng để trỏ đến dữ liệu mới. Giao dịch
lưu bằng chứng kiểm toán nguồn riêng với chuỗi đích và ghi một sự kiện khôi phục. Nếu giao dịch thất bại, các phiên
bản đối tượng trước đó vẫn dùng được. Các gói sao lưu hiện có vẫn ở chế độ chỉ đọc trong suốt vòng đời.

Gói sao lưu giữ các hàng và nội dung kiểm toán của ứng dụng làm bằng chứng nguồn. Khi khôi phục, hệ thống không
bao giờ chép các dữ liệu này vào chuỗi đích. Gói không chứa thông tin xác thực đăng ký, thông tin bí mật của
hệ thống định danh, phiên Keycloak đang hoạt động hoặc trạng thái thực thi của Flowable.

### Phạm vi trạng thái thuộc ứng dụng

Gói chỉ chứa trạng thái có thể dựng lại với cùng quyền sở hữu. Nếu ứng dụng có trạng thái ngoài phạm vi của gói,
lệnh sao lưu dừng trước khi tạo thư mục đầu ra hoặc ghi bất kỳ mục nào. Lệnh khôi phục cũng dừng trước khi đưa
dữ liệu nhị phân của đối tượng vào vùng tạm hoặc bắt đầu giao dịch. Thông báo từ chối luôn theo định dạng dưới đây.

```text
app_backup_unsupported_state: app_assignment=2, workflow_execution=1
```

Sau mã lỗi, lệnh liệt kê các loại có số hàng khác 0, ghi số hàng của từng loại và sắp xếp theo tên loại. Lệnh tính
vào `workflow_execution` các lượt thực thi Flowable đang chạy, lượt giữ chỗ đang chờ và lượt thực thi không có
lịch sử tương ứng. Nếu tra lịch sử thất bại, lệnh báo `workflow_execution=unknown` cùng số đếm đã biết của các loại khác.
Lượt thực thi đã hoàn tất và có lịch sử tương ứng trong tenant không còn chặn lệnh. Khi khôi phục, hệ thống khóa sổ
theo dõi quy trình rồi kiểm tra lại trạng thái SQL trước khi chuyển dữ liệu. Lịch sử quy trình đã hoàn tất vẫn nằm ở đích.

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

Khi kiểm tra biên nhận trong 24 giờ, hệ thống dựng lại giá trị băm của bên gọi từ đăng ký, các mục danh bạ đã
giữ lại và các chủ thể được ứng dụng ủy quyền kiểm toán. Nếu thiếu dữ liệu định danh lịch sử, giá trị băm không đủ
để xác định biên nhận thuộc về ai. Khi dữ liệu đầu vào thay đổi, hãy tạm dừng lưu lượng và chờ biên nhận hết hiệu lực.
Dùng phương án khôi phục toàn hệ thống nếu cần giữ lịch sử thử lại, trạng thái quy trình của tenant hoặc trạng thái
quy trình đang hoạt động của ứng dụng.

Để khôi phục phân công, hãy xác nhận các đối tượng danh bạ ở đích và đối soát Keycloak để xóa các ánh xạ
nhà cung cấp đã lỗi thời. Hãy kiểm soát quyền truy cập gói sao lưu như với dữ liệu nguồn vì gói có thể chứa dữ liệu ứng dụng.

## Nhật ký truy cập Gateway

Gateway ghi mỗi sự kiện trên một dòng JSON, với các trường `time`, `request_id`, `client`, `method`, `path`,
`status`, `bytes`, `duration_s` và `upstream_s`. Gateway bỏ qua chuỗi truy vấn, header HTTP, phần nội dung và
các lượt kiểm tra `/health`/`/ready`. Dùng `docker compose logs gateway --since 10m` để đối chiếu `request_id`
với header phản hồi `X-Request-ID`.

## Giám sát (Prometheus và Grafana)

Core cung cấp `GET /metrics` theo định dạng văn bản của Prometheus (phiên bản 0.0.4). Core đếm yêu cầu theo
phương thức, nhóm tuyến và mã trạng thái, đồng thời ghi tổng thời gian xử lý yêu cầu. Core cũng báo thời gian
đã chạy, thời điểm khởi động và mức dùng bộ nhớ của tiến trình. Endpoint này không yêu cầu xác thực vì Prometheus
không hỗ trợ OIDC. Chỉ truy cập được qua mạng Compose nội bộ `monitoring`. Gateway không chuyển tiếp endpoint này,
nên yêu cầu qua Gateway nhận `404`. Core không tính các yêu cầu đến `/health`, `/ready` và chính `/metrics`,
nên việc thu thập chỉ số không làm tăng bộ đếm.

Profile `monitoring` thêm hai dịch vụ tùy chọn. Compose ghim cả hai theo tag và digest. Mỗi dịch vụ có volume
dữ liệu riêng, có kiểm tra tình trạng và chỉ mở cổng trên loopback của máy chủ. `PROMETHEUS_PORT` mặc định là `9090`,
còn `GRAFANA_PORT` mặc định là `3300` để tránh trùng cổng `3000` của Console.

```sh
docker compose --profile monitoring up --detach --wait prometheus grafana
```

Cả hai dịch vụ dùng mạng nội bộ `monitoring` để Prometheus thu thập chỉ số của Core. Chúng cũng dùng mạng riêng
`monitoring-ui`, không bật chế độ nội bộ. Docker cần mạng như vậy để mở cổng trên máy chủ, kể cả khi cổng
chỉ lắng nghe trên loopback.

Prometheus thu thập chỉ số của chính nó và của `core:8080/metrics` mỗi 15 giây
([infra/monitoring/prometheus.yml](../infra/monitoring/prometheus.yml)). Grafana chạy ở chế độ chỉ đọc, dùng
nguồn dữ liệu `Prometheus` và dashboard “Core overview” (tốc độ yêu cầu, lỗi 5xx, độ trễ trung bình,
thời gian hoạt động, bộ nhớ) từ
[infra/monitoring/grafana/provisioning](../infra/monitoring/grafana/provisioning). Đăng nhập tại
`http://127.0.0.1:3300` bằng tài khoản `admin`. Grafana đọc `GRAFANA_ADMIN_PASSWORD` từ môi trường.
Compose tự nạp `.env`. Nếu không đặt biến này, Grafana dùng mật khẩu mặc định `admin` như ghi trong
[.env.example](../.env.example). Chỉ dùng mật khẩu này khi chạy cục bộ. Hãy đổi mật khẩu nếu dùng chung bản triển khai
hoặc mở ra ngoài.

Dừng các dịch vụ bằng `docker compose --profile monitoring down`. Chỉ thêm `--volumes` nếu có thể xóa
chuỗi dữ liệu đã lưu và trạng thái Grafana. `scripts/dev-stack.sh` không bật profile này. Prometheus giữ mẫu
thu thập trong 15 ngày ở volume `prometheus-data`. Core giữ chỉ số trong bộ nhớ và đặt lại khi khởi động lại.
Xem `process_start_time_seconds` để nhận biết các lần Core khởi động lại.

## Phạm vi khôi phục và cách xác minh

Giữ chung các bản ghi, dữ liệu thẩm quyền của ứng dụng và đăng ký, phiên bản Registry, phê duyệt, quyền đã cấp,
trạng thái thực thi và tổ hợp, cùng dữ liệu Audit. Giữ siêu dữ liệu đối tượng v2 cùng dữ liệu nhị phân tương ứng.
Khi xóa logic, hệ thống vẫn giữ dấu xóa và dữ liệu nhị phân. Xem [Bảo mật](SECURITY.md) và [Năng lực](CAPABILITIES.md)
để đánh giá việc thu hồi dung lượng.

`npm run test:recovery` nạp dữ liệu kiểm thử và truyền thẳng bản dump `junctura_data` vào PostgreSQL
biệt lập với phiên bản đã ghim. PostgreSQL này không có mạng, không mở cổng trên máy chủ và lưu dữ liệu trong
bộ nhớ tạm. Lệnh kiểm tra quyền sở hữu, ACL, RLS theo tenant và ứng dụng, cùng các truy vấn kiểm toán. Sau đó,
lệnh xóa dữ liệu kiểm thử và container. Cơ sở dữ liệu dự án không bị ghi đè.

Các bộ kiểm thử năng lực và tổ hợp cũng gọi lệnh này với dữ liệu thẩm quyền đang dùng để kiểm thử. Lệnh không
xác minh phiên hoặc khóa Keycloak, lịch sử Flowable, đối tượng, OpenBao hay tính nhất quán giữa các kho.
Dùng kho sao lưu mã hóa có kiểm soát truy cập và đặt chính sách lưu giữ. Diễn tập quy trình khôi phục đồng bộ
cho mọi kho và vai trò của bản triển khai.

## Đăng nhập bằng Console đóng gói

Image Console chỉ chuyển tiếp `/api/*` đến `gateway:8080`. Nginx đi kèm không có khối xử lý `/identity/`.
Danh sách cho phép chỉ cấp quyền đọc quy trình. Người dùng không thể bắt đầu, hoàn tất hoặc hủy quy trình.
Gateway ([infra/nginx/default.conf](../infra/nginx/default.conf)) phục vụ `/identity/` tại
`127.0.0.1:${PORT:-8080}`. Với đường dẫn cơ sở tương đối mặc định `/api`, trình duyệt gửi yêu cầu OIDC đến
cùng origin với Console. Để đăng nhập, dùng chung một origin cho Gateway và Console. Định tuyến `/identity/`
đến Gateway và mọi đường dẫn khác đến Console, như trong cấu hình Nginx cho demo công khai bên dưới.
Máy chủ phát triển Vite chuyển tiếp cả `/identity` và `/api`. Xem
[Quy ước proxy của Console đóng gói](CONSOLE.md#quy-ước-của-proxy-trong-bản-đóng-gói).

## Máy chủ demo công khai

Dùng máy chủ riêng với dữ liệu giả lập, Node 24, Docker Compose, tên miền và proxy HTTPS.
Script cấp phát tạo hai tenant, mỗi tenant cho một môi trường.

- `demo` có hai tài khoản chỉ đọc là `demo` và `audit-inspector` (`core-reader`, `audit.read`).
  Dùng tài khoản kiểm tra để đọc và xác minh nhật ký kiểm toán trong tenant `demo`. Gợi ý đăng nhập công khai chỉ có `demo`.
  Script cấp phát khôi phục các phạm vi quyền `basic` và `roles` của Console trên realm hiện có. Nhờ đó, Core nhận
  được chủ thể đăng nhập và vai trò khi tra thông tin token.
- `production` có các tài khoản từ `admin1` đến `admin3` và tài khoản giám khảo chỉ đọc `giamkhao`. Tuyệt đối
  không công khai các tài khoản này. Quản trị viên chưa có thông tin xác thực OTP phải thực hiện `CONFIGURE_TOTP`
  để thiết lập OTP trước khi vào Console.

`tenant-a`/`tenant-b` vẫn dùng cho kiểm thử và CI, nằm ngoài các tenant của môi trường. Script cấp phát
cũng vô hiệu hóa tài khoản chỉ đọc cũ và gỡ các tài khoản đã chuyển khỏi nhóm của các tenant khác,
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

Sửa `.env` trước lần khởi động đầu tiên. Đặt các cổng khớp với cấu hình proxy bên dưới.

```dotenv
PUBLIC_URL=https://demo.example
PORT=8080
CONSOLE_PORT=3000
WORKFLOW_TENANTS=demo,production,tenant-a,tenant-b
```

`PUBLIC_URL` là origin HTTPS công khai, không có dấu gạch chéo cuối hoặc `/identity`. Khi bạn đổi giá trị này,
dữ liệu thẩm quyền hiện có vẫn gắn với bên phát hành cũ. `WORKFLOW_TENANTS` hiện mặc định là
`demo,production,tenant-a,tenant-b`. Đổi danh sách nếu muốn `workflow-init` triển khai định nghĩa nghiệp vụ
cho tenant khác.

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
`.junctura/demo-accounts.json` cho `audit-inspector`, các tài khoản từ `admin1` đến `admin3` và `giamkhao`.
Console chỉ giữ token trong bộ nhớ của tab. Khi tải lại trang, bạn sẽ bị đăng xuất.

`local:seed` dùng định danh của các ứng dụng backend demo để ghi dữ liệu giả lập qua Gateway thật.
Lệnh mặc định dùng `--tenant demo`. Bạn có thể chạy lại mà không tạo dữ liệu trùng. Chỉ dùng lệnh với tenant kiểu demo.
Lệnh từ chối `production`, `tenant-a` và `tenant-b`. Hệ thống vẫn cách ly, quét và xác nhận lưu đối tượng tải lên
như thường lệ. Nếu trình quét gặp lỗi, lệnh dừng trước khi ghi siêu dữ liệu.

Console chuyển tiếp `/api` đến Gateway và không chuyển tiếp `/identity/`. Dùng cấu hình Nginx bên dưới cho proxy
công khai và thêm chứng chỉ cùng khóa TLS.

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

Nếu dùng Caddy, đặt các quy tắc tương đương như bên dưới. Gateway cũng chặn các đường dẫn quản trị này khi yêu cầu
có `X-Forwarded-For`.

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

HSTS chỉ dùng `max-age=31536000`. Chờ đến khi mọi tên miền phụ đều phục vụ qua HTTPS mới thêm
`includeSubDomains` hoặc `preload`. Bạn sẽ khó hoàn tác nếu đã bật preload.

Script cấp phát mặc định dùng `--admin-base http://127.0.0.1:${PORT:-8080}`, độc lập với `PUBLIC_URL`.
Dùng `--tenants demo,production` để chọn môi trường. Nếu Gateway ở địa chỉ khác, chạy
`npm run env:provision -- --admin-base http://<reachable-gateway>:<port>`.
Đăng nhập bằng mật khẩu qua biểu mẫu không cần đổi chuyển hướng PKCE. Nếu URI chuyển hướng SSO hiện chỉ trỏ đến
loopback, hãy cấu hình chúng cho địa chỉ công khai.

### Tài khoản giám khảo

`giamkhao` chỉ có quyền đọc trong `production`. Khi chạy, script cấp phát so sánh ngày hết hạn với ngày hiện tại
theo UTC. Script chỉ bật tài khoản nếu ngày hết hạn là hôm nay hoặc muộn hơn. Ngày hết hạn mặc định là 2026-12-15.
Dùng `--judge-expires YYYY-MM-DD` để đổi ngày. Keycloak không lưu ngày này vì cấu hình hồ sơ người dùng đã ghim
loại bỏ thuộc tính chưa khai báo `access_expires_at`. Chỉ cờ bật tài khoản có hiệu lực. Script chỉ áp dụng hạn
truy cập khi chạy. Để vô hiệu hóa tài khoản, chạy lại `npm run env:provision -- --tenants production` vào hoặc
sau ngày hết hạn. Các lần chạy sau vẫn giữ tài khoản đã khóa hoặc hết hạn ở trạng thái vô hiệu hóa. Muốn bật lại,
bạn phải chỉ định rõ `--judge-expires <future-date>`.

Để khóa tài khoản giám khảo ngay, chạy `npm run env:provision -- --disable-judge`. Script vô hiệu hóa tài khoản
trong Keycloak và chủ thể tương ứng trong Console, đồng thời kết thúc các phiên của tài khoản. Sau đó, script
thoát mà không cấp phát tài khoản khác. Để cấp lại quyền truy cập có thời hạn sau khi khóa, chạy lại script với
`--judge-expires <future-date>`.

Sao lưu trước khi cập nhật bản mã nguồn đã lấy về. Sau đó, chạy `local:up`, `env:provision`, `local:seed` và
`local:console`. Bạn có thể chạy lại script cấp phát an toàn. Script thường giữ nguyên mật khẩu trong tệp riêng.
Để đổi mật khẩu cho các tenant đã chọn và tạo lại gợi ý đăng nhập, chạy các lệnh sau.

```sh
npm run env:provision -- --reset-passwords
npm run local:console
```

Chỉ reset theo cách này nếu có thể xóa demo. Lệnh `docker compose --profile console down -v` xóa mọi volume có tên,
bao gồm toàn bộ cơ sở dữ liệu, các đối tượng và trạng thái OpenBao. Giữ lại `.env` và chạy lệnh đó. Sau đó, chạy
`npm run local:up`, `npm run env:provision`, `npm run local:seed`, `npm run local:console` và thực hiện bước thiết lập Tầng 3.

Danh sách kiểm tra bảo mật cho demo

- Chỉ công khai `demo`. Giữ kín mật khẩu của các tài khoản từ `admin1` đến `admin3` và `giamkhao`. Chỉ chia sẻ mật khẩu qua kênh riêng.
- Đổi mật khẩu production đã lộ bằng `--reset-passwords` và build lại Console. Script cấp phát có thể dùng lại tệp mật khẩu riêng.
- Khi cần thu hồi quyền truy cập của giám khảo, khóa tài khoản bằng `--disable-judge`. Quyền của tài khoản đang hoạt động không tự mất khi tới ngày hết hạn.
- Giữ HTTPS và cả hai quy tắc chặn đường dẫn quản trị trên proxy. Trình duyệt gửi thông tin xác thực mỗi lần người dùng đăng nhập bằng mật khẩu.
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

`PUBLIC_URL` xác định bên phát hành (`<PUBLIC_URL>/identity/realms/junctura`). Keycloak ghi giá trị này vào
token đã ký và Core dùng nó làm bên phát hành được chấp nhận (`OIDC_ISSUER`). Để đăng nhập qua chuyển hướng
trên trình duyệt, hãy đặt giá trị này thành origin HTTPS công khai. Nếu không, biểu mẫu đăng nhập Keycloak sẽ gửi đến
địa chỉ cũ.

Core dùng `(tenant, issuer, …)` làm khóa cho chủ thể bảo mật, đăng ký, ứng dụng, quyền đã cấp, lượt thực thi và
chấp thuận của chủ thể. Nếu chỉ đổi bên phát hành, Core sẽ không nhận ra bất kỳ định danh hiện có nào. Làm theo
các bước dưới đây để chuyển bản triển khai mà vẫn giữ dữ liệu thật.

1. Sao lưu và ghi lại bên phát hành cũ.

   ```sh
   npm run backup
   curl -fsS http://127.0.0.1:8080/identity/realms/junctura/.well-known/openid-configuration | grep -o '"issuer":"[^"]*"'
   ```

2. Dùng `docker compose stop core` để Core không ghi thông tin bên phát hành trong lúc chuyển đổi.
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

   Giữ nguyên `app_private.audit`. Bảng này chỉ cho phép ghi nối tiếp và Core dùng bên phát hành để tính giá trị
   băm của từng mục. Các mục cũ giữ bên phát hành cũ để lưu lịch sử. Truy vấn kiểm toán theo tenant vẫn đọc
   được các mục đó. Mục hoạt động ứng dụng trong Console tính các sự kiện kể từ khi hệ thống dùng bên phát hành mới.

4. Đặt `PUBLIC_URL=https://junctura.example` trong `.env` (không có dấu gạch chéo cuối và không có `/identity`).
   Tạo lại hai dịch vụ đọc biến này bằng `docker compose up -d identity core`.
5. Bật đăng nhập một lần của Console cho origin công khai. Trong phần quản trị Keycloak, thêm
   `https://junctura.example/*` vào các URI chuyển hướng đăng nhập và sau đăng xuất của client
   `junctura-console`. Thêm `https://junctura.example` vào danh sách web origin của client đó.
   Keycloak chỉ nhập tệp cấu hình realm một lần, nên sẽ không nạp các thay đổi này từ `infra/keycloak/realm.json`.
6. Kiểm tra xem tài liệu khám phá ở trên có trả về bên phát hành mới và `npm run healthcheck` có chạy thành công không.
   Đăng nhập bằng mật khẩu và kiểm tra Console có hiển thị dữ liệu. Sau đó, kiểm tra đăng nhập qua chuyển hướng
   có hoàn tất trên origin công khai không. Hệ thống từ chối token và phiên hiện có vì chúng mang thông tin bên phát hành cũ.
   Người dùng phải đăng nhập lại.

Script quản trị vẫn có thể gọi Keycloak qua Gateway cục bộ, ví dụ
`PUBLIC_URL=http://127.0.0.1:8080 npm run env:provision`. Keycloak quyết định bên phát hành của token mà script
nhận được, bất kể script gọi địa chỉ nào. Để quay lui, dùng lại giá trị `.env` cũ và khôi phục bản sao lưu.

## Điều kiện triển khai

Trước khi triển khai ngoài hệ thống cục bộ, hãy phê duyệt môi trường đích và kiểm tra các mục sau.

- Kiểm tra TLS, tên máy chủ, proxy và giao diện riêng của các dịch vụ cung cấp. Xác nhận đã xóa tài khoản kiểm thử.
- Kiểm tra cách lưu và luân chuyển thông tin bí mật. Xác nhận các quyền đã được cấp rõ ràng và có phê duyệt độc lập. Xem [Bảo mật](SECURITY.md) và [Năng lực](CAPABILITIES.md).
- Kiểm tra giới hạn tài nguyên, việc cập nhật chữ ký, các lỗ hổng đã phát hiện và thông báo giấy phép cho phần mềm nhị phân. Thông báo giấy phép phải đầy đủ.
- Kiểm tra xem bản sao lưu của mọi kho có đồng bộ không, thông tin xác thực và vai trò có được giữ lại không. Xác nhận đã kiểm thử quy trình khôi phục và quay lui.

## Giới hạn

- Với môi trường cục bộ, OpenBao dùng HTTP nội bộ không có TLS và dùng một phần khóa để giải niêm phong. Hệ thống không có cơ chế tự giải niêm phong hoặc tính sẵn sàng cao.
- Hệ thống quét dữ liệu tải lên theo cách đồng bộ. Người vận hành cần theo dõi khả năng xử lý và độ mới của chữ ký.
- Hệ thống thử dọn vùng cách ly. Nếu lượt tải lên bị gián đoạn, vùng này có thể còn dữ liệu nhị phân không có tham chiếu.
- `test:recovery` chỉ kiểm tra dữ liệu có cấu trúc. Lệnh sao lưu bỏ qua OpenBao và các vai trò toàn cục.
- Dự án chưa cấu hình triển khai production, xuất bản lên registry container hoặc phát hành Core tự động. Chỉ Node SDK được xuất bản tự động. Khi bạn đẩy tag `sdk-v*`, workflow xuất bản `sdk/node` lên npm (`.github/workflows/publish-sdk.yml`).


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

Với sự kiện thao tác mới, hệ thống lưu thông tin liên kết với yêu cầu trong trường lý do của bản ghi kiểm toán.
Khi hoàn tất quy trình, outbox giữ thông tin về chủ thể thực hiện ban đầu cho đến khi hệ thống xác nhận kết quả.
