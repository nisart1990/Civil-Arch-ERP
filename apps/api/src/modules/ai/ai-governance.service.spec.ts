import { describe, expect, it } from 'vitest';
import { AiGovernanceService, type RagDocumentSource } from './ai-governance.service';

describe('AiGovernanceService (RBAC RAG, Approval Governance & Automation)', () => {
  const service = new AiGovernanceService();

  const docs: RagDocumentSource[] = [
    { id: 'd1', companyId: 'comp-A', module: 'PROJECT', title: 'Skyline WBS', excerpt: 'Progress 68%' },
    { id: 'd2', companyId: 'comp-A', module: 'FINANCE', title: 'Overdue Invoices', excerpt: '₹4.15 Cr' },
    { id: 'd3', companyId: 'comp-A', module: 'HR', title: 'Salary Register', excerpt: 'Confidential' },
    { id: 'd4', companyId: 'comp-B', module: 'PROJECT', title: 'Other Tenant Project', excerpt: 'Secret' },
  ];

  it('enforces tenant isolation and RBAC on RAG document retrieval', () => {
    const siteEngDocs = service.filterAuthorizedRagSources('comp-A', ['SITE_ENGINEER'], ['site:*:view'], docs);
    expect(siteEngDocs.map((d) => d.id)).toEqual(['d1']);

    const mdDocs = service.filterAuthorizedRagSources('comp-A', ['MANAGING_DIRECTOR'], [], docs);
    expect(mdDocs.map((d) => d.id)).toEqual(['d1', 'd2', 'd3']);
  });

  it('requires human approval for all high-risk actions', () => {
    expect(service.evaluateActionGovernance('PAYMENT', true).requiresHumanApproval).toBe(true);
    expect(service.evaluateActionGovernance('SAFETY_CERTIFICATION', true).requiresHumanApproval).toBe(true);
    expect(service.evaluateActionGovernance('DESIGN_CERTIFICATION', true).requiresHumanApproval).toBe(true);

    const lowRisk = service.evaluateActionGovernance('SUMMARIZE_DPR', true);
    expect(lowRisk.requiresHumanApproval).toBe(false);
    expect(lowRisk.canAutoExecute).toBe(true);
  });

  it('evaluates material request automation for store issue vs procurement', () => {
    const inStock = service.evaluateMaterialRequestAutomation({
      materialName: 'OPC 53 Cement',
      requestedQty: 100,
      availableStockQty: 500,
      projectRemainingBudget: 1000000,
      estimatedCost: 40000,
    });
    expect(inStock.recommendation).toBe('STORE_ISSUE');
    expect(inStock.requiresHumanApproval).toBe(false);

    const outOfStock = service.evaluateMaterialRequestAutomation({
      materialName: 'TMT Steel 16mm',
      requestedQty: 50,
      availableStockQty: 10,
      projectRemainingBudget: 5000000,
      estimatedCost: 2800000,
    });
    expect(outOfStock.recommendation).toBe('PROCUREMENT_REQUEST');
    expect(outOfStock.requiresHumanApproval).toBe(true);
    expect(outOfStock.approverRole).toBe('PROJECT_MANAGER');
  });
});
