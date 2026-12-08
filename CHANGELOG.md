<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Nhật ký thay đổi

Tài liệu này ghi lại mọi thay đổi đáng chú ý của Junctura. Các phiên bản tuân theo
[quy tắc đánh phiên bản ngữ nghĩa](https://semver.org/).

## Unreleased

- Thống nhất cách mô tả Console: là bảng điều khiển của Tầng 1 để chuyên viên theo dõi hệ sinh thái (README, `ARCHITECTURE.md`, `TIER_MODEL.md`).
- Add opt-in signup for user-named tenants with two accounts and a persistent per-IP tenant quota.

- Dùng nhánh `main` nếu trình cài đặt không tìm thấy bản phát hành mới nhất.

## [0.6.0]

- Dùng phiên bản chung của Junctura Suite khi phát hành thành phần.

## [0.5.1]

- Đưa tài liệu được liên kết từ gói mã nguồn vào gói và kiểm tra tài liệu sau khi giải nén.

- Identity: Cho phép đổi tài khoản trên màn hình Keycloak khi bị từ chối truy cập hoặc khi các phiên trình duyệt xung đột.
- Console: Hiển thị chi tiết truy cập ngoại lệ, hỗ trợ người xét duyệt ra quyết định và khôi phục liên kết trực tiếp sau khi đăng nhập.
- Console: Sửa lỗi từ chối ứng dụng đang chờ duyệt, đồng thời lưu lại quyết định.
- Console: Hiển thị vị trí đứt chuỗi kiểm toán, kèm tham chiếu sự kiện và mã kiểm tra của đầu chuỗi.
- Console: Hiển thị các chấp thuận của tài khoản đang đăng nhập và đếm riêng các mục đã hết hạn và đã rút lại.
- Node SDK: Hỗ trợ token ủy quyền cho bản ghi, đối tượng, tìm kiếm và danh bạ, đồng thời hoàn thiện khai báo kiểu TypeScript.
- Core: Trả về mã kiểm tra của chuỗi kiểm toán khi chuỗi bị đứt và cho chủ thể biết lý do của từng lượt truy cập ngoại lệ vào dữ liệu của mình.

## [0.5.0] - 2026-12-04

- Console: Hiển thị trang Đơn vị dưới dạng sơ đồ tổ chức từ trên xuống. Sơ đồ nối các đơn vị với đơn vị cấp trên nếu danh bạ cung cấp quan hệ này và tự xuống hàng cho các thẻ đơn vị. Mỗi thẻ hiển thị tổng số thành viên và ứng dụng, kèm tên loại đơn vị dễ đọc nếu có. Sơ đồ hỗ trợ kéo để di chuyển, thu phóng, trình chiếu toàn màn hình và có bốn ví dụ chỉ đọc.

- Console: Tra cứu tên thành viên và nhóm từ danh bạ, giữ các loại đơn vị đã biết và liệt kê tài khoản theo ứng dụng liên kết, kèm tên, ID đăng nhập và trạng thái. Hiển thị tên thành viên và nhóm ở trang Đơn vị. Chi tiết tài khoản hiển thị chính xác mã quyền trên nền tảng cho từng client quản trị.

- Core: Cung cấp API danh bạ tài khoản theo tenant, hỗ trợ tìm kiếm, lọc theo đơn vị và loại, và trả về quyền quản trị theo từng client.
- Kiểm thử danh bạ tài khoản để bảo đảm các liên kết đơn vị và nhóm được giữ lại qua quá trình đối soát.
- Core: Cho phép người có quyền đọc danh bạ liệt kê các loại đơn vị và bổ sung sổ đăng ký tài khoản–ứng dụng (application account registry). Danh sách tài khoản của tenant hiển thị các ứng dụng đã đăng ký đang hoạt động và ứng dụng liên kết qua đăng ký tài khoản dịch vụ đã được bật.

- Console: Hiển thị kết quả truy nguyên bản ghi trong ngăn bên phải khi chọn bản ghi, gửi truy vấn hoặc mở liên kết trực tiếp.
- Console: Với các tài khoản trùng tên hiển thị (ví dụ hai người xét duyệt độc lập), trang Người dùng hiển thị client dùng để đăng nhập và phần đầu mã định danh chủ thể để phân biệt các dòng.
- Core và Console: Thêm API chỉ đọc `GET /v1/lineage/records/{collection}?ownerAppId=` (migration 085, dùng cùng vai trò `junctura_lineage_api` và yêu cầu quyền `audit.read` như API đọc lịch sử nguồn gốc hiện có). API liệt kê tham chiếu bản ghi của một bộ sưu tập, mới nhất trước, hỗ trợ `limit`, `createdFrom`, `createdTo` và con trỏ theo khóa `cursor`. Kết quả gồm mã định danh, thời điểm tạo, phiên bản, thời điểm lưu trữ, đơn vị và thông tin có hay không có chủ thể chấp thuận. API không trả về nội dung bản ghi hay danh tính chủ thể chấp thuận. Console dùng API này để hiển thị bảng bản ghi của bộ sưu tập đã chọn, giúp chọn bản ghi mà không cần nhập UUID.
- Console: Biểu mẫu truy nguyên "Dữ liệu này từ đâu" cho phép chọn bộ sưu tập của ứng dụng từ danh sách có số lượng bản ghi. Chỉ bật tra cứu khi đã nhập ứng dụng, bộ sưu tập và ID bản ghi hợp lệ. Biểu mẫu lưu các lượt tra cứu gần đây làm lối tắt. Trình duyệt chỉ lưu mã định danh. Chỉ thay đổi giao diện, không thay đổi Core, API hay SQL.
- Console: Trang Người dùng hiển thị vai trò của mỗi tài khoản dựa trên quyền (tài khoản ứng dụng, nhân viên cổng thông tin, người xét duyệt truy cập, quản trị danh bạ, người xem nhật ký kiểm toán) thay cho "loại không xác định". Trang nhóm nhân viên cổng thông tin theo ứng dụng họ đăng nhập vào và giữ hai lượt đăng nhập của cùng một tài khoản ở hai dòng riêng. Chỉ thay đổi giao diện, không thay đổi Core, API hay SQL.
- Console: Bỏ ứng dụng đã bị thu hồi khỏi số liệu tổng quan, sơ đồ kết nối và danh sách dữ liệu, tệp. Bật "bao gồm ứng dụng đã thu hồi" ở trang tổng quan để xem các ứng dụng này. Sơ đồ xếp các ứng dụng có kết nối thành từng dải không chồng lên nhau và dành một dải riêng cho ứng dụng chưa kết nối. Có thể kéo nút hình tròn hoặc di chuyển bằng bàn phím. Tài khoản không có tên hiển thị được đặt tên theo nguồn gốc. Thanh bên hiển thị tên tài khoản và tên vai trò dễ đọc thay cho `core-reader`. Mục "Đơn vị" đứng trước "Người dùng". Bỏ biểu ngữ môi trường. Biểu mẫu truy nguyên lấy tên bộ sưu tập thực tế của từng ứng dụng. Chỉ thay đổi giao diện, không thay đổi Core, API hay SQL.

- Console: Dùng trang chủ để theo dõi hệ thống. Đưa trạng thái, yêu cầu, lỗi, độ trễ và biểu đồ lưu lượng lên đầu trang. Việc cần duyệt được gói trong một dòng thông báo. Ẩn các yêu cầu thăm dò định kỳ của Console khỏi bảng yêu cầu và thu gọn hướng dẫn. Sơ đồ kết nối dùng một mũi tên cho mỗi cặp ứng dụng, kèm số quyền đã cấp. Bộ lọc mặc định hiển thị quyền còn hiệu lực. Ứng dụng chưa kết nối có hàng riêng. Các màn hình ghi rõ tên ứng dụng do chính ứng dụng chọn. Danh mục bỏ nút "yêu cầu" và cột "quyền truy cập của bạn" vì tài khoản Console không phải ứng dụng gửi yêu cầu. Danh mục hiển thị tên nhà cung cấp và các ứng dụng đang dùng từng chức năng. Trang tệp ghi rõ tệp được lưu theo mã định danh thay vì hiển thị thư mục trống, đồng thời đưa các ứng dụng có tệp lên đầu. Lưu lượng và các yêu cầu gần đây chỉ còn ở các tab trên trang chủ, không lặp lại ở thanh bên. Thẻ kết nối có thêm chế độ xem "ứng dụng nào mượn chức năng nào", dùng tên ứng dụng và từ ngữ dễ hiểu. Chế độ xem Các lớp lấy dữ liệu thực tế về ứng dụng đang kết nối với Core, các quyền chia sẻ còn hiệu lực, cổng API và Core. Trang Người dùng nhóm tài khoản theo loại và nhóm tài khoản ứng dụng theo ứng dụng mà chúng sở hữu. Trang Đơn vị hiển thị tên nhóm và thành viên từ danh bạ (đọc thêm từ `/v1/directory/unit-types` và `/v1/directory/units/{unit}/groups`). Trang Quy trình giải thích quy trình là gì. Giảm khoảng cách giữa các phần trên trang. Chỉ thay đổi giao diện, không thay đổi Core, API hay SQL.
- Giữ bot và công cụ AI khỏi lịch sử thay đổi. Thêm `npm run check:hygiene` để CI chạy trên mỗi pull request. Lệnh từ chối tác giả hoặc người tạo commit là bot hay AI dựa trên tên hoặc email, từ chối dòng ghi đồng tác giả có tên bot hay AI, và từ chối nội dung ghi công cho công cụ trong thông điệp commit hoặc tiêu đề, nội dung pull request.
## [0.4.1] - 2026-12-03

- Khi khởi tạo OpenBao, đợi nút Raft vừa được mở khóa chuyển sang trạng thái hoạt động rồi mới bật các điểm gắn. Thay đổi này loại bỏ lỗi `secrets-init` đôi lúc thoát với mã 2 (HTTP 500) khi khởi động mới.
- Đổi image nền của Core sang `node:24.23.0-bookworm-slim` (số vấn đề mức HIGH/CRITICAL mà Trivy phát hiện giảm từ 40 xuống 25) và image dùng ở bước build Console sang `node:26.13.1-bookworm-slim`. Image chạy Console vẫn là nginx. Nguồn phát hành `nginx:stable-bookworm` chưa có digest mới hơn, nên các phát hiện với image này vẫn được liệt kê trong `docs/SECURITY.md`.
- Đổi tên các lệnh hỗ trợ chạy cục bộ để không còn lệnh nào trong `package.json` mang tên `demo`: `local:demo` → `local:bootstrap`, `demo:seed` → `local:seed`, `demo:console` → `local:console`, `audit:demo` → `audit:chain`, `trust:demo` → `trust:graph`. Bỏ `demo:provision` vì trùng chức năng (dùng `env:provision`). Tên tệp script và tenant `demo` giữ nguyên. `install.sh`, README và tài liệu dùng tên mới, nên lệnh cài đặt một dòng hoạt động từ bản phát hành này. v0.4.0 vẫn dùng tên cũ.
- Cập nhật các gói phụ thuộc của Console (`lucide-react` 1.84, `@types/react` 19.3.3, `@tailwindcss/vite` 4.3.5), các action trên GitHub (`checkout` 7, `setup-node` 7) và OpenBao lên 2.7.3.

## [0.4.0] - 2026-12-03

### Bảo mật

- Gửi `Strict-Transport-Security: max-age=31536000` và bỏ header `Server` ở điểm truy cập công khai (xem ví dụ Caddy trong `docs/OPERATIONS.md`).
- Bỏ mọi quyền Linux của Gateway trừ `CHOWN`, `SETUID` và `SETGID`. Bật `no-new-privileges` cho container Gateway và container tìm kiếm. Giới hạn bộ nhớ tìm kiếm ở 1 GiB vì quá trình dựng lại chỉ mục cần hơn 512 MiB theo kết quả đo.
- Cập nhật `ws` trong Console lên 8.23.1 (cảnh báo bảo mật mức cao GHSA-37g9-w4hg-h9qr).
- Thêm vào CI bước quét bằng gitleaks với phiên bản cố định và mã kiểm tra được xác minh, phân tích bằng CodeQL và danh mục thành phần phần mềm (SBOM) theo SPDX.
- Thêm `CODE_OF_CONDUCT.md`, mẫu pull request và hướng dẫn báo cáo lỗ hổng qua kênh riêng.

### Thay đổi

- `npm run doctor` chấp nhận `PUBLIC_URL` dạng HTTPS không kèm đường dẫn (khi triển khai công khai sau reverse proxy) và coi `*_INTERNAL_PROVIDER_ORIGINS` là các origin được phép. Bản cài đặt công khai hoạt động bình thường sẽ không còn báo hai lỗi sai.
- Gateway từ chối các yêu cầu quản trị Keycloak (`/identity/admin`, realm master) đi qua proxy công khai (có `X-Forwarded-For`). Công cụ quản trị qua loopback vẫn hoạt động như trước.
- Phục vụ trang đầu của Console tại `/` với mọi giá trị header `Accept`. Client không yêu cầu `text/html` cũng nhận được trang thay vì chỉ nhận mã 404.
- Thay Meilisearch (MIT cùng mã doanh nghiệp theo BUSL-1.1) bằng Typesense 30.2 (GPL-3.0) cho chỉ mục tìm kiếm tạo từ dữ liệu gốc. Đổi `MEILI_URL`/`MEILI_MASTER_KEY` thành `SEARCH_URL`/`SEARCH_API_KEY` và đổi volume `meili-data` thành `search-data`. Với bản cài đặt hiện có, thêm `SEARCH_API_KEY` vào cuối `.env` và đánh dấu cần dựng lại chỉ mục (xem `docs/RELEASE.md`). Tìm kiếm vẫn không phân biệt dấu.
- Đưa Prometheus và Grafana vào danh mục trong `THIRD-PARTY.md`.
- Đưa Typesense vào danh mục trong `THIRD-PARTY.md`.
- Rút gọn README thành trang giới thiệu. Chuyển bảng lệnh sang `docs/GETTING_STARTED.md` và biên bản chạy thử sang `docs/RELEASE.md`. Thay các bảng trùng lặp về API, bảo mật, công nghệ và tài liệu bằng các đoạn tóm tắt ngắn. Bỏ các mục lộ trình và kiểm thử khỏi README.
- Thay sơ đồ Mermaid trong README bằng hình vẽ (`docs/images/architecture.svg`) và đặt Console ở Tầng 2 trong README, `ARCHITECTURE.md` và `TIER_MODEL.md`.
- Vẽ lại kiến trúc trong README theo từng lớp, kèm bảng dịch vụ. Thêm bản đồ tài liệu (`docs/README.md`) nhóm theo mục đích sử dụng.
- Cho phép backend của ứng dụng cung cấp được phân vùng sử dụng vé năng lực mà không cần chọn đơn vị (migration 083).
- Cho phép backend của ứng dụng được phân vùng tìm, gọi và đọc các năng lực đã được cấp mà không cần chọn đơn vị.
- Giữ các lượt thực thi do dịch vụ khởi tạo tiếp tục chạy sau khi đã giữ chỗ. Kiểm tra hoạt động không còn tạo lại các claim với `human_app_id` có giá trị null (migration 084).
- Chấp nhận đăng nhập ủy quyền từ client trình duyệt của ứng dụng khi đối tượng nhận của token là client backend.
- Thử lại khi có xung đột lúc hoàn tất trong Flowable mà vẫn giữ kết quả của lời gọi năng lực đã được cấp quyền. Ghi nhật ký các lượt từ chối trao đổi token sau khi che thông tin nhạy cảm.
- Cấp scope `profile` cho client Console để đăng nhập SSO không còn gặp lỗi `invalid_scope`.

### Thêm mới

- Trang Keycloak báo "chưa được cấp quyền vào ứng dụng này" có thêm lựa chọn "Đăng nhập bằng tài khoản khác". Lựa chọn này kết thúc phiên trình duyệt của tài khoản bị từ chối và quay lại ứng dụng. Có thể đổi vai trò demo ngay trong cùng tab.
- Thêm trình cài đặt một lệnh (`install.sh`), chỉ cần Docker. Trình cài đặt tải Node.js 24 nếu chưa có, ưu tiên image đã phát hành và tạo dữ liệu demo. Thêm quy trình kiểm thử cài đặt trên runner sạch.
- Thêm siêu dữ liệu chỉ đọc để truy nguyên bản ghi cho bên gọi quản trị có quyền `audit.read` (migration 082).
- Thêm màn hình truy nguyên dữ liệu trong Console để xem nguồn gốc, các lượt chia sẻ, chấp thuận và lịch sử truy cập của một bản ghi.
- Chia điều hướng Console thành năm nhóm có tên dễ hiểu (Trang chủ, Ứng dụng, Dữ liệu và tệp, Người dùng và quyền truy cập, Giám sát và an toàn). Thay thuật ngữ kiến trúc trong các nhãn tiếng Việt bằng từ dễ hiểu.
- Thêm trang chủ "Hôm nay" cho Console, gồm lời chào kèm trạng thái nền tảng, thẻ hướng dẫn bắt đầu với bốn bước và các việc đang chờ người dùng hiện tại duyệt.
- Viết lại nội dung trang giới thiệu và đăng nhập Console cho quản trị viên không chuyên kỹ thuật. Sơ đồ các lớp chỉ xuất hiện một lần.

## [0.3.0] - 2026-12-01

### Thêm mới

- `GET /v1/workflows/executions:aggregate` tổng hợp số lượt thực thi trong phạm vi của bên tham gia theo trạng thái, định nghĩa, đơn vị gửi/nhận và ngày bắt đầu. Giá trị `source` cho phép tái lập kết quả (migration 078).
- Hồ sơ quy trình ủy quyền hỗ trợ thực thi liên đơn vị và kiểm tra tư cách tham gia khi xem chi tiết hoặc lịch sử (#114). Bổ sung danh sách theo phạm vi tham gia, tra cứu hồ sơ và thời hạn tương đối được lưu bền vững (#116). Quản trị viên đã xác minh có thể phát hành BPMN trong phạm vi tenant (#112).
- Mở rộng kiểm tra trạng thái của ứng dụng khi sao lưu. Hệ thống từ chối trạng thái do ứng dụng sở hữu mà chưa được hỗ trợ, gồm cả quy trình đang chạy, trước khi sao lưu hoặc khôi phục. Nội dung sự kiện kiểm toán của ứng dụng được lưu làm bằng chứng.
- Danh mục năng lực và yêu cầu truy cập ghi nhật ký kiểm toán khi rút lại, từ chối hoặc chấp thuận (#49). Thêm bộ lọc quản lý ứng dụng, gán đơn vị, nhóm và cá nhân, và xoay vòng bí mật client OIDC qua OpenBao (#72).
- Thêm siêu dữ liệu đối tượng, liên kết bản ghi, hạn mức tệp theo ứng dụng và tìm kiếm trong phạm vi tenant trên các trường đã khai báo và các tệp sạch (#67). Bổ sung sự kiện kiểm toán ứng dụng, luồng sự kiện trực tiếp và báo cáo truy cập dữ liệu của chủ thể.
- Truy vấn bản ghi qua chỉ mục, xuất ảnh chụp dữ liệu có hỗ trợ nhập NDJSON, lưu trữ bản ghi và chia sẻ theo nhóm ứng dụng (migration 031, 034, 035).
- Xác minh danh tính, quản lý danh bạ và chấp thuận của chủ thể (migration 036–038). Kiểm toán viên có thể xem sơ đồ tin cậy chỉ đọc trên toàn tenant. Người xem có quyền chỉ đọc trên mọi trang Console.
- Liên kết yêu cầu với các mục kiểm toán đã niêm phong (#97) và mở rộng hợp đồng API Foundation và Capability.

### Thay đổi

- Cho phép backend đã đăng ký của ứng dụng được phân vùng giữ phạm vi toàn ứng dụng mà không cần đơn vị. Phạm vi này gồm schema, cấu hình che dữ liệu và các bản ghi, đối tượng có đơn vị NULL. Các dòng thuộc từng đơn vị vẫn được cô lập (migration 079).
- Yêu cầu quản trị viên môi trường production đăng ký TOTP trước khi vào Console. Core giới hạn tốc độ theo từng client và gửi `Retry-After`. Hỗ trợ tải image Core/Console có tag từ GHCR.
- Ghi lại cách nâng cấp ứng dụng từ 0.2.0 lên 0.3.0 và thêm bước tạo dữ liệu mẫu có thể chạy lặp lại để diễn tập chuyển tenant ở chế độ chỉ đọc.
- CI chạy song song các bước kiểm tra tĩnh và ba nhóm kiểm thử tích hợp dưới một bước kiểm tra bắt buộc `verify`. Pull request chỉ sửa tài liệu bỏ qua các nhóm kiểm thử tích hợp.
- Quản trị viên tenant phát hành BPMN nghiệp vụ cho tenant của mình. Core không còn đóng gói hay triển khai quy trình nghiệp vụ theo mặc định (issue #35). Migration 039–041 thêm chính sách quy trình, trạng thái thực thi và khả năng phục hồi khi hủy.
- Tác vụ quy trình gắn với đơn vị và nhóm có thể nhận việc trong danh bạ. Hỗ trợ thời hạn cho lượt thực thi và từng bước, tác vụ song song, lượt nhận việc có thời hạn, hàng đợi gửi thông báo hoàn tất và `output` có cấu trúc với giới hạn.
- Môi trường `demo` và `production` hỗ trợ tạo quyền truy cập có thời hạn cho ban giám khảo và tạo dữ liệu mô phỏng qua API thực (#48). Kiểm tra phụ thuộc của Console chỉ chặn khi cảnh báo áp dụng cho gói phát hành.
- Hợp nhất tài liệu vào các tài liệu hiện hành (#40), mô tả mô hình ba tầng (#61), thêm hướng dẫn chuyển đổi `PUBLIC_URL` (#55) và rà soát cách diễn đạt ở Tầng 1 để không phụ thuộc lĩnh vực (#38).
- Trang đăng nhập Keycloak có nút đổi ngôn ngữ VI/EN chỉ với một lần bấm (#33). Công cụ phát hành bổ sung bước kiểm tra trước cho tenant ở chế độ chỉ đọc, diễn tập cài đặt từ mã nguồn và phương án dự phòng bằng Python 3 (#50).

### Sửa lỗi

- Người dùng của ứng dụng có quyền `audit.read` đối với ứng dụng đó có thể truy vấn, xuất và xác minh sự kiện kiểm toán bằng token người dùng trực tiếp.
- Phiên bản schema mới của bộ sưu tập cũng đưa các bản ghi của đơn vị vào hàng đợi lập lại chỉ mục tìm kiếm. Đơn vị vẫn tìm được các bản ghi này (migration 081).
- Đăng ký lại schema của bộ sưu tập không còn làm mất giá trị trường đã lập chỉ mục của bản ghi thuộc đơn vị khác. Truy vấn `where[...]` vẫn khớp các bản ghi đó (migration 080).
- Người dùng của ứng dụng có thể dùng hộp thư tác vụ quy trình, nhận và trả tác vụ, và hoàn tất lượt thực thi bằng token người dùng trực tiếp.
- API tải lên `/v2/objects` trong phạm vi ứng dụng lại chấp nhận client gửi octet-stream thuần mà không cần `Idempotency-Key`. Nếu có khóa, hệ thống vẫn giữ biên nhận để trả lại khi gửi lại yêu cầu.
- Siết kiểm tra danh tính với các vai trò của sổ theo dõi migration, đường dẫn thành viên ở cấp gốc của tenant, bí mật đồng bộ danh bạ ngẫu nhiên, điều phối danh bạ qua PostgreSQL, liệt kê và đọc lại từ Keycloak, và xử lý chấp thuận của chủ thể đã xác minh (migration 036–038).
- Siêu dữ liệu dùng để hiển thị quy trình được lấy từ BPMN đã triển khai. Nếu không đọc được một định nghĩa, chỉ siêu dữ liệu của định nghĩa đó bị để trống.

## 0.3.0-rc.1

- Chuẩn bị quy trình diễn tập cài đặt từ mã nguồn có thể chạy lặp lại, có xác minh mã kiểm tra và ghi lại thời gian thiết lập.

## 0.2.0 - Console dùng API thực (2026-11-11)

- **Trang đăng nhập Junctura cho ứng dụng (issue #30):** Ứng dụng đăng nhập qua Keycloak hiển thị trang mang nhận diện Junctura thay cho trang mặc định. Trang có biểu trưng Junctura, thẻ đặt giữa nền họa tiết, màu sáng và tối, mặc định tiếng Việt và có lựa chọn tiếng Anh. Giao diện (`infra/keycloak/themes/junctura/login/`) chỉ bổ sung định dạng và thông báo trên mẫu `keycloak.v2` của Keycloak. Stack mới nhận giao diện từ `realm.json`. Với stack đang chạy, áp dụng bằng `npm run login-theme:apply` (xem [docs/OPERATIONS.md](docs/OPERATIONS.md)). Mã Console và biểu mẫu đăng nhập riêng của Console giữ nguyên.

- **Nội dung Console dễ hiểu hơn (issue #29):** Nội dung tiếng Việt và tiếng Anh thay các thuật ngữ không có giải thích ("tenant", "token", "idempotency key", "digest", ...) bằng một bộ thuật ngữ chung, được ghi trong bảng thuật ngữ Console. Các mục dành cho nhà phát triển (tham chiếu API, chi tiết bảo mật) giữ nguyên tên kỹ thuật. Hành vi và khóa i18n giữ nguyên.

- **Mẫu quy trình dùng được cho nhiều lĩnh vực (issue #28):** Thay ba quy trình BPMN mẫu trong `src/modules/workflow/definitions/` bằng "Phê duyệt yêu cầu", "Xác minh hồ sơ" và "Đối soát dữ liệu". Mỗi quy trình có ba bước có tên và được giao cho một đơn vị. `workflow.mjs`, `summary.mjs`, sơ đồ và bản dịch (vi/en) của Console, tài liệu API và các bài kiểm thử dùng khóa quy trình mới (`junctura_phe_duyet_yeu_cau`, `junctura_xac_minh_ho_so`, `junctura_doi_soat_chung_tu`). Cách quy trình vận hành giữ nguyên. Tầng 1 không còn ví dụ riêng cho một lĩnh vực.

- **Tầng 1 ngừng tạo dữ liệu sức khỏe (đã bỏ):** Bỏ `npm run seed:health`, các script hỗ trợ `scripts/lib/seed-health-*`, các bài kiểm thử tương ứng và lệnh `npm run demo:seed` cũ (#48 thay thế). Tầng 1 vẫn dùng chung cho nhiều lĩnh vực. Kịch bản về sức khỏe (ứng dụng, năng lực, quyền đã cấp, bản ghi) được tạo từ kho mã Tầng 2 bằng `npm run demo:setup` trong `junctura-health`. `npm run demo:provision` giữ nguyên và vẫn tạo quản trị viên demo cùng tài khoản chỉ đọc `viewer` (#48 thay thế). Các ghi chú Unreleased trước đây nhắc đến `seed:health` mô tả hành vi đã bị bỏ. Console chưa hiển thị ứng dụng hay năng lực cho đến khi kịch bản Tầng 2 đăng ký chúng.

- **Stack hoạt động lại sau khi máy chủ khởi động lại:** Các dịch vụ Compose chạy liên tục dùng `restart: unless-stopped`. Các tác vụ khởi tạo và migration vẫn chạy một lần. Sau khi máy chủ khởi động lại, OpenBao có thể trở về trạng thái niêm phong. `npm run local:up` chạy lại các tác vụ khởi tạo.
- **Đăng nhập demo công khai chỉ có quyền đọc:** `npm run demo:provision` tạo thêm tài khoản `viewer` (vai trò người đọc, chỉ có `audit.read`) và chỉ công bố tài khoản này trong `/login-hints.json`. Mật khẩu `admin1`–`admin3` được chuyển vào tệp riêng `.junctura/demo-accounts.json` (chế độ `0600`) và được thay ở lần chạy đầu vì mật khẩu cũ từng được công khai. `--public-admins` khôi phục hành vi cũ khi phát triển qua loopback. (#48 thay thế)
- **Thiết lập demo cho cuộc thi:** `npm run demo:provision` tạo lại người dùng Keycloak cục bộ `admin1`–`admin3`, thêm hoặc cập nhật quyền Console của họ, rồi ghi gợi ý đăng nhập trình duyệt vào tệp được Git bỏ qua. `npm run demo:console` dựng lại gói Console. Nginx trong gói phục vụ `/login-hints.json` có thể đọc được mà vẫn giữ nguyên danh sách cho phép của `/api`. Xem hướng dẫn máy chủ demo trong `docs/OPERATIONS.md`.

- **Chỉnh bố cục Console:** Trang Tổ chức dùng cây chiếm toàn bộ chiều rộng và có ghi chú chi tiết cố định. Trang Cài đặt dùng toàn bộ chiều rộng. Mục Tài liệu mở hướng dẫn từ thanh bên. Các bộ sưu tập bản ghi được gắn nhãn là tập dữ liệu.

- **Cấu trúc dữ liệu và trình duyệt thư mục trong Console:** Trang Dữ liệu mở bảng cấu trúc bộ sưu tập chỉ đọc từ `GET /v1/storage/collections`. Bảng hiển thị tên trường, kiểu dữ liệu bằng tiếng Việt, thanh tỷ lệ có dữ liệu, số bản ghi, lần cập nhật gần nhất và ứng dụng sở hữu. API không trả giá trị bản ghi hay dòng mẫu. Kho tệp dùng `GET /v1/storage/files` để duyệt thư mục. Cột trái dùng để chọn ứng dụng. Vùng chính hiển thị từng cấp thư mục cùng đường dẫn điều hướng, tên thư mục và tên tệp đã che đúng như API trả về. Có chế độ bảng và lưới, sắp xếp theo tên, kích thước hoặc ngày. Không có thao tác tải xuống, xem trước, xóa hay tải lên. Trang Tổ chức tách cây, quan hệ và chi tiết thành các vùng riêng để không chồng lấn trên điện thoại, máy tính bảng và màn hình máy tính rộng. Khi phiên hết hạn, trang hiển thị trạng thái riêng và nút thử lại.

- **Chi tiết ứng dụng và xét duyệt chia sẻ theo trạng thái trong Console:** Danh sách Ứng dụng mở trang chi tiết đầy đủ, gồm đơn vị sở hữu, người đăng ký và người duyệt, thời điểm đăng ký và phê duyệt, năng lực cung cấp và sử dụng, quan hệ chia sẻ và tổng dung lượng lưu trữ. Mã định danh kỹ thuật được thu gọn. Ứng dụng đăng ký qua API, không còn đăng ký qua Console. Quản trị viên chỉ có thể phê duyệt hoặc từ chối đăng ký đang chờ, hoặc thu hồi ứng dụng hiện có. Trang Quyền truy cập hiển thị bảng chia sẻ theo trạng thái (đã đề xuất, có hiệu lực, bị từ chối, đã thu hồi, hết hạn) từ `GET /v1/trust/graph` và các sự kiện `audit.read`. Chỉ có thao tác phê duyệt, từ chối và thu hồi. Khi từ chối hoặc thu hồi, phải nhập lý do trước khi gọi API thực của Trust. Các trang chấp thuận và truy cập ngoại lệ chuyển sang chế độ giám sát chỉ đọc, có số liệu tổng hợp và danh sách trạng thái. Mục Bí mật được gỡ khỏi thanh điều hướng cho đến khi có API liệt kê chỉ đọc (`console/REMOVED-UNTIL-API.md`).

- **Lưu lượng theo chức năng và bảng theo dõi quy trình chỉ đọc trong Console:** Trang Lưu lượng hiển thị bảng cố định 60 phút từ `GET /v1/metrics/features?minutes=60`. Mỗi chức năng có một dòng với số yêu cầu, số lỗi, độ trễ trung bình và cao nhất, biểu đồ SVG nhỏ vẽ thủ công theo từng phút và thanh so sánh. Bảng sắp xếp theo số yêu cầu. Bỏ lựa chọn 6 giờ và 24 giờ. Trang Tổng quan vẫn có biểu đồ 60 phút và sáu yêu cầu mới nhất. Trang Quy trình chỉ dùng để theo dõi. `GET /v1/workflows/summary` cung cấp dữ liệu cho thẻ quy trình, bảng liệt kê sản phẩm sở hữu quy trình và ngăn chi tiết các bước. `GET /v1/workflows/executions` cung cấp dữ liệu cho bảng hồ sơ có phân trang. Bảng không hiển thị bước hiện tại, người được giao, nội dung hoặc tiến độ từng hồ sơ. Bỏ các thao tác bắt đầu, hoàn tất, hủy và chạy thử cùng các phương thức client tương ứng. Ghi chú giải thích quản trị viên chỉ theo dõi, còn ứng dụng của từng đơn vị xử lý hồ sơ của đơn vị đó.

- **API duyệt tệp và đọc cấu trúc bộ sưu tập:** `GET /v1/storage/files` trả về một cấp trong cây tệp riêng của ứng dụng, gồm số lượng theo thư mục, tên tệp đã che một phần, kích thước, trạng thái quét và mốc thời gian. `GET /v1/storage/collections` suy ra tên trường, kiểu JSON và tỷ lệ có dữ liệu từ tối đa 200 bản ghi mới nhất của mỗi bộ sưu tập. Cả hai API yêu cầu `audit.read`. Migration mới 026 thêm vai trò riêng `junctura_storage_collections_api` và `core.storage_collections(jsonb)`. Hai API không trả về giá trị bản ghi, khóa đối tượng, đường dẫn nội bộ của trình quản lý tệp hay nội dung tệp. `npm run seed:health` cũng tạo các thư mục tài liệu tiếng Việt có kết quả nhất quán qua các lần chạy (`ho-so/chuyen-tuyen/2026/...`, `ho-so/don-thuoc/...`, `giay-to/ket-qua-xet-nghiem/...`) theo luồng lưu đối tượng có quét thực tế.

- **Lưu lượng theo chức năng và tổng quan quy trình:** `GET /v1/metrics/features` nhóm bộ đếm yêu cầu trong bộ nhớ theo chức năng của sản phẩm. `GET /v1/workflows/summary` trả về bảng theo dõi quy trình nghiệp vụ chỉ đọc, gồm sản phẩm sở hữu, các bước và số lượt đang chạy, đã hoàn tất hoặc đã hủy. Cả hai API yêu cầu `audit.read`, không thể bắt đầu, phê duyệt hay dừng tác vụ và không để lộ dữ liệu của chủ thể.
- **Tổng quan dữ liệu, tệp và quy trình trong Console:** Trang Dữ liệu đọc `GET /v1/storage/summary` và hiển thị số bộ sưu tập, tổng số bản ghi và thời điểm cập nhật theo ứng dụng. Trang không để lộ nội dung bản ghi hay biểu mẫu ghi dữ liệu. Trang Kho tệp mới hiển thị tổng số tệp, dung lượng lưu trữ và số tệp cách ly theo ứng dụng, không hiển thị tên hay nội dung tệp. Mở trang từ thẻ chức năng Tệp và các nút liên kết trên thẻ thay vì từ thanh bên. Trang Quy trình liệt kê mọi hồ sơ của tenant từ `GET /v1/workflows/executions`, với bộ lọc Đang chờ / Đã duyệt / Bị từ chối, tên quy trình dễ hiểu bằng tiếng Việt, bước hiện tại, đơn vị phụ trách và thanh tiến độ ngang cho hồ sơ đang chạy. Số hồ sơ đang chạy trên trang tổng quan liên kết đến bộ lọc Đang chờ.

- **API tổng quan lưu trữ:** `GET /v1/storage/summary` trả về số bản ghi theo bộ sưu tập và ứng dụng, cùng tổng số tệp, số byte, số tệp cách ly và thời điểm cập nhật gần nhất. API yêu cầu `audit.read` và dùng vai trò riêng `junctura_storage_api` do migration 025 thêm. API không trả về nội dung bản ghi, khóa đối tượng, tên hay nội dung tệp. Số bản ghi lấy từ các bảng dữ liệu có cấu trúc thực tế. Siêu dữ liệu tệp được tổng hợp từ trình quản lý tệp đối tượng.

- **API lịch sử quy trình:** `GET /v1/workflows/executions` liệt kê mọi lượt thực thi quy trình của tenant bên gọi, mới nhất trước, với `limit` (1–100) và `status=running|completed|cancelled`. Mỗi dòng chứa định nghĩa thực tế, trạng thái, các mốc thời gian và tiêu đề nghiệp vụ có thể hiển thị an toàn. Với lượt đang chạy, dòng còn có bước hiện tại và các nhóm có thể nhận việc. Kết quả không có tên hay mã định danh chủ thể hoặc biến quy trình. API yêu cầu `audit.read` thông qua vai trò riêng `junctura_workflow_audit_api`.

- **Định nghĩa quy trình nghiệp vụ:** Trình khởi tạo quy trình cục bộ triển khai ba quy trình tiếng Việt giả lập "Chuyển yêu cầu", "Xác minh bản ghi" và "Xác minh chi phí", với các bước có tên và đơn vị được giao. `npm run seed:health` làm mới các định nghĩa này, tạo các lượt thực thi ở trạng thái chờ và đã hoàn tất, rồi phân bổ bản ghi và tệp cho các ứng dụng trong kịch bản. Bước kiểm tra ClamAV gửi chuỗi thử EICAR vô hại. Tệp tải lên bị từ chối và không được công bố.

- **Danh bạ chỉ hiển thị quan hệ đang hoạt động:** Migration 024 thay `core.directory_organizations(jsonb)` để `GET /v1/directory/organizations` chỉ liệt kê quan hệ tin cậy khi quyền được cấp ở trạng thái `active` và chưa hết hạn. Đề xuất đang chờ, quyền đã thu hồi và quyền hết hạn không còn xuất hiện dưới dạng quyền đã cấp trong cây tổ chức. Migration 022/023 giữ nguyên. Migration 024 giữ vai trò riêng, quyền sở hữu, ACL và giới hạn số dòng.

- **Danh bạ dễ đọc hơn trong Console:** Trang Tổ chức hiển thị thẻ nền tảng Junctura phía trên lưới thẻ đơn vị tự điều chỉnh theo màn hình. Các thẻ nối với nhau bằng đường SVG vuông góc. Trang không cuộn ngang và nhãn mũi tên không đè lên nút. Thẻ đơn vị hiển thị số năng lực cung cấp, số năng lực sử dụng và số quan hệ. Danh sách riêng “Quan hệ giữa các đơn vị” hiển thị từng quan hệ tin cậy theo dạng bên cung cấp → bên sử dụng · năng lực. Khi chọn đơn vị, sơ đồ chỉ làm nổi bật các quan hệ của đơn vị đó và mở thẻ chi tiết về các quan hệ đến và đi. Khi chọn thẻ nền tảng, sơ đồ hiển thị tổng số đơn vị, quan hệ và năng lực. Bảng Người dùng hiển thị tên kèm chức danh, tổ chức, loại (quản trị viên/ứng dụng) và trạng thái. Ngăn “Xem quyền” liệt kê quyền bằng tiếng Việt. Bảng có bộ lọc theo tổ chức hoặc loại, tìm kiếm theo tên hoặc tổ chức và nhãn “Bạn” cho người vận hành đang đăng nhập. Trên các trang danh sách, thông báo khi danh sách trống giải thích mục đích của danh sách, lý do chưa có dữ liệu và điều kiện để dữ liệu xuất hiện.

- **Giao diện Console cho người vận hành:** Thanh bên dùng menu phẳng với bảy mục (Tổng quan, Việc cần duyệt, Ứng dụng, Năng lực, Người dùng, Tổ chức, Nhật ký kiểm toán), cùng Tài liệu API và Cài đặt. Bảng Chức năng bỏ thẻ danh tính và cổng, giữ sáu thẻ chức năng chung và các nút liên kết đến trang tương ứng. Số ở tiêu đề khớp với sáu thẻ. Trang tổng quan có ba tab Tổng quan, Lưu lượng và Nhật ký request, với biểu đồ lưu lượng SVG vẽ thủ công, tổng hợp theo khoảng 1h/6h/24h và bộ lọc theo trạng thái hoặc phương thức. Toàn bộ dữ liệu lấy từ API số liệu thực tế. Người dùng và Tổ chức hiển thị các chủ thể danh bạ thực tế và cây quan hệ tenant/ứng dụng. Cây có nhãn quan hệ tin cậy, hỗ trợ thu gọn và kéo để di chuyển. Nút gốc Junctura được cuộn vào giữa khi mở. Hai trang không dùng dữ liệu mẫu hay liên kết tổ chức giả lập.

- **API danh bạ tenant:** `GET /v1/directory/principals` liệt kê các chủ thể quản trị đã đăng ký của tenant bên gọi (chủ thể, bên phát hành, client quản trị, quyền, trạng thái bật). `GET /v1/directory/organizations` trả về cây tenant/ứng dụng thực tế với các quan hệ tin cậy hiện tại, gắn nhãn theo tiêu đề năng lực đã công bố. Cả hai API yêu cầu `audit.read`, chỉ đọc, dùng `no-store` và vai trò cơ sở dữ liệu riêng `junctura_directory_api` do migration 022 thêm. Hai API không gọi API quản trị Keycloak và không trả về bí mật. `GET /v1/identity` cũng trả về `preferred_username` có thể hiển thị an toàn của chính bên gọi dưới tên `preferredUsername`.

- **Hồ sơ chủ thể:** Migration 023 thêm các cột có thể nhận giá trị null gồm `display_name`, `organization`, `job_title` và `kind` (`admin` hoặc `application`) vào `app_private.principals`. Migration này thay `core.directory_principals(jsonb)` để `GET /v1/directory/principals` trả về `displayName`, `organization`, `jobTitle` và `kind` (mỗi trường có giá trị `null` nếu chưa đặt). Lệnh cục bộ `npm run seed:health` điền ba hồ sơ quản trị viên và hai hồ sơ ứng dụng, có thể chạy lại mà không tạo bản trùng. Lệnh cũng tạo yêu cầu quy trình thực, một hàng chờ duyệt nhỏ và các chấp thuận của chủ thể qua API HTTP. Việc thực thi năng lực vẫn cần chủ động bật.

- **Số liệu lưu lượng cho trang tổng quan của người vận hành:** `GET /v1/metrics/traffic` trả về các nhóm số liệu từng phút theo thứ tự thời gian trong `minutes` phút gần nhất (mặc định 60, tối đa 1440), gồm số yêu cầu, số lỗi 4xx/5xx, độ trễ trung bình và cao nhất, cùng số liệu tổng hợp. `GET
  /v1/metrics/requests` trả về các yêu cầu được ghi nhận gần nhất (mặc định 20, tối đa 100). Mỗi tiến trình Core ghi số liệu thực tế vào bộ nhớ khi gửi xong phản hồi. Không cần cơ sở dữ liệu hay migration. Bộ đếm được đặt lại khi khởi động lại. Bộ đệm vòng chỉ giữ phương thức, đường dẫn đã chuẩn hóa (không có truy vấn, fragment, token hay mã định danh), trạng thái và thời lượng yêu cầu. Cả hai API yêu cầu `audit.read`, dùng `no-store`, trả `405` nếu phương thức khác GET và `400` nếu tham số sai định dạng.

- **Đăng nhập Console bằng mật khẩu:** Trang đăng nhập dùng một biểu mẫu với tên người dùng và mật khẩu. Nếu có tệp `/login-hints.json` được Git bỏ qua, biểu mẫu điền sẵn các trường từ tệp này. Có bộ chọn tài khoản gọn khi tệp liệt kê nhiều tài khoản. SSO vẫn là lựa chọn phụ. Client Keycloak `junctura-console` chỉ bật cơ chế cấp quyền bằng mật khẩu cho môi trường nội bộ. Các realm production nên tắt `directAccessGrantsEnabled`.

- **Dữ liệu mẫu theo kịch bản:** Trình tạo dữ liệu mẫu đăng ký ứng dụng, công bố năng lực mẫu và tạo năm quan hệ tin cậy từ bên cung cấp đến bên sử dụng. Trình dùng các thao tác đề xuất, phê duyệt và kích hoạt của API Trust thực, với danh tính chủ sở hữu và người duyệt riêng. Sau đó, trình ghi các bản ghi `benh-nhan`, `chuyen-tuyen`, `don-thuoc` và các đối tượng chuyển tuyến qua API v2 thực. Toàn bộ dữ liệu là giả lập và nhất quán giữa các lần chạy. Có thể chạy lại mà không tạo bản trùng. Không ghi trực tiếp vào cơ sở dữ liệu và không xuất bí mật.

- **Liệt kê sự kiện kiểm toán:** `GET /v1/audit-events` trả về các sự kiện kiểm toán được bảo vệ của tenant bên gọi, mới nhất trước. Hỗ trợ lọc theo `since`/`until`, giới hạn `limit` (tối đa 100) và con trỏ `cursor` không cần bên gọi diễn giải. Chỉ chủ thể quản trị có `audit.read` mới dùng được. API chỉ đọc, dùng `no-store` và gọi `core.audit_query` hiện có, không cần migration. Tài liệu ghi API này dưới tên `listAuditEvents`.

- **SDK trên npm:** Quy trình `Publish SDK` phát hành `sdk/node` dưới tên `@junctura/server-client` (Apache-2.0, kèm thông tin xác minh nguồn gốc trên npm) khi có tag `sdk-vX.Y.Z`. Ứng dụng Tầng 2 có thể cài gói thay vì sao chép mã. Thêm `redeemTicket()` và `inputDigest()` cho bên cung cấp năng lực. Kiểu `ExecutionContext` có thêm `emergency` và `justification`.
- **Bên cung cấp năng lực nội bộ:** C4A/C4B có thể gọi các dịch vụ Tầng 2 chạy cùng nền tảng. Chỉ chấp nhận origin khớp chính xác dạng `https://*.internal` và địa chỉ riêng (RFC 1918 / ULA). Chỉ dùng CA dành cho bên cung cấp của người vận hành để xác minh TLS. Các biện pháp kiểm soát lời gọi khác giữ nguyên. Cấu hình qua `C4A_INTERNAL_PROVIDER_ORIGINS`, `C4B_INTERNAL_PROVIDER_ORIGINS`, `PROVIDER_CA_FILE` và `compose.providers.yaml`.
- `npm run provider:pki -- <name>...` tạo CA cục bộ cho bên cung cấp và chứng chỉ máy chủ (ECDSA P-256) trong `.junctura/pki`, thư mục được Git bỏ qua. Lệnh không cần gói phụ thuộc.
- Lỗi xác minh TLS, chẳng hạn không nhận ra bên phát hành, được báo bằng `tls_error`.
- **Lời gọi gắn với mục đích và mục "ai đã truy cập dữ liệu của tôi"** (migration 020) cho phép yêu cầu C4A mang `context: { purpose, dataSubject }`. Hệ thống gắn ngữ cảnh vào yêu cầu có thể gửi lại mà không lặp tác động, niêm phong ngữ cảnh trong chuỗi kiểm toán (`execution.subject_accessed`, chỉ ghi chủ thể dưới dạng SHA-256) và chuyển ngữ cảnh cho bên cung cấp khi sử dụng vé. `GET /v1/me/data-access` chỉ cho người đang đăng nhập xem các lời gọi có nêu họ. Hàm `execute()` của SDK nhận ngữ cảnh này.
- **Chấp thuận của chủ thể dữ liệu và truy cập ngoại lệ** (migration 021) yêu cầu lời gọi nêu tên một người phải có chấp thuận còn hiệu lực của người đó cho bên sử dụng, năng lực và mục đích. Hệ thống kiểm tra lại chấp thuận khi sử dụng vé. Người dùng cấp, liệt kê và thu hồi chấp thuận tại `/v1/me/consents`. Lời gọi khẩn cấp theo cơ chế truy cập ngoại lệ (break-glass) có lý do được miễn yêu cầu chấp thuận. Các lượt này được niêm phong (`execution.emergency_access`), hiển thị cho người liên quan và được quản trị viên có quyền `trust.approve` xét duyệt tại `/v1/emergency-accesses` (tối đa năm lượt đang chờ cho mỗi bên sử dụng).

## 0.1.0 - Phát hành Tầng 1 (2026-11-04)

Bản phát hành công khai đầu tiên của nền tảng Junctura DX-OS Tầng 1.
Lõi không có giao diện riêng, cho phép các ứng dụng độc lập chia sẻ dữ liệu và
năng lực bằng quyền cấp rõ ràng, có thời hạn, có thể thu hồi và được kiểm toán.

### Nền tảng

- Năm dịch vụ Foundation không có giao diện riêng, nằm sau một cổng Nginx: Keycloak SSO, PostgreSQL/PostgREST với bảo mật cấp dòng, SeaweedFS với ClamAV quét dữ liệu đầu vào, quy trình Flowable và bí mật OpenBao.
- Dịch vụ Capability hỗ trợ đăng ký ứng dụng với phê duyệt độc lập và chia sẻ tài nguyên có thời hạn. Các mô-đun gồm sổ đăng ký C1, quan hệ tin cậy giữa ứng dụng C2, xác định khả năng tương thích C3, gọi năng lực C4A và kết hợp năng lực C4B (cả hai cần chủ động bật), cùng chức năng kiểm toán được bảo vệ.
- **Phát hiện chỉnh sửa nhật ký kiểm toán** (migration 018) dùng chuỗi băm SHA-256 theo tenant trên nhật ký kiểm toán được bảo vệ và `POST /v1/audit-events/verify` (yêu cầu `audit.read`). Hệ thống phát hiện sự kiện đã niêm phong bị sửa, xóa, đổi thứ tự hoặc cắt bớt. Không niêm phong thêm khi chuỗi đã đứt.
- **Sơ đồ tin cậy** (migration 019) cung cấp API chỉ đọc `GET /v1/trust/graph`, trả về ứng dụng của tenant và quyền cấp trực tiếp, kèm trạng thái hiệu lực và thời điểm hết hạn. Quản trị viên xem được toàn tenant. Người có quyền ghi chỉ xem được các bên cung cấp do mình sở hữu.
- Nhật ký truy cập Gateway ở dạng JSON, có ID yêu cầu. Chỉ ghi đường dẫn, không ghi chuỗi truy vấn hay header.

### Console

- Màn hình **Chia sẻ năng lực** có sơ đồ tin cậy tương tác, bộ lọc trạng thái, thông báo sắp hết hạn và thao tác thu hồi bằng một lần bấm với lý do bắt buộc.
- Thẻ **Xác minh tính toàn vẹn** trên màn hình Bảo mật dùng để kiểm tra chuỗi băm kiểm toán.
- Các màn hình năng lực hiển thị các mô-đun C1–C4B đã triển khai thay cho lộ trình "dự kiến" cũ. Console, SDK và nền tảng dùng chung phiên bản 0.1.0.

### Vận hành và trải nghiệm nhà phát triển

- `npm run app:enroll -- <name>` đăng ký ứng dụng backend Tầng 2 cục bộ bằng một lệnh. Vai trò chủ sở hữu và người duyệt demo được tách riêng. Tệp biến môi trường theo ứng dụng nằm trong danh sách bỏ qua.
- `npm run backup` / `npm run restore` sao lưu các cơ sở dữ liệu danh tính, dữ liệu và quy trình, cùng volume lưu đối tượng, kèm mã kiểm tra. Khi khôi phục, lệnh xác minh bản sao, tạo bản sao dự phòng, tạo lại cơ sở dữ liệu với ACLs/RLS ban đầu và khởi động lại stack.
- Chạy demo cục bộ qua Gateway thực. `npm run trust:demo` tạo bốn ứng dụng mẫu, ba năng lực đã công bố và quyền đang hoạt động, sắp hết hạn, đang chờ hoặc đã thu hồi. `-- token` in token của người duyệt để dùng trong Console. `npm run audit:demo` xác minh, chỉnh sửa thử và khôi phục. Các hàm dùng chung cho danh tính demo nằm trong `scripts/lib/demo-stack.mjs`.
- Công cụ đóng gói chấp nhận phiên bản chính thức theo quy tắc đánh phiên bản ngữ nghĩa và tạo tệp `.tar.gz` có thể tái lập, kèm tệp mã SHA-256 riêng. `release:verify` kiểm tra cả hai tệp. Tài liệu ghi các bước tạo bản phát hành trên GitHub.
- Thêm mẫu issue cho lỗi và công việc.
- Mọi tệp được theo dõi có hỗ trợ chú thích đều có dòng SPDX trong tệp (Markdown, HTML, SVG, cấu hình TypeScript, tệp khai báo bỏ qua). `npm run check` kiểm tra yêu cầu này. REUSE.toml chỉ áp dụng cho tệp không hỗ trợ chú thích. README giải thích giấy phép và các điều khoản.

### Dự án

- **Đổi tên từ Rosetta thành Junctura DX-OS** (tên Junctura trong tiếng Latinh nghĩa là "mối nối") trước bản phát hành đầu tiên. Tên mới áp dụng cho mã, SDK (`createJuncturaClient`), cấu hình (`JUNCTURA_*`), tên và vai trò cơ sở dữ liệu (`junctura_*`), realm Keycloak `junctura`, URN năng lực (`urn:junctura:`), dự án Compose `junctura`, nhận diện Console và logo chữ J. Bản cài đặt cục bộ trước phát hành được tạo lại khi chạy `npm run local:up` lần tới, với dự án Compose và volume mới. Các volume `rosetta` cũ giữ nguyên. Mã kiểm tra migration, digest hợp đồng và dữ liệu kiểm thử được tạo lại theo tên mới.
- README sản phẩm bằng tiếng Việt gồm kiến trúc, mô hình bảo mật, hướng dẫn bắt đầu nhanh và tổng quan API.
- Đổi tên ghi chú kỹ thuật nội bộ thành `ENGINEERING_HISTORY.md` và `IMPLEMENTATION_BACKLOG.md`.

### Vấn đề đã biết

- Các image container từ nguồn phát hành còn cảnh báo chưa xử lý, được ghi trong `docs/SECURITY.md`.
- Chỉ cài đặt cục bộ qua loopback. Triển khai production, kết thúc TLS và HA nằm ngoài phạm vi bản phát hành này. Chưa triển khai ủy quyền cho người dùng.

## 0.1.0-rc.1 - Chuẩn bị bản phát hành thử nghiệm cục bộ (2026-11-02)

- Giữ năm dịch vụ Foundation đã triển khai và các mô-đun C1–C4B có giới hạn, cần chủ động bật.
- Từ chối khi thiếu tệp migration cũ hoặc trùng phiên bản trước khi áp dụng SQL. Giữ nguyên nội dung từng byte của migration 001–017 và các cơ chế xác minh mã kiểm tra, khóa và phát hiện sai lệch hiện có.
- Kiểm tra các lệnh import mô-đun có tác dụng phụ và đóng worker khi bộ lắng nghe gặp lỗi khởi động.
- Nâng Vitest chỉ dùng trong phát triển lên 4.1.12 sau khi đánh giá khả năng tương thích với Node/Vite.
- Tạo cấu hình cục bộ theo nhóm, cung cấp các lệnh doctor và start/stop/status, đồng thời yêu cầu các dịch vụ Foundation đã cấu hình ở trạng thái sẵn sàng khi kiểm tra trên máy chủ.
- Thêm client Node ESM phía máy chủ không cần gói phụ thuộc và ví dụ giả lập có thể chạy.
- Cải thiện hướng dẫn bắt đầu cho người vận hành và nhà phát triển, cùng các liên kết trong Console. Giữ thông báo giao diện từ nguồn gốc.
- Chuẩn bị gói mã nguồn theo danh sách cho phép, danh mục tệp nguồn chính xác, mã kiểm tra và hướng dẫn phát hành.
- Ghi đúng các phát hiện khi quét gói phụ thuộc và container. Việc triển khai production và công bố bản chính thức vẫn hoãn. Xem docs/SECURITY_REVIEW.md và trạng thái triển khai để biết các điều kiện còn chờ đáp ứng.

Lịch sử triển khai trước đó và các mốc xác minh chính xác vẫn được lưu trong
lịch sử Git.

### Sửa lỗi

- `npm run directory:provision` cho phép origin `PUBLIC_URL` trên client `junctura-console`, giúp Console đăng nhập qua tên miền thực mà không gặp lỗi `invalid_origin`.
