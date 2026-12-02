import { Injectable } from '@nestjs/common';

/**
 * Exact fixed-point decimal arithmetic (4 decimal places, BigInt-backed)
 * to eliminate IEEE-754 floating-point drift in BOQ, QTO, and Rate Analysis.
 */
const SCALE = 10_000n;

function toScaled(val: number | string): bigint {
  const str = typeof val === 'number' ? val.toFixed(6) : val.trim();
  const neg = str.startsWith('-');
  const clean = neg ? str.slice(1) : str;
  const [intPart, fracPart = ''] = clean.split('.');
  const paddedFrac = (fracPart + '0000').slice(0, 4);
  const res = BigInt(intPart || '0') * SCALE + BigInt(paddedFrac);
  return neg ? -res : res;
}

function fromScaled(scaled: bigint, decimals = 4): number {
  const neg = scaled < 0n;
  const abs = neg ? -scaled : scaled;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(4, '0');
  const num = Number(`${neg ? '-' : ''}${intPart}.${fracPart}`);
  return Number(num.toFixed(decimals));
}

function mulScaled(a: bigint, b: bigint): bigint {
  return (a * b + SCALE / 2n) / SCALE;
}

function percentOf(base: bigint, pct: number): bigint {
  const pctScaled = toScaled(pct);
  return (base * pctScaled + 500_000n) / 1_000_000n;
}

export interface QtoInput {
  calcType: 'LENGTH' | 'AREA' | 'VOLUME' | 'WEIGHT' | 'COUNT';
  length?: number;
  width?: number;
  height?: number;
  count?: number;
  factor?: number;
}

export interface RateAnalysisInput {
  materialCost: number;
  labourCost: number;
  equipmentCost: number;
  transportCost: number;
  wastagePercent: number;
  overheadPercent: number;
  profitPercent: number;
  locationFactor: number;
}

@Injectable()
export class BoqMathService {
  calculateQto(input: QtoInput): number {
    const l = toScaled(input.length ?? 1);
    const w = toScaled(input.width ?? 1);
    const h = toScaled(input.height ?? 1);
    const c = toScaled(input.count ?? 1);
    const f = toScaled(input.factor ?? 1);

    let qty = SCALE;
    switch (input.calcType) {
      case 'LENGTH':
        qty = mulScaled(mulScaled(l, c), f);
        break;
      case 'AREA':
        qty = mulScaled(mulScaled(mulScaled(l, w), c), f);
        break;
      case 'VOLUME':
        qty = mulScaled(mulScaled(mulScaled(mulScaled(l, w), h), c), f);
        break;
      case 'WEIGHT':
        qty = mulScaled(mulScaled(mulScaled(l, c), f), SCALE) / SCALE;
        break;
      case 'COUNT':
        qty = mulScaled(c, f);
        break;
    }
    return fromScaled(qty, 4);
  }

  calculateRateAnalysis(input: RateAnalysisInput) {
    const mat = toScaled(input.materialCost);
    const lab = toScaled(input.labourCost);
    const eqp = toScaled(input.equipmentCost);
    const trp = toScaled(input.transportCost);

    const directCost = mat + lab + eqp + trp;
    const wastageAmount = percentOf(mat, input.wastagePercent);
    const subTotalWithWastage = directCost + wastageAmount;
    const overheadAmount = percentOf(subTotalWithWastage, input.overheadPercent);
    const profitAmount = percentOf(subTotalWithWastage + overheadAmount, input.profitPercent);
    const baseRate = subTotalWithWastage + overheadAmount + profitAmount;
    const finalRate = mulScaled(baseRate, toScaled(input.locationFactor));

    return {
      directCost: fromScaled(directCost, 4),
      wastageAmount: fromScaled(wastageAmount, 4),
      overheadAmount: fromScaled(overheadAmount, 4),
      profitAmount: fromScaled(profitAmount, 4),
      finalUnitRate: fromScaled(finalRate, 4),
    };
  }

  calculateLineAmount(quantity: number, rate: number, taxRatePercent: number) {
    const q = toScaled(quantity);
    const r = toScaled(rate);
    const amountScaled = mulScaled(q, r);
    const taxScaled = percentOf(amountScaled, taxRatePercent);

    // Round both amount and taxAmount to 2 decimal places (paise/cents) first,
    // then sum so amount + taxAmount === totalAmount with zero 1-paisa drift.
    const round2 = (s: bigint) => ((s + (s >= 0n ? 50n : -50n)) / 100n) * 100n;
    const amount2 = round2(amountScaled);
    const tax2 = round2(taxScaled);

    return {
      amount: fromScaled(amount2, 2),
      taxAmount: fromScaled(tax2, 2),
      totalAmount: fromScaled(amount2 + tax2, 2),
    };
  }

  calculateEstimateTotal(baseAmount: number, contingencyPercent: number, escalationPercent: number) {
    const base = toScaled(baseAmount);
    const contingency = percentOf(base, contingencyPercent);
    const escalation = percentOf(base + contingency, escalationPercent);
    return {
      baseAmount: fromScaled(base, 2),
      contingencyAmount: fromScaled(contingency, 2),
      escalationAmount: fromScaled(escalation, 2),
      totalEstimate: fromScaled(base + contingency + escalation, 2),
    };
  }
}
