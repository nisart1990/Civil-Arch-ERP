import { BadRequestException, Injectable } from '@nestjs/common';

@Injectable()
export class HandoverService {
  /**
   * Handover cannot be finalized until all mandatory checklist items are COMPLETED or WAIVED.
   */
  assertChecklistReadyForHandover(
    items: { isMandatory: boolean; status: string; title: string }[],
  ) {
    const incomplete = items.filter(
      (i) => i.isMandatory && i.status !== 'COMPLETED' && i.status !== 'WAIVED',
    );
    if (incomplete.length > 0) {
      throw new BadRequestException(
        `Cannot finalize handover: ${incomplete.length} mandatory checklist item(s) pending (${incomplete[0].title}).`,
      );
    }
  }

  /**
   * Compute DLP end date from startDate + durationMonths.
   */
  computeDlpEndDate(startDate: Date, durationMonths: number): Date {
    const end = new Date(startDate);
    end.setMonth(end.getMonth() + durationMonths);
    return end;
  }

  /**
   * Mandatory rule: Retention must NEVER be released automatically merely because a date expired.
   * Requires defect clearance, financial clearance, zero open critical/high snags, and explicit authorization.
   */
  assertRetentionReleaseEligible(params: {
    defectCleared: boolean;
    financeCleared: boolean;
    openSnagsCount: number;
    hasAuthorizedApprover: boolean;
  }) {
    if (!params.defectCleared) {
      throw new BadRequestException('Retention release blocked: DLP/defect clearance is not completed.');
    }
    if (!params.financeCleared) {
      throw new BadRequestException('Retention release blocked: Finance clearance is pending.');
    }
    if (params.openSnagsCount > 0) {
      throw new BadRequestException(
        `Retention release blocked: ${params.openSnagsCount} open snag/defect item(s) remain unresolved.`,
      );
    }
    if (!params.hasAuthorizedApprover) {
      throw new BadRequestException('Retention release requires explicit human approver authorization.');
    }
  }
}
