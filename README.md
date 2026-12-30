# 🎓 Hybrid LMS — Adaptive Learning Management System

**Project Status:** Completed 🎉

Welcome to **Hybrid LMS**! This is a modern, full-stack Learning Management System combining online course delivery, secure exam administration, Bayesian Knowledge Tracing (`BKT`), and AI-assisted assessment and learning roadmaps. The platform is composed of three TypeScript applications built around a strict **Modular Monolith** backend and **Feature-Driven** React frontends.

## 🌐 Live Production Links

| Application | URL |
| :--- | :--- |
| **Learning Portal (Student & Lecturer)** | https://adalms.tech |
| **Admin Portal** | https://admin.adalms.tech |
| **Backend API** | https://api.adalms.tech |

## 👥 Authors

* **Huỳnh Gia Diễm Ngọc** (`23110132`)
* **Nguyễn Hoàng Giáp** (`23110096`)
* **Phan Thị Thanh Trà** (`23110159`)

## ✨ Key Features

### Student Portal
* **Course Overview & Workspace:** Server-side search, status filter, sorting, pagination, and multiple view modes across enrolled courses.
* **In-Browser Learning Materials:** Read PDF documents, preview Word/Excel files, and watch course videos directly in the browser.
* **Online Exams:** Paginated exam room (10 questions/page), dual-layer `useExamAutosave` (`localStorage` + server sync) to recover answers after reload or brief disconnection, automatic grading, and attempt review.
* **Practice Quizzes & Mastery Radar:** Adaptive practice sessions powered by Bayesian Knowledge Tracing (`BKT`) with a per-course Knowledge Mastery Radar comparing scores against the mastery target.
* **AI Learning Roadmaps:** Personalized study plans generated from mastery profiles and course question banks via Google Gemini.
* **Assignments, Calendar & Zalo Notifications:** File-based assignment submissions, deadline calendar, and academic notifications delivered via web and linked Zalo Bot.

### Lecturer Portal
* **Course Content Editor:** Organize sections, documents, videos, assignments, and exams with visibility controls and safe soft-delete rules.
* **Exam Management:** Create exams manually or via CSV import supporting Single Choice, Multiple Select, Fill-in-the-Blank (`{{1}}` cloze syntax), and File-submission exams. Automatically locks content editing once an exam opens or a student starts it.
* **AI Assessment Generator:** Generate draft multiple-choice and code-fill questions from uploaded lecture PDFs through a BullMQ + Redis queue powered by Google Gemini, then review and approve into the question bank.
* **Split-Screen Grading Desk / SpeedGrader:** Grade pending exam and assignment submissions side-by-side with in-browser PDF, DOCX, and XLSX preview.
* **Gradebook & Analytics:** Class score distribution, at-risk student indicators, competency/XES route mapping, and one-click `.xlsx` gradebook export.

### Admin Portal
* **Isolated Administration Access:** Separate portal (`admin.adalms.tech`) enforcing `ADMIN` role checks and an isolated `admin_refresh_token` cookie.
* **Dashboard & Presence Tracking:** System-wide KPI overview, online user presence, failed sign-in alerts, and course health indicators.
* **Academic & User Management:** Manage semesters, subjects, classes, lecturers, and students with soft delete and bulk Excel import/export.
* **Append-Only Audit Log:** Track authentication events and administrative mutations with actor, target, diff changes, IP address, user-agent, request ID, and Excel export.
* **System Monitoring:** Real-time container CPU/RAM usage, PostgreSQL connection pool metrics, HTTP throughput and `p95` latency, disk log size, and the 50 most recent `5xx` server errors.
* **Gemini AI Operations:** Monitor daily/rolling token consumption, model quotas, queue state, latency, and error rates.

## 🛠 Tech Stack

* **Backend (`lms-backend`):** NestJS 12, TypeScript, TypeORM, PostgreSQL 16, Redis 7 + BullMQ (`ioredis`), Passport JWT, `bcryptjs`, `google-auth-library`, `class-validator`, `zod`, AWS SDK v3 (`S3` presigned URLs), Winston (`winston-daily-rotate-file`), `exceljs`, `pdf-lib`, `archiver`, Swagger (`@nestjs/swagger`).
* **Frontend (`lms-frontend` & `lms-admin`):** React 19, Vite 8, TypeScript, React Router (v7 in `lms-frontend`, v8 in `lms-admin`), TanStack Query v5, Zustand v5, Tailwind CSS v3, Radix UI primitives (`lms-frontend`), Recharts (`lms-frontend`), `pdfjs-dist` (`lms-frontend`), `docx-preview` (`lms-frontend`), `exceljs`, Axios, `@react-oauth/google`, Lucide React, Sonner.
* **Testing & Quality:** Vitest, Supertest, Testing Library, Playwright, Grafana k6, ESLint, Oxlint, SonarQube.
* **CI/CD & Infrastructure:** GitHub Actions (6-stage CI/CD pipeline + manual rollback workflow), Trivy, Gitleaks, Docker, Nginx, AWS (EC2, S3, CloudFront, CloudWatch Logs/Alarms, SNS), Cloudflare DNS/WAF, UptimeRobot.

## 🎬 Application Preview

<p align="center">
  <!-- TODO: Replace with your application preview GIF/image URL -->
  <img src="" alt="Hybrid LMS Application Preview" width="900"/>
</p>

<p align="center">
  <i>TODO: Add a short caption describing the main Hybrid LMS workflow</i>
</p>

---

## 📸 Screenshots

<p align="center">
  <a href="#screenshots">
    <img src="https://img.shields.io/badge/View%20All%20Screenshots-10%20Screens-blue?style=for-the-badge" />
  </a>
</p>

<details>
<summary><b>📷 Click to explore the full application gallery</b></summary>

<br>

### 🔐 Login Page
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Login Page" width="900"/>
</p>

### 🏠 Student Dashboard & My Courses
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Student Dashboard and My Courses" width="900"/>
</p>

### 📝 Online Exam Room (Autosave & Question Navigator)
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Online Exam Room" width="900"/>
</p>

### 🎯 Knowledge Mastery Radar & AI Learning Roadmap
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Knowledge Mastery Radar and AI Learning Roadmap" width="900"/>
</p>

### 📋 Lecturer Grading Desk & SpeedGrader
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Lecturer Grading Desk and SpeedGrader" width="900"/>
</p>

### 📊 Class Gradebook & Excel Export
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Class Gradebook and Excel Export" width="900"/>
</p>

### 🤖 AI Assessment Generator (Gemini + PDF)
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="AI Assessment Generator" width="900"/>
</p>

### 🛡️ Admin Dashboard
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Admin Dashboard" width="900"/>
</p>

### 📜 Audit Log & Event Details
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="Audit Log and Event Details" width="900"/>
</p>

### 📈 System Monitoring (Resources, Traffic & 5xx Errors)
<p align="center">
  <!-- TODO: Insert screenshot URL -->
  <img src="" alt="System Monitoring" width="900"/>
</p>

</details>

## 📁 Monorepo Structure

```text
Hybrid-LMS/
├── lms-backend/          # NestJS Modular Monolith API server (see lms-backend/README.md)
├── lms-frontend/         # Student & Lecturer React SPA (see lms-frontend/README.md)
├── lms-admin/            # Dedicated Admin Portal React SPA (see lms-admin/README.md)
├── deploy/               # Production Docker Compose & Nginx templates
├── docs/                 # Technical guidelines, testing, CI/CD, and integration docs
├── tests/perf/           # Grafana k6 load & latency testing scripts
└── .github/workflows/    # 6-stage CI/CD and production rollback workflows
```

* [Backend README](lms-backend/README.md) — role, libraries, `.env` variables, migrations, and scripts.
* [Frontend README](lms-frontend/README.md) — role, libraries, `.env` variables, and scripts.
* [Admin README](lms-admin/README.md) — role, libraries, `.env` variables, and scripts.

## ⚙️ Local Installation & Quick Start

### Prerequisites
* **Git**
* **Node.js** `>= 20`
* **pnpm** `>= 12`
* **PostgreSQL 16**
* **Redis 7** (required for BullMQ background jobs calling Google Gemini)

### 1. Clone the repository
```bash
git clone https://github.com/HoangGJinn/Hybrid-LMS.git
cd Hybrid-LMS
```

### 2. Setup Backend (`lms-backend`)
```bash
cd lms-backend
pnpm install
cp .env.example .env
```

Update `.env` with your PostgreSQL credentials, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS`, `REDIS_URL`, AWS S3 settings, and optional Gemini/Zalo keys (see [lms-backend/README.md](lms-backend/README.md) for the complete variable reference).

Create an empty database named `hybrid_lms` in PostgreSQL, then run all SQL files inside `lms-backend/migrations/` in numeric order from `001-sequences.sql` through `019-student-ai-feedbacks.sql`.

Start the API server:
```bash
pnpm dev
```
* Backend API: `http://localhost:9595`
* Swagger UI: `http://localhost:9595/api/docs`
* Healthcheck: `http://localhost:9595/api/health`

### 3. Setup Learning Portal (`lms-frontend`)
Open a new terminal:
```bash
cd lms-frontend
pnpm install
cp .env.example .env
```

Set `VITE_API_URL=http://localhost:9595`, set `VITE_GOOGLE_CLIENT_ID` to match the backend, and change `VITE_USE_MOCK=false` to connect to the live backend (see [lms-frontend/README.md](lms-frontend/README.md)).

Start the development server:
```bash
pnpm dev
```
* Student & Lecturer Portal: `http://localhost:3000`

### 4. Setup Admin Portal (`lms-admin`)
Open another terminal:
```bash
cd lms-admin
pnpm install
cp .env.example .env
```

Set `VITE_API_URL=http://localhost:9595` and `VITE_GOOGLE_CLIENT_ID` (see [lms-admin/README.md](lms-admin/README.md)).

Start the development server:
```bash
pnpm dev
```
* Admin Portal: `http://localhost:3001`

### 5. Seed Accounts & Verification

Running `migrations/002-seed.sql` inserts demo accounts for immediate testing:
* **Admin:** `admin` (`lms-admin` on port `3001`)
* **Lecturers:** `teacher1` – `teacher5` (`lms-frontend` on port `3000`)
* **Students:** `student1` – `student10` (`lms-frontend` on port `3000`)

Verify build, linting, and tests in each app:
* **Backend (`lms-backend`):** `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`
* **Frontend (`lms-frontend`):** `pnpm typecheck`, `pnpm lint`, `pnpm check:arch`, `pnpm test`
* **Admin (`lms-admin`):** `pnpm typecheck`, `pnpm lint`, `pnpm test`

## 📋 Git Workflow & Contribution

To keep code quality consistent across the team, we follow the branching and commit conventions documented in [docs/git-strategy.md](docs/git-strategy.md):

* **`master`**: Production branch (protected). Changes only enter via reviewed Pull Requests passing CI.
* **`develop`**: Integration branch for completed features before release.
* **Working branches**: Branch from `develop` using lowercase kebab-case prefixes such as `feature/<name>`, `fix/<name>`, or `refactor/<name>`.
* **Conventional Commits**: `<type>(optional-scope): <short description>` using `feat`, `fix`, `refactor`, `test`, `docs`, or `chore`.
* **Pull Requests**: Every PR must pass automated lint, typecheck/build, test, and security scan gates on GitHub Actions and undergo peer review before merging.

## 📚 Documentation

* [Coding Standards](docs/coding-standards.md) — TypeScript, NestJS, React, and Tailwind conventions.
* [Testing Strategy](docs/testing-strategy.md) — Multi-layer testing pyramid, coverage goals, Vitest, and Playwright setup.
* [Performance Testing (k6)](docs/performance-testing.md) — Load and latency benchmarking guide (`50 VUs`, `p95 < 500 ms`).
* [Git Strategy](docs/git-strategy.md) — Branching strategy, commit format, and PR review workflow.
* [SonarQube Setup](docs/sonar-setup.md) — Local static analysis and coverage inspection guide.
* [Production Deployment Guide](docs/deploy-guide.md) — AWS EC2, Nginx, CloudWatch Logs/Alarms, SNS, and UptimeRobot setup.
* [Gemini AI Integration](docs/gemini-integration.md) — BullMQ queue architecture, rate limits, fallback models, and data policy.

## 📝 Important Notes

* **Never commit `.env` or `ca.pem` files** to Git. Use each folder's `.env.example` as a template.
* For Google Sign-In to work locally, add both `http://localhost:3000` and `http://localhost:3001` to **Authorized JavaScript origins** in Google Cloud Console.
* Refer to [lms-backend/README.md](lms-backend/README.md), [lms-frontend/README.md](lms-frontend/README.md), and [lms-admin/README.md](lms-admin/README.md) for each application's complete environment variable table.

## 📜 License

This project is developed for educational and capstone purposes.
