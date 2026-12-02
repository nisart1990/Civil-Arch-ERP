# Phase 2 Integration Assessment: Finance, GST, HR, Face Attendance, Payroll & Handover/DLP

## 1. Existing Reusable Modules & Services
- **Auth & RBAC**: `AuthGuard`, `RbacGuard` (`@RequirePermissions`), `TenantInterceptor`, `CryptoService` (AES-256-GCM encryption for face templates & bank details, scrypt hashing, HMAC/SHA-256).
- **Shared Foundation**: `AuditService`, `NotificationService`, `EmailFoundationService`, `StorageFoundationService`, `NumberingService`, `ApprovalEngineService`.
- **Finance**: `AccountingService` (double-entry validation, GST split, project costing), `FinanceController` (`coa`, `journals`, `journals/:id/reverse`, `reports/trial-balance`, `invoices`, `bank-accounts`, `gst-rules`).
- **HR & Payroll**: `HrQaSafetyService`, `HrQaSafetyController` (`hr/employees`, `hr/attendance/:id/correct`, `hr/payroll/run`, `hr/payroll/runs`).
- **AI**: `AiGovernanceService` (RBAC-aware RAG filtering & high-risk human approval policy).

## 2. Existing Database Tables Reused
- Finance/GST: `chart_of_accounts`, `journal_entries`, `journal_lines`, `gst_tax_rules`, `invoices`, `invoice_lines`, `bank_cash_accounts`, `payment_transactions`.
- HR/Payroll: `employees`, `employee_documents`, `employee_attendance`, `leave_requests`, `payroll_runs`, `payslips`.
- Handover/Assets: `digital_twin_assets`, `quality_inspections`, `non_conformance_reports`, `contracts`.

## 3. Required Schema Extensions (Backward-Compatible)
- `ChartOfAccount`: `parentAccountId`, `accountGroup`, `openingBalance`.
- `JournalEntry`: `periodLocked`, `fiscalPeriod`.
- `GstTaxRule`: `cessPercent`, `rcmApplicable`.
- `Employee`: `reportingManagerId`, `probationEndDate`, `confirmationDate`, `resignationDate`, `terminationReason`, `emergencyContactJson`, `addressJson`, `userId`.
- `EmployeeAttendance`: `checkInTime`, `checkOutTime`, `verificationMethod` (`FACE_GPS | MANUAL_CORRECTION`), `faceConfidence`, `livenessPassed`, `latitude`, `longitude`, `gpsAccuracyMeters`, `workplaceId`, `deviceRiskScore`, `isLate`, `isEarlyDeparture`, `halfDay`.
- `PayrollRun`: `isLocked`, `lockedAt`, `lockedById`, `bankStatementExportedAt`.
- `Payslip`: `ptDeduction`, `lwfDeduction`, `loanRecovery`, `advanceRecovery`, `bonusAmount`, `gratuityAccrual`.

## 4. Required New Tables
- Finance: `financial_periods`, `cost_centres`, `budgets`, `fixed_assets`, `bank_reconciliations`.
- GST: `gst_registrations`, `gst_returns`, `itc_records`, `e_invoice_records`, `eway_bill_records`.
- HR & Face Attendance: `salary_structures`, `employee_loans`, `hr_requests`, `employee_face_templates` (separate encrypted table), `workplace_locations`, `employee_workplace_assignments`, `face_verification_attempts`, `attendance_exceptions`, `statutory_configs`.
- Handover/DLP/Retention: `handover_records`, `handover_checklists`, `snag_items`, `dlp_records`, `retention_records`, `security_guarantees`.

## 5. API Integration Requirements
- Extend `FinanceController` (`/finance/*` + GST endpoints), `HrQaSafetyController` (`/hr/*` + Face Attendance + Payroll + Statutory endpoints), and add `HandoverController` (`/handover/*` for Handover, Snags, DLP, Retention, Assets).
- Cross-module links: Payroll run posting -> `JournalEntry` + `AuditLog`; Supplier Invoice (`SUPPLIER_BILL`) -> AP & ITC register; Contract -> DLP duration & Retention release gate.

## 6. Existing Route Modifications
- `/finance` (`apps/web/src/app/finance/page.tsx`) — Preserve Trial Balance, Invoices, Bank Accounts, GST Rules; add multi-tab enterprise Finance & GST (`?tab=gst`, Journals, AP/AR, Budgets, Fixed Assets, Financial Reports, GST Returns & E-Invoice/E-Way, Finance/GST AI).
- `/hr` (`apps/web/src/app/hr/page.tsx`) — Preserve Employees & Payroll Runs; add Employee Master/ESS, AI Face + GPS Attendance terminal & Admin Dashboard, Workplace Geofences, Leave & Exceptions, Statutory Payroll & Payslips, HR/Attendance AI.
- `/portals?tab=handover` (`apps/web/src/app/portals/page.tsx`) — Preserve Client & Contractor Portal tabs; add full Handover Checklists & Approvals, Snag/Defect Tracker, DLP & Warranties, Retention & Guarantees, Asset Maintenance, Handover AI.

## 7. Permission Changes
- Reuse `FINANCE_PERMISSION_KEYS` and extend `@erp/shared-types` with `GST_PERMISSION_KEYS`, `HR_ATTENDANCE_PERMISSION_KEYS`, `HANDOVER_PERMISSION_KEYS`, and AI agent constants (`FINANCE_GST_HR_HANDOVER_AI_AGENTS`).

## 8. Migration & Rollback Strategy
- All schema changes are additive (`prisma db push --accept-data-loss`), preserving all existing records. Rollback is reverting app code and optionally dropping the newly added tables.

## 9. Potential Compatibility Risks
- Windows Prisma DLL lock (`EPERM`) if API watch server is running during `prisma generate` — handled by stopping dev ports before `prisma generate`.
- Existing `HrQaSafetyController` routes (`GET hr/employees`, `POST hr/payroll/run`) must keep exact response contracts.
