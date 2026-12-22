# ⚙️ Hybrid LMS — Backend (`lms-backend`)

RESTful API server for **Hybrid LMS**, built with **NestJS 12**, **TypeORM**, **PostgreSQL 16**, and **Redis 7 + BullMQ** using a strict **Modular Monolith** architecture with **Facade** boundaries.

For full project setup, architecture overview, and production links, see the [root README](../README.md).

## Role in the Project

* Serves all REST API endpoints on port `9595` (Swagger UI at `/api/docs`, health endpoint at `/api/health`).
* Enforces authentication, portal separation (`refresh_token` vs. `admin_refresh_token`), RBAC guards, DTO validation, standardized JSON responses, and centralized Winston JSON logging.
* Organizes business logic into **13 domain modules** communicating exclusively through facades:
  `academic`, `assessment-generation`, `assignment`, `auth`, `calendar`, `content`, `document`, `exam`, `gradebook`, `mastery`, `roadmap`, `user`, `zalo`.
* Provides **7 shared infrastructure modules**:
  `audit`, `constants`, `excel`, `file`, `gemini`, `monitoring`, `notification`.

## Key Libraries

| Category | Packages |
| :--- | :--- |
| **Core Framework** | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/config`, `@nestjs/swagger` |
| **Database & ORM** | `typeorm`, `@nestjs/typeorm`, `pg` |
| **Auth & Security** | `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`, `passport-google-oauth20`, `google-auth-library`, `bcryptjs`, `cookie-parser` |
| **Validation** | `class-validator`, `class-transformer`, `zod` |
| **Queue & AI Integration** | `bullmq`, `ioredis` |
| **Storage & File Processing** | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/s3-presigned-post`, `exceljs`, `pdf-lib`, `archiver` |
| **Logging** | `winston`, `winston-daily-rotate-file` |
| **Testing & Lint** | `vitest`, `supertest`, `@nestjs/testing`, `@vitest/coverage-v8`, `oxlint` |

## Environment Setup (`.env`)

Copy the template file and fill in your values:

```bash
pnpm install
cp .env.example .env
```

| Group | Variables | Purpose |
| :--- | :--- | :--- |
| **App** | `NODE_ENV`, `PORT`, `FRONTEND_URL`, `ADMIN_URL` | Runtime mode, API port (`9595`), and trusted portal origins (`http://localhost:3000`, `http://localhost:3001`). |
| **Database** | `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`, `DATABASE_CA_PATH` | PostgreSQL connection settings. `DATABASE_CA_PATH` points to `ca.pem` when SSL/CA verification is required (e.g., Aiven). |
| **Auth & Google** | `JWT_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL`, `REFRESH_COOKIE_SAME_SITE`, `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS` | JWT signing, token lifetimes, `httpOnly` cookie policy (`lax` locally, `none` cross-site HTTPS), Google OAuth client ID, and bootstrap admin emails. |
| **AWS S3 Storage** | `AWS_REGION`, `S3_BUCKET_NAME`, `S3_UPLOAD_URL_TTL`, `S3_DOWNLOAD_URL_TTL` | Presigned upload/download configuration for course files and submissions. Credentials use the AWS SDK default chain (EC2 IAM Role in production, `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` locally). |
| **Redis & Gemini AI** | `REDIS_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_RPM`, `GEMINI_TPM`, `GEMINI_RPD`, `GEMINI_FALLBACK_RPD`, `GEMINI_RATE_HEADROOM`, `GEMINI_TIER`, `GEMINI_ALLOW_REAL_CONTENT`, `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_RETRIES`, `GEMINI_QUEUE_CONCURRENCY`, `GEMINI_OVERLOAD_WAIT_MS`, `GEMINI_OVERLOAD_MAX_REQUEUES` | BullMQ Redis connection and Gemini model/quota configuration. Leave `GEMINI_API_KEY` empty to disable Gemini integration. See [docs/gemini-integration.md](../docs/gemini-integration.md) for details. |
| **Zalo Bot** | `ZALO_BOT_TOKEN`, `ZALO_MODE`, `ZALO_BOT_WEBHOOK_SECRET`, `ZALO_DEBUG` | Optional Zalo Bot notification integration (`polling` or `webhook`). |

### Database Migrations

Create an empty PostgreSQL database matching `DATABASE_NAME`, then execute every `.sql` file in `migrations/` in numeric order from `001-sequences.sql` through `019-student-ai-feedbacks.sql`.

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start NestJS server in watch mode (`http://localhost:9595`). |
| `pnpm build` | Compile TypeScript production build into `dist/`. |
| `pnpm start:prod` | Run compiled production build (`node dist/main`). |
| `pnpm lint` | Run Oxlint with `--deny-warnings` on `src/` and `test/`. |
| `pnpm test` | Run unit tests via Vitest. |
| `pnpm test:cov` | Run unit tests with v8 coverage report. |
| `pnpm test:integration` | Run integration tests (`vitest.config.integration.ts`). |
| `pnpm test:e2e` | Run API end-to-end tests with Supertest (`vitest.config.e2e.ts`). |
