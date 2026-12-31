# Production Deployment Guide

The `deploy/` folder contains the Docker Compose, Nginx, and environment templates used to run Hybrid LMS in production.

## Production Domains

| Service | Domain | Hosting |
| :--- | :--- | :--- |
| Frontend (Student & Lecturer) | `https://adalms.tech` | AWS S3 + CloudFront |
| Admin Portal | `https://admin.adalms.tech` | AWS S3 + CloudFront |
| Backend API | `https://api.adalms.tech` | Cloudflare -> AWS EC2 (Nginx -> Docker `:9595`) |

## 1. EC2 Setup

Create the app folder and log directory on EC2:
```bash
mkdir -p ~/hybrid-lms/logs
chmod 777 ~/hybrid-lms/logs
```

Copy the production config files into `~/hybrid-lms/`:
- `deploy/docker-compose.prod.yml` -> `~/hybrid-lms/docker-compose.yml`
- `deploy/.env.production.example` -> `~/hybrid-lms/.env` (fill in real production values and lock permissions with `chmod 600 ~/hybrid-lms/.env`)
- Place the database CA certificate at `~/hybrid-lms/ca.pem`.

Before deploying a new backend release:
1. Run any new SQL migration files in `lms-backend/migrations/` against the production PostgreSQL database (`synchronize` is disabled in production).
2. Start Redis and confirm it is healthy:
   ```bash
   cd ~/hybrid-lms && docker compose up -d redis && docker compose ps
   ```

## 2. Nginx & SSL

Copy the Nginx site config, test it, and reload:
```bash
sudo cp deploy/nginx/api.adalms.tech.conf /etc/nginx/sites-available/api.adalms.tech
sudo ln -s /etc/nginx/sites-available/api.adalms.tech /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

Issue SSL via Certbot (set Cloudflare SSL/TLS to Full Strict, or temporarily disable orange-cloud proxy during HTTP challenge):
```bash
sudo certbot --nginx -d api.adalms.tech
```

## 3. Zalo Bot

- Polling mode (`ZALO_MODE=polling`, default): only `ZALO_BOT_TOKEN` is required.
- Webhook mode (`ZALO_MODE=webhook`): also set `ZALO_BOT_WEBHOOK_SECRET` and register `https://api.adalms.tech/api/zalo/webhook`.

## 4. Secrets, CI/CD & Rollback

- GitHub Actions Secrets: `EC2_SSH_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.
- GitHub Actions Variables: `EC2_HOST`, `EC2_USERNAME`, S3 buckets, CloudFront IDs, and `VITE_*` build values.
- Runtime secrets stay only in `~/hybrid-lms/.env` on EC2; S3 and CloudWatch access uses an EC2 IAM Role (set IMDSv2 hop limit to `2` so Docker containers can read role credentials).
- Pushes to `master` or tags `v*.*.*` run `.github/workflows/ci-cd.yml` (Lint -> Build -> Test -> Security Scan -> Docker Package -> Deploy). Backend deploys check `/api/health` and auto-rollback if unhealthy.
- For manual rollback to any previous tag or commit SHA, run the `Rollback Production` workflow in `.github/workflows/rollback.yml`.

## 5. Logging, Alerts & Uptime Monitoring

- Attach `CloudWatchAgentServerPolicy` (or `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents`) to the EC2 IAM Role before starting the backend container with the `awslogs` driver.
- Set CloudWatch log group `/hybrid-lms/backend` retention to 14 days to stay within AWS Free Tier.
- Create an SNS email topic (`hybrid-lms-alerts`), confirm the subscription email, and attach alarms for error log spikes (`{ $.level = "error" } >= 5` in 5 minutes), EC2 `StatusCheckFailed >= 1`, and `CPUUtilization >= 85%`.
- Configure UptimeRobot HTTP monitors (5-minute interval) for `https://api.adalms.tech/api/health`, `https://adalms.tech`, and `https://admin.adalms.tech`.
