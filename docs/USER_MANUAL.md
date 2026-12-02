# CivilArch ERP — Complete User Manual

Welcome to **CivilArch ERP**, the multi-tenant Civil & Architecture Company Management System. This manual walks you through every module with step-by-step instructions and live screenshots.

---

## 1. Getting Started & Signing In

1. Open **`http://localhost:3000/login`** in your browser.
2. **Existing Workspace:** Enter your **Company Workspace Slug** (e.g., `apex-infra`), **Email** (`admin@apexinfra.in`), and **Password** (`Admin@1234`), then click **Sign In to Workspace**.
3. **New Company Onboarding:** Click **Register Company**, enter your Company Name, Workspace Slug, optional GSTIN, Admin Name, Email, and Password (min 8 characters), and click **Create Company & Sign In**.

---

## 2. Executive & Role-Based Dashboard (`/`)

- Use the **Role Switcher** in the top bar to preview KPIs tailored to each role.
- Press **`Ctrl+K`** anywhere to open **Global Search** across live projects, users, branches, and all ERP modules.

![Executive and Role-Based Dashboard](./screenshots/01_dashboard.png)

---

## 3. CRM, Clients & Proposals (`/crm`, `/clients`, `/proposals`)

1. Open **CRM & Lead Pipeline** (`/crm`) and click **New Lead** to record an inquiry.
2. Click **Next Stage** to advance a lead or **To Proposal** to convert it into a Proposal without duplicate entry.
3. Open **Proposals** (`/proposals`) to **Approve** and **Convert to Project**.

![CRM and Lead Pipeline](./screenshots/02_crm.png)

---

## 4. Project Workspace, WBS & Collaboration (`/projects`)

- Create projects, add WBS tasks, click **Recalculate CPM** for critical-path scheduling, **Save Baseline**, and manage Discussions, RFIs, Issues, Risks, and Change Requests.

![Project Workspace and WBS](./screenshots/03_projects.png)

---

## 5. Architecture, Engineering & Drawing Control (`/drawings`)

- Upload drawings with controlled source (`DWG`/`DXF`/`RVT`/`SKP`/`PDF`) vs. preview files, run the approval workflow (`Submit for Check` → `Approve` → `Issue GFC`), and toggle **Site GFC Active Only** to prevent obsolete sheet usage.

![Architecture and Drawing Control](./screenshots/04_drawings.png)

---

## 6. BOQ, QTO, Estimation & Tendering (`/boq`)

- Build decimal-exact BOQs, confirm AI-extracted items, **Approve & Lock** versions, and use QTO, Rate Analysis, Estimates, Tenders, and Contracts & MB tabs.

![BOQ, Estimation and Tendering](./screenshots/05_boq.png)

---

## 7. Site Operations & Mobile Offline Field App (`/site` & `/field`)

- Review/approve DPRs and track labour/equipment in `/site`.
- Record offline field drafts in `/field` while disconnected and click **Sync Now** when online for idempotent, conflict-checked synchronization.

![Site Operations and DPR](./screenshots/06_site.png)

![Mobile Field Offline Sync](./screenshots/07_field.png)

---

## 8. Procurement, Vendors & Inventory (`/procurement`)

- Manage empaneled vendors, requisitions, POs, GRN inspection gates, and the traceable stock ledger.

![Procurement, Vendors and Inventory](./screenshots/08_procurement.png)

---

## 9. Finance, Accounting, GST & Project Costing (`/finance`)

- View the double-entry Trial Balance, GST-locked Invoices & RA Bills, Bank/Cash Accounts, and HSN/SAC rules.

![Finance, Accounting and GST](./screenshots/09_finance.png)

---

## 10. HRMS & Employee Payroll (`/hr`)

- Manage employees (with protected salary/bank fields) and employee payroll runs.

![HRMS and Employee Payroll](./screenshots/10_hr.png)

---

## 11. Quality (QA/QC), Safety (EHS) & Compliance (`/qa-safety`)

- Manage Quality Inspections, Safety Permits (PTW), and Compliance Records with mandatory human specialist sign-off.

![Quality, Safety and Compliance](./screenshots/11_qa_safety.png)

---

## 12. AI Command Centre (`/ai`)

- Query authorized company records across 13 specialized RBAC-aware AI agents with traceable source citations and human approval gates.

![AI Command Centre](./screenshots/12_ai.png)

---

## 13. BIM 3D Viewer, 4D/5D & Digital Twin (`/bim`)

- Inspect 3D elements, toggle discipline visibility, switch viewpoints, scrub the 4D schedule week slider, and confirm 5D quantities.

![BIM 3D Viewer and 4D/5D Inspector](./screenshots/13_bim.png)

---

## 14. Administration & 21-Role RBAC Matrix (`/admin/roles` & `/settings`)

- Configure company settings, branches, departments, users/sessions, the 21-role × 11-action RBAC matrix, and immutable audit logs.

![Roles and Permissions Matrix](./screenshots/14_admin_roles.png)
