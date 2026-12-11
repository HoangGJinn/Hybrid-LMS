# Production Deployment Guide (AWS EC2 + CloudFront + Cloudflare)

The `deploy/` directory contains the production infrastructure configurations and templates for running the Hybrid LMS Backend on an AWS EC2 instance.

---

## Production Domains

| Service | Domain | Hosting / Edge |
| --- | --- | --- |
| **Frontend** (Student & Lecturer) | `https://adalms.tech` | AWS S3 + CloudFront |
| **Admin** | `https://admin.adalms.tech` | AWS S3 + CloudFront |
| **Backend API** | `https://api.adalms.tech` | Cloudflare Proxied → AWS EC2 (`Nginx` → `Docker :9595`) |

---

## Directory Structure

```text
deploy/
├── docker-compose.prod.yml   # Production Docker Compose for EC2
├── nginx/
│   └── api.adalms.tech.conf  # Nginx reverse proxy configuration
└── .env.production.example   # Template for production environment variables
```

---

## 1. Initial EC2 Setup

### Directory structure on EC2
Create the application directory under the home folder:
```bash
mkdir -p ~/hybrid-lms/logs
chmod 777 ~/hybrid-lms/logs
```

### Place configuration files on EC2
- Copy `deploy/docker-compose.prod.yml` to `~/hybrid-lms/docker-compose.yml` (includes both `redis` and `backend` services).
- Copy `deploy/.env.production.example` to `~/hybrid-lms/.env` and fill in real production credentials (including `ZALO_*`, `GEMINI_*`, and `REDIS_URL=redis://redis:6379`).
- Ensure `ca.pem` certificate is placed at `~/hybrid-lms/ca.pem`.

### Gemini AI, Redis & Database Migrations (Before Deploying Backend)
1. Because production disables TypeORM auto-sync (`synchronize: false`), run any new SQL files in `lms-backend/migrations/` (such as `016-gemini-call-logs.sql` through `019-student-ai-feedbacks.sql`) against the production PostgreSQL database before deploying new backend releases.
2. Start Redis first on EC2 and verify it reaches `(healthy)` before rolling out backend updates:
   ```bash
   cd ~/hybrid-lms && docker compose up -d redis && docker compose ps
   ```

---

## 2. Nginx Reverse Proxy & SSL Setup

1. Copy the configuration (and remove any old `api.hoanggiap.id.vn` symlink if migrating):
   ```bash
   sudo cp deploy/nginx/api.adalms.tech.conf /etc/nginx/sites-available/api.adalms.tech
   sudo ln -s /etc/nginx/sites-available/api.adalms.tech /etc/nginx/sites-enabled/
   sudo rm -f /etc/nginx/sites-enabled/api.hoanggiap.id.vn
   ```
2. Test configuration and reload Nginx:
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```
3. Issue free SSL certificate via Certbot (with Cloudflare SSL/TLS set to **Full (Strict)**; if Certbot HTTP validation is blocked behind orange-cloud proxy, temporarily switch `api` DNS record to DNS-only during issuance, or use a Cloudflare Origin Certificate):
   ```bash
   sudo certbot --nginx -d api.adalms.tech
   ```

---

## 3. Zalo Bot Configuration

- **Polling mode (`ZALO_MODE=polling`)**: Default. Backend calls `getUpdates` directly; only `ZALO_BOT_TOKEN` is required.
- **Webhook mode (`ZALO_MODE=webhook`)**: Set `ZALO_MODE=webhook` and a strong `ZALO_BOT_WEBHOOK_SECRET`, then register `https://api.adalms.tech/api/zalo/webhook` with Zalo Bot API `setWebhook`.

---

## 4. Secret Management, Versioning & Rollback

### Secret Management (Platform Mechanisms)
Secrets are completely separated from source code and managed through each platform's native mechanism:
1. **GitHub Actions Secrets & Variables** (`Settings -> Secrets and variables -> Actions`):
   - **Secrets:** `EC2_SSH_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, plus automatic `GITHUB_TOKEN`.
   - **Variables:** `EC2_HOST`, `EC2_USERNAME`, `S3_BUCKET_FRONTEND`, `CLOUDFRONT_ID_FRONTEND`, `S3_BUCKET_ADMIN`, `CLOUDFRONT_ID_ADMIN`, `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_ZALO_BOT_NAME`, `VITE_ZALO_BOT_LINK`.
2. **EC2 Runtime Secrets (`~/hybrid-lms/.env`):**
   - Stored exclusively on the EC2 host (never committed to Git) and restricted with `chmod 600 ~/hybrid-lms/.env`.
3. **AWS EC2 IAM Role:**
   - Grants temporary credentials via IMDSv2 for **AWS S3** and **AWS CloudWatch Logs** so no long-lived AWS keys exist inside the backend container.

### Versioning & Continuous Deployment (`.github/workflows/ci-cd.yml`)
1. Every push to `master` or SemVer release tag (`v*.*.*`, e.g., `git tag v1.0.0 && git push origin v1.0.0`) runs the 6-stage pipeline:
   `Lint -> Build -> Test -> Security Scan -> Package (Docker + Trivy Image Scan) -> Deploy`.
2. Stage 5 pushes versioned backend images to GHCR (`ghcr.io/hoanggjinn/hybrid-lms-backend:<tag>` and `:<short-sha>`, plus `:latest` on `master`).
3. Stage 6a deploys the exact `IMAGE_TAG` to EC2, then probes `http://127.0.0.1:9595/api/health` (up to 10 attempts). If the health check fails, EC2 automatically rolls back to the previous running container image and marks the deployment failed (triggering a GitHub failure email).

### Manual 1-Click Rollback (`.github/workflows/rollback.yml`)
To roll back to any previous release or commit at any time:
1. Open **GitHub -> Actions -> Rollback Production -> Run workflow**.
2. Enter `target_version` (e.g., `v1.0.0`, `Pre-Release`, or a 7-character commit SHA such as `5b307cb`) and select `component` (`all`, `backend`, `frontend`, or `admin`).
3. The workflow pulls the matching GHCR backend image onto EC2 + verifies `/api/health`, and/or rebuilds and syncs Frontend/Admin to S3 + CloudFront from that exact ref.

---

## 5. AWS S3 IAM Role, Bucket CORS & Metadata Hop Limit

1. **IAM Role**: Attach an IAM role to the EC2 instance with `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`, and `s3:ListBucket` permissions on `lms-dev-files-hoanggjinn`, plus CloudWatch Logs write permissions (`CloudWatchAgentServerPolicy` or `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents`).
2. **S3 Bucket CORS**: Ensure `lms-dev-files-hoanggjinn` allows `https://adalms.tech` and `https://admin.adalms.tech` for direct browser presigned uploads and PDF previews.
3. **Docker IMDSv2 Hop Limit**: In AWS EC2 Console, modify instance metadata options:
   - Set **Metadata response hop limit** to **2** so the Docker container can retrieve credentials from IMDSv2 and `awslogs` can ship logs to CloudWatch.

---

## 6. Post-Deployment Monitoring, Centralized Logging & Email Alerts (AWS Free Tier)

> **Cost Safety:** All steps below stay inside **AWS Always Free** (5 GB CloudWatch Logs ingestion/storage, 10 custom metrics, 10 standard alarms, 1,000 SNS emails/month) and **UptimeRobot Free** (50 monitors at 5-minute intervals) as long as you keep **14-day retention**, **5-minute standard alarm period**, and **static thresholds**.

### Step 1 — Update EC2 IAM Role & `docker-compose.yml`

> **IMPORTANT:** Attach the CloudWatch Logs policy in step 1.1 **before** copying `deploy/docker-compose.prod.yml` to EC2 and running `docker compose up -d backend`; otherwise the `awslogs` driver will fail with `AccessDeniedException`.

1. In **AWS Console -> IAM -> Roles**, select the IAM Role attached to your EC2 instance -> **Add permissions -> Attach policies** -> attach **`CloudWatchAgentServerPolicy`** (or inline policy with `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents`).
2. Copy the updated `deploy/docker-compose.prod.yml` to `~/hybrid-lms/docker-compose.yml` on EC2, secure `.env`, and recreate the services:
   ```bash
   chmod 600 ~/hybrid-lms/.env
   cd ~/hybrid-lms && docker compose up -d
   ```
3. Verify Docker health check & CloudWatch shipping:
   ```bash
   docker ps   # STATUS should show (healthy)
   ```
   Open **AWS Console -> CloudWatch -> Logs -> Log groups** and confirm **`/hybrid-lms/backend`** exists with stream **`lms-backend-ec2`** receiving JSON logs.
4. Click **`/hybrid-lms/backend` -> Actions -> Edit retention setting** -> set **Expire events after = 14 days (2 weeks)** -> **Save** (prevents storage buildup beyond Free Tier).

### Step 2 — Create SNS Email Topic
1. Open **AWS Console -> Simple Notification Service (SNS) -> Topics -> Create topic**.
2. Type: **Standard**, Name: **`hybrid-lms-alerts`** -> **Create topic**.
3. Open the topic -> **Create subscription**:
   - Protocol: **Email**
   - Endpoint: your email address -> **Create subscription**.
4. Open your inbox and click **Confirm subscription** in the email from AWS Notifications.

### Step 3 — Create CloudWatch Alarms (Email Alerts)
1. **Application Error Spike Alarm (`hybrid-lms-backend-error-spike`):**
   - Go to **CloudWatch -> Log groups -> `/hybrid-lms/backend` -> Metric filters -> Create metric filter**.
   - Filter pattern: `{ $.level = "error" }` -> **Next**.
   - Metric namespace: **`HybridLMS/Backend`**, Metric name: **`ErrorLogCount`**, Metric value: **`1`**, Default value: **`0`** -> **Create metric filter**.
   - Select the newly created filter -> **Create alarm**:
     - Statistic: **Sum**, Period: **5 minutes** (Standard).
     - Threshold type: **Static**, Whenever ErrorLogCount is **Greater/Equal `5`**.
     - Notification: **In alarm** -> select SNS topic **`hybrid-lms-alerts`**.
     - Alarm name: **`hybrid-lms-backend-error-spike`** -> **Create alarm**.
2. **EC2 Instance Health & CPU Alarms:**
   - Go to **CloudWatch -> Alarms -> All alarms -> Create alarm -> Select metric -> EC2 -> Per-Instance Metrics** (pick your EC2 instance):
     - **Alarm A (Host Down/Unreachable):** Metric `StatusCheckFailed`, Statistic `Maximum`, Period `5 minutes`, Static `>= 1`, notify `hybrid-lms-alerts`, name **`hybrid-lms-ec2-status-check`**.
     - **Alarm B (High CPU):** Metric `CPUUtilization`, Statistic `Average`, Period `5 minutes`, Static `>= 85`, notify `hybrid-lms-alerts`, name **`hybrid-lms-ec2-high-cpu`**.

### Step 4 — External Uptime Monitoring (UptimeRobot Free)
1. Sign up/log in at **uptimerobot.com** (Free plan) -> **My Settings -> Alert Contacts** -> confirm your email contact.
2. Add **3 HTTP(s) Monitors** (Monitoring Interval: **5 minutes**, Alert Contact: your email):
   - `https://api.adalms.tech/api/health` (verifies API + PostgreSQL readiness)
   - `https://adalms.tech` (Frontend)
   - `https://admin.adalms.tech` (Admin)

### Step 5 — Verify & Capture Report Evidence
1. **Health check:** Open `https://api.adalms.tech/api/health` (expect `{"status":"ok",...}`) and run `docker ps` on EC2 (expect `(healthy)`).
2. **Centralized logs:** Perform login / submit assignment / quiz actions -> open **CloudWatch -> Log groups -> `/hybrid-lms/backend`** -> screenshot JSON logs (`[AUDIT]`, `[HTTP]`).
3. **Email alert test:** In CloudWatch -> Alarms -> select `hybrid-lms-backend-error-spike`, or run via AWS CLI:
   ```bash
   aws cloudwatch set-alarm-state --alarm-name hybrid-lms-backend-error-spike --state-value ALARM --state-reason "Verification test for defense report"
   ```
   Screenshot the alert email received from **AWS Notifications** (the alarm automatically returns to `OK` after the next 5-minute evaluation).
