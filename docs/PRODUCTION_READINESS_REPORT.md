# Production Readiness Report — CivilArch ERP (`v0.1.0`)

## 1. Executive Summary & Go-Live Recommendation

**Overall Recommendation:** **CONDITIONAL GO — APPROVED FOR STAGING DEPLOYMENT; PRODUCTION GO PENDING LIVE INFRASTRUCTURE VALIDATION.**

All 12 phases of the Civil & Architecture Company Management System have been architected, implemented in a TypeScript monorepo (`@erp/shared-types`, `@erp/database`, `@erp/api`, `@erp/web`), compiled, typechecked, and verified by automated unit/domain test suites. Before cutting over live customer/financial traffic in Production, the remaining **live-infrastructure** gates (PostgreSQL migration run, k6 load testing, third-party penetration testing, and user acceptance training) must be signed off in Staging.

---

## 2. Automated Verification Evidence (Observed)

| Check | Scope | Result |
|---|---|---|
| **Monorepo Build (`pnpm build`)** | `@erp/shared-types`, `@erp/database`, `@erp/api` (NestJS), `@erp/web` (Next.js 15, 27 static routes) | **PASS** (4/4 packages) |
| **TypeScript (`pnpm typecheck`)** | `tsc --noEmit` across all 4 packages | **PASS** (4/4 packages) |
| **Security & Auth Tests** | `crypto.service.spec.ts` (scrypt, AES-256-GCM, TOTP MFA, `AuthGuard` cross-tenant spoofing, `RbacGuard`) | **PASS** (5/5) |
| **E2E Security Readiness** | `e2e-readiness.spec.ts` (JWT tampering, path traversal/XSS filename sanitization, AI prompt-injection/RAG isolation) | **PASS** (3/3) |
| **Planning & CPM** | `cpm.service.spec.ts` (FS/SS dependencies, float, critical path) | **PASS** (2/2) |
| **Drawing Workflow** | `drawing-workflow.service.spec.ts` (Draft→Checking→Revision→Approved→Issued→Superseded, file capabilities) | **PASS** (3/3) |
| **BOQ & Exact Decimal Math** | `boq-math.service.spec.ts` (BigInt-scaled QTO, GST rounding, Rate Analysis, Estimates) | **PASS** (4/4) |
| **Site Offline Sync** | `offline-sync.service.spec.ts` (Idempotency, version conflict, server-authoritative approval block) | **PASS** (4/4) |
| **Procurement & GRN Gate** | `inventory-policy.service.spec.ts` (Available stock, GRN inspection gate, BOQ-to-site reconciliation) | **PASS** (3/3) |
| **Finance, GST & Costing** | `accounting.service.spec.ts` (Double-entry balance, CGST/SGST vs IGST, subcontractor deductions, profitability) | **PASS** (4/4) |
| **HR Payroll & QA/Safety** | `hr-qa-safety.service.spec.ts` (Payslip math, human-only certification guard) | **PASS** (2/2) |
| **BIM 3D/4D/5D** | `bim.service.spec.ts` (500MB/format check, AABB clash pre-check, 5D estimator review gate) | **PASS** (3/3) |

---

## 3. Known Limitations & Pre-Production Gates

1. **Live Database & Redis Integration:** Current automated tests run against pure domain/security services without a live PostgreSQL/Redis instance. Run `prisma migrate deploy` and Supertest integration tests in Staging against Docker/managed PostgreSQL before Production cutover.
2. **CAD/BIM Native Desktop Formats:** `DWG`, `DXF`, `RVT`, and `SKP` are stored as controlled source files alongside `PDF`/`PNG` previews; native editing is not supported in-browser. Full mesh-level BIM clash detection requires a dedicated server-side `web-ifc`/`IfcOpenShell` worker or BCF import.
3. **External Integrations:** SMTP/SES email delivery, S3 presigned URLs, and Indian GST e-Invoicing GSP adapters require production API credentials and sandbox verification.
4. **Performance & Pentest:** Execute k6 concurrent-user load tests and external OWASP penetration testing in Staging prior to Production launch.

---

## 4. Deployment & Rollback Procedure

### Deployment Steps (Staging / Production)
1. Take a verified encrypted database backup: `./scripts/backup-db.sh`.
2. Run schema migrations: `pnpm --filter @erp/database exec prisma migrate deploy`.
3. Build and push container images (`apps/api/Dockerfile`, `apps/web/Dockerfile`) via `.github/workflows/ci-cd.yml`.
4. Verify `/api/v1/health/live` and `/api/v1/health/ready` return `200 OK`.

### Rollback Steps
1. Re-deploy the previous immutable Docker image tag for `apps/api` and `apps/web`.
2. If a schema migration caused regression, restore the pre-deployment encrypted snapshot using `./scripts/restore-db.sh <backup.sql.gz.enc>`.
3. Verify health endpoints and audit logs before re-enabling traffic.

---

## 5. Go-Live Sign-Off Checklist

- [x] All 12 phases implemented and compiling cleanly (`pnpm build`, `pnpm typecheck`)
- [x] Domain, financial, security, and governance unit tests passing (`36 passed`)
- [x] CI/CD workflow, Dockerfiles, and encrypted backup/restore scripts created
- [ ] Staging PostgreSQL migration & load test verified
- [ ] External OWASP security penetration test signed off
- [ ] Business owner & finance/tax specialist sign-off completed
