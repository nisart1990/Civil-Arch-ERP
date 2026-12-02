# Workflow & Approval Engine Architecture (`WORKFLOWS.md`)

## 1. Engine Design

All high-stakes operational and financial entities (BOQ Revisions, Drawing GFC Releases, Purchase Orders, RA Bills, Variation Orders, Safety Permits, Leave/Payroll Runs) route through a unified **Configurable State-Machine Workflow Engine**.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted : submit()
    Submitted --> L1_Review : route_to_reviewer
    L1_Review --> L2_Approval : approve_l1 (if threshold met)
    L1_Review --> Approved : approve_l1 (if below threshold)
    L1_Review --> Revision_Requested : request_changes()
    L2_Approval --> Approved : approve_l2()
    L2_Approval --> Rejected : reject()
    Revision_Requested --> Submitted : resubmit()
    Approved --> [*]
    Rejected --> [*]
```

---

## 2. Core Approval Workflows

| Entity | Trigger | Approval Chain | Escalation / SLA |
|---|---|---|---|
| **GFC Drawing Release** | Architect uploads `GFC` rev | Structural Lead → Principal Architect → PM | 48h SLA; supersedes prior rev automatically |
| **BOQ Baseline / Revision** | QS submits BOQ | Project Manager → Finance Controller (> ₹10L variance) | Locks baseline once Approved |
| **Material Indent → PO** | Site Eng raises Indent | PM (qty check) → Procurement (rate) → Director (> ₹5L) | Auto-creates PO draft on final approval |
| **Client / Subcontractor RA Bill** | QS certifies measurement | Site Eng (work done) → PM → Finance (GST/TDS) | Posts to General Ledger on final approval |
| **Permit to Work (PTW)** | Site Supervisor | Safety Officer → Site In-Charge | Mandatory daily expiry; auto-closes at shift end |
| **Non-Conformance Report (NCR)** | QA Engineer | Site Engineer (CAPA) → QA Lead (verification) | Blocks affected WBS milestone sign-off |

---

## 3. Rules & Guardrails

- **Segregation of Duties (SoD):** The creator/submitter of a financial or quality record cannot approve their own step.
- **Delegation:** Users on leave can delegate approval authority for a bounded date range, recorded in `audit_logs`.
- **Immutable Snapshots:** On transition to `Approved`, a JSON snapshot of the approved payload is hashed and stored in `workflow_instances`.
