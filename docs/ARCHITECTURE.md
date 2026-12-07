<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Kiến trúc

Junctura Core là nền tảng headless, không phụ thuộc vào lĩnh vực nghiệp vụ. Nền tảng cung cấp hạ tầng tái sử dụng qua các API yêu cầu xác thực.
Xem [CORE_API.md](CORE_API.md) để biết các hợp đồng API và [CAPABILITIES.md](CAPABILITIES.md) để biết cách tái sử dụng năng lực khi cần.
Xem [SECURITY.md](SECURITY.md) để biết ranh giới phân quyền và [OPERATIONS.md](OPERATIONS.md) để vận hành và khôi phục hệ thống.
Để khởi chạy hệ thống cục bộ, làm theo [GETTING_STARTED.md](GETTING_STARTED.md).
[TIER_MODEL.md](TIER_MODEL.md) mô tả mô hình ba tầng, sơ đồ các kho mã nguồn, quy tắc gọi giữa các tầng và ảnh hưởng của mô hình đến cách lưu trữ dữ liệu.

## Tầng 1 — PaaS headless

Core phải có năm năng lực: định danh/SSO, cổng API, dữ liệu có cấu trúc, dữ liệu phi cấu trúc lưu dưới dạng đối tượng và bộ máy quy trình. Từng năng lực phải dùng lại được mà không phụ thuộc vào quy tắc nghiệp vụ của bất kỳ ứng dụng demo nào.

Tầng 1 không phụ thuộc vào lĩnh vực nghiệp vụ. Mã nguồn Core, Console và các ví dụ của Core không chứa thuật ngữ, quy trình, đơn vị, tập hợp hay trường dữ liệu đặc thù của ngành nào. Khi chạy, ứng dụng cung cấp thông tin nghiệp vụ dưới dạng dữ liệu: định nghĩa BPMN có siêu dữ liệu `junctura:owner`/`junctura:group`, tên tập hợp và bản kê khai năng lực. Nhờ vậy, tầng trên có thể thay đổi nghiệp vụ mà không cần sửa Core. Lệnh `npm run check:neutral` kiểm tra yêu cầu này trong CI.

Hệ thống tách riêng hai loại phê duyệt:

| Loại phê duyệt | Ví dụ | Tầng |
| --- | --- | --- |
| Quyền truy cập nền tảng | Đăng ký ứng dụng, công bố năng lực, chia sẻ hoặc thu hồi quyền truy cập, rà soát quyền truy cập khẩn cấp (break-glass) | Tầng 1 (định danh, bảo mật và các nhiệm vụ theo mô hình zero trust) |
| Quyết định nghiệp vụ | Duyệt yêu cầu, xác minh tài liệu, hoàn tất một bước trong quy trình | Tầng 2 xử lý các quy trình hành chính dùng chung và Tầng 3 xử lý quy tắc nghiệp vụ của từng ngành. Core chỉ cung cấp cơ chế thực thi và phân quyền. |

Junctura Console là ứng dụng dành cho người vận hành ở Tầng 2, tương tự Supabase Studio hoặc Directus Data Studio. Console nằm trong kho mã nguồn này để phát hành cùng Core và chỉ kết nối với Gateway như các ứng dụng khác. Console chỉ xem trạng thái nền tảng và quyết định quyền truy cập nền tảng. Console không khởi tạo, hoàn tất, hủy hay phê duyệt công việc nghiệp vụ. Core vẫn hoạt động đầy đủ khi không chạy Console (profile Compose `console`).

## Tầng 2 — Không gian làm việc số dùng chung

Ít nhất một ứng dụng có giao diện đồ họa cho người dùng phải sử dụng API của Core trong một kịch bản thực tế từ đầu đến cuối. Các giao diện quản trị kỹ thuật đi kèm dịch vụ không thay thế được ứng dụng này.

Tầng 2 là [junctura-workspace](https://github.com/vku2-open-source-2026/junctura-workspace), không gian làm việc dùng chung, không phụ thuộc vào ngành. Giao diện người dùng hỗ trợ hồ sơ, công việc, bảng tin, danh bạ và lộ trình H–P–D–I (làm việc số, chuẩn hóa quy trình và hồ sơ, vận hành dựa trên dữ liệu, AI). Ứng dụng sử dụng Tầng 1 qua `@junctura/server-client`, cung cấp API cho các ứng dụng Tầng 3 và đọc cấu hình ngành đã cài đặt cho bản triển khai. Bộ thành phần giao diện dùng chung là `@junctura/ui`. Health là cấu hình ngành mẫu. `junctura-workspace` đã phát hành (v0.6.x) và chạy xuyên suốt với Core. Mức demo của Tầng 2 đạt được khi ít nhất một ứng dụng H–P–D–I dùng Core trong một luồng từ đầu đến cuối. Các mức demo 2 và 3 đã được đưa vào kế hoạch.

## Tầng 3 — Cấu hình ngành và ứng dụng nghiệp vụ

Tầng 3 chứa các quy tắc riêng của từng ngành. Cấu hình ngành và ứng dụng nằm trong các kho mã nguồn riêng.

Ứng dụng sở hữu quy tắc nghiệp vụ, dữ liệu và màn hình của mình. Ứng dụng dùng API Tầng 2 và gọi Tầng 1 trong giới hạn nêu ở [TIER_MODEL.md](TIER_MODEL.md). Các ứng dụng Tầng 3 chỉ trao đổi với nhau qua vé năng lực dùng một lần do Tầng 1 cấp, theo hợp đồng năng lực, cơ chế chấp thuận và kiểm toán. Khi bỏ Tầng 3, Tầng 1 và Tầng 2 vẫn chạy. Các ứng dụng đang chuyển dữ liệu sang Tầng 1. Sau khi chuyển xong, ứng dụng ở Tầng 2 và Tầng 3 phải lưu trạng thái nghiệp vụ qua API Core. Khi đó, nếu gỡ container của một ứng dụng, dữ liệu của ứng dụng vẫn còn. Console có thể xem cấu trúc dữ liệu đã chuyển.

## Sơ đồ triển khai khi chạy

[compose.yaml](../compose.yaml) chạy một tiến trình Core trên Node.js cùng các dịch vụ cung cấp hạ tầng trong mạng riêng và các tác vụ khởi tạo:

```mermaid
flowchart TB
  Client["Browser / API client"] --> Gateway
  Client --> Console
  subgraph Edge["edge"]
    Gateway["gateway: Nginx"]
    Console["console: optional profile console"]
    Core["core: router, authorization and logical modules"]
  end
  subgraph IdentityNet["identity: internal"]
    Identity["identity: Keycloak"]
  end
  subgraph DataNet["data: internal"]
    Migrate["data-migrate: numbered SQL migrations"]
    Data["data: PostgREST"]
  end
  subgraph ObjectsNet["objects: internal"]
    Objects["objects: SeaweedFS"]
  end
  subgraph ScannerNet["scanner: internal"]
    Scanner["clamav: ClamAV"]
  end
  subgraph SecretsNet["secrets: internal"]
    SecretsInit["secrets-init: initialize / unseal"]
    Secrets["secrets: OpenBao"]
  end
  subgraph WorkflowNet["workflow: internal"]
    WorkflowInit["workflow-init: provision definitions"]
    Workflow["workflow: Flowable REST"]
  end
  Database["database: PostgreSQL<br/>identity, data and workflow databases / separate roles"]
  Gateway -->|"auth_request /internal/auth and /v1, /v2 APIs"| Core
  Gateway -->|"/identity/ passthrough"| Identity
  Core -->|"live introspection"| Identity
  Core -->|"signed assertions / RPCs / RLS"| Data
  Core -->|"generated object paths"| Objects
  Core -->|"scan before publish"| Scanner
  Core --> Secrets
  Core -->|"tenant-checked REST"| Workflow
  SecretsInit --> Secrets
  WorkflowInit --> Workflow
  Migrate --> Database
  Identity --> Database
  Data --> Database
  Workflow --> Database
```

Các nhóm trong sơ đồ gom các dịch vụ cung cấp hạ tầng theo mạng. Một dịch vụ có thể tham gia nhiều mạng. Bảng dưới đây liệt kê chính xác các dịch vụ trên từng mạng.

| Mạng | Dịch vụ |
| --- | --- |
| `edge` | `core`, `gateway`, có thể chạy thêm `console` |
| `identity` | `database`, `identity`, `core`, `gateway` |
| `data` | `database`, `data-migrate`, `data`, `core` |
| `objects` | `objects`, `core` |
| `scanner` | `clamav`, `core` |
| `secrets` | `secrets`, `secrets-init`, `core` |
| `workflow` | `database`, `workflow`, `workflow-init`, `core` |

Mọi mạng trừ `edge` đều có `internal: true`. Cổng của các dịch vụ cung cấp hạ tầng không được mở ra ngoài.
Gateway mở cổng `127.0.0.1:${PORT:-8080}:8080`. Nếu chạy Console, dịch vụ này mở cổng `127.0.0.1:${CONSOLE_PORT:-3000}:3000`.
Core chạy mà không có Docker socket. Hệ thống tệp gốc ở chế độ chỉ đọc và các quyền Linux capabilities được loại bỏ.

Các volume có tên gồm `postgres-data` (cả ba cơ sở dữ liệu), `object-data` (các khối dữ liệu và siêu dữ liệu của filer),
`clamav-signatures`, `openbao-data` (trạng thái Raft của OpenBao), `openbao-operator` (dữ liệu khôi phục dành cho người vận hành)
và `openbao-init` (token của Core, được gắn vào Core ở chế độ chỉ đọc). Sự cố ở PostgreSQL có thể ảnh hưởng đến cả ba cơ sở dữ liệu.

| Năng lực | Dịch vụ cung cấp | Mô-đun Core |
| --- | --- | --- |
| Định danh / SSO | Keycloak OIDC, kiểm tra trạng thái token trực tiếp với Keycloak | [auth](../src/platform/auth/auth.mjs) |
| Cổng API | Nginx dùng `auth_request` để gọi `/internal/auth` của Core. Giới hạn API là 100 yêu cầu/giây trên mỗi IP máy khách, với mức đột biến 50 yêu cầu. Phần thân yêu cầu tối đa 10 MiB. | [router](../src/api.mjs), [cấu hình Gateway](../infra/nginx/default.conf) |
| Dữ liệu có cấu trúc | PostgreSQL + PostgREST với bảo mật cấp hàng (RLS) | [data](../src/modules/data/data.mjs), [resources](../src/modules/resources/resources.mjs) |
| Đối tượng | SeaweedFS, quét bằng ClamAV trước khi công bố | [objects](../src/modules/objects/objects.mjs), [scanner](../src/modules/objects/malware-scan.mjs) |
| Quy trình | Flowable REST và sổ theo dõi khóa idempotency trong PostgreSQL | [workflow](../src/modules/workflow/workflow.mjs) |
| Thẩm quyền ứng dụng | Dữ liệu ghi danh và trạng thái lưu riêng trong PostgreSQL. RPC đăng ký và phê duyệt đi qua PostgREST. | [applications](../src/modules/applications/applications.mjs) |
| Danh mục năng lực / quan hệ tin cậy | Bản kê khai, quyết định phê duyệt, quyền đã cấp và đồ thị quan hệ tin cậy lưu riêng trong PostgreSQL | [registry](../src/modules/capability/registry/capabilities.mjs), [trust](../src/modules/capability/trust/trust.mjs) |
| Kiểm toán | Sự kiện được bảo vệ trong PostgreSQL, truy vấn theo tenant và xác minh chuỗi băm | [audit](../src/modules/audit/audit.mjs) |
| Bí mật khi chạy | OpenBao KV v2, đường dẫn theo tenant và ứng dụng. Chỉ công khai siêu dữ liệu. | [secrets](../src/modules/secrets/secrets.mjs) |
| Chấp thuận | PostgreSQL lưu sự chấp thuận của chủ thể và thông tin rà soát quyền truy cập khẩn cấp | [consent](../src/modules/consent/consent.mjs) |

Tính năng thực thi và kết hợp năng lực chỉ hoạt động khi được bật (`C4A_ENABLED` / `C4B_ENABLED`, cả hai mặc định là false).
Hai tính năng này dùng lại Application Authority, kiểm tra trạng thái tin cậy hiện tại qua Trust và dùng chung bộ máy Flowable. Các dịch vụ cung cấp hạ tầng chạy bên ngoài Core.
Mô-đun xác định khả năng tương thích chạy cục bộ và không có điểm cuối HTTP riêng. Xem [CAPABILITIES.md](CAPABILITIES.md).

## Luồng yêu cầu và ranh giới tin cậy

1. Nginx chuyển `/identity/` đến Keycloak. Với `/v1/` và `/v2/`, Nginx gọi `/internal/auth` của Core để xác thực bearer token, sau đó chuyển tiếp yêu cầu API.
2. Khi tiếp nhận yêu cầu, Core tự kiểm tra lại token. Core kiểm tra bên phát hành, đối tượng nhận, hạn dùng, tư cách thành viên của tenant và các vai trò bắt buộc. Các mô-đun quản lý thẩm quyền cũng kiểm tra trạng thái ghi danh và quyền hiện tại.
3. Core xác định tenant từ các claim Keycloak đã xác minh. Core không dùng tenant hoặc header xác định quyền sở hữu do bên gọi cung cấp. Ở V2, Core xác định danh tính ứng dụng dựa trên tenant, bên phát hành, OAuth client và chủ thể backend đã ghi danh.
4. Core tạo xác nhận nội bộ có chữ ký cho PostgREST. Xác nhận có hiệu lực trong 30 giây và dùng vai trò API cố định tương ứng với thao tác. RLS trong SQL và các RPC do chủ sở hữu kiểm soát thực thi quyền theo tenant và ứng dụng. Bên gọi không nhận được xác nhận nội bộ hay thông tin xác thực cơ sở dữ liệu.
5. Core tạo đường dẫn đối tượng từ tenant đã xác minh và các UUID đã được kiểm tra hoặc tạo mới. V2 thêm ứng dụng sở hữu cố định và UUID mới cho phiên bản. Siêu dữ liệu riêng quyết định quyền truy cập vào phiên bản đã ghi nhận. Hệ thống quét dữ liệu đang cách ly trước khi công bố và trả nội dung tải xuống dưới dạng tệp đính kèm.
6. Core kiểm tra tenant sở hữu định nghĩa và lượt thực thi quy trình. Sổ theo dõi `core.workflow_requests` được RLS bảo vệ và giữ chỗ cho khóa idempotency trước khi khởi chạy quy trình. Nếu chưa rõ lần khởi chạy trước đã thành công hay chưa, Core đối chiếu lịch sử khi thử lại để tránh khởi chạy trùng.

Mạng riêng giới hạn khả năng kết nối đến các dịch vụ cung cấp hạ tầng. Vai trò SQL và RPC duy trì thẩm quyền riêng trong cùng một tiến trình cơ sở dữ liệu.
Hệ thống coi quyền của người vận hành đối với Docker, bộ lưu trữ của máy chủ, cơ sở dữ liệu hoặc thông tin xác thực của bộ máy quy trình là quyền quản trị đáng tin cậy.
Khi xác thực, thành phần phụ thuộc hoặc kiểm tra thẩm quyền gặp lỗi, hệ thống từ chối thao tác liên quan. Console không có cơ chế cấp quyền độc lập.

## Quyền sở hữu tài nguyên

| Tài nguyên | Định danh có thẩm quyền và quy tắc |
| --- | --- |
| Tenant | Dựa vào `tenant_id` và `tenant_memberships` do Keycloak cung cấp và đã được xác minh. Bên gọi không được chọn tenant. |
| Chủ thể | Dùng `(issuer, subject)`. Khi ghi danh để quản trị, hệ thống còn ràng buộc tenant, client quản trị, trạng thái kích hoạt và các quyền được cấp rõ ràng. |
| Ứng dụng đã đăng ký | Máy chủ tạo `(tenant_id, app_id)`. Bộ `(tenant_id, issuer, oauth_client_id)` phải duy nhất. Chủ sở hữu, origin và chủ thể backend phải khớp chính xác với thông tin ghi danh. |
| Bản ghi / đối tượng V2 | Định danh gồm tenant và UUID tài nguyên, với ứng dụng sở hữu cố định. `core.app_records` và `app_private.resource_objects` là nguồn quyết định thẩm quyền. Chỉ chủ sở hữu mới được sửa đổi. |
| Quyền chia sẻ tài nguyên | Chỉ cấp quyền đọc cho một bản ghi hoặc đối tượng cụ thể trong cùng tenant, với thời hạn tối đa 24 giờ. Chủ sở hữu và bên nhận quyền đều phải duy trì trạng thái hoạt động hoặc được bật, tùy trường hợp. Quyền chia sẻ đối tượng áp dụng cả với các phiên bản được ghi nhận sau đó của đối tượng khi nó còn tồn tại. |
| Bản kê khai năng lực | `app_private.capability_versions` lưu tenant, ID năng lực, phiên bản và mã băm chính xác, cùng ứng dụng cung cấp. Nội dung đã công bố không thể sửa đổi. |
| Quyền sử dụng năng lực | `trust_private.grants` xác định chính xác bên cung cấp và bên sử dụng trong cùng tenant, phiên bản và mã băm của năng lực, thao tác, quyền, chủ thể backend và thời hạn. Quyền chỉ có hiệu lực sau khi được phê duyệt độc lập. Việc tìm thấy năng lực không tạo quyền gọi năng lực đó. |
| Sự kiện kiểm toán | `app_private.audit` lưu tenant, UUID sự kiện và siêu dữ liệu về chủ thể thực hiện và đối tượng tác động do máy chủ xác định. Sự kiện được ghi thêm trong cùng giao dịch thay đổi thẩm quyền. Nếu không ghi được sự kiện bắt buộc, hệ thống hoàn tác thay đổi đó. |

Ứng dụng chuyển trạng thái theo luồng `pending → active → suspended → active`. Mỗi lần kích hoạt hoặc kích hoạt lại cần một phê duyệt độc lập mới, chỉ có hiệu lực cho lần đó.
Ứng dụng có thể chuyển sang `revoked` từ bất kỳ trạng thái nào chưa kết thúc. Thu hồi là trạng thái cuối và tài nguyên vẫn được giữ lại.
Khi đổi trạng thái ứng dụng, hệ thống phải kiểm tra revision/ETag. Việc đăng ký không tạo hay vô hiệu hóa client trong Keycloak.

Nội dung ứng dụng và cấu hình nền tảng thuộc các chủ sở hữu khác nhau. `core.app_records.data` lưu nội dung ứng dụng và không được dùng để lưu thông tin phân quyền, cất giữ bí mật hay làm hàng đợi điều khiển.
Keycloak quản lý định danh và trạng thái client. Flowable quản lý trạng thái của bộ máy quy trình.
Các mô-đun gọi giao diện có kiểu dữ liệu của thành phần sở hữu và các RPC được cấp quyền. Chúng không ghi vào bảng riêng của phân hệ khác.
Bản kê khai năng lực, quyền đã cấp, lịch sử thực thi và dữ liệu kiểm toán dùng schema riêng và vai trò API chuyên biệt, tách khỏi CRUD thông dụng.
Xem [CAPABILITIES.md](CAPABILITIES.md) và [bản di trú tài nguyên](../infra/postgres/004-resource-authorization.sql).

Khi ứng dụng sở hữu bị tạm ngưng, bên nhận quyền cũng bị chặn truy cập. Kích hoạt lại ứng dụng có thể khôi phục những quyền chia sẻ còn hạn. Các lần kiểm tra v2 hoặc kiểm tra năng lực sau đó sẽ từ chối ứng dụng không hoạt động, còn những yêu cầu đã được cấp quyền có thể chạy đến khi hoàn tất. Hệ thống không có cơ chế chặn để bảo đảm hủy các yêu cầu đang chạy và không tự động vô hiệu hóa client trong Keycloak.
Bản ghi và đối tượng v1 cũ vẫn có phạm vi theo tenant, nằm trong không gian tên riêng và yêu cầu danh sách cho phép `LEGACY_RESOURCE_CLIENTS`. Hệ thống không suy ra hay gán chủ sở hữu cho dữ liệu cũ. Quy trình Foundation vẫn có phạm vi theo tenant và không chịu ảnh hưởng khi ứng dụng bị tạm ngưng. Luồng thực thi được ủy quyền chỉ hoạt động khi được bật và chỉ ràng buộc các lượt giữ chỗ của chính luồng đó với một ứng dụng đã xác minh và các bên tham gia đã được lưu.

## Hợp đồng nền tảng

- Ứng dụng truy cập Core qua API hoặc SDK đã được mô tả trong tài liệu. Ứng dụng không truy cập trực tiếp cơ sở dữ liệu riêng của ứng dụng khác.
- Xác thực và kiểm tra quyền **tại ranh giới của dịch vụ**. Kiểm tra ở giao diện người dùng là chưa đủ.
- Cô lập các tenant hoặc tổ chức và xác định rõ phạm vi truy cập dữ liệu.
- Xem schema, phiên bản API, sự kiện và định nghĩa quy trình là các hợp đồng có phiên bản. Đánh giá các client bị ảnh hưởng trước khi thay đổi theo cách phá vỡ tương thích.
- Năng lực mới dùng chung giữa các ứng dụng nên khai báo mã định danh, phiên bản, đầu vào, đầu ra, quyền và tác động phụ. Hệ thống vẫn phải kiểm tra khi chạy dù các bước kiểm tra trước đã đạt.
- Ưu tiên các dịch vụ mã nguồn mở đã được kiểm chứng và các lớp tích hợp mỏng thay vì tự viết lại IAM, cổng API, hệ thống lưu trữ dữ liệu hay bộ máy quy trình.

## Nguyên tắc kiểm soát phạm vi

Không thêm môi trường chạy AI, hạ tầng sandbox, MCP/A2A, cơ sở dữ liệu vector hay dịch vụ khác chỉ vì chúng đang thịnh hành. Mỗi đề xuất bổ sung phải nêu trường hợp sử dụng phục vụ người dùng và lý do về mặt kiến trúc, đồng thời phải có rà soát giấy phép, kiểm thử tối thiểu và phê duyệt của chủ sở hữu.

## Quyết định chính

- Đáp ứng năm năng lực bắt buộc bằng các dịch vụ mã nguồn mở, tích hợp qua các lớp chuyển tiếp mỏng trong Core.
- Giữ các mô-đun thẩm quyền, tài nguyên và năng lực trong cùng một tiến trình Core. Các mục trong danh mục không cần microservice riêng.
- Core không được cấp Docker socket. Console là thành phần tùy chọn và chỉ đóng vai trò client API.
- V2 giữ nguyên chủ sở hữu và chỉ chia sẻ quyền đọc theo đúng tài nguyên. V2 không hỗ trợ cấp quyền ghi, chuyển quyền sở hữu hay ủy quyền.
- Có thể bật tính năng tái sử dụng năng lực khi cần. Tính năng này dùng lại Application Authority và bộ máy Flowable duy nhất.
- Dùng OpenBao với giấy phép được OSI công nhận (MPL-2.0) thay cho HashiCorp Vault để quản lý bí mật khi chạy. API công khai không bao giờ trả bí mật ở dạng văn bản rõ.
- Chỉ công bố dữ liệu đối tượng sau khi ClamAV xác nhận dữ liệu sạch. Nếu bộ quét gặp lỗi, hệ thống chặn công bố.
- Bảo vệ dữ liệu kiểm toán được ghi theo giao dịch trong PostgreSQL. Hệ thống vẫn tin cậy quản trị viên cơ sở dữ liệu và máy chủ, kể cả đối với tính toàn vẹn của chuỗi băm.
- Giữ định nghĩa quy trình Foundation và các lượt thực thi trực tiếp trong phạm vi tenant. Thực thi được ủy quyền lưu thêm quyền sở hữu theo ứng dụng và các bên tham gia, đồng thời giữ nguyên các tuyến truy cập trực tiếp.
- Giữ v1 cũ tách riêng, dùng danh sách cho phép rõ ràng và không suy ra ứng dụng sở hữu.
- Áp dụng các bản di trú có đánh số theo hướng bổ sung. Bản di trú đã phát hành hoặc đã áp dụng không được sửa. Trình chạy kiểm tra checksum và phát hiện sai lệch schema. Xem [DEVELOPING.md](DEVELOPING.md).

## Hạn chế

- Cấu hình triển khai đi kèm dùng Compose trên một máy chủ. Các điểm cuối được mở qua HTTP trên địa chỉ loopback và chưa cấu hình TLS.
- Chưa có API hay controller để chạy ứng dụng trên nền tảng hoặc quản lý dự án, môi trường và bản triển khai.
- Quy trình Foundation có phạm vi theo tenant và không dành riêng cho từng ứng dụng. Tạm ngưng ứng dụng không làm mất quyền thực thi quy trình trực tiếp. Quyền thực thi được ủy quyền do người vận hành cấu hình riêng. Hệ thống kiểm tra lại quyền này theo phân công hiện tại và tư cách thành viên trong Directory.
- Hệ thống chưa hỗ trợ ủy quyền giữa người dùng hoặc cấp quyền sử dụng năng lực giữa các tenant. Ứng dụng backend chịu trách nhiệm thực thi quyền nghiệp vụ của người dùng cuối.
- Chuỗi băm kiểm toán niêm phong các sự kiện khi xác minh. Nếu quản trị viên cơ sở dữ liệu có đủ đặc quyền để sửa cả sự kiện lẫn giá trị băm mới nhất của chuỗi, chuỗi băm không cung cấp bằng chứng độc lập về việc can thiệp dữ liệu.
- Kiểm tra khôi phục tự động bao phủ dữ liệu, thẩm quyền và RLS của PostgreSQL. Phạm vi này chưa gồm khôi phục thảm họa có phối hợp cho dữ liệu định danh, lịch sử quy trình, nội dung và siêu dữ liệu đối tượng, cùng dữ liệu khôi phục OpenBao. Xem [OPERATIONS.md](OPERATIONS.md).
- Cần rà soát phạm vi chuyển tiếp rộng của `/identity/` tới Keycloak trước khi mở truy cập qua Internet.
