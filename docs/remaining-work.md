# MoneyLog — Remaining work and completion plan

Version 2.0 (2026-12-12). Status after the six Final PRs merged to `staging` at `2609a19`.
Owners: **TK** = Tammathorn Kananurak, **CS** = Chakriwat Srivilai.

## 1. Feature and defect status

| Feature or item | Current status | Remaining action and reason | Owner / target |
|---|---|---|---|
| F-09–F-13 | Implemented and tested; PRs #46–#49 | None for staging. Release/deployment evidence is maintained in the deployment record. | — |
| F-16 FR-22 password change | Implemented and tested (PR #50; TEST-94–100) | None. | — |
| F-16 FR-21 admin creates user | Implemented and tested (PR #76; TEST-107–112; CI green) | None for staging. | — |
| F-15 monthly reports | Implemented and tested (PR #75; TEST-113–119; CI green) | None for staging. | — |
| F-17 NFR-12 sign-in rate limit | Implemented and tested (PR #78; TEST-120–122, 130; CI green) | None for staging. Limitation: in-memory count is per Cloud Run instance and resets on restart; with two instances limits can be independent. | — |
| F-17 NFR-10 performance | Local AC-87 measurement passed: 2,000 synthetic transactions, 50 requests per endpoint; p95 62.33 ms (`/api/summary`) and 38.60 ms (`/api/transactions`), target <500 ms (PR #80; CI green) | **PLANNED (v1.0.0 final run):** measure on Cloud Run after final deployment using the approved synthetic account. Never run the generator remotely. | CS / after final deploy |
| F-17 NFR-11 responsive/accessibility | TEST-127–129 pass for the measured pages; 42 checks pass on the completed page set (PR #79; CI green) | **Coverage gap:** Reports, the Admin new-user form and account-delete confirmation were not in that measurement. Verify those screens before claiming full NFR-11 coverage. | TK / v1.0.0 final run |
| DEF-02 (Issue #63) | Resolved by PR #77; TEST-123/124; CI green | None. | — |
| CR-07 Dependabot PR #29 | Deferred after v1.0.0 by PM decision 2026-12-12 to avoid a release-day CI change; no functional impact | Re-evaluate after release; merge only with green CI. | CS / after release |
| CR-09 Lab 6 UAT | Pending: no further finding beyond DEF-02 has been verified in the available record | Confirm whether partner UAT has additional findings; record each as DEF-xx if received. | TK + CS / when partner response is available |
| CR-10 / CR-L7-01 | Done; implemented and deployed in v0.3.0 (`acab132`); TEST-103–106 and regression run 46258824520 | None. Post-deploy checks are recorded in the Lab 7 report. | — |

## 2. Final verification still required

| Check | Status | Evidence or next step |
|---|---|---|
| Final release full-suite check (AC-89) | **PLANNED (v1.0.0 final run)** | Run the release verification script on the final release commit; do not treat PR CI as the final release-commit run. |
| NFR-10 Cloud Run measurement | **PLANNED (v1.0.0 final run)** | After deployment, run `python scripts/perf_smoke.py --allow-cloud-run` with `PERF_BASE_URL`, `PERF_EMAIL` and `PERF_PASSWORD` set in the shell for the approved synthetic account. |
| NFR-11 added-page coverage | Open coverage gap | Run the existing width, axe and keyboard checks on Reports, Admin new-user form, and account-delete confirmation. |
| CR-09 partner UAT closure | Pending external confirmation | Ask the partner team whether there are any findings beyond DEF-02; no additional finding is assumed. |
| CR-07 Dependabot maintenance | Deferred after v1.0.0 | Review PR #29 after release; no product impact. |

## 3. Version history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-26 | Initial completion plan. |
| 2.0 | 2026-12-12 | Replaced stale planned statuses with final PR evidence, named open verification work, documented NFR-12's instance-local limit and CR-07 deferral. |
