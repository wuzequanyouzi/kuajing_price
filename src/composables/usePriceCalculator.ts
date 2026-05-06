import {
  type WeightTier,
  type WarehouseFeeSchedule,
  DEFAULT_WAREHOUSE_FEE_SCHEDULE,
  type PriceCalculatorResult,
} from '../utils/storage';

export interface CalculateCrossBorderPriceParams {
  costPrice: number;
  exchangeRate: number;
  weight?: number;
  firstMileFreight?: number;
  lastMileCost?: number;
  unloadingFee?: number;
  returnRate?: number;
  profitRate?: number;
  warehouseFeeSchedule?: WarehouseFeeSchedule;
}

function getWarehouseFee(weight: number, schedule: WarehouseFeeSchedule): number {
  for (const tier of schedule) {
    if (weight <= tier.max) {
      return tier.fee;
    }
  }
  return schedule[schedule.length - 1]?.fee ?? 3.70;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

export function calculateCrossBorderPrice(
  params: CalculateCrossBorderPriceParams,
): PriceCalculatorResult {
  const {
    costPrice,
    exchangeRate,
    weight = 1,
    firstMileFreight = 9,
    lastMileCost = 70,
    unloadingFee = 0.58,
    returnRate = 0.1,
    profitRate = 0.3,
    warehouseFeeSchedule = DEFAULT_WAREHOUSE_FEE_SCHEDULE,
  } = params;

  const denominator = 1 - returnRate - profitRate;
  if (denominator <= 0) {
    throw new Error(
      `Invalid rates: returnRate(${returnRate}) + profitRate(${profitRate}) = ${returnRate + profitRate} >= 1. The denominator cannot be zero or negative.`,
    );
  }

  const warehouseFeeUSD = getWarehouseFee(weight, warehouseFeeSchedule);
  const warehouseFeeRMB = warehouseFeeUSD * exchangeRate;

  const numerator = costPrice + firstMileFreight + lastMileCost + unloadingFee + warehouseFeeRMB;
  const sellingPriceRMB = numerator / denominator;
  const sellingPriceUSD = sellingPriceRMB / exchangeRate;
  const returnAmount = sellingPriceRMB * returnRate;
  const profitAmount = sellingPriceRMB * profitRate;

  return {
    costPrice,
    sellingPriceRMB: round2(sellingPriceRMB),
    sellingPriceUSD: round2(sellingPriceUSD),
    warehouseFeeUSD: round2(warehouseFeeUSD),
    returnAmount: round2(returnAmount),
    profitAmount: round2(profitAmount),
  };
}
