# MoneyLog

Personal Money and Expense Logging System, the CPE 334 group project (theme 7), Semester 1/2026.
Team: Tammathorn Kananurak (67070503489, @Tammathorn) and Chakriwat Srivilai (67070503407, @GusGusxz).
Documentation version 2.0 (2026-12-12); product/verification status is described for staging at
`2609a19`, and remaining release checks are called out explicitly below and in `docs/remaining-work.md`.

Users log payments and money received across cash, bank, credit-card, loan, income and expense
accounts. MoneyLog keeps balances, debt, income/expense and history correct. An administrator
controls who can sign in but cannot see anyone's money.

| Document | Path |
|---|---|
| SRS | `docs/srs.md` |
| Feature inventory / traceability | `docs/features.md`, `docs/traceability.md` |
| System-level SDS | `docs/system-sds.md` |
| Three-sprint plan | `docs/sprints/plan.md` |
| Sprint 1 contracts, STS, DoD, results | `docs/sprints/sprint-1/` |
| Sprint 2 contracts, STS, DoD, results | `docs/sprints/sprint-2/` |
| Sprint 3 contracts and STS (progress) | `docs/sprints/sprint-3/` |
| Change/defect register, remaining-work plan | `docs/change-register.md`, `docs/remaining-work.md` |
| Deployment (Docker, CI/CD, GCP) | `docs/labs/lab-05/deployment.md` |
| Lab 6 UAT plan | `docs/labs/lab-06/uat-plan.md` |

## Stack

Node 22+ for local development (Node 24 in the production image), Express 4, TypeScript, Prisma 5
and PostgreSQL 16 for the API. React 18 with Vite 6 for the UI. Staging includes monthly reports,
administrator-created users with a forced first password change, sign-in rate limiting, and the
DEF-02 account-delete confirmation. See the feature inventory and traceability matrix for status
and remaining verification gaps.
Vitest, Supertest, Testing Library and Playwright 1.63 for the tests.

## Local setup

Prerequisites: Node 22+, PostgreSQL 16, for example in Docker:

```bash
docker run --name moneylog-db -e POSTGRES_USER=YOUR_LOCAL_USER -e POSTGRES_PASSWORD=YOUR_LOCAL_PASSWORD \
  -e POSTGRES_DB=YOUR_LOCAL_DATABASE -p 5432:5432 -d postgres:16
```

```bash
cp server/.env.example server/.env        # then replace every CHANGE_ME with your own local value
npm install --prefix server
npm install --prefix client
npm install                               # Playwright (root)
cd server && npx prisma migrate deploy && npm run db:seed && cd ..
npm run build --prefix server
npm run build --prefix client
npm run dev --prefix server               # API on http://localhost:3000
npm run dev --prefix client               # UI on http://localhost:5173
```

To run the built API, use `npm run start --prefix server` after building and migrating. The Docker
Compose production-image path is `cp .env.example .env` (replace all placeholders) followed by
`docker compose up --build`; it runs migrations and seed before starting the app.

### Environment variables (`server/.env`, never committed)

| Variable | Example | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql://<user>:<password>@<host>:<port>/<database>?schema=public` | PostgreSQL connection |
| `PORT` | `3000` | API port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed `Origin` for writes (CSRF check) |
| `COOKIE_SECURE` | `false` | `true` behind HTTPS (Cloud Run) |
| `SERVE_CLIENT` | `false` | `true` in the Docker image: Express serves `client/dist` |
| `APP_COMMIT_SHA` | `local` | Commit shown by `/api/version` (set by the image build) |
| `ADMIN_PASSWORD` | `<local-admin-password-12+-chars>` | Seed only: password of `admin@moneylog.test` |
| `SEED_DEMO_DATA` | `true` | Seed only: also create the demo users |
| `DEMO_USER_PASSWORD` | `<local-demo-password-12+-chars>` | Seed only: password of the demo users |

Docker Compose also reads `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`,
`ADMIN_PASSWORD`, `SEED_DEMO_DATA` and `DEMO_USER_PASSWORD` from the root `.env` file. Set every
placeholder to a local value and never commit `.env`.

### Demo accounts (created by the seed, synthetic data)

| E-mail | Role | Notes |
|---|---|---|
| `admin@moneylog.test` | ADMIN | Users page only |
| `alice@moneylog.test` | USER | 10 seeded accounts, no transactions |
| `bob@moneylog.test` | USER | 10 seeded accounts, no transactions |
| `dave@moneylog.test` | USER | Disabled: cannot sign in |

The admin uses `ADMIN_PASSWORD`, and the demo users use `DEMO_USER_PASSWORD`. No real password is
stored in Git. Deployment to GCP follows `docs/labs/lab-05/deployment.md` and the approved release
pipeline; do not deploy from local setup commands.

### Performance check

For NFR-10, set `DATABASE_URL`, `PERF_EMAIL` and `PERF_PASSWORD` to an isolated local/test PostgreSQL database and a synthetic `@moneylog.test` account. Apply migrations first. The dedicated `db:seed:perf` command replaces only that marked synthetic account and refuses non-loopback or non-test database names. Start the API against the same local database, then run:

```bash
npm run db:seed:perf --prefix server
python scripts/perf_smoke.py
```

After the final deployment, set `PERF_BASE_URL` to the Cloud Run URL, and set `PERF_EMAIL` and `PERF_PASSWORD` for an approved synthetic account that already has 2,000 test transactions:

```powershell
$env:PERF_BASE_URL = "https://<Cloud Run service>.run.app"
python scripts/perf_smoke.py --allow-cloud-run
```

Never run `db:seed:perf` against Cloud Run or a production database.

## Tests

```bash
npm test --prefix server     # unit + API/DB tests; creates and seeds moneylog_test automatically
npm test --prefix client     # UI component tests
npx playwright test          # E2E: resets moneylog_e2e, starts API + UI itself
bash scripts/verify-release.sh   # builds + all suites, saves output with the commit id
```

If Playwright's browser is missing, run `npx playwright install chromium`.
E2E needs a `moneylog_e2e` database that the `moneylog` role can reset
(`CREATE DATABASE moneylog_e2e OWNER moneylog;`). Override it with `E2E_DATABASE_URL`.

## Workflow

Each Issue gets a branch `feature/<n>-<slug>` from `staging` (Sprint 1 used `sprint-1-staging`).
Its PR goes into `staging`; CI (`test-and-docker`) runs and the teammate reviews it. A release PR
merges `staging` into `main`, which the ruleset `protect-main` allows only with one approval and a
green `test-and-docker`. Every push to `main` builds the image, runs migrations, deploys to Cloud Run
and smoke-tests `/api/version` (`.github/workflows/deploy.yml`). The final-document staging baseline
is `2609a19` (2026-12-12). Releases: `v0.1.0` (Sprint 1), `v0.2.0` (Sprint 2 + Sprint 3 progress),
and `v0.3.0` (Lab 7 change).

### Docker

```bash
cp .env.example .env           # replace every placeholder with your own local values
docker compose up --build      # db + migrate/seed job + app on http://localhost:3000
```

## Documentation history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-14 | Initial project setup and usage notes. |
| 2.0 | 2026-12-12 | Updated staged features, setup/build/run/test/migrate/seed/deploy guidance and safe local placeholders for the final v1.0.0 documentation. |
