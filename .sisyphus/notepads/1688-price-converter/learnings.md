# Learnings - 1688 Price Converter

## Task 1: WXT Project Initialization

- WXT v0.20.25 supports `--template vue` flag for Vue 3 template selection
- `npx wxt@latest init <project-name> --template vue --pm npm` creates project in a subdirectory
- WXT init creates default entrypoints: popup, background.ts, content.ts - these must be removed for a content-script-only extension
- `srcDir: 'src'` in wxt.config.ts tells WXT to look for entrypoints in `src/entrypoints/` instead of root `entrypoints/`
- `cssInjectionMode: 'ui'` in content script definition is required for Shadow DOM UI rendering
- Build successful: 499ms, 13.23kB total output
- WXT uses Vite 8.0.10 as bundler
- `@wxt-dev/module-vue` is already included by the Vue template
- `@wxt-dev/storage`, `element-plus`, `@element-plus/icons-vue` installed as additional dependencies
- Manifest.json in `.output/chrome-mv3/` confirms content_scripts and permissions are correctly merged
- Must use `npx wxt prepare` (runs via postinstall) to generate type definitions

## Task 6: Search Injector

- `calculateCrossBorderPrice` takes `CalculateCrossBorderPriceParams` which maps directly from `PriceSettings` fields
- `PriceSettings` does NOT include `warehouseFeeSchedule` — the default schedule is used via the calculator's default parameter
- Simple regex `/(\d+\.?\d*)/` with pre-cleaned string (strip ¥, commas, spaces) reliably handles all 1688 search price formats
- `Set<Element>` preferred over `WeakSet<Element>` for explicit lifecycle control (reInject needs to clear tracking)
- Dual-duplicate guard: both `processedElements.has()` and `querySelector('.cross-border-price')` check — belt and suspenders
- MutationObserver on `.page-offerlist` with `subtree:true` catches both direct price-item additions and entire offer-item subtrees
- Observer silently skips if target element doesn't exist — no error thrown, cleanup is a no-op

## Task 7: Detail Injector

- Extracted `parsePriceText` into shared `priceUtils.ts` to avoid duplication between search and detail injectors
- `searchInjector.ts` updated to import `parsePriceText` from `./priceUtils` — removed local definition
- Detail injector follows same pattern as search injector: Set tracking, MutationObserver, cleanup/reInject
- Key difference: detail injector injects span INTO `.item-price-stock` directly (appendChild) vs search injector that injects into `.offer-price-row` parent
- Only **first** `.item-price-stock` within each `.expand-view-item` is targeted via `el.querySelector(PRICE_SELECTOR)`
- MutationObserver watches `.expand-view-list` with `childList:true, subtree:true` for spec-switch DOM updates
- Type-check passes clean (`vue-tsc --noEmit`), only pre-existing error in index.ts (Promise.mount)

## Task 8: Integration

- `createShadowRootUi` in WXT 0.20.25 ALWAYS returns `Promise<ShadowRootContentScriptUi>` (async because CSS loading requires network call) — must use `await`
- TypeScript 5.9 prohibits using auto-imported `const` values (like `ContentScriptContext`) directly as type annotations — use `InstanceType<typeof ContentScriptContext>` instead
- App.vue does NOT accept props — it self-loads settings from storage in `onMounted`
- Each page transition (SPA navigation) requires: cleanup old UI → create new ShadowRootUI → mount Vue app → inject prices
- Use `ctx.setTimeout` for delays inside content scripts (auto-cleaned on context invalidation)
- Use `ctx.addEventListener` with `window` target and `'wxt:locationchange'` type for SPA navigation detection
- `ctx.onInvalidated()` registers cleanup callbacks, returns an `unregister` function
- Module-level state (`currentSettings`, `currentRate`, injector refs) persists across SPA navigations within the same tab
- Settings synchronization: drawer save → storage → watch callback → Object.assign currentSettings → reInject()
- 300ms delay before price injection lets 1688's dynamic DOM settle (both detail and search pages)
- Build output: 982 kB JS + 386 kB CSS = 1.37 MB total (Element Plus bundled into content script)
