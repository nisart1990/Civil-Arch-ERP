# AI Agents & Automation Specification (`AI_AGENT_SPECIFICATION.md`)

## 1. AI Architecture Principles

- **Human-in-the-Loop (HITL):** AI agents **propose** actions (draft BOQs, RFIs, DPR summaries, anomaly flags); humans **review and approve** before any state mutation or financial posting.
- **Tenant-Scoped Context:** Vector/retrieval indexes and prompt contexts are strictly partitioned by `company_id` and `project_id`. No cross-tenant training or data leakage.
- **Model Agnostic Gateway:** Internal `AiOrchestratorService` abstracts LLM providers (Gemini / OpenAI / local models) with token budgeting, PII redaction, and structured JSON schema outputs.

---

## 2. High-Value Agent Catalog

| Agent | Trigger | Inputs | Output & Guardrail |
|---|---|---|---|
| **BOQ Extraction Assistant** | User uploads spec PDF / CAD schedule | Specification PDF, SOR library | Structured draft BOQ lines with confidence scores; QS must confirm rates. |
| **Site DPR Summarizer** | End-of-day site logs | Raw site notes, photos, attendance, weather | Formatted executive DPR + hindrance highlights; Site Engineer reviews before publish. |
| **Cost & Schedule Anomaly Agent** | Nightly BullMQ cron | WBS progress, PO burn rate, stock consumption | Alerts PM to concrete/steel wastage > threshold or critical-path slip. |
| **RFI & Contract Clause Copilot** | Architect / QS query | Project drawings, contract PDF, past RFIs | Drafts RFI response or highlights relevant FIDIC/contract clause with citations. |
| **Natural-Language BI Analyst** | Executive query in BI module | Read-only SQL/semantic layer scoped to `company_id` | Generates chart + tabular summary; zero write access to DB. |

---

## 3. Observability & Cost Control

- Every AI invocation logs `company_id`, `user_id`, `agent_name`, `tokens_in`, `tokens_out`, `latency_ms`, and `status`.
- Per-tenant monthly token quotas enforced via Redis rate-limiters.
