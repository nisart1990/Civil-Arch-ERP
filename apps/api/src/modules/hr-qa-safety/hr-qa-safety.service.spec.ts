import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { HrQaSafetyService } from './hr-qa-safety.service';

describe('HrQaSafetyService', () => {
  const service = new HrQaSafetyService();

  it('calculates employee payslip with PF, ESI, TDS, and net pay', () => {
    const res = service.calculateEmployeePayslip({
      basicPay: 50000,
      allowances: 20000,
      reimbursements: 3500,
      overtimePay: 2500,
      pfPercent: 12,
      esiPercent: 0,
      tdsAmount: 4200,
    });
    expect(res.gross).toBe(76000);
    expect(res.pfDeduction).toBe(6000);
    expect(res.tdsDeduction).toBe(4200);
    expect(res.totalDeductions).toBe(10200);
    expect(res.netPay).toBe(65800);
  });

  it('blocks AI from independently certifying quality or safety', () => {
    expect(() => service.assertHumanSpecialistCertification('ai-agent:qa-bot', false)).toThrow(ForbiddenException);
    expect(() => service.assertHumanSpecialistCertification('user-123', true)).toThrow(ForbiddenException);
    expect(() => service.assertHumanSpecialistCertification(undefined, false)).toThrow(ForbiddenException);

    expect(() => service.assertHumanSpecialistCertification('qa-eng-01', false)).not.toThrow();
  });
});
