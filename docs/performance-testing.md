# Kiểm thử Hiệu năng & Chịu tải (k6 Load Test — Mục 2.3.3.3)

Script [`lms-load.k6.js`](../tests/perf/lms-load.k6.js) kiểm chứng trực tiếp 2 ràng buộc định lượng trong mục **2.3.3.3** trên môi trường triển khai thực tế:
- **Độ trễ API:** Healthcheck `p(95) < 500 ms` và nhóm API nghiệp vụ cốt lõi `p(95) < 500 ms` (với nhịp nghỉ người dùng thực tế `2–4s`).
- **Khả năng chịu tải đồng thời:** Ramp `25 -> 50` người dùng ảo (VUs) cho tải định mức 1 lớp học thi cùng lúc (tùy chọn nâng `TARGET_VUS=100` / `200` để đo giới hạn tải cực đại), tỷ lệ lỗi `http_req_failed < 1%` và `checks > 99%`.

---

## 1. Cài đặt hoặc chạy nhanh bằng Docker

- **Cách 1 — Cài k6 trực tiếp trên Windows (PowerShell):**
  ```powershell
  winget install GrafanaLabs.k6
  ```
- **Cách 2 — Chạy qua Docker (không cần cài k6):**
  Dùng image chính thức `grafana/k6` (xem lệnh ở mục 2).

---

## 2. Cách chạy kiểm thử (PowerShell)

> **Lưu ý quan trọng trước khi chạy:**
> - **Đổi đường dẫn tới thư mục script:** Trong các lệnh Docker bên dưới, nhớ đổi `E:/Code/hybrid-lms/tests/perf` thành đường dẫn thật tới thư mục `tests/perf` trên máy bạn (dùng dấu `/` thay cho `\`), hoặc `cd` vào thư mục gốc dự án rồi dùng `${PWD}/tests/perf`.
> - **Đổi tài khoản test & URL:** Thay `<TAI_KHOAN>` và `<MAT_KHAU>` bằng tài khoản sinh viên thật trên hệ thống. Nếu test local bằng `k6` cài trực tiếp dùng `BASE_URL=http://localhost:9595`; nếu test local **qua Docker trên Windows** phải dùng `BASE_URL=http://host.docker.internal:9595`; nếu test production dùng `BASE_URL=https://api.adalms.tech`.

### A. Chạy Smoke Test (`5` VUs trong `30s` — kiểm tra nhanh kịch bản)

**Bằng `k6` cài trên máy (đứng tại thư mục gốc dự án):**
```powershell
k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=smoke -e TEST_USERNAME=<TAI_KHOAN> -e TEST_PASSWORD=<MAT_KHAU> tests/perf/lms-load.k6.js
```

**Bằng Docker (chạy được từ bất kỳ thư mục nào, nhớ sửa lại đường dẫn tới `tests/perf` nếu khác):**
```powershell
docker run --rm -i -v "E:/Code/hybrid-lms/tests/perf:/scripts" grafana/k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=smoke -e TEST_USERNAME=<TAI_KHOAN> -e TEST_PASSWORD=<MAT_KHAU> /scripts/lms-load.k6.js
```

### B. Chạy Full Load Test (`25 -> 50` VUs, `p95 < 500 ms` — lấy số liệu đưa vào báo cáo)

**Bằng `k6` cài trên máy (đứng tại thư mục gốc dự án):**
```powershell
k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=load -e TARGET_VUS=50 -e CORE_P95_MS=500 -e TEST_USERNAME=<TAI_KHOAN> -e TEST_PASSWORD=<MAT_KHAU> tests/perf/lms-load.k6.js
```

**Bằng Docker (chạy được từ bất kỳ thư mục nào, nhớ sửa lại đường dẫn tới `tests/perf` nếu khác):**
```powershell
docker run --rm -i -v "E:/Code/hybrid-lms/tests/perf:/scripts" grafana/k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=load -e TARGET_VUS=50 -e CORE_P95_MS=500 -e TEST_USERNAME=<TAI_KHOAN> -e TEST_PASSWORD=<MAT_KHAU> /scripts/lms-load.k6.js
```

*(Tùy chọn nâng `-e TARGET_VUS=100` hoặc `200` để kiểm tra ngưỡng giới hạn tải cao điểm của hạ tầng Free Tier.)*

*(Tùy chọn) Nếu muốn test cả API lưu nháp bài thi (`PUT /api/exam-sessions/:sessionId/answers`), truyền thêm `-e EXAM_SESSION_ID=<uuid> -e QUESTION_ID=<uuid> -e OPTION_ID=<uuid>`.*

---

## 3. Cách đọc 4 chỉ số chính để đưa vào báo cáo

Khi `k6` chạy xong, kiểm tra 4 dòng kết quả sau (đều phải hiện dấu tích xanh `✓`):

1. **`Healthcheck p(95)` & `Core API p(95)`:** Cả 2 cùng đạt **`< 500 ms`** — đều hiện `[PASS]`.
2. **`HTTP Error Rate`:** Tỷ lệ lỗi `< 1.00%` (thường là `0.00%`).
3. **`Assertion Checks`:** Tỷ lệ assertion (`200 OK`, `success=true`) đạt **`> 99.00%`**.
4. **`Peak VUs`:** Hiển thị `50` (hoặc mức `TARGET_VUS` đã cấu hình) chứng minh năng lực chịu tải đồng thời.
