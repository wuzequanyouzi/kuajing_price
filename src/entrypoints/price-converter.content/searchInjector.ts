import { calculateCrossBorderPrice } from '../../composables/usePriceCalculator';
import type { PriceSettings } from '../../utils/storage';
import { parsePriceText } from './priceUtils';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SearchInjectorParams {
  settings: PriceSettings;
  exchangeRate: number;
}

// ─── Selectors ───────────────────────────────────────────────────────────────

const PRICE_ITEM_SELECTOR = '.page-offerlist .price-item';
const PRICE_ROW_PARENT = '.offer-price-row';
const INJECTED_CLASS = 'cross-border-price';
const OBSERVE_TARGET = '.page-offerlist';

// ─── Injector ────────────────────────────────────────────────────────────────

/**
 * Create a search page price injector.
 *
 * Scans 1688 search results for price items, calculates cross-border USD prices,
 * and injects them as styled spans next to the original prices.
 * Uses MutationObserver to handle AJAX-loaded products.
 *
 * @returns { cleanup, reInject } — cleanup disconnects observer + removes all
 *   injected spans; reInject clears tracking and re-processes all prices.
 */
export function createSearchInjector(params: SearchInjectorParams): {
  cleanup: () => void;
  reInject: () => void;
} {
  const processedElements = new Set<Element>();
  let observer: MutationObserver | null = null;

  // ── Injection logic ──────────────────────────────────────────────────────

  function injectPriceElement(el: Element): void {
    if (processedElements.has(el)) return;
    processedElements.add(el);

    const rawText = el.textContent?.trim() || '';
    const price = parsePriceText(rawText);
    if (price === null) return;

    const result = calculateCrossBorderPrice({
      costPrice: price,
      exchangeRate: params.exchangeRate,
      weight: params.settings.weight,
      firstMileFreight: params.settings.firstMileFreight,
      lastMileCost: params.settings.lastMileCost,
      unloadingFee: params.settings.unloadingFee,
      returnRate: params.settings.returnRate,
      profitRate: params.settings.profitRate,
    });

    // Find parent container for injection
    const priceRow = el.closest(PRICE_ROW_PARENT);
    if (!priceRow) return;

    // Skip if already has a cross-border-price span (safety check)
    if (priceRow.querySelector(`.${INJECTED_CLASS}`)) return;

    const span = document.createElement('span');
    span.className = INJECTED_CLASS;
    span.textContent = `($${result.sellingPriceUSD.toFixed(2)})`;
    span.style.cssText = 'color:#409eff;font-weight:bold;margin-left:8px;position:absolute;right:0;';
    priceRow.appendChild(span);
  }

  // ── Scan current DOM ──────────────────────────────────────────────────────

  function scanAll(): void {
    const priceElements = document.querySelectorAll<Element>(PRICE_ITEM_SELECTOR);
    for (const el of priceElements) {
      injectPriceElement(el);
    }
  }

  // ── Re-inject (clear tracking + re-scan) ──────────────────────────────────

  function reInject(): void {
    processedElements.clear();
    scanAll();
  }

  // ── MutationObserver for AJAX-loaded content ──────────────────────────────

  function setupObserver(): void {
    const target = document.querySelector(OBSERVE_TARGET);
    if (!target) return;

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          const el = node as Element;

          // Check if the added node itself is a price item
          if (el.matches(PRICE_ITEM_SELECTOR)) {
            injectPriceElement(el);
          }

          // Check descendants of the added subtree
          const descendants = el.querySelectorAll<Element>(PRICE_ITEM_SELECTOR);
          for (const descendant of descendants) {
            injectPriceElement(descendant);
          }
        }
      }
    });

    observer.observe(target, { childList: true, subtree: true });
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  function cleanup(): void {
    // Disconnect observer
    if (observer) {
      observer.disconnect();
      observer = null;
    }

    // Remove all injected spans
    const spans = document.querySelectorAll(`.${INJECTED_CLASS}`);
    for (const span of spans) {
      span.remove();
    }

    // Clear tracking
    processedElements.clear();
  }

  // ── Initialize ────────────────────────────────────────────────────────────

  scanAll();
  setupObserver();

  return { cleanup, reInject };
}
