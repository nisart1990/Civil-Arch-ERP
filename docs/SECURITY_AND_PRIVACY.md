# Security, Privacy & RBAC Matrix (`SECURITY_AND_PRIVACY.md`)

## 1. Security Architecture

- **Authentication:** `scrypt` password hashing (`timingSafeEqual`), short-lived HMAC-SHA256 JWT access tokens (15m), rotating refresh tokens stored as SHA-256 hashes in `user_sessions`, and RFC 6238 TOTP MFA (mandatory for privileged roles).
- **Encryption at Rest & Secrets:** MFA secrets encrypted via AES-256-GCM (`ENCRYPTION_KEY`); S3 documents encrypted at rest (SSE-S3 / KMS).
- **Backup & Disaster Recovery Strategy:** Automated daily PostgreSQL `pg_dump` / WAL archiving to geo-replicated S3 with 30-day retention, 7-day point-in-time recovery (PITR), and weekly restore verification drills.
- **Multi-Tenant Isolation:**
  - `company_id` extracted from verified JWT claims (never trusted solely from client body).
  - Prisma Client Extension automatically injects `where: { companyId }` on all tenant-scoped queries.
  - PostgreSQL Row-Level Security (RLS) planned as defense-in-depth for production.
- **File Security:** S3 buckets are private; access is granted only via 5-minute presigned URLs after RBAC + project membership verification.
- **Transport & Headers:** TLS 1.3, HSTS, strict CSP, CORS allowlist, and Redis-backed rate limiting on auth & upload endpoints.

---

## 2. Role & Permission Matrix

Legend: `C` = Create, `R` = Read, `U` = Update, `D` = Delete, `A` = Approve, `P` = Project-Scoped Only

| Module / Capability | Managing Director | Project Manager | Principal Architect | Quantity Surveyor | Site Engineer | Procurement / Store | Finance Controller | QA / Safety Officer | Client / Contractor Portal |
|---|---|---|---|---|---|---|---|---|---|
| **Company & RBAC Admin** | CRUD | R | — | — | — | — | R | — | — |
| **CRM & Clients** | CRUDA | R | R | R | — | — | R | — | — |
| **Projects & WBS** | CRUDA | CRU (P) | R (P) | R (P) | R (P) | R (P) | R | R (P) | R (Portal) |
| **Arch / CAD / BIM** | R | R (P) | CRUDA (P) | R (P) | R (P) | — | — | R (P) | R (Released) |
| **BOQ & Estimation** | R A | R A (P) | R (P) | CRUD (P) | R (P) | R (P) | R | — | — |
| **Tenders & Contracts** | CRUDA | R A (P) | — | CRU (P) | — | R | R A | — | R (Own WO) |
| **Site Ops & Labour** | R | R A (P) | — | R (P) | CRUD (P) | R (P) | R | R (P) | — |
| **Procurement & Inventory** | R A (>5L) | R A (P) | — | R | C (Indent) | CRUD | R A | — | — |
| **Finance, GST & Payroll** | R A | R (Project Cost) | — | C (RA Bill) | — | R (GRN) | CRUDA | — | R (Own Bills) |
| **Quality & Safety** | R | R (P) | — | — | CRU (P) | — | — | CRUDA (P) | — |
| **AI Agents & BI** | R A | R (P) | R (P) | R (P) | R (P) | R | R | R (P) | — |
