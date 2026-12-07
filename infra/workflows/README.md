<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Thư mục triển khai quy trình nghiệp vụ

Đây là thư mục mặc định chứa các định nghĩa quy trình nghiệp vụ. Thư mục này
để trống. Vì không có tệp BPMN, quá trình triển khai mặc định chỉ cài đặt điểm
kiểm tra kỹ thuật.

Đặt `WORKFLOW_DEFINITIONS_DIR` thành đường dẫn đến thư mục ứng dụng do người
vận hành cung cấp (ví dụ `../junctura-health/workflows`). Compose gắn thư mục
này ở chế độ chỉ đọc tại `/definitions/business`. Trình khởi tạo thu thập các
tệp `*.bpmn20.xml` trong thư mục này và mọi thư mục con.

Tất cả định nghĩa quy trình nghiệp vụ phải đáp ứng chính sách nghiêm ngặt này
trước khi triển khai bất kỳ định nghĩa nào. XML phải nằm trong các giới hạn
quy định. Mỗi định nghĩa chỉ có một quy trình thực thi được, với khóa và tên
an toàn, không thuộc diện dành riêng. Chỉ chấp nhận các phần tử nằm trong danh
sách cho phép, các phép gán và nhóm dùng giá trị trực tiếp, cùng các điều kiện
so sánh bằng hoặc khác đơn giản. Hệ thống từ chối DTD, thực thể XML, phần tử
dịch vụ hoặc tập lệnh có thể thực thi, hook của bộ máy thực thi, biểu thức trong
thuộc tính và bí danh không gian tên. Nếu một định nghĩa bị từ chối, lần chạy
đó sẽ dừng cả triển khai nghiệp vụ lẫn triển khai kỹ thuật.

Xem [triển khai quy trình](../../docs/CORE_API.md#định-nghĩa-quy-trình-nghiệp-vụ)
để biết đầy đủ chính sách, cấu hình tenant và cách hệ thống xử lý khi triển khai lại.
