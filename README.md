# Hybrid LMS

Hybrid LMS is a full-stack Learning Management System combining online course delivery, exam administration, Bayesian Knowledge Tracing (BKT), and AI-assisted question generation and study roadmaps. The repository contains three TypeScript applications built around a Modular Monolith backend and feature-driven React frontends.

## Live Deployment

| Application | URL |
| :--- | :--- |
| Learning Portal (Student & Lecturer) | https://adalms.tech |
| Admin Portal | https://admin.adalms.tech |
| Backend API | https://api.adalms.tech |

## Authors

* Huỳnh Gia Diễm Ngọc (`23110132`)
* Nguyễn Hoàng Giáp (`23110096`)
* Phan Thị Thanh Trà (`23110159`)

## Key Features

### Student Portal
* **Courses & Workspace:** Search, status filter, sorting, pagination, and course content navigation.
* **Learning Materials:** View PDF documents, Word/Excel files, and course videos directly in the browser.
* **Online Exams:** Paginated exam room (10 questions per page), dual-layer autosave (`localStorage` and server sync) to recover answers after reload or brief disconnection, automatic grading, and attempt review.
* **Practice Quizzes & Mastery Radar:** Adaptive practice powered by Bayesian Knowledge Tracing (BKT) with a per-course Knowledge Mastery Radar comparing current scores against the mastery threshold.
* **AI Learning Roadmaps:** Study plans generated from mastery profiles and course question banks via Google Gemini.
* **Assignments, Calendar & Zalo Notifications:** File-based assignment submission, deadline calendar, and notifications via web and linked Zalo Bot.

### Lecturer Portal
* **Course Content Editor:** Manage sections, documents, videos, assignments, and exams with visibility controls and soft-delete safeguards.
* **Exam Management:** Create exams manually or import via CSV supporting Single Choice, Multiple Select, Fill-in-the-Blank (`{{1}}` syntax), and File-submission formats. Editing is automatically locked once an exam opens or a student starts an attempt.
* **AI Assessment Generator:** Generate draft multiple-choice and code-fill questions from lecture PDFs through a BullMQ + Redis queue powered by Google Gemini, with manual review before adding to the question bank.
* **Grading Desk:** Split-screen grading for exam and assignment submissions with in-browser PDF, DOCX, and XLSX preview.
* **Gradebook & Analytics:** Class score distribution, at-risk student tracking, competency mapping, and `.xlsx` gradebook export.

### Admin Portal
* **Isolated Admin Access:** Dedicated portal (`admin.adalms.tech`) enforcing `ADMIN` role checks and a separate `admin_refresh_token` cookie.
* **Dashboard & Presence:** System KPI overview, online user presence, failed sign-in alerts, and course health summary.
* **Academic & User Management:** Manage semesters, subjects, classes, lecturers, and students with soft delete and bulk Excel import/export.
* **Audit Log:** Append-only history of authentication events and administrative mutations with actor, target, diff changes, IP address, request ID, and Excel export.
* **System Monitoring:** Container CPU/RAM usage, PostgreSQL pool metrics, HTTP throughput, `p95` latency, log disk usage, and recent `5xx` errors.
* **Gemini AI Operations:** Track daily/rolling token consumption, model quotas, queue state, latency, and error rates.

## Tech Stack

* **Backend (`lms-backend`):** NestJS 12, TypeScript, TypeORM, PostgreSQL 16, Redis 7 + BullMQ (`ioredis`), Passport JWT, `bcryptjs`, `google-auth-library`, `class-validator`, `zod`, AWS SDK v3 (S3 presigned URLs), Winston (`winston-daily-rotate-file`), `exceljs`, `pdf-lib`, `archiver`, Swagger (`@nestjs/swagger`).
* **Frontend (`lms-frontend`, `lms-admin`):** React 19, Vite 8, TypeScript, React Router (v7 in `lms-frontend`, v8 in `lms-admin`), TanStack Query v5, Zustand v5, Tailwind CSS v3, Radix UI primitives, Recharts, `pdfjs-dist`, `docx-preview`, `exceljs`, Axios, `@react-oauth/google`, Lucide React, Sonner.
* **Testing & Quality:** Vitest, Supertest, Testing Library, Playwright, Grafana k6, ESLint, Oxlint, SonarQube.
* **CI/CD & Infrastructure:** GitHub Actions (6-stage CI/CD pipeline and manual rollback workflow), Trivy, Gitleaks, Docker, Nginx, AWS (EC2, S3, CloudFront, CloudWatch Logs/Alarms, SNS), Cloudflare DNS/WAF, UptimeRobot.

## Application Preview

<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/02-student-dashboard.png" alt="Hybrid LMS Application Preview" width="900" />
</p>

<p align="center">
  <i>Hybrid LMS Student Dashboard - course progress, deadlines, academic averages, and BKT knowledge mastery overview.</i>
</p>

---

## Screenshots

<p align="center">
  <img src="https://img.shields.io/badge/Full%20Gallery-22%20Screens-0b5ed7?style=for-the-badge" alt="22 Screens" />
  <img src="https://img.shields.io/badge/Student%20Portal-9%20Screens-2563eb?style=for-the-badge" alt="Student Portal" />
  <img src="https://img.shields.io/badge/Lecturer%20Portal-7%20Screens-0f766e?style=for-the-badge" alt="Lecturer Portal" />
  <img src="https://img.shields.io/badge/Admin%20Portal-6%20Screens-334155?style=for-the-badge" alt="Admin Portal" />
</p>

<details>
<summary><b>Click to explore all 22 portal screenshots</b></summary>
<h3>Student Portal (9 Screens)</h3>
<h4>1. Learning Portal Login</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/01-learning-portal-login.png" alt="Learning Portal Login" width="900" />
</p>
<h4>2. Student Dashboard</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/02-student-dashboard.png" alt="Student Dashboard" width="900" />
</p>
<h4>3. My Courses</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/03-student-my-courses.png" alt="Student My Courses" width="900" />
</p>
<h4>4. Course Content &amp; Learning Materials</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/04-student-course-detail.png" alt="Student Course Detail" width="900" />
</p>
<h4>5. Student Exams List</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/05-student-exams.png" alt="Student Exams List" width="900" />
</p>
<h4>6. Online Exam Room</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/06-student-exam-room.png" alt="Online Exam Room" width="900" />
</p>
<h4>7. Knowledge Mastery Radar (BKT)</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/07-student-mastery-radar.png" alt="Knowledge Mastery Radar" width="900" />
</p>
<h4>8. AI Learning Roadmap</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/08-student-learning-roadmap.png" alt="AI Learning Roadmap" width="900" />
</p>
<h4>9. Deadline Calendar</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/09-student-calendar.png" alt="Student Calendar" width="900" />
</p>
<hr />
<h3>Lecturer Portal (7 Screens)</h3>
<h4>10. Lecturer Dashboard</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/10-lecturer-dashboard.png" alt="Lecturer Dashboard" width="900" />
</p>
<h4>11. My Classes</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/11-lecturer-my-classes.png" alt="Lecturer My Classes" width="900" />
</p>
<h4>12. Course Content Editor</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/12-lecturer-course-editor.png" alt="Lecturer Course Content Editor" width="900" />
</p>
<h4>13. Class Gradebook &amp; Excel Export</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/13-lecturer-gradebook.png" alt="Class Gradebook" width="900" />
</p>
<h4>14. Grading Desk &amp; SpeedGrader</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/14-lecturer-grading-desk.png" alt="Lecturer Grading Desk" width="900" />
</p>
<h4>15. AI Assessment Generator (Gemini + PDF)</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/15-lecturer-ai-generator.png" alt="AI Assessment Generator" width="900" />
</p>
<h4>16. Class Mastery Analytics</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/16-lecturer-analytics.png" alt="Lecturer Analytics" width="900" />
</p>
<hr />
<h3>Admin Portal (6 Screens)</h3>
<h4>17. Admin Portal Login</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/17-admin-login.png" alt="Admin Portal Login" width="900" />
</p>
<h4>18. Admin Dashboard</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/18-admin-dashboard.png" alt="Admin Dashboard" width="900" />
</p>
<h4>19. Academic &amp; Course Management</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/19-admin-courses.png" alt="Admin Course Management" width="900" />
</p>
<h4>20. Append-Only Audit Log</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/20-admin-audit-log.png" alt="Admin Audit Log" width="900" />
</p>
<h4>21. System Monitoring (Resources, Traffic &amp; 5xx Errors)</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/21-admin-monitoring.png" alt="System Monitoring" width="900" />
</p>
<h4>22. Gemini AI Operations &amp; Quota</h4>
<p align="center">
  <img src="https://raw.githubusercontent.com/HoangGJinn/Project_Image/main/Hybrid_LMS/22-admin-gemini-ops.png" alt="Gemini AI Operations" width="900" />
</p>
</details>

## Monorepo Structure

```text
Hybrid-LMS/
├── lms-backend/          # NestJS Modular Monolith API server
├── lms-frontend/         # Student & Lecturer React SPA
├── lms-admin/            # Dedicated Admin Portal React SPA
├── deploy/               # Production Docker Compose & Nginx templates
├── docs/                 # Technical guidelines, testing, CI/CD, and integration docs
├── tests/perf/           # Grafana k6 load & latency testing scripts
└── .github/workflows/    # 6-stage CI/CD and production rollback workflows
```

* [Backend README](lms-backend/README.md) - role, libraries, `.env` variables, migrations, and scripts.
* [Frontend README](lms-frontend/README.md) - role, libraries, `.env` variables, and scripts.
* [Admin README](lms-admin/README.md) - role, libraries, `.env` variables, and scripts.

## Local Installation & Quick Start

### Prerequisites
* Git
* Node.js `>= 20`
* pnpm `>= 12`
* PostgreSQL 16
* Redis 7 (required for BullMQ background jobs calling Google Gemini)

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

Update `.env` with your PostgreSQL credentials, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS`, `REDIS_URL`, AWS S3 settings, and optional Gemini/Zalo keys (see [lms-backend/README.md](lms-backend/README.md) for the full variable list).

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

Running `migrations/002-seed.sql` inserts demo accounts for local testing:
* **Admin:** `admin@lms.edu.vn` (`lms-admin` on port `3001`)
* **Lecturers:** `teacher1` - `teacher5` (`lms-frontend` on port `3000`)
* **Students:** `student1` - `student10` (`lms-frontend` on port `3000`)

Verify build, linting, and tests in each app:
* **Backend (`lms-backend`):** `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`
* **Frontend (`lms-frontend`):** `pnpm typecheck`, `pnpm lint`, `pnpm check:arch`, `pnpm test`
* **Admin (`lms-admin`):** `pnpm typecheck`, `pnpm lint`, `pnpm test`

## Git Workflow

Branching and commit conventions are documented in [docs/git-strategy.md](docs/git-strategy.md):

* `master`: Production branch (protected). Changes enter via reviewed Pull Requests passing CI.
* `develop`: Integration branch for completed features before release.
* Working branches: Branch from `develop` using prefixes such as `feature/<name>`, `fix/<name>`, or `refactor/<name>`.
* Conventional Commits: `<type>(optional-scope): <short description>` using `feat`, `fix`, `refactor`, `test`, `docs`, or `chore`.
* Pull Requests: Every PR must pass automated lint, typecheck/build, test, and security scan checks on GitHub Actions before merging.

## Documentation

* [Git Strategy](docs/git-strategy.md) - Branching strategy, commit format, and PR review workflow.
* [Performance Testing (k6)](docs/performance-testing.md) - Load and latency benchmarking guide (`50 VUs`, `p95 < 500 ms`).
* [Production Deployment Guide](docs/deploy-guide.md) - AWS EC2, Nginx, CloudWatch Logs/Alarms, SNS, and UptimeRobot setup.
* [Gemini AI Integration](docs/gemini-integration.md) - BullMQ queue architecture, rate limits, fallback models, and data policy.

## Notes

* Never commit `.env` or `ca.pem` files to Git. Use each app's `.env.example` as a template.
* For Google Sign-In to work locally, add both `http://localhost:3000` and `http://localhost:3001` to Authorized JavaScript origins in Google Cloud Console.
* Refer to [lms-backend/README.md](lms-backend/README.md), [lms-frontend/README.md](lms-frontend/README.md), and [lms-admin/README.md](lms-admin/README.md) for the full environment variable reference of each application.

## License

This project is developed for educational and capstone purposes.
