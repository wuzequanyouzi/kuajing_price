import { cachedExchangeRate } from './storage';

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const FETCH_TIMEOUT_MS = 5000;       // 5 seconds

/**
 * Get the latest RMB/USD exchange rate.
 *
 * Returns cached data when fresh (TTL: 30 min).
 * Implements stale-while-revalidate: returns stale data while refreshing in
 * the background.  Only blocks when no cache exists at all.
 */
export async function getExchangeRate(): Promise<number> {
  const cached = await cachedExchangeRate.getValue();

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.rate;
  }

  if (cached) {
    // Stale — return it while refreshing in background
    refreshExchangeRate().catch(() => {});
    return cached.rate;
  }

  // No cache at all — must wait for a fresh fetch
  return refreshExchangeRate();
}

/**
 * Force-refresh the exchange rate from the remote API.
 *
 * Primary: Frankfurter API (https://api.frankfurter.dev)
 * Fallback: ExchangeRate-API (https://open.er-api.com)
 * Graceful degradation: expired cache → final Error
 */
export async function refreshExchangeRate(): Promise<number> {
  // Primary: Frankfurter
  try {
    const data = await fetchWithTimeout(
      'https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY',
      FETCH_TIMEOUT_MS,
    );
    const rate = data.rates.CNY;
    await cachedExchangeRate.setValue({
      rate,
      timestamp: Date.now(),
      source: 'frankfurter',
    });
    return rate;
  } catch {
    // Fallback: ExchangeRate-API
    try {
      const data = await fetchWithTimeout(
        'https://open.er-api.com/v6/latest/USD',
        FETCH_TIMEOUT_MS,
      );
      const rate = data.rates.CNY;
      await cachedExchangeRate.setValue({
        rate,
        timestamp: Date.now(),
        source: 'exchange-rate-api',
      });
      return rate;
    } catch {
      // Both APIs failed — try to use expired cache
      const expired = await cachedExchangeRate.getValue();
      if (expired) {
        return expired.rate;
      }
      throw new Error(
        'Failed to fetch exchange rate: all APIs failed and no cache available',
      );
    }
  }
}

/** Fetch a URL with a timeout via AbortController. */
async function fetchWithTimeout(url: string, timeout: number): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}
