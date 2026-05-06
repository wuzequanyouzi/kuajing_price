import { storage } from '#imports';

// ─── Types ───────────────────────────────────────────────────────────────────

/** Weight tier for warehouse operation fees */
export interface WeightTier {
  /** weight upper bound (kg), use Infinity for last tier */
  max: number;
  /** fee in USD */
  fee: number;
}

/** Warehouse fee schedule — array of ordered weight tiers */
export type WarehouseFeeSchedule = WeightTier[];

/** All configurable price settings */
export interface PriceSettings {
  /** weight in kg, default 1 */
  weight: number;
  /** first-mile freight in RMB, default 9 */
  firstMileFreight: number;
  /** last-mile delivery cost in RMB, default 70 */
  lastMileCost: number;
  /** unloading fee in RMB, default 0.58 */
  unloadingFee: number;
  /** return rate as ratio (e.g. 0.1 = 10%), default 0.1 */
  returnRate: number;
  /** profit rate as ratio (e.g. 0.3 = 30%), default 0.3 */
  profitRate: number;
  /** backup exchange rate (RMB/USD), default 7.2 */
  backupExchangeRate: number;
}

/** Cached exchange rate with timestamp */
export interface CachedExchangeRate {
  /** RMB per 1 USD */
  rate: number;
  /** milliseconds since epoch */
  timestamp: number;
  /** data source identifier */
  source: 'frankfurter' | 'exchange-rate-api' | 'fallback';
}

/** Result of a cross-border price calculation */
export interface PriceCalculatorResult {
  /** original 1688 price in RMB */
  costPrice: number;
  /** final selling price in RMB */
  sellingPriceRMB: number;
  /** final selling price in USD */
  sellingPriceUSD: number;
  /** warehouse fee in USD for the given weight */
  warehouseFeeUSD: number;
  /** profit in RMB */
  profitAmount: number;
  /** return cost in RMB */
  returnAmount: number;
}

// ─── Defaults ────────────────────────────────────────────────────────────────

export const DEFAULT_WAREHOUSE_FEE_SCHEDULE: WarehouseFeeSchedule = [
  { max: 0.45, fee: 1.40 },
  { max: 1,    fee: 1.45 },
  { max: 3,    fee: 2.00 },
  { max: 4.5,  fee: 2.40 },
  { max: 9,    fee: 3.30 },
  { max: Infinity, fee: 3.70 },
];

export const DEFAULT_PRICE_SETTINGS: PriceSettings = {
  weight: 1,
  firstMileFreight: 9,
  lastMileCost: 70,
  unloadingFee: 0.58,
  returnRate: 0.1,
  profitRate: 0.3,
  backupExchangeRate: 7.2,
};

// ─── Storage Items ───────────────────────────────────────────────────────────

/**
 * Persisted price settings (synced across devices via chrome.storage.sync).
 * All configurable fee parameters for the cross-border price calculation.
 */
export const priceSettings = storage.defineItem<PriceSettings>('sync:priceSettings', {
  version: 1,
  fallback: { ...DEFAULT_PRICE_SETTINGS },
});

/**
 * Warehouse operation fee schedule (synced across devices).
 * Ordered list of weight tiers mapping weight ranges to USD fees.
 */
export const warehouseFeeSchedule = storage.defineItem<WarehouseFeeSchedule>('sync:warehouseFeeSchedule', {
  version: 1,
  fallback: [...DEFAULT_WAREHOUSE_FEE_SCHEDULE],
});

/**
 * Cached exchange rate (local only — not synced, as it's device-specific).
 * Stores the latest fetched RMB/USD rate with a timestamp for TTL checks.
 * Null when no rate has been fetched yet.
 */
export const cachedExchangeRate = storage.defineItem<CachedExchangeRate | null>('local:cachedExchangeRate', {
  version: 1,
  fallback: null,
});
