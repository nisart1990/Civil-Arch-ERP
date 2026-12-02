import { describe, expect, it } from 'vitest';
import { BoqMathService } from './boq-math.service';

describe('BoqMathService (Exact Decimal Arithmetic)', () => {
  const math = new BoqMathService();

  it('computes QTO for LENGTH, AREA, VOLUME, and COUNT', () => {
    expect(math.calculateQto({ calcType: 'LENGTH', length: 12.5, count: 4 })).toBe(50);
    expect(math.calculateQto({ calcType: 'AREA', length: 10.25, width: 4.5, count: 2 })).toBe(92.25);
    expect(math.calculateQto({ calcType: 'VOLUME', length: 10, width: 5, height: 0.15, count: 1 })).toBe(7.5);
    expect(math.calculateQto({ calcType: 'COUNT', count: 24, factor: 1.05 })).toBe(25.2);
  });

  it('eliminates IEEE-754 floating-point drift on line amounts and GST', () => {
    const line = math.calculateLineAmount(0.1, 0.2, 18);
    expect(line.amount).toBe(0.02);
    expect(line.taxAmount).toBe(0);
    expect(line.totalAmount).toBe(0.02);

    const concrete = math.calculateLineAmount(120.5, 6850.5, 18);
    expect(concrete.amount).toBe(825485.25);
    expect(concrete.taxAmount).toBe(148587.35);
    expect(concrete.totalAmount).toBe(974072.6);
  });

  it('calculates traceable Rate Analysis with wastage, overheads, profit, and location factor', () => {
    const ra = math.calculateRateAnalysis({
      materialCost: 4000,
      labourCost: 1200,
      equipmentCost: 500,
      transportCost: 300,
      wastagePercent: 5, // 5% of material = 200 -> subtotal 6200
      overheadPercent: 10, // 10% of 6200 = 620 -> 6820
      profitPercent: 10, // 10% of 6820 = 682 -> 7502
      locationFactor: 1.05, // 7502 * 1.05 = 7877.1
    });

    expect(ra.directCost).toBe(6000);
    expect(ra.wastageAmount).toBe(200);
    expect(ra.overheadAmount).toBe(620);
    expect(ra.profitAmount).toBe(682);
    expect(ra.finalUnitRate).toBe(7877.1);
  });

  it('computes Estimate total with contingency and escalation', () => {
    const est = math.calculateEstimateTotal(1000000, 5, 4);
    expect(est.contingencyAmount).toBe(50000);
    expect(est.escalationAmount).toBe(42000);
    expect(est.totalEstimate).toBe(1092000);
  });
});
