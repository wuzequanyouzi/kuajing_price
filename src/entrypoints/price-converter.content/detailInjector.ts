import { calculateCrossBorderPrice } from '../../composables/usePriceCalculator';
import type { PriceSettings } from '../../utils/storage';
import { parsePriceText } from './priceUtils';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface DetailInjectorParams {
  settings: PriceSettings;
  exchangeRate: number;
}

// ─── Selectors ───────────────────────────────────────────────────────────────

const VIEW_ITEM_SELECTOR = '.expand-view-item';
const PRICE_SELECTOR = '.item-price-stock';
const INJECTED_CLASS = 'cross-border-price';
const OBSERVE_TARGET = '.expand-view-list';

// ─── Injector ────────────────────────────────────────────────────────────────

/**
 * Create a detail page price injector for 1688 product detail pages.
 *
 * Scans each `.expand-view-item` for the **first** `.item-price-stock`,
 * calculates the cross-border USD price, and injects it as a styled span
 * inside that price element.
 * Uses MutationObserver on `.expand-view-list` to handle spec switches
 * (e.g., color/size changes that update the price DOM).
 *
 * @returns { cleanup, reInject } — cleanup disconnects observer + removes all
 *   injected spans; reInject clears tracking and re-processes all prices.
 */
export function createDetailInjector(params: DetailInjectorParams): {
  cleanup: () => void;
  reInject: () => void;
} {
  const processedElements = new Set<Element>();
  let observer: MutationObserver | null = null;

  // ── Injection logic ──────────────────────────────────────────────────────

  function injectDetailViewItem(el: Element): void {
    if (!el || processedElements.has(el)) return;
    processedElements.add(el);

    // Find FIRST .item-price-stock within this expand-view-item
    const priceEl = el.querySelector(PRICE_SELECTOR);
    if (!priceEl) return;

    // Skip if already has a cross-border-price span (safety check from re-injection)
    if (priceEl.querySelector(`.${INJECTED_CLASS}`)) return;

    const rawText = priceEl.textContent?.trim() || '';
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

    const span = document.createElement('span');
    span.className = INJECTED_CLASS;
    span.textContent = `($${result.sellingPriceUSD.toFixed(2)})`;
    span.style.cssText = 'color:#409eff;font-weight:bold;margin-left:8px;';
    priceEl.appendChild(span);
  }

  // ── Scan current DOM ──────────────────────────────────────────────────────

  function scanAll(): void {
    const viewItems = document.querySelectorAll<Element>(VIEW_ITEM_SELECTOR);
    for (const el of viewItems) {
      injectDetailViewItem(el);
    }
  }

  // ── Re-inject (clear tracking + re-scan) ──────────────────────────────────

  function reInject(): void {
    // Remove old injected spans before re-scanning
    const spans = document.querySelectorAll(`.${INJECTED_CLASS}`);
    for (const span of spans) {
      span.remove();
    }
    processedElements.clear();
    scanAll();
  }

  // ── MutationObserver for spec-switch DOM updates ──────────────────────────

  function setupObserver(): void {
    const target = document.querySelector(OBSERVE_TARGET);
    if (!target) return;

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          const el = node as Element;

          // Check if the added node itself is a view item
          if (el.matches(VIEW_ITEM_SELECTOR)) {
            injectDetailViewItem(el);
          }

          // Check descendants of the added subtree
          const descendants = el.querySelectorAll<Element>(VIEW_ITEM_SELECTOR);
          for (const descendant of descendants) {
            injectDetailViewItem(descendant);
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
