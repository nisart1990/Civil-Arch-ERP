import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { HandoverService } from './handover.service';

describe('HandoverService', () => {
  const service = new HandoverService();

  it('blocks handover finalization when mandatory checklist items are incomplete', () => {
    expect(() =>
      service.assertChecklistReadyForHandover([
        { isMandatory: true, status: 'PENDING', title: 'As-Built Drawings' },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      service.assertChecklistReadyForHandover([
        { isMandatory: true, status: 'COMPLETED', title: 'As-Built Drawings' },
        { isMandatory: true, status: 'WAIVED', title: 'Optional Manual' },
      ]),
    ).not.toThrow();
  });

  it('computes DLP end date from handover milestone + duration months', () => {
    const start = new Date('2026-01-15T00:00:00Z');
    const end = service.computeDlpEndDate(start, 12);
    expect(end.getUTCFullYear()).toBe(2027);
  });

  it('blocks retention release if defects, finance clearance, or open snags remain', () => {
    expect(() =>
      service.assertRetentionReleaseEligible({
        defectCleared: false,
        financeCleared: true,
        openSnagsCount: 0,
        hasAuthorizedApprover: true,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.assertRetentionReleaseEligible({
        defectCleared: true,
        financeCleared: true,
        openSnagsCount: 2,
        hasAuthorizedApprover: true,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.assertRetentionReleaseEligible({
        defectCleared: true,
        financeCleared: true,
        openSnagsCount: 0,
        hasAuthorizedApprover: true,
      }),
    ).not.toThrow();
  });
});
