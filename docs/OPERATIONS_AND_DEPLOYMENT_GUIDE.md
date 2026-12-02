# Operations, Deployment & User Guide (`OPERATIONS_AND_DEPLOYMENT_GUIDE.md`)

## 1. Installation Guide (Local Development)

1. **Prerequisites:** Node.js `>= 20`, `pnpm >= 10`, Docker Desktop (for PostgreSQL 16, Redis 7, MinIO).
2. **Environment:** Copy `.env.example` to `.env` and configure `DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`, and `S3_*` keys.
3. **Start Infrastructure:** `pnpm docker:up`
4. **Install & Generate:** `pnpm install && pnpm db:generate`
5. **Run Migrations & Dev Servers:** `pnpm db:migrate && pnpm dev`
   - Web UI: `http://localhost:3000`
   - API & Swagger: `http://localhost:4000/api/v1` and `http://localhost:4000/api/docs`

---

## 2. Environments & CI/CD

- **Environments:** Development (`localhost`), Testing (CI ephemeral), Staging (`develop` branch), Production (`main` branch with manual approval gate in `.github/workflows/ci-cd.yml`).
- **Containers:** Multi-stage production builds in `apps/api/Dockerfile` and `apps/web/Dockerfile`.

---

## 3. Backup & Disaster Recovery Guide

- **Planning Targets:** RPO = 15 minutes (WAL archiving / frequent snapshots), RTO = 4 hours. *(Validate against cloud provider SLA before go-live.)*
- **Automated Backup:** `./scripts/backup-db.sh` creates a gzipped `pg_dump` encrypted with AES-256-CBC and enforces 30-day retention.
- **Restore:** `./scripts/restore-db.sh <path-to-backup.sql.gz.enc>` decrypts and restores into `DATABASE_URL`.

---

## 4. Monitoring & Troubleshooting

- **Health Probes:** `/api/v1/health/live` (liveness) and `/api/v1/health/ready` (readiness).
- **Audit & Security Monitoring:** Inspect `/admin/audit` for permission changes, login failures, and attendance/financial actions.
- **Common Issue — Windows `EPERM` on `prisma generate`:** Stop running `pnpm dev` (`apps/api`) before regenerating the Prisma Client so the Windows query engine DLL is not locked.

---

## 5. Admin & User Quick Reference

- **Company & RBAC Admin:** `/settings`, `/admin/branches`, `/admin/departments`, `/admin/users`, `/admin/roles`, `/admin/audit`, `/admin/notifications`
- **Commercial & Design:** `/crm`, `/clients`, `/proposals`, `/projects`, `/drawings`, `/boq`, `/bim`
- **Execution & Supply Chain:** `/site`, `/field` (Mobile Offline), `/procurement`
- **Finance, HR, QA/Safety & AI:** `/finance`, `/hr`, `/qa-safety`, `/ai`, `/portals`

---

## 6. Release Notes — `v0.1.0`

- Initial complete release covering Phases 01–12: Multi-tenant SaaS foundation, 21-role RBAC, CRM-to-Project conversion, CPM Gantt, Drawing GFC control, Decimal BOQ/QTO/Tenders, Offline Field Sync, GRN Inspection Gate, Double-Entry Accounting & GST, HRMS/Payroll, QA/Safety Human-Certification Controls, RBAC-governed AI Command Centre, Three.js 3D/4D/5D BIM Viewer, and Production Readiness tooling.
