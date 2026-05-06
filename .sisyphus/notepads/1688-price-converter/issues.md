# Issues

## F3 Manual QA

### Scenario 2 TypeScript: bun:test module not found
- **Severity**: Low (test-only, non-blocking)
- **File**: src/__tests__/priceExtraction.test.ts, src/__tests__/usePriceCalculator.test.ts
- **Error**: TS2307 Cannot find module 'bun:test'
- **Root cause**: tsconfig extends .wxt/tsconfig.json — no bun-types configured. vue-tsc doesn't understand bun's module resolution.
- **Mitigation**: All 15 tests pass under `bun test`. Only affects type-checking via `vue-tsc --noEmit`.
- **Fix options**:
  1. Add `"types": ["bun-types"]` to tsconfig (need bun-types installed)
  2. Exclude test files from vue-tsc via `exclude` in tsconfig
  3. Accept as known tooling gap (most pragmatic)
