<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Bản phát hành thử nghiệm từ mã nguồn để cài đặt cục bộ

Junctura đóng gói **mã nguồn** theo phiên bản để cài đặt cục bộ qua loopback.
Gói không kèm image từ upstream, mô-đun Node, cơ sở dữ liệu, thông tin xác thực
hay trạng thái kiểm thử riêng tư. Quy trình này không cấp quyền triển khai công
khai, phát hành lên registry, tạo tag phát hành hay tạo bản phát hành chính thức
trên GitHub.

## Quản lý phiên bản và dựng bản phát hành

Trong `package.json` ở thư mục gốc, dùng phiên bản ngữ nghĩa
`MAJOR.MINOR.PATCH-rc.N` cho bản thử nghiệm. Dùng `MAJOR.MINOR.PATCH` cho bản chính
thức đã được chủ sở hữu phê duyệt. `v0.1.0` là bản Tầng 1 dùng để dự thi.
`v0.2.0` bổ sung Console kết nối với API thật. `v0.3.0` bổ sung hồ sơ quy trình
được ủy quyền, danh mục năng lực và quy trình diễn tập cài đặt từ mã nguồn.
`v0.4.0` thay Meilisearch bằng Typesense và siết bảo mật ở lớp tiếp nhận truy cập
công khai, container và CI. `v0.4.1` bỏ `demo` khỏi tên các script hỗ trợ chạy
cục bộ. `v0.5.0` bổ sung sổ đăng ký tài khoản ứng dụng, danh bạ tài khoản của
tenant và sơ đồ tổ chức theo đơn vị. Xem [Phát hành trên GitHub](#phát-hành-trên-github).

Cách đặt phiên bản không ảnh hưởng đến hợp đồng API `/v1` và `/v2` hiện có. Các
phiên bản bổ sung của cơ sở dữ liệu có cách quản lý riêng. Không sửa migration đã
áp dụng. Không có migration để hạ phiên bản.

Dùng Git, Node 24 và `tar`. Chạy các lệnh sau trong bản checkout đã được rà soát
và commit.

```sh
npm run check
npm run check:docs
npm test
npm run release:package
npm run release:verify
```

Các tệp đầu ra nằm trong `dist/releases/`. Git bỏ qua thư mục này. Quy trình tạo
một tệp TAR, một tệp `.tar.gz` để phát hành và tệp SHA-256 cho từng tệp. Manifest
mã nguồn ghi đúng commit Git, hai checksum và danh sách tệp.

Build lại cùng một commit sẽ cho tệp TAR giống hệt từng byte. Git quyết định
thứ tự đường dẫn, dấu thời gian, chế độ và nội dung tệp. Node ghi tệp `.tar.gz`
mà không lưu tên tệp hay dấu thời gian, nên có thể tạo lại tệp này bằng cùng
phiên bản Node. `release:verify` kiểm tra xem kết quả giải nén có khớp từng byte
với tệp TAR đã xác minh hay không.

Quy trình đóng gói dừng nếu một tệp Git theo dõi có thay đổi. Gói luôn bỏ qua các
tệp Git chưa theo dõi. Danh sách đường dẫn mã nguồn được phép đóng gói loại trừ
bí mật, đường dẫn sinh tự động và đường dẫn riêng tư. Dùng danh sách này để tránh
đưa nhầm tệp vào gói. Danh sách không thay thế công cụ phát hiện bí mật nói chung.
Rà soát mọi thay đổi mã nguồn trước khi phát hành. Bản thử nghiệm dùng định dạng gói nội bộ.
Kiểm tra riêng các quy định nộp bài hiện hành của ban tổ chức.

Để build Core, chạy `docker compose build core`. Để build Console, chạy
`npm ci --prefix console` rồi `npm run console:build`, hoặc chạy
`docker compose --profile console build console`. Bản build Console giữ nguyên
văn bản giấy phép của các thành phần upstream dùng khi chạy trong
`THIRD-PARTY-NOTICES.txt`. Các phần phụ thuộc dùng để build và image bên thứ ba
vẫn theo giấy phép riêng. Việc phân phối mã nguồn không tự cấp quyền phân phối
lại bản nhị phân.

## Cài đặt mới trong môi trường cô lập

Giải nén tệp TAR mã nguồn vào thư mục mới bên ngoài bản checkout dùng để phát
triển. Chọn các cổng còn trống và tên dự án chưa dùng. Chạy các lệnh sau trong thư
mục mới.

```sh
npm run setup -- --port=28080 --console-port=23000 --project=junctura-release-smoke
npm run doctor
npm run local:up
npm run healthcheck
npm run local:down
```

Lệnh diễn tập xác minh checksum của gói rồi giải nén thành bản checkout mới. Lệnh
ghi thời gian của từng bước thiết lập, kiểm tra môi trường, khởi động cục bộ, kiểm tra tình
trạng dịch vụ và kiểm thử nhanh.

```sh
npm run release:rehearse -- dist/releases/junctura-0.3.0.tar.gz \
  --project jx-release-smoke --port 28080 --console-port 23000 --report rehearsal.json
```

Nếu máy không có dự án Docker nào còn trống, dùng `--prepare` để kiểm tra bước
giải nén và thiết lập. Với bản phát hành thử nghiệm, chạy đủ các bước diễn tập
trên máy chạy tác vụ sạch. Báo cáo ghi số CPU, bộ nhớ máy chủ và số giây của
từng bước đã hoàn tất.

Mở `http://127.0.0.1:23000/#/getting-started`. Bước thiết lập ghi `.env` vào
thư mục mới. Compose tạo volume mới theo tên dự án. `local:down` giữ lại các
volume đó. Khi dùng thông tin xác thực mới, đừng dùng lại tên dự án của bản
cài đặt khác. Ví dụ SDK dùng OpenBao AppRole của một ứng dụng đã đăng ký. Xem
[hướng dẫn đăng ký ứng dụng](GETTING_STARTED.md#bootstrap-a-server-side-application).
`local:up` chờ cả Foundation và Console báo hoạt động bình thường.

Để kiểm thử hồi quy, cài các phần phụ thuộc trong `requirements-contracts.txt`,
OpenSSL trên máy chủ và các phần phụ thuộc của Console. Nếu các lệnh trong
[DEVELOPING](DEVELOPING.md) khởi động lại dịch vụ dùng chung, hãy chạy lần lượt
từng lệnh. Không chạy bộ kiểm thử khôi phục hoặc mô phỏng lỗi trên hệ thống có
dữ liệu thực.

Lần diễn tập này dùng gói mã nguồn `0.3.0` từ cây mã nguồn của bản thử nghiệm
tại commit `2167687`. Máy chạy Linux có 2 vCPU, 15,6 GiB RAM, Node.js 24 và Docker
Compose. `setup` mất 0,5 giây. `doctor` mất 1,4 giây. `local:up` mất 313 giây
để Foundation và Console sẵn sàng. `healthcheck` mất 1 giây. Cả 10 ca kiểm thử
nhanh tích hợp đều đạt trong 81 giây. Dừng hệ thống mất 14 giây.

## Kiểm tra trước và diễn tập chuyển tenant trong môi trường cô lập

Chạy bước kiểm tra trước trên bản khôi phục cô lập của tenant. Truyền cả hai ID
và tên hiển thị mới. Báo cáo đếm các dòng dữ liệu trong Core và Flowable, cùng
số nhóm tenant trong Keycloak. Nếu không gian tên đích đã có dữ liệu, lệnh trả
về mã thoát báo lỗi.

```sh
npm run tenant:preflight -- --from old-tenant --to new-tenant --name "New tenant"
```

`npm run tenant:transfer-rehearse` dùng kết quả kiểm tra trước để lập kế hoạch
diễn tập ở chế độ **chỉ đọc** trên hệ thống diễn tập `jx-` cô lập. Lệnh không sửa
dữ liệu tenant, không đổi tên các dòng nhật ký kiểm toán giữ ở nguồn và không
chuyển sang hệ thống đích. Công cụ chỉ lấy tên dự án Compose từ `.env` của bản checkout và truyền rõ
tên đó vào mỗi lệnh gọi Docker. Công cụ bỏ các thiết
lập ghi đè `COMPOSE_*`, `DOCKER_HOST` và `DOCKER_CONTEXT` để môi trường của phiên
không thể chuyển hướng lệnh sang hệ thống hoặc daemon khác đang chạy.

Báo cáo tóm tắt kết quả kiểm tra chỉ đọc, gồm số liệu về dữ liệu trong
Core/Postgres và Flowable, số nhóm tenant trong Keycloak và các xung đột trong
không gian tên đích. Công cụ dùng cùng thuật toán liên kết với `core.audit_verify`
để xác minh lại chuỗi nhật ký kiểm toán đã niêm phong. Công cụ cũng ghi giá trị
băm của dữ liệu đối tượng ngay trong container Core. Khi kiểm tra tình trạng
hoạt động và mức độ sẵn sàng của gateway, công cụ chỉ dùng loopback và từ chối
chuyển hướng. Công cụ giữ `PUBLIC_URL` đã cấu hình để tham khảo và không bao
giờ gửi thông tin xác thực đến đó. Mỗi kho lưu trữ có một trạng thái.

- `ready`. Công cụ đã ghi nhận điều kiện tiên quyết và thu thập bằng chứng ở chế
  độ chỉ đọc. Công cụ không thực hiện chuyển tenant. Báo cáo chỉ dùng để đọc và
  không chứa SQL có thể thực thi.
- `blocked`. Công cụ từ chối. Công cụ giữ nguyên các dòng nhật ký kiểm toán ở
  nguồn (`app_private.audit`, `app_private.audit_chain_heads`) và không bao giờ
  gán lại định danh cho chúng. Người vận hành cần đối soát
  `app_private.subject_bindings` và xử lý hết dữ liệu đang chờ trong
  `app_private.object_upload_staging`. Hệ thống dựng lại chỉ mục tìm kiếm riêng
  của từng tenant theo cách bất đồng bộ, nên công cụ không thể xác minh đồng bộ.
  Việc thu thập bằng chứng về liên kết và đăng nhập trong OpenBao và Keycloak vẫn
  bị chặn cho đến khi có kiểm thử cô lập với biện pháp bảo vệ. Công cụ lập kế
  hoạch không trao đổi token, không gửi thông tin xác thực của người vận hành
  và không kiểm tra giá trị hay giá trị băm của bí mật, nên dữ liệu bí mật
  không thể lọt vào báo cáo.
- `unavailable`. Bộ dữ liệu kiểm thử này thiếu dữ liệu hoặc cấu hình tương ứng.
  Công cụ không bao giờ báo đã chuyển tenant chỉ vì bộ dữ liệu kiểm thử trống,
  bước kiểm tra trước đạt hoặc trạng thái là `ready`. Trong chế độ này,
  `complete` luôn là `false` và báo cáo ghi rõ lý do.
- `failed`. Công cụ không thu thập được bằng chứng. Công cụ vẫn ghi báo cáo.

```sh
npm run tenant:transfer-rehearse -- --from old-tenant --to new-tenant \
  --name "New tenant" --project jx-transfer-1 --report transfer-plan.json
```

Để tạo bản ghi mẫu, tệp mẫu, một bản ghi đồng ý và một mốc kiểm tra kỹ thuật đã
hoàn tất trên hệ thống demo cô lập, chạy `npm run local:seed` rồi chạy
`flock /tmp/jx-stack.lock npm run tenant:rehearsal-seed -- --tenant demo`.
Script từ chối tenant dành riêng và dự án Compose có tên không bắt đầu bằng
`jx-`. Script dùng định danh cố định để khi chạy lại, các thao tác không tạo bản
sao. Nếu đã tạo lại volume Compose trong cùng bản checkout, trước hết hãy xóa các tệp
`.env.app.<tenant>.*` cũ do lần tạo dữ liệu mẫu trước ghi ra. Các tệp này chứa
thông tin về client thuộc cơ sở dữ liệu định danh trước đó.

Báo cáo liệt kê những điều kiện còn phải đáp ứng. Chạy thử trong sandbox có thể
hoàn tác từng thao tác ghi. Thu thập bằng chứng về OpenBao và Keycloak trong bài
kiểm thử cô lập có biện pháp bảo vệ. Kiểm tra cách các biện pháp đó tương tác
với bản ghi đã lưu trữ và các liên kết chủ thể. Xác minh thành viên và mapper
trong Keycloak. Lập lại chỉ mục tìm kiếm. Dùng `scripts/backup.mjs` để tạo và xác
minh điểm khôi phục vì snapshot của nền tảng không chứa dữ liệu lưu trữ của
OpenBao. Diễn tập quay lui đồng bộ trong sandbox mới. Công cụ này không cấp
quyền chuyển đổi hệ thống production hay tạo tag cuối cùng.

Trước khi phê duyệt chuyển tenant, thống kê các phiên bản đối tượng trong
SeaweedFS, các liên kết chính sách trong OpenBao và mọi đăng ký bên ngoài gắn
với các ID đó. Tạo và xác minh điểm khôi phục đồng bộ. Chặn thao tác ghi và giữ
lại bằng chứng kiểm toán. Trên bản sao cô lập, xác minh checksum của đối tượng,
quyền truy cập, trạng thái của các quy trình đang chạy và khả năng đăng nhập.
Ghi lại định danh gốc, định danh đề xuất, điểm khôi phục và số lượng dự kiến.
Chỉ mở lại quyền ghi khi mọi bước kiểm tra đều đạt. Nếu có bước nào thất bại
trước khi mở lại quyền ghi, hãy khôi phục nguồn đã xác minh.

## Nâng cấp và quay lui

1. Ghi lại SHA của mã nguồn đang cài đặt, tên dự án Compose, vị trí cấu hình,
   giá trị băm của image và phiên bản migration. Lên lịch dừng dịch vụ vì hệ
   thống không cam kết tính sẵn sàng cao (HA).
2. Dùng `pg_dump` để sao lưu cơ sở dữ liệu chứa dữ liệu. Giữ lại các vai trò toàn
   cục, ACL, lược đồ riêng tư dùng để phân quyền và kiểm toán, các cơ sở dữ liệu
   định danh và quy trình, dữ liệu nhị phân của đối tượng và siêu dữ liệu của
   Filer. Mã hóa bản sao lưu và lưu thông tin xác thực bên ngoài gói phát hành.
3. Xác minh bản sao lưu trên hạ tầng cô lập trước khi thay đổi bản cài đặt. Các
   bài kiểm thử khôi phục tự động kiểm tra dữ liệu có cấu trúc, cơ chế phân
   quyền, nhật ký kiểm toán và bằng chứng thực thi. Các bài kiểm thử này không
   tạo điểm khôi phục đồng bộ cho toàn nền tảng.
4. Giữ nguyên `.env`, tên dự án và các volume có tên. Đọc nhật ký thay đổi và
   đối chiếu tên biến trong `.env.example`. Không tạo lại bí mật hoặc sửa SQL
   đã áp dụng. Nếu có biến cấu hình mới kể từ lần cài đặt, hãy thêm giá trị mà
   không chạy lại bước thiết lập. Tạo giá trị cho `SEARCH_API_KEY` bằng
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
   rồi thêm vào cuối `.env` hiện có. Compose sẽ từ chối khởi động nếu thiếu biến
   này. Nếu cài đặt từ trước khi hệ thống dùng Typesense (v0.3.0 dùng Meilisearch),
   có thể dùng lại giá trị `MEILI_MASTER_KEY` cũ cho `SEARCH_API_KEY`. Sau đó có
   thể xóa volume `<project>_meili-data` cũ vì hệ thống không còn dùng đến. Chỉ
   mục tìm kiếm mới ban đầu sẽ trống. Sau khi hệ thống khởi động, chạy
   `UPDATE app_private.search_generations SET rebuild_requested = true;` trên
   cơ sở dữ liệu chứa dữ liệu để đánh dấu cần dựng lại mọi thế hệ chỉ mục.
   Worker tìm kiếm sẽ lập lại chỉ mục cho từng tenant từ PostgreSQL và Filer.
5. Build bản Core/Console mới rồi chạy `docker compose run --rm data-migrate`.
   Trình chạy migration kiểm tra checksum, danh sách phiên bản đã áp dụng, các
   khóa và độ lệch lược đồ. Nếu trình chạy từ chối, hãy dừng lại. Xem
   [MIGRATIONS](DEVELOPING.md#database-migrations). Không chấp nhận sai lệch lược
   đồ khi chưa rà soát.
6. Chạy `npm run local:up`, `npm run healthcheck`, `npm run doctor` và
   `npm run check:schema-drift`. Xác minh luồng đọc và ghi của ứng dụng đã đăng ký.

Với các worktree hiện có, lưu ý rằng bản checkout Windows này đã có một bản sao
của migration 006 dùng lẫn nhiều kiểu xuống dòng. Bản này có SHA-256
`11d5b72c9033878aba93d3809c949b2e719622bbade78758411402e5da514603`.
Bản đã commit trong Git và có trong gói mã nguồn có SHA-256
`0a6871b38662c7a5a528509ed5bd9fe30e1e95b922ccd1a0913ed6ab710951e6`.
Hai bản SQL có cùng ý nghĩa nhưng là hai đầu vào migration khác nhau. Phải giữ
nguyên từng byte của mỗi bản. Bản cài đặt mới từ Git hoặc gói mã nguồn dùng bản
có checksum thứ hai. Với bản cài đặt hiện có, giữ nguyên các tệp đã áp dụng và
checksum tương ứng trong sổ theo dõi migration. Không chuẩn hóa kiểu xuống dòng,
sửa các dòng ghi checksum hay tự ý thay tệp migration bằng tệp trong gói.

Khi nâng cấp bản checkout, cứ để tệp đó nguyên trạng để giữ nguyên từng byte.
Nếu nội dung tệp trong gói mã nguồn không khớp với dữ liệu đã ghi cho bản cài
đặt, hãy dừng lại. Dùng bộ migration gốc đã lưu cùng cấu hình triển khai đã rà
soát. Bản này không bổ sung cách chấp nhận checksum mới hay âm thầm chấp nhận giá trị
băm khác.

Bản phát hành thử nghiệm này vẫn dùng các migration 001–017. Bản nâng cấp thay
đổi trình chạy migration và công cụ phát triển. Lược đồ phân quyền giữ nguyên.
Mã Core cũ có thể không tương thích với lược đồ trong tương lai. Chỉ quay lui
về cặp mã nguồn và image đã xác minh tương thích. Giữ nguyên dữ liệu hiện tại
và toàn bộ bảng kiểm toán và lịch sử. Không bao giờ chạy lại SQL cũ, xóa mục
trong sổ theo dõi migration hay xóa volume để ép hệ thống quay lui.

## Danh sách kiểm tra và giới hạn của bản phát hành thử nghiệm

- [ ] Đã xác minh mã nguồn và gói phát hành. Đã cài đặt mới và khởi động lại thành công với các volume giữ lại.
- [ ] Các bộ kiểm thử Foundation, ứng dụng, Capability, Composition, migration, worker, kiểm toán và khôi phục đều đạt.
- [ ] Đã build Console thành công. Kiểm thử Console, kiểm tra proxy và kiểm thử SDK đều đạt.
- [ ] SHA chính xác của bản cuối nằm trên nhánh `main` được phép dùng để phát hành. Các tác vụ GitHub Actions đã chạy thành công.
- [ ] Đã rà soát các phát hiện về phần phụ thuộc, các cảnh báo bảo mật và danh mục giấy phép của gói này.
- [ ] Đã khắc phục hoặc có cách xử lý rõ ràng cho các phát hiện nghiêm trọng còn tồn đọng về container trước khi phân phối rộng hơn.
- [ ] Chủ sở hữu phê duyệt riêng việc phát hành. Hệ thống không tự tạo bản phát hành chính thức hay tag cuối cùng.

Xem [bằng chứng phát hành](ARCHITECTURE.md) và
[các phát hiện về bảo mật](SECURITY.md). Các mục chưa đánh dấu vẫn chưa đạt yêu cầu.

| Năng lực | Bản thử nghiệm cục bộ | Giai đoạn production |
| --- | --- | --- |
| Năm dịch vụ Foundation / Console | Dùng loopback, Compose và thông tin xác thực giả lập do hệ thống tự tạo | Xác định cấu hình máy chủ, cấp thông tin xác thực an toàn cho người vận hành, TLS, ingress và luân chuyển thông tin xác thực |
| C4A / C4B | Mặc định tắt. Trình diễn riêng với nhà cung cấp thật | Origin được phê duyệt, tích hợp nhà cung cấp thật và chính sách vận hành |
| Sao lưu và khôi phục | Bằng chứng về SQL, phân quyền, kiểm toán và thực thi trong môi trường cô lập | Khôi phục đồng bộ định danh, dữ liệu, đối tượng và quy trình. Lưu bản sao lưu ngoài máy chủ |
| Khôi phục thực thi | Cần thận trọng khi theo dõi. Mất lease có thể dẫn đến auth_required/outcome_unknown | Chưa hỗ trợ HA, khôi phục thông tin xác thực tự động và tiếp tục thực thi |
| Đóng gói | Tệp TAR mã nguồn có thể tạo lại, kèm checksum và manifest mã nguồn | Khắc phục vấn đề trong image bên thứ ba. Thực hiện nghĩa vụ về thông báo và mã nguồn khi phân phối bản nhị phân |
| Giám sát | Kiểm tra tình trạng hoạt động, mức độ sẵn sàng, thông tin gỡ lỗi và trạng thái cục bộ | Cảnh báo cho người vận hành, lưu giữ dữ liệu, ứng phó sự cố và giới hạn năng lực hệ thống |

Sau này, chủ sở hữu phải xác định máy chủ đích, cách phân phối bí mật qua kênh
riêng, phương án tên miền và TLS. Chủ sở hữu cũng phải xác định nơi lưu bản sao
lưu, mục tiêu khôi phục, người phụ trách giám sát và chính sách bảo trì, vá lỗi.
Tầng 2 và Tầng 3 vẫn là các dự án riêng dùng hợp đồng công khai của Core.
Console không đáp ứng yêu cầu về ứng dụng nghiệp vụ. Xem [TIER_MODEL.md](TIER_MODEL.md).

## Phát hành trên GitHub

Từ Suite v0.6.0, dùng [phiên bản phát hành chung của Suite](https://github.com/vku2-open-source-2026/junctura-health/blob/main/docs/SUITE.md#phát-hành-đồng-bộ)
làm tag mã nguồn Core. Sau khi CI chạy thành công, chủ sở hữu phát hành từ bản
checkout nhánh `main` với mọi thay đổi đã được commit.

```sh
npm run release:package
npm run release:verify
git tag -a v0.6.0 -m "Junctura v0.6.0"
git push origin v0.6.0
```

Trên GitHub, tạo bản phát hành từ tag `v0.6.0` và đính kèm `junctura-0.6.0.tar.gz`,
`junctura-0.6.0.tar.gz.sha256` và `junctura-0.6.0.manifest.json`. Trước khi
giải nén, người dùng xác minh tệp tải xuống bằng
`sha256sum -c junctura-0.6.0.tar.gz.sha256` (hoặc
`Get-FileHash junctura-0.6.0.tar.gz` trên Windows). Liệt kê các cảnh báo chưa xử
lý về image từ upstream ở mục **Known issues** trong [SECURITY_REVIEW.md](SECURITY.md).
Công khai và theo dõi các cảnh báo này.
