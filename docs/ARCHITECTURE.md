# System Architecture (`ARCHITECTURE.md`)

## 1. Architectural Style

**Modular Monolith with Event-Driven Workers (Microservice-Ready).**  
Each of the 21 business domains lives in an isolated NestJS module with explicit public service interfaces and domain events—preventing cross-module database table coupling while avoiding premature distributed-systems overhead. Heavy compute workloads (IFC parsing, DWG preview, PDF report generation, AI agent pipelines) run asynchronously in BullMQ worker queues.

---

## 2. High-Level System Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        Web["Next.js Enterprise Web App"]
        Portal["Client & Contractor Portals"]
        Mobile["Mobile App (Phase 5+)"]
    end

    subgraph Edge["Edge / Gateway"]
        API_GW["API Gateway / Load Balancer (TLS, Rate Limit)"]
    end

    subgraph Core["NestJS Modular Monolith (apps/api)"]
        Auth["Auth & RBAC Guard"]
        Master["Shared Master Data"]
        Workflow["Approval & Workflow Engine"]
        Audit["Immutable Audit Service"]
        Notify["Notification Engine"]
        Modules["21 Domain Modules (CRM, Projects, BOQ, Site, Finance, etc.)"]
        AI["AI Orchestrator & Guardrails"]
    end

    subgraph Async["Background Workers (BullMQ)"]
        DocWorker["CAD/BIM & PDF Worker"]
        AIWorker["AI Agent Worker"]
        NotifWorker["Email/SMS/Push Worker"]
    end

    subgraph Data["Data & Storage Layer"]
        PG[("PostgreSQL 16 (Multi-Tenant + RLS)")]
        Redis[("Redis 7 (Cache, Queues, Pub/Sub)")]
        S3[("S3 / MinIO (Drawings, BIM, Photos)")]
    end

    Clients --> API_GW
    API_GW --> Auth
    Auth --> Modules
    Modules --> Master
    Modules --> Workflow
    Modules --> Audit
    Modules --> Notify
    Modules --> AI
    Modules --> PG
    Modules --> Redis
    Modules --> S3
    Redis --> Async
    Async --> PG
    Async --> S3
```

---

## 3. Module Dependency Diagram

```mermaid
flowchart LR
    Core["Core Platform (Auth, RBAC, Tenant, Audit, Workflow, DMS, Notifications)"]
    Master["Master Data (Parties, Materials, UoM, Cost Codes, GST/Tax)"]

    CRM["1. CRM"] --> Core
    PM["2. Project Mgmt"] --> Core
    PM --> Master
    CRM --> PM

    Arch["3. Arch & Eng"] --> PM
    CAD["4. CAD & Drawings"] --> Arch
    BIM["5. BIM Mgmt"] --> CAD

    BOQ["6. BOQ & Estimation"] --> PM
    BOQ --> Master
    BOQ -.->|"5D Element Map"| BIM

    Tender["7. Tender & Contracts"] --> BOQ
    Site["8. Site Ops (DPR)"] --> PM
    Labour["9. Labour & Attendance"] --> Site
    Proc["10. Procurement"] --> BOQ
    Proc --> Master
    Inv["11. Inventory & Stores"] --> Proc
    Inv --> Site

    QA["15. Quality"] --> Site
    Safety["16. Safety"] --> Site
    Handover["19. Handover & DLP"] --> PM
    Handover --> QA

    Fin["12. Finance & Accounting"] --> Core
    Fin --> Tax["13. GST & Tax"]
    Fin --> Tender
    Fin --> Proc
    HR["14. HR & Payroll"] --> Fin
    HR --> Labour

    Portals["18. Client & Contractor Portals"] --> PM
    Portals --> CAD
    Portals --> Fin

    BI["21. BI & Reporting"] --> Fin
    BI --> PM
    AI["20. AI Agents"] --> Core
    AI --> BOQ
    AI --> Site
    AI --> BI
```

---

## 4. Cross-Cutting Platform Services

1. **Shared Master-Data Services:** Centralized Units of Measurement (UoM), Material Catalog, SOR/Rate Libraries, Cost Codes, Holidays/Calendars, and Tax/HSN Masters shared across BOQ, Procurement, Inventory, and Finance.
2. **Authentication & RBAC:** JWT access tokens (15m) + rotating refresh tokens (7d), role templates + granular `module:resource:action` permissions + project-level membership scoping.
3. **Approval / Workflow Engine:** Configurable state machines (Draft → Submitted → L1 Review → L2 Approved / Rejected) supporting amount-based thresholds (e.g., PO > ₹5L requires Director approval).
4. **Document Management (DMS):** S3 presigned URLs, SHA-256 deduplication, version trees, and entity-polymorphic attachments (`entity_type`, `entity_id`).
5. **Notification Engine:** In-app WebSocket feed, email, and webhook/SMS adapters driven by domain events.
6. **Audit System:** Append-only `audit_logs` capturing `actor_id`, `company_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip_address`, and `timestamp`.
7. **Integration Framework:** Outbound webhooks with HMAC signatures + retry queues, plus pluggable adapters for Accounting (Tally/Zoho), Biometric devices, and E-Invoice GSPs.
