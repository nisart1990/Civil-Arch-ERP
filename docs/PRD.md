# Product Requirements Document (PRD) — Civil & Architecture Company Management System

## 1. Executive Summary & Vision

**Product Name:** CivilArch ERP (Multi-Tenant Civil & Architecture Company Management System)  
**Target Users:** Civil engineering contractors, architecture studios, EPC (Engineering, Procurement, Construction) firms, PMC (Project Management Consultancy) agencies, real estate developers, subcontractors, and clients.  
**Core Problem:** Civil and architectural firms currently stitch together disconnected tools (Excel for BOQ, AutoCAD/Revit files in shared drives, WhatsApp for site updates, Tally/QuickBooks for accounting, and manual registers for labour attendance and safety). This causes cost overruns, drawing version mismatches, delayed RA (Running Account) billing, compliance gaps, and zero real-time visibility across sites.

**Vision:** A unified, multi-tenant SaaS ERP engineered specifically for the built environment—connecting design (CAD/BIM), estimation (BOQ/Tenders), execution (Site Ops/Labour/Quality/Safety), supply chain (Procurement/Inventory), and financials (Accounting/GST/Payroll) with embedded AI automation and client/contractor portals.

---

## 2. Target Personas & Role Matrix

| Persona | Primary Goals | Key Modules Used |
|---|---|---|
| **Managing Director / Owner** | Portfolio profitability, cash flow, risk alerts, approvals | BI & Reporting, Finance, Projects, CRM |
| **Project Manager (PM)** | Schedule adherence, WBS, RA billing, resource allocation | Project Management, Site Ops, BOQ, Procurement |
| **Principal Architect / Design Lead** | Concept-to-GFC drawing lifecycle, RFI resolution, BIM coordination | Architecture & Eng, CAD/Drawings, BIM, Documents |
| **Quantity Surveyor (QS) / Estimator** | Accurate BOQ, rate analysis, tender bidding, subcontractor billing | BOQ & Estimation, Tender & Contract, Finance |
| **Site Engineer / Supervisor** | Daily Progress Reports (DPR), labour attendance, material indents | Site Ops, Labour, Inventory, Quality, Safety |
| **Procurement & Store Manager** | Vendor RFQs, POs, GRNs, stock ledger, material reconciliation | Procurement & Vendors, Inventory & Stores |
| **Finance & Tax Controller** | General ledger, AP/AR, RA bills, GST/TDS compliance, payroll | Finance & Accounting, GST & Tax, HR & Payroll |
| **QA/QC & Safety Officer** | Inspection checklists, NCRs, toolbox talks, incident reporting | Quality Management, Safety Management |
| **Client / External Consultant** | Milestone tracking, drawing sign-offs, invoice/payment visibility | Client & Contractor Portals |

---

## 3. Complete Product Scope (21 Functional Modules)

1. **CRM & Client Management:** Lead pipeline, site visit logs, client profiles, proposal tracking, inquiry-to-project conversion.
2. **Project Management:** WBS, Gantt/CPM scheduling, milestones, baseline vs. actual tracking, resource allocation, project workspaces.
3. **Architecture & Engineering:** Design brief management, concept/schematic/DD/GFC stages, RFI (Request for Information) & submittal workflows, design review comments.
4. **CAD & Drawing Management:** DWG/DXF/PDF upload, revision control (R0, R1, GFC, As-Built), transmittals, markup/redlining, superseded drawing locks.
5. **BIM Management:** IFC model ingestion, 3D viewer (Three.js / That Open Engine), element property inspection, clash issue linking, 4D/5D BOQ element mapping.
6. **BOQ & Estimation:** Hierarchical BOQ builder, rate analysis (material/labour/machinery), SOR (Schedule of Rates) library, versioned cost estimates.
7. **Tender & Contract Management:** Tender evaluation, bid comparison, LOI/WO issuance, contract clauses, retention money, bank guarantees, variation orders.
8. **Site Operations:** Daily Progress Reports (DPR), site diary, hindrance register, weather/equipment logs, photo/geo-tagged evidence, material indents.
9. **Labour & Attendance:** Contractor/daily-wage muster roll, biometric/GPS shift check-in, overtime, gang productivity, wage sheet generation.
10. **Procurement & Vendors:** Vendor empanelment & KYC, material requisitions, RFQ & comparative statements, Purchase Orders (PO), three-way matching.
11. **Inventory & Stores:** Multi-site warehouses, Goods Receipt Notes (GRN), material issue slips, inter-site transfers, stock valuation (FIFO/Weighted Avg), min-stock alerts.
12. **Finance & Accounting:** Multi-company Chart of Accounts, Project Costing, RA Bills (Client & Subcontractor), AP/AR, bank reconciliation, cash-flow forecasting.
13. **GST & Taxation Configuration:** Configurable GSTINs, HSN/SAC codes, CGST/SGST/IGST rules, TDS deductions, e-Invoicing/GSTR-1/2B/3B export readiness.
14. **HR & Payroll:** Employee master, site/office attendance, leave management, salary structures, PF/ESI/PT statutory deductions, payslips.
15. **Quality Management:** ITP (Inspection & Test Plans), checklists (cube testing, slump, rebar), Non-Conformance Reports (NCR), root-cause & closure tracking.
16. **Safety Management:** Permit to Work (PTW), Toolbox Talks (TBT), PPE issuance, incident/near-miss reporting, safety audit scores.
17. **Document Management:** Centralized DMS with folder taxonomy, metadata tagging, version history, retention policies, access control.
18. **Client & Contractor Portals:** External scoped logins for clients (progress, drawings, bills) and subcontractors (work orders, RA bill submission, compliance docs).
19. **Project Handover & Maintenance:** Snag list / punch list, commissioning certificates, O&M manuals, DLP (Defect Liability Period) tracking, AMC tickets.
20. **AI Agents & Automation:** BOQ extraction assistance, DPR summarization, schedule/cost overrun anomaly detection, RFI drafting, natural-language BI queries (all human-in-the-loop).
21. **Business Intelligence & Reporting:** Executive KPIs, project S-curves, cost-to-complete (ETC/EAC), vendor performance, GST/tax summaries, scheduled PDF/Excel exports.

---

## 4. Non-Functional Requirements

- **Multi-Tenancy:** Strict tenant isolation per company (`company_id`), supporting multiple subsidiaries/branches per tenant.
- **Performance:** P95 API latency < 250ms for standard CRUD; async background processing for BIM/CAD/PDF/AI jobs.
- **Availability:** 99.9% uptime SLA target; zero-downtime rolling deployments.
- **Auditability:** Immutable audit trail for financial, approval, drawing revision, and permission changes.
- **Security:** RBAC + project-scoped ACLs, JWT + refresh token rotation, TLS 1.3, encrypted secrets, signed S3 URLs.
- **Accessibility & Responsiveness:** WCAG 2.1 AA compliance for core UI; desktop-first workspace with responsive tablet/mobile views for site teams.
