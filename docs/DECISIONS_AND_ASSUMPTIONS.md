# Decisions, Assumptions & Technical Risk Register (`DECISIONS_AND_ASSUMPTIONS.md`)

## 1. Architectural Decisions (ADRs)

| ID | Decision | Rationale |
|---|---|---|
| **ADR-001** | **Modular Monolith (NestJS) over Microservices** | Enables rapid feature delivery across 21 tightly-related ERP domains with ACID transactions, while keeping module boundaries clean for future extraction. |
| **ADR-002** | **PostgreSQL + Prisma with `company_id` Isolation** | Superior relational integrity for double-entry accounting, BOQ hierarchies, and WBS trees compared to NoSQL; simpler ops than database-per-tenant at early scale. |
| **ADR-003** | **Direct-to-S3 Presigned Uploads** | CAD/IFC files reach 100–500MB; bypassing the Node.js API server prevents memory exhaustion and keeps API latency low. |
| **ADR-004** | **That Open Engine (`@thatopen/components`) + Three.js for BIM** | Open-source, browser-native IFC viewing without expensive proprietary Autodesk APS licensing for core inspection. |

---

## 2. Key Assumptions

- Primary initial tax jurisdiction is **India (GST: CGST/SGST/IGST, HSN/SAC, TDS, PF/ESI)**, designed with an abstract `TaxEngine` interface so GCC/US/UK VAT rules can be added later.
- Site mobile offline-first app (React Native) will be built in Phase 5 after core web APIs stabilize.

---

## 3. Technical Risk Register

| Risk | Severity | Likelihood | Mitigation |
|---|---|---|---|
| **Cross-tenant data leak via missing `company_id` filter** | Critical | Medium | Enforce Prisma Client Extension + automated integration tests asserting tenant isolation on every endpoint. |
| **Large IFC/BIM files crashing browser tab** | High | Medium | Stream/chunk geometry via `web-ifc` WebWorkers; generate lightweight server-side metadata & LOD thumbnails in BullMQ. |
| **Financial double-posting on flaky site networks** | High | High | Mandatory `Idempotency-Key` header + database unique constraints + optimistic locking (`version`). |
| **Scope creep across 21 modules delaying MVP** | High | High | Strict phased roadmap; Phase 01 locks foundation, Phases 02–06 ship vertical business slices. |
| **AI hallucination in BOQ rates or contract clauses** | Medium | High | Strict HITL approval gates; AI only outputs structured drafts with source citations and confidence scores. |
