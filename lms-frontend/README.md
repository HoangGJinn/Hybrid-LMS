# 💻 Hybrid LMS — Learning Portal (`lms-frontend`)

Student and Lecturer web application (SPA) for **Hybrid LMS**, built with **React 19**, **Vite 8**, **TypeScript**, and a **Feature-Driven Architecture**.

For full project setup, architecture overview, and production links, see the [root README](../README.md).

## Role in the Project

* Serves both **Student** and **Lecturer** workflows on port `3000` (production: `https://adalms.tech`).
* Uses `src/core/` for shared infrastructure (Axios client, TanStack Query client, global Zustand stores, layouts, env config), `src/shared/` for domain-free UI components and helpers, and `src/features/` for **17 domain features**:
  `ai-generate`, `analytics`, `assignments`, `auth`, `calendar`, `courses`, `dashboard`, `documents`, `exams`, `grading`, `mastery`, `notifications`, `participants`, `quizzes`, `roadmap`, `theme`, `zalo`.
* Strictly separates server state (**TanStack Query v5**) from client state (**Zustand v5**). Detailed coding rules live in [docs/coding-standards.md](../docs/coding-standards.md).

## Key Libraries

| Category | Packages |
| :--- | :--- |
| **Core & Routing** | `react`, `react-dom`, `vite`, `typescript`, `react-router` (v7) |
| **State & Data Fetching** | `@tanstack/react-query`, `zustand`, `axios` |
| **Styling & UI** | `tailwindcss`, `@radix-ui/react-label`, `@radix-ui/react-slot`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `sonner` |
| **Charts & File Preview** | `recharts`, `pdfjs-dist`, `docx-preview`, `exceljs` |
| **Authentication** | `@react-oauth/google` |
| **Testing, Lint & Quality** | `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@vitest/coverage-v8`, `@playwright/test`, `eslint`, `eslint-plugin-react-hooks` |

## Environment Setup (`.env`)

Copy the template file and fill in your values:

```bash
pnpm install
cp .env.example .env
```

| Variable | Example | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:9595` | Backend API origin **without** the `/api` suffix. |
| `VITE_GOOGLE_CLIENT_ID` | `your-google-oauth-client-id` | Google OAuth 2.0 Web Client ID (must match the backend `GOOGLE_CLIENT_ID`). |
| `VITE_USE_MOCK` | `false` | Set `false` to connect to the live backend API, or `true` for standalone mock data mode. |
| `VITE_ZALO_BOT_NAME` | `BOT HCM-UTE` | Display name of the linked Zalo Bot shown in the student linking card. |
| `VITE_ZALO_BOT_LINK` | `https://zalo.me/...` | Optional direct link to open the Zalo Bot chat. |

> Add `http://localhost:3000` to **Authorized JavaScript origins** in Google Cloud Console for local Google Sign-In.

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Vite development server (`http://localhost:3000`). |
| `pnpm build` | Build production bundle into `dist/`. |
| `pnpm preview` | Preview the production bundle locally. |
| `pnpm typecheck` | Run `tsc --noEmit` across the project. |
| `pnpm lint` | Run ESLint with `--max-warnings 0` (including import-boundary rules). |
| `pnpm check:arch` | Verify feature layout, import cycles, and Zustand/env placement rules. |
| `pnpm test` | Run unit and component tests via Vitest. |
| `pnpm test:cov` | Run tests with v8 coverage report. |
| `pnpm test:integration` | Run frontend integration tests (`vitest.config.integration.ts`). |
| `pnpm test:e2e` | Run Playwright end-to-end tests (`e2e/`). |
