# Performance & Load Testing (k6)

Script: [tests/perf/lms-load.k6.js](../tests/perf/lms-load.k6.js)

Target thresholds:
- Healthcheck `p(95) < 500 ms`
- Core APIs `p(95) < 500 ms` under `25 -> 50` concurrent VUs (2-4s think time)
- HTTP error rate `< 1%` and assertion checks `> 99%`

## Prerequisites

Install k6 locally (`winget install GrafanaLabs.k6`) or use the official `grafana/k6` Docker image.

## Running Tests (PowerShell)

Replace `<USERNAME>` and `<PASSWORD>` with a valid student account. For local testing via Docker on Windows, use `BASE_URL=http://host.docker.internal:9595`.

### Smoke Test (5 VUs, 30s)

Local k6:
```powershell
k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=smoke -e TEST_USERNAME=<USERNAME> -e TEST_PASSWORD=<PASSWORD> tests/perf/lms-load.k6.js
```

Docker:
```powershell
docker run --rm -i -v "E:/Code/hybrid-lms/tests/perf:/scripts" grafana/k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=smoke -e TEST_USERNAME=<USERNAME> -e TEST_PASSWORD=<PASSWORD> /scripts/lms-load.k6.js
```

### Load Test (25 -> 50 VUs)

Local k6:
```powershell
k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=load -e TARGET_VUS=50 -e CORE_P95_MS=500 -e TEST_USERNAME=<USERNAME> -e TEST_PASSWORD=<PASSWORD> tests/perf/lms-load.k6.js
```

Docker:
```powershell
docker run --rm -i -v "E:/Code/hybrid-lms/tests/perf:/scripts" grafana/k6 run -e BASE_URL=https://api.adalms.tech -e PROFILE=load -e TARGET_VUS=50 -e CORE_P95_MS=500 -e TEST_USERNAME=<USERNAME> -e TEST_PASSWORD=<PASSWORD> /scripts/lms-load.k6.js
```

Optional: pass `-e EXAM_SESSION_ID=<uuid> -e QUESTION_ID=<uuid> -e OPTION_ID=<uuid>` to also benchmark `PUT /api/exam-sessions/:sessionId/answers`.

## Output Metrics

The summary report prints four checks:
1. `Healthcheck p(95)` and `Core API p(95)` (`< 500 ms`)
2. `HTTP Error Rate` (`< 1.00%`)
3. `Assertion Checks` (`> 99.00%`)
4. `Peak VUs` (`50` or configured `TARGET_VUS`)
