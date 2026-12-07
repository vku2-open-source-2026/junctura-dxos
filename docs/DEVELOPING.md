<!--
SPDX-FileCopyrightText: 2026 Junctura Contributors
SPDX-License-Identifier: Apache-2.0
-->
# Hướng dẫn đóng góp

Dùng hướng dẫn này khi sửa Core, Console hoặc SDK. Xem [Bắt đầu](GETTING_STARTED.md) để cài đặt và tích hợp.

## Quy tắc

1. **Phạm vi:** Giữ Tầng 1 độc lập với giao diện để có thể tái sử dụng. Tầng này gồm Identity/SSO, API Gateway, dữ liệu có cấu trúc, đối tượng và quy trình. Đề thi còn yêu cầu một ứng dụng GUI ở Tầng 2. Nếu quy ước nội bộ khác với yêu cầu chính thức của đề thi, làm theo đề thi. Không tự đặt thêm yêu cầu.
2. **Giấy phép:** Giữ giấy phép đã được duyệt, phần đầu SPDX và thông báo của dự án nguồn. Ghi lại các phần phụ thuộc và xác minh quyền sử dụng nếu còn vướng mắc trước khi tích hợp. Xem [Giấy phép và chính sách bên thứ ba](#giấy-phép-và-chính-sách-bên-thứ-ba).
3. **Kiến trúc:** Đặt logic nghiệp vụ trong các ứng dụng dùng hợp đồng công khai. Nếu thêm dịch vụ, thêm framework hoặc thay đổi API theo cách làm mất tương thích, hãy nêu lý do và xin phê duyệt. Làm theo [Kiến trúc](ARCHITECTURE.md).
4. **Bảo mật:** Không commit thông tin xác thực hay dữ liệu riêng tư. Kiểm tra đầu vào và quyền ở phía máy chủ. Cách ly các tenant và giữ các biện pháp kiểm soát khi chạy demo.
5. **Mã nguồn:** Đọc mã hiện có và làm theo các mẫu trong dự án. Tránh tái cấu trúc ngoài phạm vi và dùng lại các tiện ích đã có. Chỉ thêm tính năng, tệp sinh tự động hoặc phần phụ thuộc khi cần dùng. Giữ ghi chú riêng và tệp công cụ cá nhân trên máy.
6. **Chất lượng:** Cập nhật bài kiểm thử và tài liệu liên quan. Chạy các bước kiểm tra có sẵn. Chỉ báo kiểm thử, build, kiểm toán hoặc triển khai thành công khi đã xác minh kết quả.
7. **Vận hành:** Xin phê duyệt rõ ràng trước khi force push, viết lại lịch sử, xóa dữ liệu, chạy migration có tính phá hủy hoặc triển khai lên production.
8. **Bàn giao:** Nêu các tệp đã sửa, bước kiểm tra đã chạy và bước đã bỏ qua. Ghi rõ rủi ro, phần phụ thuộc, ảnh hưởng đến giấy phép và các quyết định cần phê duyệt.

## Quy trình thực hiện thay đổi

**Trước khi sửa:** Đọc hướng dẫn này, tài liệu liên quan và mã hiện có. Xác định thay đổi nhỏ nhất cần làm và xem thay đổi đó ảnh hưởng đến API và lược đồ nào. Xác định rủi ro và các bài kiểm thử cần dùng. Xác nhận phần phụ thuộc và giấy phép trước khi cài đặt.

**Trong khi sửa:** Tách Core khỏi các ứng dụng. Kiểm tra đầu vào và dùng SQL an toàn. Đặt giới hạn tải lên và thời gian chờ. Kiểm tra quyền ở phía máy chủ. Nếu chưa xác định được quyền, từ chối thao tác. Giữ tính lũy đẳng khi thử lại thao tác có tác động phụ. Để bí mật, bộ nhớ đệm, tệp kết xuất, tệp nháp và tệp nhị phân không cần thiết ngoài Git. Cập nhật hợp đồng và bài kiểm thử. Không tắt xác thực dữ liệu, kiểm thử hay quét chỉ để các bước kiểm tra báo đạt.

**Báo cáo hoàn tất:** Liệt kê các tệp đã sửa và lý do sửa. Ghi các lệnh kiểm thử, build và lint đã chạy kèm kết quả, cùng các bước kiểm tra đã bỏ qua. Nêu phần phụ thuộc, ảnh hưởng đến giấy phép, rủi ro và các phê duyệt. Ghi lại các bước migration hoặc quay lui.

## Cấu trúc khi chạy và các mô-đun backend

Core chạy trong một tiến trình Node.js. Mã nguồn khai báo rõ các lệnh import, tuyến API và hợp đồng. Core kết nối các thành phần khi khởi động.
Nginx nhận lưu lượng API. Console là thành phần tùy chọn, có proxy Nginx riêng. Keycloak, PostgreSQL/PostgREST, SeaweedFS, Flowable, ClamAV và OpenBao chỉ phục vụ truy cập nội bộ.

| Mô-đun | Trách nhiệm và phạm vi |
| --- | --- |
| `src/server.mjs` | Đọc cấu hình, khởi động và dừng tiến trình. |
| `src/bootstrap/config.mjs`, `src/bootstrap/container.mjs` | Kiểm tra môi trường, tạo các adapter và worker tùy chọn với một hook đóng chung. |
| `src/bootstrap/readiness.mjs` | Kiểm tra các dịch vụ phụ thuộc cho `GET /ready`. |
| `src/api.mjs` | Điều phối các tuyến công khai, xử lý ID yêu cầu và ánh xạ lỗi. |
| `src/platform/health/health.mjs` | Máy chủ HTTP, `GET/HEAD /health` và xử lý lỗi mặc định. |
| `src/platform/auth/auth.mjs` | Kiểm tra token Bearer qua introspection, kiểm tra tenant và vai trò. |
| `src/platform/http/http.mjs` | Tiện ích xử lý thân yêu cầu và JSON, `HttpError`, kiểm tra quyền ghi và UUID. |
| `src/platform/security/internal-token.mjs` | Xác nhận nội bộ có thời hạn ngắn cho các adapter. |
| `src/modules/applications/applications.mjs` | Mô hình đăng ký và phê duyệt ứng dụng, cùng các lệnh nội bộ. |
| `src/modules/audit/audit.mjs` | Truy vấn kiểm toán, xác minh chuỗi và lịch sử truy cập dữ liệu chủ thể. |
| `src/modules/capability/registry/capabilities.mjs`, `src/modules/capability/registry/manifest.mjs`, `src/modules/capability/registry/payload.mjs` | Lệnh quản lý sổ đăng ký và công bố, kiểm tra manifest, giá trị băm theo dạng chuẩn và kiểm tra payload. |
| `src/modules/capability/compatibility/compatibility.mjs` | Kiểm chứng khả năng tương thích lược đồ ngoại tuyến và phân tích cú pháp JSON nghiêm ngặt. |
| `src/modules/capability/trust/trust.mjs` | Quyền cấp trực tiếp theo phạm vi chính xác, lệnh quản lý vòng đời và đồ thị tin cậy. |
| `src/modules/capability/execution/execution.mjs` | Bản ghi đặt chỗ trong SQL, quyền xác thực có thời hạn trong bộ nhớ và vé thực thi. |
| `src/modules/capability/execution/provider-network.mjs` | Kết nối TLS tới origin đã được phê duyệt, ghim DNS và kiểm soát việc gửi yêu cầu. |
| `src/modules/capability/execution/runtime.mjs` | Gọi có kiểm soát khi được bật và đối chiếu yêu cầu với worker Flowable. |
| `src/modules/capability/composition/plan.mjs`, `src/modules/capability/composition/bpmn.mjs` | Kiểm tra kế hoạch tuyến tính và tạo BPMN có giới hạn, cho kết quả nhất quán với cùng đầu vào. |
| `src/modules/capability/composition/registry.mjs` | Vòng đời và thẩm quyền công bố tổ hợp. |
| `src/modules/capability/composition/execution.mjs`, `src/modules/capability/composition/runtime.mjs` | Các bước nội bộ trong SQL, quyền xử lý có thời hạn và cơ chế điều phối, theo dõi theo thứ tự khi được bật. |
| `src/modules/consent/consent.mjs` | Sự đồng ý của chủ thể và việc xét duyệt truy cập khẩn cấp. |
| `src/modules/data/data.mjs` | Bản ghi có cấu trúc qua `/v1/data/*` và `/v2/data/*`. |
| `src/modules/directory/directory.mjs` | Các định danh bảo mật và cây tổ chức của tenant, cùng trạng thái thư mục mong muốn do người vận hành quản lý. |
| `src/modules/workflow/workflow.mjs` | API quy trình theo tenant và điểm khởi động bộ đối soát hoàn tất. |
| `src/modules/metrics/metrics.mjs` | Bộ đếm yêu cầu theo tiến trình và dữ liệu lưu lượng gần đây có giới hạn. |
| `src/modules/objects/objects.mjs`, `src/modules/objects/malware-scan.mjs` | Các tuyến đối tượng, adapter lưu trữ và cơ chế quét ClamAV từ chối khi không xác minh được. |
| `src/modules/resources/resources.mjs` | Ngữ cảnh ứng dụng đã xác minh, thẩm quyền với tài nguyên và quyền đọc được chia sẻ. |
| `src/modules/secrets/secrets.mjs` | Siêu dữ liệu bí mật của ứng dụng dùng OpenBao. GET không trả về giá trị dạng rõ. |
| `src/modules/storage/storage.mjs`, `src/modules/storage/files.mjs` | Tổng quan lưu trữ chỉ đọc, siêu dữ liệu tệp và cấu trúc tập hợp. |
| `src/modules/storage/filer.mjs`, `src/modules/storage/rpc.mjs`, `src/modules/storage/file-names.mjs` | Truy vấn lưu trữ nội bộ, kết nối RPC có kiểm tra quyền và nhãn tệp an toàn. |
| `src/modules/workflow/workflow.mjs`, `src/modules/workflow/client.mjs` | Các tuyến quy trình theo tenant, sổ theo dõi tính lũy đẳng và client Flowable nội bộ. |
| `src/modules/workflow/definition-policy.mjs`, `src/modules/workflow/summary.mjs` | Chính sách an toàn cho định nghĩa quy trình và bản tóm tắt từ siêu dữ liệu của quy trình đã triển khai. |

Máy chủ dùng các RPC có phạm vi quyền hạn hẹp để xác định thẩm quyền của tenant và ứng dụng. Không dựa vào header khai báo quyền sở hữu hay vai trò.
Dùng lại tiện ích truyền tải và `HttpError`. Tách phần điều phối khỏi phần gọi nhà cung cấp.
Giữ thông tin xác thực của nhà cung cấp ngoài trình duyệt. Không ghi token, bí mật hay thân yêu cầu vào log.
Các bước kiểm tra ranh giới bảo đảm mọi truy cập đi qua điểm vào công khai. Chúng cũng bảo đảm mã chỉ phụ thuộc vào tầng dưới và các phần phụ thuộc không tạo vòng lặp.
Mã khởi động kết nối các worker. Flowable quản lý tác vụ và bộ hẹn giờ được lưu bền vững. Hệ thống không có bộ nạp plugin động.

## Thêm tuyến API công khai

Gateway quyết định quyền truy cập. Khi thêm tuyến, phạm vi cần bảo vệ cũng thay đổi.

1. Đọc yêu cầu, quyết định kiến trúc và hợp đồng hiện có. Làm rõ quy tắc phân quyền trước khi triển khai.
2. Chọn mô-đun và đường dẫn có phiên bản. Danh sách cho phép vẫn giữ hai tuyến đã lỗi thời `/v1/data` và `/v1/objects`. Không thêm hành vi mới vào hai tuyến này.
3. Khai báo điều phối theo phương thức và đường dẫn trong `src/api.mjs`. Tuyến không xác định vẫn phải trả về `404`.
4. Dùng bộ kiểm tra quyền hiện có và `resourceIdentity` cho tài nguyên v2 thuộc sở hữu của ứng dụng. Không suy ra quyền sở hữu từ header.
5. Dùng `requireWriter` khi thao tác thay đổi dữ liệu yêu cầu quyền ghi. Kiểm tra cả quyền riêng của thao tác đó.
6. Cập nhật thao tác và lược đồ trong `docs/contracts/foundation-api.openapi.json`. Khai báo đầy đủ các thao tác công khai đã triển khai.
7. Nếu Console gọi tuyến này, thêm đúng cặp phương thức và đường dẫn vào danh sách cho phép trong `console/nginx/default.conf`. Không có cơ chế chuyển tiếp chung cho `/api/`.
8. Chạy `npm --prefix console run generate:endpoints` và `npm --prefix console run generate:api-reference`. Đưa các bản cập nhật của `console/src/constants/foundationEndpoints.json` và `console/src/constants/apiReference.json` vào thay đổi.
9. Kiểm thử cả trường hợp thành công và bị từ chối. Thử yêu cầu chưa xác thực, sai tenant hoặc ứng dụng và yêu cầu từ bên gọi chỉ có quyền đọc. Thử cả đầu vào sai định dạng hoặc quá lớn và yêu cầu đến tuyến không xác định.
10. Chạy các bước kiểm tra liên quan, gồm `npm run console:check:endpoints` và `npm --prefix console run check:api-reference`. Cập nhật tài liệu chính thức.
11. Gửi riêng các thay đổi về hành vi bảo mật của Gateway để được phê duyệt rõ ràng.

Gateway chuyển yêu cầu khớp với `/v[12]/` sang Core để kiểm tra quyền. Không mở rộng mẫu này cho đường dẫn của nhà cung cấp hay cơ chế thực thi plugin chung.
Xem định nghĩa quy trình trong [API Core](CORE_API.md).

## Thêm hoặc sửa mô-đun

- Mỗi mô-đun đảm nhiệm một việc. Đặt tệp chính của mô-đun trong `src/`.
- Mô tả các điểm truy cập công khai. Nếu mô-đun chỉ dùng nội bộ, ghi rõ điều đó.
- Nêu yêu cầu phân quyền và quyền sở hữu dữ liệu.
- Xác định cách báo trạng thái sẵn sàng khi thêm phần phụ thuộc mới.
- Giữ cổng và thông tin xác thực của nhà cung cấp trong nội bộ.
- Chỉ rõ hợp đồng API nếu mô-đun cung cấp tuyến.
- Thêm bài kiểm thử cho trường hợp thành công, thất bại và bị từ chối.
- Ghi rõ mô-đun đang làm gì và hỗ trợ đến đâu.

Mô-đun mới cần có thay đổi đã được phê duyệt và bài kiểm thử. Tránh thư mục rỗng, nội dung giữ chỗ và bảng không dùng đến.

## Quy tắc cho Console

Làm theo [Console](CONSOLE.md). Báo rõ khi thiếu thông tin xác thực hoặc khi hệ thống từ chối thông tin đó. Gắn nhãn cho bản xem trước dùng dữ liệu mô phỏng.
Chỉ giữ token Bearer trong bộ nhớ. Không lưu token vào `localStorage` hay đưa bí mật của client vào trình duyệt.
Giữ danh sách cho phép của Nginx, hệ thống thiết kế, ngôn ngữ và chủ đề giao diện. Gắn nhãn cho các điều khiển chưa triển khai.
`core-reader` và `core-writer` không cấp quyền quản trị. Ứng dụng quyết định các vấn đề nghiệp vụ.

## Kiểm tra tính trung lập theo ngành

`npm run check:neutral` tìm thuật ngữ riêng của từng ngành trong văn bản được theo dõi ở `src/`, `infra/`, `scripts/`, `sdk/`, `console/src/`, `examples/`, `docs/contracts/`, `compose.yaml`, `compose.providers.yaml`, cả hai Dockerfile và `.env.example`. `npm run check` cũng gọi bước này.
Bước kiểm tra từ vựng bỏ qua `tests/`, `console/src/tests/`, thư mục tạm `examples/workflows/`, trình kiểm tra và danh sách cho phép.
Với BPMN, quy tắc chỉ cho phép hai định nghĩa kỹ thuật trong `infra/flowable/` và các tệp `*.bpmn20.xml` trong `tests/fixtures/` hoặc `examples/workflows/`.
Với mỗi ngoại lệ trong `scripts/domain-neutral-allowlist.json`, ghi đúng đường dẫn và thuật ngữ. Điền lý do cho từng ngoại lệ. Bước kiểm tra báo lỗi nếu danh sách có mục không dùng đến. Xem [trình kiểm tra](../scripts/check-domain-neutral.mjs).

<a name="local-verification"></a>

## Kiểm tra cục bộ

Dùng Node 24. Các bước kiểm tra nhanh không cần Docker. Trước khi kiểm tra, chạy `npm ci --prefix console` và cài các gói Python từ `requirements-contracts.txt` và `requirements-reuse.txt`.

```sh
npm run check
npm run check:docs
npm run check:reuse
npm test
npm run check:contracts
npm run test:contract-validator
npm run console:check:endpoints
npm --prefix console run check:api-reference
npm run console:test
npm run console:build
```

`npm run check:contracts` và `npm run test:contract-validator` gọi `python`. Nếu máy chỉ có `python3`, dùng `python3 -B scripts/check-contracts.py` và `python3 -B scripts/check-contracts.py --self-test`.
`check:reuse` cũng gọi `python`. Trên các máy đó, dùng `python3 -B -m reuse lint`. Lệnh `reuse lint` chỉ đọc.
`integration/contract.mjs` dùng giá trị `PYTHON`. Trên các máy đó, đặt `PYTHON=python3`.
`scripts/dev-stack.sh` và `npm run release:rehearse` tự đặt `PYTHON=python3` khi máy chỉ có `python3`. Nếu bạn đã đặt `PYTHON`, giá trị đó luôn được ưu tiên.

Để kiểm tra với dịch vụ thật, dùng Docker Engine chạy container Linux. Riêng bài kiểm tra mạng nhà cung cấp cần thêm OpenSSL trên máy chủ. Chạy lần lượt các lệnh sau trên một stack kiểm thử dùng một lần.

```sh
npm run setup
docker compose config --quiet
npm run local:bootstrap
npm run healthcheck
npm run test:console-container
npm run test:integration
npm run test:applications
npm run test:capabilities
npm run test:compositions
npm run test:flowable-worker
npm run test:recovery
npm run test:audit
npm run test:malware-scan
npm run test:secrets
npm run test:migrations
npm run test:execution-ledger
npm run test:provider-network
npm run check:schema-drift
```

Bộ kiểm thử tích hợp khởi động lại dịch vụ và thay đổi trạng thái kiểm thử. Giữ lại các volume lưu dữ liệu bền vững.
Trong job `static`, CI kiểm tra cú pháp, ranh giới, tính trung lập, tài liệu và REUSE. Với Console, job này chạy kiểm toán, kiểm tra danh mục, chạy kiểm thử, build và kiểm tra container. Job cũng xác thực OpenAPI, chạy kiểm thử đơn vị trên máy chủ lẫn trong container và đóng gói cho kết quả nhất quán. Job kiểm tra cả nhà cung cấp, sổ theo dõi và migration.
Ba job `integration-a`, `integration-b` và `integration-c` chạy song song trên Compose thật. Các job này chạy các bộ kiểm thử tích hợp, thẩm quyền, worker, khôi phục và kiểm toán.
CI bỏ qua các job tích hợp khi pull request chỉ sửa tài liệu. Mỗi lần push lên `main`, CI đều chạy các job này. Job bắt buộc `verify` tổng hợp kết quả phát hiện thay đổi, kiểm tra tĩnh và kiểm thử tích hợp.
Xem [CI](../.github/workflows/ci.yml).

<a name="database-migrations"></a>

## Migration cơ sở dữ liệu

Chạy [infra/postgres/migrate.sh](../infra/postgres/migrate.sh) bằng `docker compose run --rm data-migrate`.
Sau khi migration thành công, Compose mới khởi động `data` rồi đến Core. Đánh số migration mới nối tiếp số cao nhất trong `infra/postgres/NNN-*.sql`, hiện là `078`. Gắn tệp mới vào dịch vụ `data-migrate` trong `compose.yaml`.
Giữ nguyên từng byte của mọi tệp migration đã áp dụng. Muốn thay đổi tiếp, hãy thêm migration mới.

Trình chạy ghi giá trị SHA-256 vào `core.schema_migration_checksums` trong cùng giao dịch áp dụng migration. Nó bỏ dấu phân cách trong tệp và dùng `psql --single-transaction`. Nếu giao dịch thất bại, cơ sở dữ liệu không lưu thay đổi hay checksum.
Trình chạy từ chối migration nếu checksum lệch với sổ theo dõi, nếu thiếu hoặc trùng phiên bản hoặc nếu cơ sở dữ liệu có phiên bản mới hơn.
Trước khi chạy SQL mới, `core.schema_migration_state` lấy dấu vân tay của định nghĩa, chủ sở hữu, ACL, cờ RLS, quyền ở cấp cột và chính sách. `flock` và khóa tư vấn của PostgreSQL bảo đảm mỗi lần chỉ một trình chạy được thực thi.
Chạy lại sẽ thấy các dòng `Migration N verified` và `Migrations current at version N`.

| Thông báo (trích nguyên văn) | Ý nghĩa và cách xử lý |
| --- | --- |
| `applied-version integrity` / `duplicate local migration version` | Thiếu tệp trong lịch sử hoặc trùng số phiên bản. Khôi phục đúng bộ tệp và không xóa dòng trong sổ theo dõi. |
| `content differs from its recorded checksum` | Byte trong tệp đã áp dụng bị thay đổi. Khôi phục tệp gốc và thêm migration mới. |
| `recorded as applied without a checksum` | Lịch sử chỉ lưu phiên bản. Rà soát trước khi chủ động chấp nhận trạng thái hiện có. |
| `installed schema drift detected` | Cấu hình thẩm quyền đã cài đặt bị sai lệch. Kiểm tra rồi khôi phục, hoặc chỉ chấp nhận trạng thái hiện có sau khi rà soát. |
| `database schema is newer than this migration set` | Dùng bản mã nguồn tương ứng. Không chạy lại SQL thiết lập thẩm quyền từ phiên bản cũ hơn. |
| `could not acquire the database migration lock within 120 seconds` | Kiểm tra trình chạy kia và tìm nguyên nhân nếu có phiên bị kẹt. |
| `exists but the version is not applied; refusing to guess which side is authoritative` | Có checksum nhưng thiếu dòng ghi phiên bản tương ứng. Dừng lại và khôi phục từ bản sao lưu. |

Trước khi chấp nhận trạng thái hiện có, dùng `pg_dump` để tạo bản sao lưu rồi xác minh bản đó. Giữ nguyên volume. Chạy migration không kèm cờ tùy chọn. Sau đó, đối chiếu định nghĩa, chủ sở hữu, ACL và RLS đang có với những gì migration dự kiến.
Nếu lịch sử chỉ lưu phiên bản, hãy rà soát rồi chạy `docker compose run --rm -e MIGRATION_ADOPT_EXISTING=1 data-migrate`. Lệnh này ghi checksum hiện tại. Lệnh không xác minh được các byte đã áp dụng ban đầu.
Nếu bạn chủ động tạo ra sai lệch, lưu kết quả `pg_dump --schema-only` và ghi lại thay đổi đã rà soát. Thêm migration mới nếu cần giữ thay đổi đó. Sau đó chạy `docker compose run --rm -e MIGRATION_ADOPT_SCHEMA_DRIFT=1 data-migrate` một lần.
Chạy lại không kèm cờ và kiểm tra để chắc chắn trình chạy không thực thi lại SQL. Người vận hành quyết định có chấp nhận trạng thái hiện có hay không. Không dùng thao tác này để làm tắt khi chạy demo.

`npm run test:migrations` chạy trên một instance PostgreSQL dùng một lần, có mạng cách ly. Bộ kiểm thử kiểm tra lần chạy mới, lần chạy lại và các trường hợp tệp bị sửa, thiếu hoặc trùng. Bộ này cũng kiểm tra việc quay lui, chạy đồng thời, chấp nhận trạng thái hiện có, sai lệch lược đồ và từ chối cơ sở dữ liệu có phiên bản mới hơn.
`npm run check:schema-drift` chạy [scripts/check-schema-drift.mjs](../scripts/check-schema-drift.mjs) ở chế độ chỉ đọc. Dùng `DATABASE_SERVICE` để chọn dịch vụ Compose. Mặc định là `database`. Nếu dấu vân tay khớp, lệnh báo khớp. Nếu lệch, lệnh in dấu vân tay đã ghi và dấu vân tay của lược đồ đang cài. Kiểm tra riêng các định nghĩa để tìm nguyên nhân.
Migration 016 mở rộng phạm vi lấy dấu vân tay sang `composition_private` sau khi kiểm tra phạm vi cũ.
Khi chạy SQL, trình chạy bỏ dấu phân cách CRLF. Khi tính giá trị băm, nó dùng các byte gốc. `.gitattributes` giữ nguyên các byte CRLF đã áp dụng của 013. Không chuẩn hóa migration đã áp dụng.

| Migration | Nội dung bổ sung |
| --- | --- |
| 001 | Bản ghi có cấu trúc được cách ly theo tenant và vai trò API dữ liệu. |
| 002 | Sổ theo dõi yêu cầu và tính lũy đẳng của quy trình. |
| 003 | Đăng ký ứng dụng, định danh bảo mật, phê duyệt và thẩm quyền nội bộ. |
| 004 | Tài nguyên thuộc sở hữu ứng dụng và quyền đọc được chia sẻ theo phạm vi chính xác. |
| 005 | Vai trò kiểm toán được bảo vệ, thao tác ghi thêm trong giao dịch và truy vấn theo tenant. |
| 006 | Manifest, phiên bản và thẩm quyền đăng ký, công bố năng lực. |
| 007 | Lưu nội bộ các quan hệ tin cậy trực tiếp. |
| 008 | Vòng đời quyền cấp qua quan hệ tin cậy và lệnh phê duyệt. |
| 009 | Lọc kết quả khám phá theo các quyền cấp chính xác đang có hiệu lực. |
| 010 | Sổ theo dõi thực thi năng lực, cơ chế đặt chỗ và thẩm quyền đối với vé thực thi. |
| 011 | Chỉnh bước hoàn tất để giữ nguyên trường hợp vé không có thời điểm hết hạn. |
| 012 | Sổ đăng ký tổ hợp có giới hạn và thẩm quyền thực thi. |
| 013 | Chỉnh thẩm quyền với tổ hợp, thêm giá trị băm của từng bước và bằng chứng điều phối. |
| 014 | Kiểm soát giá trị băm và vòng đời của sổ đăng ký tổ hợp. |
| 015 | Dấu thời gian đặt chỗ và kiểm tra trạng thái công bố, chủ sở hữu tại thời điểm thực thi. |
| 016 | Phiên bản chính xác của kết quả, kiểm soát vòng đời và mở rộng phạm vi lấy dấu vân tay. |
| 017 | Ràng buộc kiểm tra thực thi với đúng các quyền cấp đã được giữ chỗ ban đầu. |
| 018 | Các cột chuỗi kiểm toán, đầu chuỗi theo tenant và `core.audit_verify`. Sự kiện hiện có được niêm phong khi xác minh. |
| 019 | `core.trust_graph` ở chế độ chỉ đọc. |
| 020 | Ngữ cảnh thực thi gồm mục đích và chủ thể, cùng `core.subject_access`. |
| 021 | Sự đồng ý của chủ thể, lý do truy cập khẩn cấp và thẩm quyền xét duyệt. |
| 022 | Thư mục định danh bảo mật và tổ chức chỉ đọc, cùng vai trò thư mục nội bộ. |
| 023 | Các trường hiển thị và hồ sơ của định danh bảo mật có thể nhận giá trị null, cùng dữ liệu đầu ra của thư mục. |
| 024 | Giới hạn quan hệ trong thư mục theo các quyền cấp đang hoạt động và chưa hết hạn. |
| 025 | Số liệu tổng hợp lưu trữ chỉ đọc và kiểm soát quyền truy cập kiểm toán quy trình. |
| 026 | Suy ra trường và kiểu dữ liệu của tập hợp từ tối đa 200 bản ghi mới nhất, ở chế độ chỉ đọc và không trả về giá trị. |
| 027 | Thống kê ứng dụng chỉ đọc qua hàm `SECURITY DEFINER` và vai trò nội bộ. |
| 028 | `audit.read` cũng đọc được đồ thị tin cậy trong phạm vi tenant. `readOnly` cho biết không có quyền thay đổi quan hệ tin cậy. |
| 029 | `audit.read` có quyền chỉ đọc đối với mọi năng lực, mọi ứng dụng và hàng đợi xét duyệt khẩn cấp của tenant tương ứng. |
| 030 | Phiên bản bản ghi, lược đồ tập hợp, dữ liệu chiếu cho chỉ mục, quyền đọc phục vụ quản lý và RPC bản ghi. |
| 031 | Truy vấn bản ghi có chỉ mục, phép tổng hợp và con trỏ có thể tiếp tục từ vị trí trước đó. |
| 032 | Khóa độc quyền trên bản ghi và phép tăng giá trị số có tính nguyên tử. |
| 033 | Thêm hoặc cập nhật theo khóa duy nhất và thao tác theo lô bản ghi có tính nguyên tử. |
| 034 | Ảnh chụp nhanh để xuất bản ghi và nhập NDJSON trong giao dịch. |
| 035 | Nhóm ứng dụng do người vận hành quản lý và quyền đọc được chia sẻ cho thành viên nhóm. |
| 036 | Mã định danh chủ thể đã xác minh do người vận hành liên kết theo tenant và bên phát hành. |
| 037 | Trạng thái thư mục mong muốn gồm loại đơn vị, danh sách đơn vị dạng phẳng, nhóm và thành viên, kèm số thế hệ và quyền `directory.write`. |
| 038 | Sự đồng ý theo danh tính chủ thể đã xác minh, có ánh xạ dữ liệu cũ qua liên kết chủ thể. |
| 039 | Chính sách đơn vị của quy trình theo đúng phiên bản, bản ghi đặt chỗ khởi chạy được lưu bền vững và thời hạn. |
| 040 | Quyền nhận tác vụ có thời hạn, outbox hoàn tất, quyền xử lý có thời hạn cho worker và lịch sử tác vụ đã xác nhận. |
| 041 | Quyền khôi phục có thời hạn cho thao tác hủy, lịch sử tác vụ cũ và khả năng tương thích khi khóa checkpoint xung đột. |
| 042 | Payload kiểm toán ứng dụng có phiên bản, chuỗi theo tenant và ảnh chụp nhanh để xuất. |
| 043 | Siêu dữ liệu đối tượng đã công bố, liên kết bản ghi và hạn mức lưu trữ của ứng dụng. |
| 044 | Tác vụ lập chỉ mục tìm kiếm trong giao dịch và kiểm tra quyền với kết quả tại thời điểm truy cập. |
| 045 | Nhật ký thông báo theo tenant và RPC sự kiện trực tiếp có kiểm tra quyền. |
| 046 | Khả năng xem thông tin truy cập dữ liệu chủ thể, cùng báo cáo truy cập và báo cáo khẩn cấp riêng. |

Cập nhật các bên gọi để gửi khóa lũy đẳng và điều kiện tiên quyết của bản ghi. Sau đó đặt `STRICT_RECORD_WRITES=true` trên mọi bản sao Core. Giá trị mặc định là `false`.

## Dữ liệu demo và quy trình cho nhà phát triển

Tầng 1 không có sẵn kịch bản nghiệp vụ theo ngành. Qua quy trình phê duyệt, người vận hành cấp cho công cụ thiết lập quyền đăng ký ứng dụng, công bố phiên bản năng lực và cấu hình quyền cấp.
Sau đó, backend của ứng dụng đã đăng ký nạp bản ghi demo qua API tài nguyên. Xem [TIER_MODEL.md](TIER_MODEL.md).

`npm run local:bootstrap` chạy `setup` nếu thiếu `.env`, sau đó chạy `local:up`, `env:provision`, `local:seed` và `local:console`.
`npm run env:provision` cấp phát tenant `demo` với tài khoản chỉ đọc `demo`. Lệnh cũng cấp phát tenant `production` với các tài khoản từ `admin1` đến `admin3` và tài khoản giám khảo chỉ đọc `giamkhao`.
Lệnh tạo mật khẩu khi chạy và lưu vào `.junctura/demo-accounts.json` với quyền tệp 0600. Phần gợi ý đăng nhập công khai chỉ bổ sung tài khoản `demo`. Xem [Vận hành](OPERATIONS.md).

`npm run local:seed` ghi các ứng dụng, năng lực, quyền cấp, bản ghi, ghi chú và tệp mô phỏng qua API thật.
Lệnh có tính lũy đẳng và mặc định dùng `--tenant demo`. Lệnh từ chối `production`, `tenant-a` và `tenant-b`. Chỉ dùng lệnh này với tenant dành cho demo.
`tests/demo-seed.test.mjs` kiểm thử việc dùng tenant dành riêng, ghi lũy đẳng, phân trang, xử lý lỗi quét đối tượng và lập kế hoạch các bước demo cục bộ. Chạy `node --test tests/demo-seed.test.mjs` hoặc `npm test`.

Xem [Năng lực](CAPABILITIES.md) để biết cách người vận hành đăng ký ứng dụng và liên kết `resource_subject`. Xem [Bảo mật](SECURITY.md) để biết cách kiểm tra quyền với tài nguyên.

Chạy [examples/foundation-http.mjs](../examples/foundation-http.mjs) trên stack đang hoạt động. Ví dụ cần backend đã đăng ký và đang chạy, cùng ứng dụng nhận quyền.
Dùng cấu hình riêng của backend theo mục [Khởi tạo ứng dụng phía máy chủ](GETTING_STARTED.md#khởi-tạo-ứng-dụng-phía-máy-chủ).

```sh
JUNCTURA_GRANTEE_APP_ID='<second-enrolled-app-uuid>' \
node --env-file=.env.app.lichhop.local examples/foundation-http.mjs
```

1. Xác thực bằng thông tin của client OIDC. `/v1/identity` trả về chủ thể, tenant và vai trò đã xác minh.
2. Tạo và đọc một bản ghi `/v2`. Trước khi chia sẻ, dùng thông tin xác thực của bên nhận quyền để thử đọc bản ghi và kiểm tra mã trả về là `404`.
3. Tải lên rồi tải xuống một đối tượng `/v2`. Nội dung phải giống nhau từng byte.
4. Khởi chạy, kiểm tra và hoàn tất quy trình `junctura_checkpoint` do người vận hành cài đặt.
5. Chia sẻ quyền đọc bản ghi trong mười phút. Sau khi chia sẻ, dùng thông tin xác thực của bên nhận quyền để kiểm tra xem bên đó đã đọc được bản ghi chưa.

Để kiểm tra quyền truy cập trước và sau khi chia sẻ, dùng `JUNCTURA_GRANTEE_OPENBAO_ROLE_ID` và `JUNCTURA_GRANTEE_OPENBAO_SECRET_ID` của bên nhận. Ví dụ dùng hai giá trị này để lấy ID ứng dụng nhận quyền.
Trên stack cách ly, chạy `./scripts/dev-stack.sh test test:app-bootstrap` với OpenBao và Keycloak thật. Bài kiểm thử kiểm tra cách ly AppRole và xoay vòng thông tin xác thực OIDC.
Trên stack kiểm thử Compose cách ly, chạy `npm run test:workflow-tasks` với phiên bản Flowable đã ghim. Bộ này kiểm tra chính sách quy trình nghiệp vụ, việc nhận tác vụ và đối soát outbox. Bộ kiểm thử tự tạo rồi gỡ bản triển khai BPMN, dữ liệu danh tính dùng cho kiểm thử và các liên kết thư mục.
Chạy `npm run test:workflow-delegated` để kiểm tra việc ủy quyền khởi chạy giữa các đơn vị khi tính năng này bật. Bộ kiểm thử cũng kiểm tra việc phát lại yêu cầu, quyền đọc của người tham gia và các trường hợp phải từ chối.

Tenant xem được các biến quy trình. Vì vậy, đừng đưa nội dung riêng tư của bản ghi hay đối tượng vào các biến này. CLI in ID và giữ lại tài nguyên. Nếu POST báo lỗi, hãy kiểm tra thao tác đã được thực hiện chưa rồi mới chạy lại.
Để dọn dẹp, đặt `$TOKEN` thành token của backend sở hữu tài nguyên. Đặt `$PUBLIC_URL` và thay các ID bằng giá trị CLI đã in.

```sh
curl -X DELETE -H "Authorization: Bearer $TOKEN" "$PUBLIC_URL/v2/resource-shares/$SHARE_ID"
curl -X DELETE -H "Authorization: Bearer $TOKEN" "$PUBLIC_URL/v2/data/http_example/$RECORD_ID"
curl -X DELETE -H "Authorization: Bearer $TOKEN" "$PUBLIC_URL/v2/objects/$OBJECT_ID"
```

Không dùng `docker compose down -v` hoặc xóa volume để dọn dẹp.

## Kiểm thử

- Các bài kiểm thử đơn vị, kể cả của SDK, nằm trong `tests/*.test.mjs` và dùng `node:test`.
- Kiểm thử tích hợp với nhà cung cấp thật và kiểm thử lỗi nằm trong `integration/`. `integration/contract.mjs` đối chiếu lưu lượng HTTP quan sát được với hợp đồng OpenAPI.
- Kiểm thử Console nằm trong `console/src/tests/` và dùng Vitest.
- `scripts/check-contracts.py` kiểm tra hợp đồng và phát hiện lỗi hồi quy dựa trên lược đồ và ví dụ trong `docs/contracts/`.

Ưu tiên bài kiểm thử có phạm vi hẹp, chạy lại cho kết quả nhất quán. Với mỗi quyết định phân quyền mới, kiểm thử cả trường hợp bị từ chối.

<a name="licensing-and-third-party-policy"></a>

## Giấy phép và chính sách bên thứ ba

Người bảo trì đã duyệt Apache-2.0 cho mã nguồn do dự án viết. Chỉ đổi giấy phép khi có phê duyệt rõ ràng.
[LICENSE](../LICENSE) ghi các điều khoản. `NOTICE` ghi nhận tác giả và nguồn gốc. Giữ các thông báo từ dự án nguồn.
Dùng cú pháp chú thích của từng định dạng cho mã nguồn và cấu hình do dự án viết, cũng như cho Markdown, HTML và SVG.

```text
SPDX-FileCopyrightText: 2026 Junctura Contributors
SPDX-License-Identifier: Apache-2.0
```

Với JSON và các định dạng khó chèn chú thích, khai báo giấy phép trong `REUSE.toml`, trong tệp `.license` đi kèm hoặc ở cả hai nơi. Không thêm chú thích vào JSON.
Giữ siêu dữ liệu `Apache-2.0` trong manifest ở thư mục gốc, Console và SDK.
Văn bản giấy phép cho REUSE nằm trong `LICENSES/Apache-2.0.txt`. Cùng với các bước kiểm tra mã nguồn, CI dùng `npm run check:reuse` để chạy `reuse lint` ở chế độ chỉ đọc. Bước này phải giữ nguyên các tệp và báo lỗi nếu siêu dữ liệu bị thiếu hoặc không hợp lệ.

Ghi các phần phụ thuộc, image, gói hệ điều hành nền và tài sản vào [THIRD-PARTY.md](../THIRD-PARTY.md). Với mỗi mục, ghi chính xác tên, phiên bản, commit hoặc digest, URL nguồn và giấy phép SPDX. Ghi cả vai trò, mô hình phân phối hoặc lưu trữ và nghĩa vụ thông báo.
Kiểm tra xem bản OSS có tính năng cần dùng không. Truy cập miễn phí chưa đủ để xác định quyền sử dụng theo giấy phép. Dù tách container, bạn vẫn phải thực hiện các nghĩa vụ.
Rà soát GPL/AGPL/MPL và các trường hợp kết hợp nhiều giấy phép dựa trên cách bạn sử dụng và phân phối thực tế. Nếu chưa rõ quyền sử dụng, từ chối tích hợp. Giữ nhãn giấy phép của mã nguồn lấy từ bên ngoài.

Trước khi công bố, đối chiếu LICENSE, NOTICE, phần đầu tệp và danh mục. Ghim phiên bản các thành phần và giữ các thông báo đi kèm.
Xác minh tài khoản và kho GitHub. Loại bỏ bí mật và dữ liệu riêng tư khỏi nội dung công bố.
Nếu công bố tệp nhị phân, gói hoặc container, hãy lập danh mục riêng, rà soát thông báo và xin phê duyệt riêng. Phê duyệt công bố mã nguồn không cấp quyền triển khai production.
Chỉ báo cáo các bước kiểm tra giấy phép và lỗ hổng bạn đã chạy.

## Phát hành

Làm theo [Phát hành](RELEASE.md) để kiểm tra và đóng gói mã nguồn. Đối chiếu định dạng với yêu cầu của ban tổ chức. Tài liệu này cũng hướng dẫn cài đặt, nâng cấp, quay lui và công bố sau khi có phê duyệt.
Xác minh luồng từ Core đến ứng dụng. Nếu tuyên bố có thể tái lập kết quả, hãy kiểm thử khả năng đó.

## Quy tắc viết tài liệu

Mỗi chủ đề có một tài liệu chính thức. Dẫn liên kết để tránh lặp lại nội dung.
`docs/contracts/foundation-api.openapi.json` là nguồn chính thức của hợp đồng API ở định dạng máy có thể đọc.
Bộ tài liệu cuối cùng gồm [README](../README.md), [GETTING_STARTED](GETTING_STARTED.md), [ARCHITECTURE](ARCHITECTURE.md),
[CORE_API](CORE_API.md), [CAPABILITIES](CAPABILITIES.md), [SECURITY](SECURITY.md), [OPERATIONS](OPERATIONS.md),
[CONSOLE](CONSOLE.md), [DEVELOPING](DEVELOPING.md) và
[RELEASE](RELEASE.md). [Danh mục tài liệu](README.md) sắp xếp các tài liệu này theo mục đích.
Cập nhật phần mở đầu của README khi mô hình sản phẩm thay đổi. Giữ hồ sơ giấy phép, bằng chứng kiểm toán và các quyết định.

## Giới hạn

Dùng Compose để triển khai hệ thống trên một máy chủ. Hệ thống dùng HTTP qua loopback. Quy trình Foundation chỉ chạy trong phạm vi tenant.
Hệ thống đặt lại các chỉ số khi khởi động lại. Không có migration hạ phiên bản. Xem cách quay lui trong [Phát hành](RELEASE.md).


## Diễn tập cài đặt từ mã nguồn

Sau khi đóng gói bản ứng viên phát hành, chạy một lượt cài đặt sạch. Ghi lại thời gian cài đặt trong PR phát hành tương ứng. Xem [Cài đặt mới trong môi trường cách ly](RELEASE.md#cài-đặt-mới-trong-môi-trường-cô-lập).
