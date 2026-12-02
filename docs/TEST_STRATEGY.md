# Test Strategy (`TEST_STRATEGY.md`)

## 1. Testing Pyramid

1. **Unit Tests (Vitest / Jest):**
   - Domain logic: BOQ rate calculations, GST (CGST/SGST/IGST) & TDS math, stock FIFO/weighted-average valuation, workflow state transitions, RBAC permission evaluators.
   - Target: > 85% coverage on pure domain services.
2. **Integration Tests (Supertest + Testcontainers / Docker Postgres & Redis):**
   - Multi-tenant isolation tests (verify Tenant A cannot read/mutate Tenant B records).
   - Approval workflow end-to-end transitions and Segregation of Duties (SoD) enforcement.
   - Idempotency key enforcement on financial/PO endpoints.
3. **End-to-End (E2E) Browser Tests (Playwright):**
   - Critical user journeys: Login → Role-based Dashboard → Project Workspace → Global Search → Notification Drawer → Settings.
4. **Security & Performance Checks:**
   - Static analysis (`eslint`, `tsc --noEmit`), dependency vulnerability scanning (`pnpm audit`), and k6 load tests on `/api/v1/projects` and `/api/v1/site/dpr` before production launch.
