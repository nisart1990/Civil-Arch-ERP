# Implementation Status & Development Roadmap (`IMPLEMENTATION_STATUS.md`)

## 1. Current Status (Phase 02 — Platform Foundation, Auth & RBAC Completed)

- **Completed in Phase 01:** Monorepo, 11 architecture/product docs, core DB/UI shell.
- **Completed in Phase 02:**
  - **Company Management:** Multi-company profile, branding, GSTIN/PAN/TAN, branches, departments, teams, cost centres, financial years, and numbering series.
  - **User Management & MFA:** Invitations, activation/deactivation, password reset, RFC 6238 TOTP MFA, device session revocation, login history, and employee linking.
  - **21 Roles & 11-Action RBAC:** System roles (`SUPER_ADMIN` through `CONTRACTOR`), 11 granular permission actions, and Company/Branch/Department/Project scoping.
  - **Shared Services & Security:** Audit logs, notification engine & preferences, email outbox foundation, S3 presigned storage foundation, approval engine, background job logs, global search, numbering service, activity timeline, rate limiting, and AES-256-GCM encryption.
- **Completed in Phase 03 (CRM, Clients, Proposals & Project Planning):**
  - **CRM & Clients:** Lead pipeline, source/assignment/qualification, follow-ups & site visits, client profiles with GSTIN & permission-gated balances, and 1-click Lead → Proposal conversion.
  - **Proposal Management:** Versioned proposals, scope/inclusions/exclusions/assumptions, preliminary estimates, approval workflow, PDF print view, and 1-click Proposal → Project conversion.
  - **Project Planning & Collaboration:** WBS hierarchy, task dependencies (`FS/SS/FF/SF`), Critical Path Method (`CpmService`) forward/backward pass, baseline snapshots, Gantt chart UI, and Discussions, MoM, RFIs, Issues, Risks, Decisions, and Change Requests.
- **Completed in Phase 04 (Architecture, Engineering & Drawing Management):**
  - **Drawing Register & Disciplines:** 10 built-in + custom disciplines, floor/zone/package metadata, author/checker/approver tracking.
  - **Controlled File Management:** Separates original source files (`DWG`, `DXF`, `RVT`, `SKP`, `IFC`, `OBJ`, `STL`, `GLB`, `GLTF`) from generated `PDF`/`PNG`/`JPG` previews with explicit capability validation (no unimplemented native CAD/Revit/SketchUp editing claims).
  - **Approval Workflow & Site Controls:** State-machine transitions (`Draft` → `Internal Checking` → `Revision Required` → `Approved` → `Issued` → `Superseded`, plus reject/withdraw/resubmit), auto-superseding prior issued revisions, transmittals, RFI linkage, and Site GFC Active / Obsolete drawing locks.
- **Completed in Phase 05 (BOQ, Quantity Take-Off, Estimation & Tendering):**
  - **Exact Decimal BOQ & QTO:** Fixed-point BigInt-scaled `BoqMathService` (`LENGTH`, `AREA`, `VOLUME`, `WEIGHT`, `COUNT`), immutable approved BOQ version locking, and mandatory estimator review gate for AI-extracted BOQ items.
  - **Rate Analysis & Estimates:** Material/labour/equipment/transport + wastage, overheads, profit, location factor, contingency/escalation estimates, and 1-click conversion into a controlled Contract BOQ.
  - **Tenders, Contracts & Measurement Book:** Bidder comparative statements, contract retention/advance/variations/claims, and Measurement Book (MB) verification register.
- **Completed in Phase 06 (Site Operations, DPR & Mobile Field Management):**
  - **Site Operations & DPR:** Multi-site zones, site diary & instructions, full 14-field Daily Progress Report (DPR) with server-authoritative approval.
  - **Labour & Equipment:** Worker registration, shift/overtime muster roll, equipment utilization, fuel logs, and breakdown tracking.
  - **Mobile-First Field & Offline Sync:** Offline draft queue (`localStorage` + `OfflineSyncRecord`), `clientMutationId` duplicate prevention, version conflict detection, and server-authoritative rejection of offline approvals/financial postings (`/field` and `/site`).
- **Completed in Phase 07 (Procurement, Vendors & Inventory Management):**
  - **Vendors & Material Master:** Encrypted/restricted vendor bank details, GSTIN, ratings, material master with alternatives, HSN, and reorder levels.
  - **Procurement & GRN Inspection Gate:** Material requisitions, stock availability (`current - reserved`), RFQs/quotations, POs, and `InventoryPolicyService` blocking stock credit until GRN inspection passes.
  - **Traceable Stock Ledger & Reconciliation:** `StockLedgerEntry` for all movements (GRN, issue, return, consumption, wastage, transfer, adjustment) and BOQ-to-site reconciliation (`/procurement`).
- **Completed in Phase 08 (Finance, Accounting, GST & Project Costing):**
  - **Double-Entry Accounting:** `ChartOfAccount`, `JournalEntry` (immutable once posted; reversals create contra entries), `AccountingService.validateBalancedJournal`, and Trial Balance drill-down.
  - **Billing & GST:** Client RA bills/tax invoices, subcontractor RA bills (retention, advance recovery, TDS), immutable `taxSnapshotJson` on invoices, and configurable `CGST/SGST` vs `IGST` rules.
  - **Banking, Costing & RBAC:** Bank/cash reconciliation, Project Costing (original/revised budget, committed, actual, accruals, forecast, margin), and isolated Cashier/Accountant/Finance Manager permissions (`/finance`).
- **Completed in Phase 09 (HRMS, Payroll, Quality & Safety Management):**
  - **HRMS & Employee Payroll:** Employee master (with protected salary/bank fields), audited attendance corrections, and `EMPLOYEE_PAYROLL` runs strictly separated from contractor/subcontractor billing (`/hr`).
  - **Quality, Safety & Compliance:** ITP inspections, NCRs with root-cause CAPA, Permits to Work (PTW), incidents/TBT, statutory compliance expiry register, and server-side `assertHumanSpecialistCertification` blocking AI from certifying quality or safety (`/qa-safety`).
- **Completed in Phase 10 (AI Agents & Enterprise Automation):**
  - **AI Gateway, Cost & Model Config:** `AiModelConfig`, `AiPromptTemplate`, `AiExecutionLog` (tokens, cost, status), and `AutomationRule`/`AutomationExecutionLog`.
  - **Permission-Aware RAG & 13 Specialized Agents:** `AiGovernanceService.filterAuthorizedRagSources` enforces tenant + RBAC scoping before retrieval; supports all 13 domain agents.
  - **Approval Governance & Automation:** High-risk actions (payments, payroll, contracts, high-value purchases, design/safety certification, legal/statutory, deletions) strictly require human approval; Material Request → Inventory/Procurement → Budget → Approver pipeline (`/ai`).
- **Completed in Phase 11 (BIM Viewer, Model Coordination, 4D/5D & Digital Twin):**
  - **BIM Repository & 3D Viewer:** `BimModel` (500MB limit, queued parsing), `BimElement`, `BimViewpoint`, and interactive Three.js WebGL 3D viewer with OrbitControls, raycast selection, discipline visibility toggles, and saved viewpoints (`/bim`).
  - **Coordination & AABB Clash Check:** `BimService.detectAabbClashes` for cross-discipline bounding-box hard/clearance overlaps and `BimCoordinationIssue` tracking.
  - **4D/5D & Digital Twin:** 4D schedule phase slider, 5D BOQ cost linkage with mandatory estimator review gate (`isQtyReviewedByEstimator`), and `DigitalTwinAsset` warranty/maintenance registry.
- **Completed in Phase 12 (Production Readiness, Security, Testing & Deployment):**
  - **CI/CD, Containers & DR:** `.github/workflows/ci-cd.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `scripts/backup-db.sh`, `scripts/restore-db.sh`.
  - **External Portals & Handover:** `/portals` (Client Portal, Contractor Portal, Handover & DLP).
  - **Readiness & Operations Docs:** `docs/PRODUCTION_READINESS_REPORT.md`, `docs/OPERATIONS_AND_DEPLOYMENT_GUIDE.md`, and `apps/api/src/e2e-readiness.spec.ts`.
  - **Administration UI:** `/settings`, `/admin/branches`, `/admin/departments`, `/admin/users`, `/admin/roles`, `/admin/audit`, and `/admin/notifications`.

---

## 2. Phased Development Roadmap

| Phase | Focus Area | Key Modules Delivered |
|---|---|---|
| **Phase 01 (Current)** | **Master Discovery, Architecture & Shell** | Monorepo, 11 Docs, Core DB/RBAC/Audit/Workflow foundation, Enterprise UI Shell |
| **Phase 02** | **Pre-Construction & Design** | CRM & Clients, Project Management (WBS/Gantt), Arch & Eng (RFI/Submittals), CAD/Drawings |
| **Phase 03** | **Estimation, Contracts & BIM** | BOQ & Estimation, Tender & Contracts, BIM 3D Viewer & 5D BOQ Mapping |
| **Phase 04** | **Site Execution & Supply Chain** | Site Ops (DPR), Labour & Attendance, Procurement & Vendors, Inventory & Stores |
| **Phase 05** | **Finance, Compliance & Mobile** | Finance & Accounting, GST & Tax, HR & Payroll, Quality & Safety, React Native Site App |
| **Phase 06** | **Portals, Handover, AI & BI** | Client/Contractor Portals, Handover & DLP, AI Agents, Executive BI & Reporting |
