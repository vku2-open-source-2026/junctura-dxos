<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Bản phát hành thử nghiệm từ mã nguồn để cài đặt cục bộ

Bản phát hành thử nghiệm của Junctura là gói **mã nguồn** có phiên bản, dùng để
cài đặt cục bộ qua loopback. Gói không kèm image từ upstream, mô-đun Node, cơ sở dữ
liệu, thông tin xác thực hay trạng thái kiểm thử riêng tư. Quy trình này không cấp
quyền triển khai công khai, phát hành lên registry, tạo tag phát hành hay tạo bản
phát hành chính thức trên GitHub.

## Quản lý phiên bản và dựng bản phát hành

Dùng phiên bản ngữ nghĩa `MAJOR.MINOR.PATCH-rc.N` trong `package.json` ở thư mục
gốc cho bản thử nghiệm. Dùng `MAJOR.MINOR.PATCH` cho bản chính thức đã được chủ
sở hữu phê duyệt. `v0.1.0` là bản Tầng 1 dùng để dự thi.
`v0.2.0` bổ sung Console kết nối với API thật. `v0.3.0` bổ sung các hồ sơ quy
trình được ủy quyền, danh mục năng lực và quy trình diễn tập cài đặt từ mã nguồn.
`v0.4.0` thay Meilisearch bằng Typesense và tăng cường bảo mật cho lớp tiếp
nhận truy cập công khai, container và CI. `v0.4.1` đổi tên các script hỗ trợ chạy
cục bộ để không còn tên nào chứa `demo`. `v0.5.0` bổ sung sổ đăng ký tài khoản
ứng dụng, danh bạ tài khoản của tenant và sơ đồ tổ chức theo đơn vị. Xem
[Phát hành trên GitHub](#phát-hành-trên-github). Việc quản lý phiên bản không
làm thay đổi hợp đồng API `/v1` và `/v2` hiện có. Các phiên bản bổ sung của cơ sở
dữ liệu được quản lý độc lập. Không được sửa các migration đã áp dụng. Không có
migration để hạ phiên bản.

Trong bản checkout đã được rà soát và commit, với Git, Node 24 và `tar`, chạy:

```sh
npm run check
npm run check:docs
npm test
npm run release:package
npm run release:verify
```

Các tệp đầu ra nằm trong `dist/releases/`, thư mục được Git bỏ qua. Đầu ra gồm
một tệp TAR, tệp `.tar.gz` dùng để phát hành, tệp SHA-256 đi kèm cho cả hai và
manifest mã nguồn ghi chính xác commit Git, cả hai checksum và danh sách tệp.
Cùng một commit luôn tạo ra tệp TAR giống hệt đến từng byte qua các lần dựng. Git
quyết định thứ tự đường dẫn, dấu thời gian, chế độ tệp và nội dung. Node ghi tệp
`.tar.gz` mà không lưu tên tệp hay dấu thời gian, nên dùng cùng phiên bản Node
sẽ tái tạo được tệp này. `release:verify` kiểm tra kết quả giải nén có khớp hoàn
toàn với tệp TAR đã xác minh hay không. Quá trình đóng gói dừng nếu phát hiện thay
đổi ở tệp được Git theo dõi. Gói không bao giờ chứa tệp chưa được theo dõi. Danh
sách đường dẫn mã nguồn được phép đưa vào gói loại trừ bí mật, đường dẫn sinh tự
động và đường dẫn riêng tư. Dùng danh sách này để tránh đưa nhầm tệp vào gói. Danh
sách không thay thế công cụ phát hiện bí mật nói chung. Rà soát mọi thay đổi mã
nguồn trước khi phát hành. Đây là định dạng gói nội bộ cho bản thử nghiệm. Hãy
kiểm tra riêng các quy định nộp bài hiện hành của ban tổ chức.

Để dựng Core, chạy `docker compose build core`. Để dựng Console, chạy
`npm ci --prefix console` rồi `npm run console:build`, hoặc chạy
`docker compose --profile console build console`. Bản dựng Console giữ nguyên
văn bản giấy phép của các thành phần upstream dùng khi chạy trong
`THIRD-PARTY-NOTICES.txt`. Các phần phụ thuộc dùng để dựng và image của bên thứ
ba vẫn theo giấy phép riêng. Việc phân phối mã nguồn không tự cấp quyền phân phối
lại bản nhị phân.

## Cài đặt mới trong môi trường cô lập

Giải nén tệp TAR mã nguồn vào một thư mục mới. Chạy các lệnh sau trong thư mục đó,
bên ngoài bản checkout đang dùng để phát triển. Chọn các cổng còn trống và một
tên dự án chưa được sử dụng.

```sh
npm run setup -- --port=28080 --console-port=23000 --project=junctura-release-smoke
npm run doctor
npm run local:up
npm run healthcheck
npm run local:down
```

Lệnh diễn tập xác minh checksum của gói, giải nén một bản checkout mới và ghi thời
gian thực hiện từng bước thiết lập, chẩn đoán, khởi động cục bộ, kiểm tra tình trạng
dịch vụ và kiểm thử nhanh.

```sh
npm run release:rehearse -- dist/releases/junctura-0.3.0.tar.gz \
  --project jx-release-smoke --port 28080 --console-port 23000 --report rehearsal.json
```

Dùng `--prepare` để kiểm tra việc giải nén và thiết lập trên máy không có dự án
Docker nào còn trống. Với bản phát hành thử nghiệm, chạy toàn bộ quy trình diễn tập
trên máy chạy tác vụ sạch. Báo cáo ghi số CPU, bộ nhớ máy chủ và thời gian tính bằng
giây cho mỗi bước đã hoàn tất.

Mở `http://127.0.0.1:23000/#/getting-started`. Bước thiết lập ghi `.env` vào
thư mục mới. Compose tạo các volume mới theo tên dự án và `local:down` giữ lại
các volume đó. Không dùng lại tên dự án của bản cài đặt khác với thông tin xác thực
mới. Ví dụ SDK dùng OpenBao AppRole của một ứng dụng đã đăng ký. Xem
[hướng dẫn đăng ký ứng dụng](GETTING_STARTED.md#bootstrap-a-server-side-application).
`local:up` chờ đến khi Foundation và Console đều báo hoạt động bình thường.

Để kiểm thử hồi quy, cài các phần phụ thuộc trong `requirements-contracts.txt`,
OpenSSL trên máy chủ và các phần phụ thuộc của Console. Chạy tuần tự các lệnh
trong [DEVELOPING](DEVELOPING.md) nếu chúng khởi động lại dịch vụ dùng chung.
Không chạy bộ kiểm thử khôi phục hoặc mô phỏng lỗi trên hệ thống có dữ liệu thực.

Kết quả diễn tập dùng gói mã nguồn `0.3.0` từ cây mã nguồn của bản thử nghiệm
tại commit `2167687`, trên máy Linux có 2 vCPU, 15,6 GiB RAM, Node.js 24 và
Docker Compose. `setup` mất 0,5 giây, `doctor` mất 1,4 giây và `local:up` mất
313 giây để Foundation và Console sẵn sàng. `healthcheck` mất 1 giây. Cả 10 ca
kiểm thử nhanh tích hợp đều đạt trong 81 giây. Việc dừng hệ thống mất 14 giây.

## Kiểm tra trước và diễn tập chuyển tenant trong môi trường cô lập

Chạy bước kiểm tra trước trên bản khôi phục cô lập của tenant. Truyền cả hai ID
và tên hiển thị mới. Báo cáo thống kê các dòng dữ liệu trong Core và Flowable cùng
các nhóm tenant trong Keycloak. Nếu không gian tên đích đã có dữ liệu, lệnh trả
về mã thoát báo lỗi.

```sh
npm run tenant:preflight -- --from old-tenant --to new-tenant --name "New tenant"
```

`npm run tenant:transfer-rehearse` dùng kết quả kiểm tra trước để lập kế hoạch
diễn tập ở chế độ **chỉ đọc** trên hệ thống diễn tập `jx-` cô lập. Lệnh không sửa
dữ liệu tenant, không đổi tên các dòng nhật ký kiểm toán được giữ lại ở nguồn và
không chuyển sang hệ thống đích. Công cụ chỉ đọc tên dự án Compose đã cấu hình từ
`.env` của bản checkout rồi truyền rõ tên đó trong mọi lần gọi Docker. Công cụ
loại bỏ các thiết lập ghi đè `COMPOSE_*`, `DOCKER_HOST` và `DOCKER_CONTEXT`
của phiên. Nhờ vậy, môi trường của phiên không thể chuyển hướng công cụ sang một
hệ thống hoặc daemon khác đang chạy.

Công cụ tóm tắt kết quả kiểm tra ở chế độ chỉ đọc, gồm thống kê dữ liệu
Core/Postgres và Flowable, số nhóm tenant trong Keycloak và các xung đột trong
không gian tên đích. Công cụ xác minh lại chuỗi nhật ký kiểm toán đã niêm phong
bằng cùng thuật toán liên kết với `core.audit_verify` và ghi giá trị băm của dữ
liệu đối tượng ngay trong container Core. Công cụ kiểm tra tình trạng hoạt động và
mức độ sẵn sàng của gateway chỉ qua loopback, đồng thời từ chối chuyển hướng.
`PUBLIC_URL` đã cấu hình chỉ dùng để tham khảo và công cụ không bao giờ gửi thông
tin xác thực đến địa chỉ đó. Công cụ phân loại từng kho lưu trữ như sau.

- `ready` — đã thu thập các điều kiện tiên quyết và bằng chứng ở chế độ chỉ đọc.
  Công cụ **không** thực hiện chuyển tenant. Báo cáo giữ nguyên tính chất chỉ đọc
  và không chứa SQL có thể thực thi.
- `blocked` — công cụ từ chối. Các dòng nhật ký kiểm toán ở nguồn
  (`app_private.audit`, `app_private.audit_chain_heads`) được giữ nguyên và không
  bao giờ được gán lại định danh. Người vận hành cần đối soát
  `app_private.subject_bindings` và xử lý hết dữ liệu đang chờ trong
  `app_private.object_upload_staging`. Các chỉ mục tìm kiếm riêng của từng tenant
  được dựng lại bất đồng bộ nên không thể xác minh đồng bộ. **Việc thu thập bằng
  chứng về liên kết và đăng nhập trong OpenBao và Keycloak vẫn bị chặn cho đến
  khi có kiểm thử cô lập với biện pháp bảo vệ**. Công cụ lập kế hoạch không trao
  đổi token, không gửi thông tin xác thực của người vận hành và không kiểm tra giá
  trị hay giá trị băm của bí mật. Vì vậy, dữ liệu bí mật không thể lọt vào báo cáo.
- `unavailable` — không có dữ liệu hoặc chưa có cấu hình tương ứng trong bộ dữ
  liệu kiểm thử này. Công cụ không bao giờ báo đã chuyển tenant chỉ vì bộ dữ liệu
  kiểm thử trống, bước kiểm tra trước đạt hoặc trạng thái là `ready`. Trong chế độ
  này, `complete` luôn là `false` và báo cáo ghi rõ lý do.
- `failed` — thu thập bằng chứng thất bại. Công cụ vẫn ghi báo cáo.

```sh
npm run tenant:transfer-rehearse -- --from old-tenant --to new-tenant \
  --name "New tenant" --project jx-transfer-1 --report transfer-plan.json
```

Để tạo bản ghi mẫu, tệp mẫu, một bản ghi đồng ý và một mốc kiểm tra kỹ thuật đã
hoàn tất trên hệ thống demo cô lập, chạy `npm run local:seed` rồi chạy
`flock /tmp/jx-stack.lock npm run tenant:rehearsal-seed -- --tenant demo`.
Script tạo dữ liệu mẫu từ chối tenant dành riêng và dự án Compose có tên không
bắt đầu bằng `jx-`. Script dùng lại các định danh cố định để khi chạy lại, các
thao tác được thực hiện lại mà không tạo bản sao. Nếu đã tạo lại volume Compose
trong cùng bản checkout, trước tiên hãy xóa các tệp `.env.app.<tenant>.*` cũ do
lần tạo dữ liệu mẫu trước ghi ra. Chúng chứa thông tin về client thuộc cơ sở dữ
liệu định danh trước đó.

Báo cáo liệt kê các điều kiện cụ thể còn phải đáp ứng. Chạy thử trong sandbox có
khả năng hoàn tác từng thao tác ghi. Thu thập bằng chứng về OpenBao và Keycloak
trong bài kiểm thử cô lập có biện pháp bảo vệ. Kiểm tra cách các cơ chế bảo vệ
tương tác với bản ghi đã lưu trữ và các liên kết chủ thể. Xác minh thành viên và
mapper trong Keycloak. Lập lại chỉ mục tìm kiếm. Tạo và xác minh điểm khôi phục
bằng `scripts/backup.mjs` vì snapshot của nền tảng không bao gồm bộ lưu trữ
OpenBao. Diễn tập quay lui đồng bộ trong sandbox mới. Công cụ này không cấp
quyền chuyển đổi hệ thống production hay tạo tag cuối cùng.

Trước khi phê duyệt chuyển tenant, thống kê các phiên bản đối tượng trong
SeaweedFS, các liên kết chính sách trong OpenBao và mọi đăng ký bên ngoài gắn với
các ID đó. Tạo và xác minh điểm khôi phục đồng bộ, chặn thao tác ghi và bảo toàn
bằng chứng kiểm toán. Trên bản sao cô lập, xác minh checksum của đối tượng, quyền
truy cập, trạng thái của các quy trình đang chạy và khả năng đăng nhập. Ghi lại
định danh gốc, định danh đề xuất, điểm khôi phục và số lượng dự kiến. Chỉ mở lại
quyền ghi sau khi các bước kiểm tra đều đạt. Nếu có bước kiểm tra thất bại trước
khi mở lại quyền ghi, hãy khôi phục nguồn đã được xác minh.

## Nâng cấp và quay lui

1. Ghi lại SHA của mã nguồn đang cài đặt, tên dự án Compose, vị trí cấu hình,
   giá trị băm của image và phiên bản migration. Lên lịch dừng dịch vụ vì hệ
   thống không cam kết tính sẵn sàng cao (HA).
2. Sao lưu cơ sở dữ liệu chứa dữ liệu bằng `pg_dump`. Giữ lại các vai trò toàn
   cục, ACL, lược đồ riêng tư phục vụ phân quyền và kiểm toán, các cơ sở dữ liệu
   định danh và quy trình, dữ liệu nhị phân của đối tượng và siêu dữ liệu của Filer.
   Mã hóa bản sao lưu và lưu thông tin xác thực bên ngoài các gói phát hành.
3. Xác minh bản sao lưu trên hạ tầng cô lập trước khi thay đổi bản cài đặt. Các
   bài kiểm thử khôi phục tự động bao quát dữ liệu có cấu trúc, cơ chế phân quyền,
   nhật ký kiểm toán và bằng chứng thực thi. Các bài kiểm thử này không thiết
   lập điểm khôi phục đồng bộ cho toàn nền tảng.
4. Giữ nguyên `.env`, tên dự án và các volume có tên. Đọc nhật ký thay đổi và
   đối chiếu tên các biến trong `.env.example`. Không tạo lại bí mật hoặc sửa SQL
   đã áp dụng. Nếu có biến cấu hình mới kể từ lần cài đặt, hãy bổ sung giá trị
   mà không chạy lại bước thiết lập. Với `SEARCH_API_KEY`, tạo giá trị bằng
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
   rồi thêm vào cuối `.env` hiện có. Compose sẽ từ chối khởi động nếu thiếu biến
   này. Với bản cài đặt có trước khi dùng công cụ tìm kiếm Typesense (v0.3.0 dùng
   Meilisearch), có thể dùng lại giá trị `MEILI_MASTER_KEY` cũ cho `SEARCH_API_KEY`.
   Sau đó có thể xóa volume `<project>_meili-data` cũ vì hệ thống không còn dùng
   đến. Ban đầu, chỉ mục tìm kiếm mới trống. Sau khi hệ thống khởi động, chạy
   `UPDATE app_private.search_generations SET rebuild_requested = true;` trên
   cơ sở dữ liệu chứa dữ liệu để đánh dấu dựng lại mọi thế hệ chỉ mục. Worker tìm
   kiếm sẽ lập lại chỉ mục cho từng tenant từ PostgreSQL và Filer.
5. Dựng bản Core/Console mới rồi chạy `docker compose run --rm data-migrate`.
   Trình chạy migration kiểm tra checksum, danh sách phiên bản đã áp dụng, các
   khóa và độ lệch lược đồ. Nếu trình chạy từ chối, hãy dừng lại. Xem
   [MIGRATIONS](DEVELOPING.md#database-migrations). Không chấp nhận sai lệch lược
   đồ khi chưa rà soát.
6. Chạy `npm run local:up`, `npm run healthcheck`, `npm run doctor` và
   `npm run check:schema-drift`. Xác minh luồng đọc và ghi của ứng dụng đã đăng ký.

Lưu ý với các worktree hiện có. Bản checkout Windows này đã có sẵn một bản sao
của migration 006 dùng lẫn nhiều kiểu xuống dòng, với SHA-256
`11d5b72c9033878aba93d3809c949b2e719622bbade78758411402e5da514603`.
Dữ liệu đã commit trong Git và có trong gói mã nguồn có SHA-256
`0a6871b38662c7a5a528509ed5bd9fe30e1e95b922ccd1a0913ed6ab710951e6`.
Hai bản SQL có cùng ý nghĩa nhưng là hai đầu vào migration khác nhau và phải
được giữ nguyên từng byte. Bản cài đặt mới từ Git hoặc gói mã nguồn dùng bản có
checksum thứ hai. Các bản cài đặt hiện có phải giữ nguyên những tệp đã áp dụng
và checksum tương ứng trong sổ theo dõi migration. Không chuẩn hóa kiểu xuống
dòng, sửa các dòng ghi checksum hay tùy tiện lấy tệp trong gói thay tệp migration.
Khi nâng cấp bản checkout, có thể giữ nguyên từng byte của tệp bằng cách để tệp
đó nguyên trạng. Nếu nội dung tệp trong gói mã nguồn khác với dữ liệu đã ghi
nhận cho bản cài đặt, hãy dừng lại và dùng bộ migration gốc đã lưu cùng cấu
hình triển khai đã được rà soát. Bản này không bổ sung cơ chế chấp nhận checksum
mới hay âm thầm chấp nhận giá trị băm khác.

Bản phát hành thử nghiệm này vẫn dùng các migration 001–017. Bản nâng cấp thay
đổi trình chạy migration và công cụ phát triển, đồng thời giữ nguyên lược đồ phân
quyền. Mã Core cũ có thể không tương thích với lược đồ trong tương lai. Chỉ quay
lui về cặp mã nguồn và image đã được xác minh tương thích. Giữ nguyên dữ liệu
hiện tại và toàn bộ bảng kiểm toán và lịch sử. Không bao giờ chạy lại SQL cũ,
xóa mục trong sổ theo dõi migration hay xóa volume để ép hệ thống quay lui.

## Danh sách kiểm tra và giới hạn của bản phát hành thử nghiệm

- [ ] Xác minh thành công mã nguồn và gói phát hành, cài đặt mới thành công và khởi động lại thành công với các volume đã giữ lại.
- [ ] Các bộ kiểm thử Foundation, ứng dụng, Capability, Composition, migration, worker, kiểm toán và khôi phục đều đạt.
- [ ] Kiểm thử Console, dựng Console, kiểm tra proxy và kiểm thử SDK đều đạt.
- [ ] SHA chính xác của bản cuối nằm trên nhánh `main` được phép dùng để phát hành và các tác vụ GitHub Actions đã chạy thành công.
- [ ] Đã rà soát các phát hiện về phần phụ thuộc và cảnh báo bảo mật, cùng danh mục giấy phép của gói này.
- [ ] Đã khắc phục hoặc có phương án xử lý rõ ràng cho các phát hiện nghiêm trọng còn tồn đọng liên quan đến container trước khi phân phối rộng hơn.
- [ ] Chủ sở hữu phê duyệt việc phát hành riêng. Hệ thống không tự tạo bản phát hành chính thức hay tag cuối cùng.

Xem [bằng chứng phát hành](ARCHITECTURE.md) và
[các phát hiện về bảo mật](SECURITY.md). Mục chưa đánh dấu vẫn chưa đạt yêu cầu.

| Năng lực | Bản thử nghiệm cục bộ | Giai đoạn production |
| --- | --- | --- |
| Năm dịch vụ Foundation / Console | Loopback, Compose, thông tin xác thực giả lập được tạo tự động | Xác định cấu hình máy chủ, cấp thông tin xác thực an toàn cho người vận hành, TLS, ingress và luân chuyển thông tin xác thực |
| C4A / C4B | Tắt mặc định. Trình diễn riêng với nhà cung cấp thật | Origin được phê duyệt, tích hợp nhà cung cấp thật và chính sách vận hành |
| Sao lưu và khôi phục | Bằng chứng về SQL, phân quyền, kiểm toán và thực thi trong môi trường cô lập | Khôi phục đồng bộ định danh, dữ liệu, đối tượng và quy trình, cùng bản sao lưu ngoài máy chủ |
| Khôi phục thực thi | Quan sát thận trọng. Mất lease có thể dẫn đến auth_required/outcome_unknown | Chưa hỗ trợ HA, khôi phục thông tin xác thực tự động và tiếp tục thực thi |
| Đóng gói | Tệp TAR mã nguồn có thể tái tạo, checksum, manifest mã nguồn | Khắc phục vấn đề trong image bên thứ ba, thực hiện nghĩa vụ về thông báo và mã nguồn khi phân phối bản nhị phân |
| Giám sát | Kiểm tra tình trạng hoạt động và mức độ sẵn sàng, chẩn đoán và trạng thái cục bộ | Cảnh báo cho người vận hành, lưu giữ dữ liệu, ứng phó sự cố và giới hạn năng lực hệ thống |

Sau này, chủ sở hữu phải xác định máy chủ đích, cách phân phối bí mật qua kênh
riêng, phương án tên miền và TLS, nơi lưu bản sao lưu, mục tiêu khôi phục,
người phụ trách giám sát và chính sách bảo trì, vá lỗi. Tầng 2 và Tầng 3 vẫn là
các dự án riêng dùng hợp đồng công khai của Core. Console không đáp ứng yêu cầu
về ứng dụng nghiệp vụ. Xem [TIER_MODEL.md](TIER_MODEL.md).

## Phát hành trên GitHub

Kể từ Suite v0.6.0, dùng [phiên bản phát hành chung của Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md#phát-hành-đồng-bộ)
làm tag mã nguồn Core. Sau khi CI chạy thành công, chủ sở hữu phát hành từ bản
checkout nhánh `main` với các thay đổi đã được commit.

```sh
npm run release:package
npm run release:verify
git tag -a v0.6.0 -m "Junctura v0.6.0"
git push origin v0.6.0
```

Trên GitHub, tạo bản phát hành từ tag `v0.6.0` và đính kèm `junctura-0.6.0.tar.gz`,
`junctura-0.6.0.tar.gz.sha256` và `junctura-0.6.0.manifest.json`. Người dùng
xác minh tệp tải xuống bằng `sha256sum -c junctura-0.6.0.tar.gz.sha256` (hoặc
`Get-FileHash junctura-0.6.0.tar.gz` trên Windows) trước khi giải nén. Liệt kê các
cảnh báo chưa xử lý về image từ upstream trong [SECURITY_REVIEW.md](SECURITY.md)
ở mục **Known issues**. Các cảnh báo này được công khai và theo dõi.
