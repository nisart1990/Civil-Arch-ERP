# Database Schema & Domain Model (`DATABASE_SCHEMA.md`)

## 1. Multi-Tenancy & Core Conventions

- **Primary Keys:** `UUID` (`gen_random_uuid()` / `uuid()`).
- **Tenant Isolation:** Every business table carries `company_id UUID NOT NULL REFERENCES companies(id)` and is indexed with `(company_id, ...)`.
- **Timestamps & Soft Delete:** `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`, and `deleted_at TIMESTAMPTZ NULL` on mutable master/operational tables. Financial ledger entries are **never** deleted—reversals use contra-entries.

---

## 2. Core Domain Entity-Relationship Diagram

```mermaid
erDiagram
    COMPANIES ||--o{ COMPANY_BRANCHES : has
    COMPANIES ||--o{ USERS : employs
    COMPANIES ||--o{ ROLES : defines
    USERS ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : grants
    ROLES ||--o{ ROLE_PERMISSIONS : contains
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : referenced

    COMPANIES ||--o{ PROJECTS : owns
    CLIENTS ||--o{ PROJECTS : commissions
    PROJECTS ||--o{ PROJECT_MEMBERS : staffs
    USERS ||--o{ PROJECT_MEMBERS : participates

    PROJECTS ||--o{ WBS_ITEMS : structured_by
    PROJECTS ||--o{ BOQ_VERSIONS : estimated_in
    BOQ_VERSIONS ||--o{ BOQ_ITEMS : contains
    PROJECTS ||--o{ DRAWINGS : documented_by
    PROJECTS ||--o{ BIM_MODELS : modeled_in
    PROJECTS ||--o{ DAILY_PROGRESS_REPORTS : tracked_by

    COMPANIES ||--o{ VENDORS : empanels
    PROJECTS ||--o{ PURCHASE_ORDERS : procures
    VENDORS ||--o{ PURCHASE_ORDERS : fulfills
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPT_NOTES : receives

    COMPANIES ||--o{ WORKFLOW_DEFINITIONS : configures
    WORKFLOW_DEFINITIONS ||--o{ WORKFLOW_INSTANCES : instantiates
    COMPANIES ||--o{ DOCUMENTS : stores
    COMPANIES ||--o{ NOTIFICATIONS : dispatches
    COMPANIES ||--o{ AUDIT_LOGS : records
```

---

## 3. Core Foundation Tables (Implemented in Phase 01 Prisma Schema)

| Table | Purpose | Key Columns |
|---|---|---|
| `companies` | Tenant root entity | `id`, `name`, `slug`, `gstin`, `pan`, `currency`, `timezone`, `status` |
| `company_branches` | Regional offices / sites | `id`, `company_id`, `name`, `code`, `address`, `state_code` |
| `users` | Platform & portal identities | `id`, `company_id`, `email`, `password_hash`, `full_name`, `user_type`, `is_active` |
| `roles` | Tenant-customizable roles | `id`, `company_id`, `name`, `code`, `is_system` |
| `permissions` | Global permission catalog | `id`, `module`, `resource`, `action`, `key` (e.g. `boq:item:approve`) |
| `role_permissions` | Role-to-permission mapping | `role_id`, `permission_id` |
| `user_roles` | User-to-role assignment | `user_id`, `role_id`, `branch_id` |
| `projects` | Core project workspace | `id`, `company_id`, `code`, `name`, `type`, `status`, `budget`, `start_date`, `end_date` |
| `project_members` | Project-level access & role | `id`, `project_id`, `user_id`, `project_role` |
| `workflow_definitions` | Approval rule templates | `id`, `company_id`, `entity_type`, `name`, `steps_json`, `is_active` |
| `workflow_instances` | Active approval state | `id`, `company_id`, `definition_id`, `entity_type`, `entity_id`, `current_step`, `status` |
| `documents` | S3-backed DMS metadata | `id`, `company_id`, `project_id`, `entity_type`, `entity_id`, `file_name`, `s3_key`, `mime_type`, `version` |
| `notifications` | User alert feed | `id`, `company_id`, `user_id`, `title`, `body`, `channel`, `read_at`, `link_url` |
| `audit_logs` | Immutable compliance trail | `id`, `company_id`, `actor_id`, `action`, `entity_type`, `entity_id`, `diff_json`, `created_at` |

---

## 4. Planned Domain Tables (Phases 02–06)

- **CRM & Projects:** `leads`, `clients`, `wbs_items`, `milestones`, `rfis`, `submittals`.
- **CAD & BIM:** `drawings`, `drawing_revisions`, `transmittals`, `bim_models`, `bim_elements`, `boq_bim_links`.
- **BOQ & Tenders:** `uom_masters`, `material_masters`, `boq_versions`, `boq_items`, `rate_analyses`, `tenders`, `contracts`, `variation_orders`.
- **Site, Labour, QA/QC, Safety:** `daily_progress_reports`, `labour_gangs`, `attendance_logs`, `qa_checklists`, `ncrs`, `safety_permits`, `safety_incidents`.
- **Procurement & Inventory:** `vendors`, `material_indents`, `rfqs`, `purchase_orders`, `po_items`, `grns`, `stock_ledger`.
- **Finance, GST & HR:** `chart_of_accounts`, `journal_entries`, `journal_lines`, `ra_bills`, `tax_configs`, `employees`, `payroll_runs`.
