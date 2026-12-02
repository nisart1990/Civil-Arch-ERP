import { Injectable } from '@nestjs/common';
import { HIGH_RISK_AI_ACTIONS, type HighRiskAiAction } from '@erp/shared-types';

export interface RagDocumentSource {
  id: string;
  companyId: string;
  module: 'PROJECT' | 'CONTRACT' | 'DRAWING' | 'BOQ' | 'SITE' | 'FINANCE' | 'HR' | 'QUALITY' | 'SAFETY' | 'POLICY';
  title: string;
  excerpt: string;
  requiredPermission?: string;
}

export interface MaterialRequestAutomationInput {
  materialName: string;
  requestedQty: number;
  availableStockQty: number;
  projectRemainingBudget: number;
  estimatedCost: number;
}

@Injectable()
export class AiGovernanceService {
  /**
   * Permission-aware RAG filter: enforces both tenant isolation (companyId)
   * and user RBAC permissions before any record enters an AI prompt context.
   */
  filterAuthorizedRagSources(
    companyId: string,
    userRoles: string[],
    userPermissions: string[],
    sources: RagDocumentSource[],
  ): RagDocumentSource[] {
    const isAdmin = userRoles.includes('SUPER_ADMIN') || userRoles.includes('COMPANY_ADMIN');

    return sources.filter((doc) => {
      if (doc.companyId !== companyId) return false;
      if (isAdmin) return true;

      if (doc.module === 'FINANCE') {
        return userRoles.includes('MANAGING_DIRECTOR') || userRoles.includes('ACCOUNTANT') || userPermissions.includes('finance:report:view');
      }
      if (doc.module === 'HR') {
        return userRoles.includes('HR_MANAGER') || userRoles.includes('MANAGING_DIRECTOR') || userPermissions.includes('hr:*:view');
      }
      if (doc.requiredPermission) {
        return userPermissions.includes(doc.requiredPermission);
      }
      return true;
    });
  }

  evaluateActionGovernance(actionType: string, isExplicitlyAutoAllowed = false) {
    const isHighRisk = (HIGH_RISK_AI_ACTIONS as readonly string[]).includes(actionType);
    if (isHighRisk) {
      return {
        requiresHumanApproval: true,
        canAutoExecute: false,
        reason: `Action ${actionType as HighRiskAiAction} is classified as high-risk and requires explicit human approval.`,
      };
    }

    return {
      requiresHumanApproval: !isExplicitlyAutoAllowed,
      canAutoExecute: isExplicitlyAutoAllowed,
      reason: isExplicitlyAutoAllowed
        ? 'Low-risk action explicitly configured for automated execution.'
        : 'Drafted for human review.',
    };
  }

  /**
   * Material Request Automation Workflow:
   * 1. Check available inventory
   * 2. Recommend store issue if available, else prepare procurement request
   * 3. Check project budget
   * 4. Route to authorized approver & prepare procurement notification
   */
  evaluateMaterialRequestAutomation(input: MaterialRequestAutomationInput) {
    const steps: { step: string; status: string; detail: string }[] = [];
    const stockSufficient = input.availableStockQty >= input.requestedQty;

    steps.push({
      step: 'CHECK_INVENTORY',
      status: 'COMPLETED',
      detail: `Available: ${input.availableStockQty}, Requested: ${input.requestedQty}`,
    });

    if (stockSufficient) {
      steps.push({
        step: 'RECOMMEND_STORE_ISSUE',
        status: 'COMPLETED',
        detail: `Recommend Store Issue Slip for ${input.requestedQty} of ${input.materialName}`,
      });
      return { recommendation: 'STORE_ISSUE', requiresHumanApproval: false, steps };
    }

    const withinBudget = input.projectRemainingBudget >= input.estimatedCost;
    steps.push({
      step: 'PREPARE_PROCUREMENT_REQUEST',
      status: 'COMPLETED',
      detail: `Shortfall of ${input.requestedQty - input.availableStockQty}; prepared MR/RFQ draft.`,
    });
    steps.push({
      step: 'BUDGET_CHECK',
      status: withinBudget ? 'PASSED' : 'EXCEEDS_BUDGET',
      detail: `Remaining Budget: ₹${input.projectRemainingBudget}, Est Cost: ₹${input.estimatedCost}`,
    });
    steps.push({
      step: 'ROUTE_TO_APPROVER',
      status: 'WAITING_APPROVAL',
      detail: withinBudget ? 'Routed to Project Manager' : 'Routed to Managing Director (Budget Override)',
    });

    return {
      recommendation: 'PROCUREMENT_REQUEST',
      requiresHumanApproval: true,
      approverRole: withinBudget ? 'PROJECT_MANAGER' : 'MANAGING_DIRECTOR',
      steps,
    };
  }
}
