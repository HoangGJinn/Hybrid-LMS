# 🛡️ Hybrid LMS — Admin Portal (`lms-admin`)

Dedicated administration web application (SPA) for **Hybrid LMS**, built with **React 19**, **Vite 8**, and **TypeScript** exclusively for the `ADMIN` role.

For full project setup, architecture overview, and production links, see the [root README](../README.md).

## Role in the Project

* Serves system administrators on port `3001` (production: `https://admin.adalms.tech`).
* Uses an isolated `httpOnly` refresh cookie (`admin_refresh_token`) separate from the learning portal. Both password and Google SSO login are supported; non-`ADMIN` accounts are rejected with `403`.
* Organized into `src/core/` (API client, auth store, layouts, router helpers), `src/shared/` (reusable UI components, tables, modals, pagination, utilities), and **7 domain features**:
  `auth`, `dashboard`, `courses` (including bulk Excel import/export), `users` (lecturers and students), `audit` (append-only audit logs and Excel export), `monitoring` (live system health, traffic, and `5xx` errors), `gemini` (AI quota and token usage).

## Key Libraries

| Category | Packages |
| :--- | :--- |
| **Core & Routing** | `react`, `react-dom`, `vite`, `typescript`, `react-router` (v8) |
| **State & Data Fetching** | `@tanstack/react-query`, `zustand`, `axios` |
| **Styling & UI** | `tailwindcss`, `clsx`, `tailwind-merge`, `lucide-react`, `sonner` |
| **Import / Export** | `exceljs` |
| **Authentication** | `@react-oauth/google` |
| **Testing & Lint** | `vitest`, `@testing-library/react`, `@vitest/coverage-v8`, `jsdom`, `oxlint` |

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

> Add `http://localhost:3001` to **Authorized JavaScript origins** in Google Cloud Console for local Google Sign-In.

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Vite development server (`http://localhost:3001`). |
| `pnpm build` | Typecheck and build production bundle into `dist/`. |
| `pnpm preview` | Preview the production bundle locally. |
| `pnpm typecheck` | Run `tsc -b --noEmit` to validate TypeScript types. |
| `pnpm lint` | Run Oxlint with `--deny-warnings`. |
| `pnpm test` | Run unit and component tests via Vitest. |
| `pnpm test:cov` | Run tests with v8 coverage report. |
