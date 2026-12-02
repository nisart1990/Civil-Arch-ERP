# Existing-System Integration Assessment — Enterprise Procurement, Vendors & Inventory

## 1. Existing Architecture & Stack Identified
- **Monorepo:** `pnpm` workspaces + `Turborepo` (`apps/web`, `apps/api`, `packages/database`, `packages/shared-types`)
- **Backend:** NestJS 11 (`apps/api/src/app.module.ts`) with global `RateLimitGuard`, `AuthGuard`, `RbacGuard`, and `TenantInterceptor`
- **Frontend:** Next.js 15 App Router + React 19 + Tailwind CSS + Lucide Icons (`apps/web`)
- **Database:** PostgreSQL 19 + Prisma ORM 6 (`packages/database/prisma/schema.prisma`)

## 2. Reusable Existing Services (No Duplication)
| Existing Service | Location | Integration Usage |
|---|---|---|
| `AuthGuard`, `RbacGuard`, `CryptoService` | `apps/api/src/common/` | Enforces JWT, `companyId` isolation, AES-256-GCM vendor bank encryption, and granular permissions |
| `AuditService`, `ActivityTimelineService` | `apps/api/src/modules/shared/shared.services.ts` | Immutable audit logs for vendor KYC/blacklist, PO approvals, GRN posting, stock adjustments, and invoice matching |
| `NotificationService`, `EmailFoundationService` | `apps/api/src/modules/shared/shared.services.ts` | Vendor document expiry alerts, RFQ dispatch, PO PDF/email notifications, reorder alerts |
| `ApprovalEngineService`, `NumberingService` | `apps/api/src/modules/shared/shared.services.ts` | Multi-level MR/PO approvals and automatic numbering (`MR`, `RFQ`, `PO`, `GRN`, `PINV`) |
| `StorageFoundationService` | `apps/api/src/modules/shared/shared.services.ts` | S3 presigned URLs for vendor KYC contracts, GRN inspection photos, and supplier invoice scans |
| `AccountingService` | `apps/api/src/modules/finance/accounting.service.ts` | GST CGST/SGST vs IGST verification and double-entry AP posting via `Invoice` / `JournalEntry` |
| `AiGovernanceService` | `apps/api/src/modules/ai/ai-governance.service.ts` | RBAC-scoped AI recommendations & HITL approval gates for 8 Procurement/Inventory AI agents |

## 3. Backward-Compatible Database Strategy
- Preserve all existing tables (`vendors`, `material_masters`, `material_requisitions`, `rfqs`, `vendor_quotations`, `purchase_orders`, `purchase_order_items`, `store_warehouses`, `goods_receipt_notes`, `grn_items`, `stock_balances`, `stock_ledger_entries`, `invoices`).
- Add nullable/defaulted columns only, plus additive `supplier_invoice_matches` table with `@@unique([companyId, vendorId, supplierInvoiceNo])` for duplicate invoice prevention and `StockBalance.version` for optimistic concurrency control.


---

## 5. Deployment & Rollback Guide (Procurement, Vendors & Inventory Extension)

### Deployment Steps
1. **Build shared types:** `pnpm --filter @erp/shared-types build`
2. **Push backward-compatible Prisma schema & regenerate client:**
   - Stop any running API process holding the Windows Prisma query engine DLL.
   - Run `pnpm --filter @erp/database exec prisma db push --accept-data-loss` (adds nullable/defaulted columns and `supplier_invoice_matches` without renaming or deleting existing tables).
   - Run `pnpm db:generate && pnpm --filter @erp/database build`
3. **Build & test API + Web:**
   - `pnpm --filter @erp/api build && pnpm --filter @erp/api test`
   - `pnpm --filter @erp/web build`
4. **Start application:** `pnpm dev` (or production process manager).

### Rollback Strategy
- All schema changes are **additive** (new nullable/defaulted columns on existing tables + new `supplier_invoice_matches` table). No existing tables or columns were dropped or renamed.
- To roll back application code without data loss: revert the Git commit for `apps/api`, `apps/web`, and `packages/shared-types`, rebuild (`pnpm build`), and restart the services. Existing records in `vendors`, `material_masters`, `material_requisitions`, `rfqs`, `vendor_quotations`, `purchase_orders`, `goods_receipt_notes`, `stock_balances`, and `stock_ledger_entries` remain intact.
- If database rollback is required after rollback of application code, drop the additive `supplier_invoice_matches` table (`DROP TABLE IF EXISTS supplier_invoice_matches;`) and optionally drop the new columns; no core ERP tables are affected.
