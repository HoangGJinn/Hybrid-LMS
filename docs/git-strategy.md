# Git Workflow & Branching Strategy

Hybrid LMS uses a simplified GitFlow model with two protected branches (`master` and `develop`) and short-lived working branches.

## 1. Branches

- `master`: Production branch used for deployment and release tags (`v*.*.*`). Receives code via Pull Requests from `develop` (or `hotfix/*` for urgent production fixes).
- `develop`: Integration branch where completed features are merged and verified together.
- `feature/<name>`, `fix/<name>`, `refactor/<name>`, `chore/<name>`: Working branches created from `develop` using lowercase kebab-case names (for example `feature/exam-autosave`, `fix/gradebook-filter`). Deleted after merging.

## 2. Commit Format

Use Conventional Commits:

```text
<type>(optional-scope): <short description>
```

Common types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.

Examples:
```text
feat(exam): add autosave recovery on page reload
fix(frontend): fix back to course link in exam lobby
test(backend): add unit tests for refresh token rotation
```

## 3. Daily Workflow

1. Pull the latest `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   ```
2. Create a working branch:
   ```bash
   git checkout -b feature/my-task
   ```
3. Commit changes in small, clear steps and sync with `develop` before pushing:
   ```bash
   git pull origin develop
   git push -u origin feature/my-task
   ```
4. Open a Pull Request into `develop`, wait for CI checks to pass and at least one teammate review, then merge using **Squash and Merge**.

## 4. Checks Before Merging

Run local checks before opening a PR:
- Frontend (`lms-frontend`): `pnpm typecheck`, `pnpm lint`, `pnpm check:arch`, `pnpm test`
- Backend (`lms-backend`): `pnpm lint`, `pnpm build`, `pnpm test`
- Admin (`lms-admin`): `pnpm typecheck`, `pnpm lint`, `pnpm test`

GitHub Actions (`.github/workflows/ci-cd.yml`) enforces four required CI stages on every PR:
1. `1. Lint & Static Analysis` (TypeScript, ESLint, Oxlint, architecture boundaries)
2. `2. Build`
3. `3. Test` (unit, backend API, and integration tests)
4. `4. Security & Dependency Scan` (Gitleaks and Trivy FS)

Pushes to `master` or tags `v*.*.*` continue to Docker packaging, Trivy image scanning, and deployment to EC2 and S3/CloudFront.

## 5. Team Rules

- Do not push directly to `master` or `develop`.
- Never commit `.env`, `ca.pem`, or credentials; update `.env.example` when adding new environment variables.
- Do not bypass required reviews or failing CI checks.
