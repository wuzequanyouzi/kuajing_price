import { defineContentScript, createShadowRootUi } from '#imports';
import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import './style.css';
import App from './App.vue';
import { priceSettings } from '../../utils/storage';
import { DEFAULT_PRICE_SETTINGS } from '../../utils/storage';
import type { PriceSettings } from '../../utils/storage';
import { getExchangeRate } from '../../utils/exchangeRate';
import { createSearchInjector } from './searchInjector';
import { createDetailInjector } from './detailInjector';

// ─── Module-level State ─────────────────────────────────────────────────────

let currentSettings: PriceSettings = { ...DEFAULT_PRICE_SETTINGS };
let currentRate = 0;
let searchInjector: ReturnType<typeof createSearchInjector> | null = null;
let detailInjector: ReturnType<typeof createDetailInjector> | null = null;
let uiResult: Awaited<ReturnType<typeof createShadowRootUi>> | null = null;
let handlePageDebounceId: number | null = null;

export default defineContentScript({
  matches: [
    'https://detail.1688.com/*',
    'https://s.1688.com/*',
    'https://m.1688.com/*',
    'https://www.1688.com/*',
  ],
  cssInjectionMode: 'ui',

  async main(ctx) {
    // ── Load persisted settings ────────────────────────────────────────
    const savedSettings = await priceSettings.getValue();
    if (savedSettings) {
      Object.assign(currentSettings, savedSettings);
    }

    // ── Fetch exchange rate ────────────────────────────────────────────
    // Falls back to backupExchangeRate if all APIs fail.
    // On success: update backup rate so settings always have the latest value.
    try {
      currentRate = await getExchangeRate();
      currentSettings.backupExchangeRate = currentRate;
      await priceSettings.setValue(currentSettings);
    } catch {
      currentRate = currentSettings.backupExchangeRate;
    }

    // ── Watch settings from storage ────────────────────────────────────
    // When the user saves settings via the drawer (App.vue → storage),
    // this callback reloads them and re-injects prices in-place.
    const settingsUnwatch = await priceSettings.watch(() => {
      priceSettings.getValue().then((s) => {
        if (s) Object.assign(currentSettings, s);
        if (searchInjector) searchInjector.reInject();
        if (detailInjector) detailInjector.reInject();
      });
    });
    ctx.onInvalidated(settingsUnwatch);

    // ── Handle initial page load ───────────────────────────────────────
    await handlePage(ctx);

    // ── Handle SPA navigation ─────────────────────────────────────────
    // 1688 uses HTML5 history pushState/replaceState for client-side
    // navigation (detail ↔ search transitions). WXT synthesizes
    // 'wxt:locationchange' for these events so we can re-route.
    // Debounce: 500 ms to avoid duplicate triggers for the same nav.
    ctx.addEventListener(window, 'wxt:locationchange', () => {
      if (handlePageDebounceId) clearTimeout(handlePageDebounceId);
      handlePageDebounceId = ctx.setTimeout(() => {
        handlePageDebounceId = null;
        handlePage(ctx).catch(() => {});
      }, 500);
    });
  },
});

// ─── Page Router ───────────────────────────────────────────────────────────

/**
 * Route to the correct page handler based on current URL.
 * Matches 1688's detail-page pattern and search-page patterns.
 * On unsupported pages, cleans up everything.
 */
async function handlePage(ctx: InstanceType<typeof ContentScriptContext>): Promise<void> {
  const pathname = location.pathname;

  // Detail: /offer/123456789.html
  const isDetail = /\/offer\/\d+\.html/.test(pathname);
  // Search: /selloffer/... or query params with offer_search
  const isSearch =
    pathname.includes('/selloffer/') || location.search.includes('offer_search');

  if (isDetail) {
    await mountDetailPage(ctx);
  } else if (isSearch) {
    await mountSearchPage(ctx);
  } else {
    cleanupAll();
  }
}

// ─── Detail Page ───────────────────────────────────────────────────────────

async function mountDetailPage(ctx: InstanceType<typeof ContentScriptContext>): Promise<void> {
  cleanupAll();

  const exchangeRate = currentRate || currentSettings.backupExchangeRate;

  const ui = await createShadowRootUi(ctx, {
    name: 'price-converter-ui',
    position: 'overlay',
    anchor: 'body',
    append: 'last',
    zIndex: 2147483647,
    isolateEvents: true,
    onMount(container) {
      // App.vue self-loads settings from storage via onMounted.
      const app = createApp(App);
      app.provide('teleportTarget', container);
      app.use(ElementPlus, { locale: zhCn });
      app.mount(container);
      return app;
    },
    onRemove(app) {
      app?.unmount();
    },
  });
  uiResult = ui;
  ui.mount();

  // Delay injection to let 1688's dynamic price DOM settle
  ctx.setTimeout(() => {
    detailInjector = createDetailInjector({
      settings: currentSettings,
      exchangeRate,
    });
  }, 300);
}

// ─── Search Page ───────────────────────────────────────────────────────────

async function mountSearchPage(ctx: InstanceType<typeof ContentScriptContext>): Promise<void> {
  cleanupAll();

  const exchangeRate = currentRate || currentSettings.backupExchangeRate;

  const ui = await createShadowRootUi(ctx, {
    name: 'price-converter-ui',
    position: 'overlay',
    anchor: 'body',
    append: 'last',
    zIndex: 2147483647,
    isolateEvents: true,
    onMount(container) {
      const app = createApp(App);
      app.provide('teleportTarget', container);
      app.use(ElementPlus, { locale: zhCn });
      app.mount(container);
      return app;
    },
    onRemove(app) {
      app?.unmount();
    },
  });
  uiResult = ui;
  ui.mount();

  // Delay injection to let 1688's search result DOM settle
  ctx.setTimeout(() => {
    searchInjector = createSearchInjector({
      settings: currentSettings,
      exchangeRate,
    });
  }, 300);
}

// ─── Cleanup ───────────────────────────────────────────────────────────────

/**
 * Tear down ALL active UI and injectors.
 * Called before every page transition to ensure clean state.
 */
function cleanupAll(): void {
  if (searchInjector) {
    searchInjector.cleanup();
    searchInjector = null;
  }
  if (detailInjector) {
    detailInjector.cleanup();
    detailInjector = null;
  }
  if (uiResult) {
    uiResult.remove();
    uiResult = null;
  }
}
