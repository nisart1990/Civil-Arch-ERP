import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AiGovernanceService } from '../ai/ai-governance.service';
import { InventoryPolicyService } from './inventory-policy.service';
import { ProcurementAiService } from './procurement-ai.service';

describe('ProcurementAiService', () => {
  const makeService = () => {
    const mockPrisma = {
      raw: {
        materialRequisition: { findMany: async () => [] },
        vendor: { findMany: async () => [] },
        stockBalance: { findMany: async () => [] },
        stockLedgerEntry: { findMany: async () => [] },
        materialMaster: { findMany: async () => [] },
        rfq: { findFirst: async () => null },
        goodsReceiptNote: { findMany: async () => [] },
        supplierInvoiceMatch: { findMany: async () => [] },
        purchaseOrder: { findMany: async () => [] },
      },
    } as any;
    return new ProcurementAiService(
      mockPrisma,
      new InventoryPolicyService(),
      new AiGovernanceService(),
    );
  };

  it('enforces RBAC permissions for non-admin users', async () => {
    const service = makeService();
    await expect(
      service.runAgent({
        companyId: 'comp-1',
        userId: 'user-1',
        userRoles: ['SITE_ENGINEER'],
        userPermissions: [],
        agent: 'INVOICE_OCR_AI',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('runs governed AI agents when user holds required permission or admin role', async () => {
    const service = makeService();
    const res = await service.runAgent({
      companyId: 'comp-1',
      userId: 'user-1',
      userRoles: ['COMPANY_ADMIN'],
      userPermissions: [],
      agent: 'REORDER_REC_AI',
    });
    expect(res.agent).toBe('REORDER_REC_AI');
    expect(res.governance.requiresHumanApproval).toBe(true);
  });
});
