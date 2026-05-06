import { describe, it, expect, mock } from 'bun:test';

// Mock #imports (wxt virtual module) before importing storage-dependent modules
mock.module('#imports', () => ({
  storage: {
    defineItem: () => ({
      getValue: async () => null,
      setValue: async () => {},
      watch: () => {},
    }),
  },
}));

// Dynamic import after mock is set up
const { calculateCrossBorderPrice } = await import('../composables/usePriceCalculator');

// Helper default params (matching DEFAULT_RATE_SETTINGS in storage.ts)
const defaults = {
  exchangeRate: 7.2,
  weight: 1,
  firstMileFreight: 9,
  lastMileCost: 70,
  unloadingFee: 0.58,
  returnRate: 0.1,
  profitRate: 0.3,
};

/**
 * Expected math for costPrice=100:
 *   warehouseFeeUSD = 1.45   (1kg in tier max=1, fee=1.45)
 *   warehouseFeeRMB = 1.45 * 7.2 = 10.44
 *   numerator       = 100 + 9 + 70 + 0.58 + 10.44 = 190.02
 *   denominator     = 1 - 0.1 - 0.3 = 0.6
 *   sellingPriceRMB = 190.02 / 0.6 = 316.70
 *   sellingPriceUSD = 316.70 / 7.2 ≈ 43.9861 → 43.99
 *   returnAmount    = 316.70 × 0.1 = 31.67
 *   profitAmount    = 316.70 × 0.3 = 95.01
 */
describe('calculateCrossBorderPrice', () => {
  it('calculates correct price with default parameters (cost=100)', () => {
    const result = calculateCrossBorderPrice({ costPrice: 100, ...defaults });
    expect(result.sellingPriceUSD).toBeCloseTo(43.99, 2);
    expect(result.sellingPriceRMB).toBeCloseTo(316.70, 2);
    expect(result.warehouseFeeUSD).toBeCloseTo(1.45, 2);
  });

  it('selects correct warehouse fee for different weights', () => {
    // 0.4 kg → tier 0.45 → $1.40
    const r1 = calculateCrossBorderPrice({ costPrice: 100, ...defaults, weight: 0.4 });
    expect(r1.warehouseFeeUSD).toBe(1.40);

    // 3 kg → tier 3 → $2.00
    const r2 = calculateCrossBorderPrice({ costPrice: 100, ...defaults, weight: 3 });
    expect(r2.warehouseFeeUSD).toBe(2.00);

    // 5 kg → tier 9 → $3.30
    const r3 = calculateCrossBorderPrice({ costPrice: 100, ...defaults, weight: 5 });
    expect(r3.warehouseFeeUSD).toBe(3.30);

    // 10 kg → tier Infinity → $3.70
    const r4 = calculateCrossBorderPrice({ costPrice: 100, ...defaults, weight: 10 });
    expect(r4.warehouseFeeUSD).toBe(3.70);
  });

  it('rounds all amounts to 2 decimal places', () => {
    // costPrice = 12.345 produces non-round intermediate values
    const result = calculateCrossBorderPrice({ costPrice: 12.345, ...defaults });
    const fields = [
      result.sellingPriceRMB,
      result.sellingPriceUSD,
      result.warehouseFeeUSD,
      result.profitAmount,
      result.returnAmount,
    ];
    for (const val of fields) {
      // Verify value has at most 2 decimal places (within floating point tolerance)
      expect(Math.abs(val * 100 - Math.round(val * 100))).toBeLessThan(1e-10);
    }
  });

  it('throws error when returnRate + profitRate >= 1', () => {
    expect(() =>
      calculateCrossBorderPrice({ costPrice: 100, ...defaults, returnRate: 0.5, profitRate: 0.5 }),
    ).toThrow('denominator');

    expect(() =>
      calculateCrossBorderPrice({ costPrice: 100, ...defaults, returnRate: 0.8, profitRate: 0.3 }),
    ).toThrow('denominator');
  });

  it('calculates correct returnAmount and profitAmount', () => {
    const result = calculateCrossBorderPrice({ costPrice: 100, ...defaults });
    // sellingPriceRMB = 316.70, returnRate=0.1, profitRate=0.3
    expect(result.returnAmount).toBeCloseTo(31.67, 2);
    expect(result.profitAmount).toBeCloseTo(95.01, 2);
  });

  it('uses custom warehouseFeeSchedule when provided', () => {
    const customSchedule = [
      { max: 1, fee: 5.0 },
      { max: Infinity, fee: 10.0 },
    ];
    const result = calculateCrossBorderPrice({
      costPrice: 100,
      ...defaults,
      warehouseFeeSchedule: customSchedule,
    });
    expect(result.warehouseFeeUSD).toBe(5.0);
  });
});
