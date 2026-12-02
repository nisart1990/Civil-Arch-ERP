# Technical Requirements Document (TRD)

## 1. Technology Stack Evaluation & Selection

Since repository inspection confirmed a greenfield workspace (`C:\Users\nisar\.gemini\antigravity\scratch`), the following production-grade TypeScript monorepo stack is selected:

| Layer | Technology | Rationale |
|---|---|---|
| **Monorepo** | `pnpm` Workspaces + `Turborepo` | Fast incremental builds, shared TypeScript types/schemas across frontend, backend, and workers. |
| **Frontend** | Next.js (App Router), React 19, TypeScript | SSR/RSC performance, clean route-group separation (auth, app workspace, portals), strong ecosystem. |
| **UI & Styling** | Tailwind CSS + shadcn/ui + Lucide Icons | Accessible, customizable enterprise component primitives without runtime CSS-in-JS overhead. |
| **3D / BIM** | Three.js + That Open Engine (`@thatopen/components`, `web-ifc`) | Industry-standard open-source IFC parsing and 3D WebGL rendering in-browser. |
| **Backend API** | NestJS (Node.js 20+, TypeScript) | Enforces modular architecture, dependency injection, guards/interceptors, OpenAPI generation, and easy microservice extraction later. |
| **Database & ORM** | PostgreSQL 16 + Prisma ORM | Strong relational integrity for accounting/BOQ/WBS, JSONB for flexible metadata/GST rules, Prisma type safety. |
| **Cache & Queues** | Redis 7 + BullMQ | Distributed caching, rate limiting, WebSocket pub/sub, and reliable background jobs (BIM, PDF, AI, notifications). |
| **Object Storage** | S3-compatible (MinIO local / AWS S3 or Cloudflare R2 prod) | Scalable storage for large DWG, IFC, PDF, and site photos using presigned upload/download URLs. |
| **Mobile (Phase 5+)** | React Native (Expo) | Shared TypeScript domain contracts with offline-first SQLite sync for remote construction sites. |
| **Testing** | Vitest / Jest, Supertest, Playwright | Fast unit tests, API integration tests against Postgres/Redis, and E2E browser verification. |
| **CI/CD & Infra** | Docker, Docker Compose, GitHub Actions | Reproducible local dev environment and automated build/lint/test/deploy pipelines. |

---

## 2. Monorepo Directory Structure

```text
civil-arch-erp/
├── apps/
│   ├── web/                 # Next.js App Router (Enterprise UI, Dashboards, Portals, BIM Viewer)
│   └── api/                 # NestJS Modular Monolith API + BullMQ Workers
├── packages/
│   ├── database/            # Prisma schema, migrations, seed scripts, tenant-aware client
│   ├── shared-types/        # Shared DTOs, enums, Zod validation schemas, RBAC permission constants
│   └── ui/                  # Shared UI primitives & design tokens (optional/future extraction)
├── docs/                    # Architecture, PRD, TRD, DB, API, Workflows, Security, AI, Tests
├── docker-compose.yml       # PostgreSQL 16, Redis 7, MinIO
├── turbo.json
└── pnpm-workspace.yaml
```

---

## 3. Core Platform Technical Requirements

1. **Multi-Company SaaS Isolation:**
   - Every tenant-owned table includes `company_id UUID NOT NULL`.
   - NestJS `TenantContextInterceptor` extracts `company_id` from authenticated JWT/header and enforces it at the Prisma query layer (via Prisma Client Extensions) and PostgreSQL RLS policies in production.
2. **Idempotency & Concurrency:**
   - Financial postings, RA bills, PO approvals, and GRNs require `Idempotency-Key` headers and optimistic locking (`version INT`) to prevent double-posting.
3. **File Handling Pipeline:**
   - Direct-to-S3 presigned PUT URLs (max 500MB for IFC/CAD); API never proxies large binary streams.
   - Post-upload webhook/job triggers antivirus scan, checksum verification (SHA-256), and thumbnail/IFC metadata extraction.
4. **Observability:**
   - Structured JSON logging (Pino) with `correlationId`, `companyId`, and `userId`.
   - Health endpoints (`/health/live`, `/health/ready`) checking Postgres, Redis, and S3 connectivity.
