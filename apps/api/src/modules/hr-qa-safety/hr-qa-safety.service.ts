import { ForbiddenException, Injectable } from '@nestjs/common';

export interface PayslipCalcInput {
  basicPay: number;
  allowances: number;
  reimbursements: number;
  overtimePay: number;
  bonusAmount?: number;
  pfPercent?: number;
  pfWageCeiling?: number;
  esiPercent?: number;
  esiWageCeiling?: number;
  ptAmount?: number;
  lwfAmount?: number;
  tdsAmount?: number;
  loanRecovery?: number;
  advanceRecovery?: number;
}

@Injectable()
export class HrQaSafetyService {
  calculateEmployeePayslip(input: PayslipCalcInput) {
    const gross = Number(
      (input.basicPay + input.allowances + input.reimbursements + input.overtimePay + (input.bonusAmount ?? 0)).toFixed(2),
    );
    const pfBase = input.pfWageCeiling && input.pfWageCeiling > 0 ? Math.min(input.basicPay, input.pfWageCeiling) : input.basicPay;
    const pfDeduction = Number(((pfBase * (input.pfPercent ?? 12)) / 100).toFixed(2));
    const esiEligible = !input.esiWageCeiling || input.esiWageCeiling <= 0 || gross <= input.esiWageCeiling;
    const esiDeduction = esiEligible ? Number(((gross * (input.esiPercent ?? 0)) / 100).toFixed(2)) : 0;
    const ptDeduction = Number((input.ptAmount ?? 0).toFixed(2));
    const lwfDeduction = Number((input.lwfAmount ?? 0).toFixed(2));
    const tdsDeduction = Number((input.tdsAmount ?? 0).toFixed(2));
    const loanRecovery = Number((input.loanRecovery ?? 0).toFixed(2));
    const advanceRecovery = Number((input.advanceRecovery ?? 0).toFixed(2));
    const gratuityAccrual = Number(((input.basicPay * 4.81) / 100).toFixed(2));
    const totalDeductions = Number(
      (pfDeduction + esiDeduction + ptDeduction + lwfDeduction + tdsDeduction + loanRecovery + advanceRecovery).toFixed(2),
    );
    const netPay = Math.max(0, Number((gross - totalDeductions).toFixed(2)));

    return {
      gross,
      pfDeduction,
      esiDeduction,
      ptDeduction,
      lwfDeduction,
      tdsDeduction,
      loanRecovery,
      advanceRecovery,
      gratuityAccrual,
      totalDeductions,
      netPay,
    };
  }

  /**
   * Critical Safety & Quality Control:
   * AI must never independently certify structural safety, construction quality, or worker safety.
   */
  assertHumanSpecialistCertification(actorId: string | undefined, isAiActor: boolean): void {
    if (isAiActor || !actorId || actorId.startsWith('ai-agent:')) {
      throw new ForbiddenException(
        'AI agents cannot independently certify structural safety, construction quality, or worker safety. A qualified human specialist must sign off.',
      );
    }
  }
}
