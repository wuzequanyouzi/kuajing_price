# 1688跨境价格折算浏览器插件

## TL;DR

> **Quick Summary**: 开发一个WXT+Element Plus+Vue 3浏览器插件，在1688页面注入悬浮按钮，点击打开抽屉配置跨境费用参数，并自动将搜索列表页和商品详情页的RMB价格折算为USD跨境价，直接注入页面DOM。
> 
> **Deliverables**:
> - WXT项目初始化（Vue 3 + Element Plus集成）
> - 类型化存储层（`@wxt-dev/storage`，全部可配参数持久化）
> - 汇率获取模块（Frankfurter API + 30min缓存 + 备选API）
> - 价格计算引擎（比例反算法，仓库操作费按重量查表）
> - 设置抽屉面板（浮动按钮触发，Element Plus Drawer）
> - 搜索列表页价格注入（`.page-offerlist .price-item` → `.offer-price-row`添加$xxx）
> - 商品详情页价格注入（`.expand-view-list` → `.item-price-stock`添加$xxx）
> - SPA导航支持（`wxt:locationchange`监听 + 动态DOM注入 + AJAX增量内容）
> 
> **Estimated Effort**: Medium (8个实现任务 + 1个测试任务)
> **Parallel Execution**: YES - 4 waves
> **Critical Path**: T1 → T3 → T4 → T5 → T7 → T8

---

## Context

### Original Request

开发一个浏览器插件，使用WXT框架+Element Plus+Vue 3+content.js模式，在1688商品页面上做悬浮按钮，点击打开抽屉配置跨境费用参数。根据公式将1688商品价格折算为USD跨境价，并注入到搜索列表页和商品详情页的DOM中。

### Interview Summary

**Key Discussions**:
- **公式**: 确认使用比例反算法——退货(10%)和利润(30%)基于最终售价，推导得 `售价 = (不含比例费) / (1-0.1-0.3) = (不含比例费) / 0.6`
- **成本定义**: 1688页面展示的标价即为"成本"
- **重量**: 固定默认值1kg，在抽屉面板可改，不抓取页面重量信息
- **头程**: 默认1kg=9RMB固定值，抽屉可改
- **汇率**: 自动获取实时汇率，Frankfurter API（主要）+ ExchangeRate-API（备选），无需API Key，30分钟TTL缓存
- **抽屉**: 仅含费用参数设置面板，价格折算结果直接展示在1688页面DOM上（内联）
- **测试策略**: 后补测试

**Research Findings**:
- WXT v0.20.25提供 `createShadowRootUi` + `cssInjectionMode: 'ui'` 实现完整CSS隔离
- Element Plus在Shadow DOM中存在teleport问题（Drawer默认teleport到`document.body`），需通过`provide/inject`传递`teleportTarget`解决
- 1688是重SPA应用，需监听`wxt:locationchange`处理客户端路由
- 需匹配多个子域名：`detail.1688.com`, `s.1688.com`, `m.1688.com`, `www.1688.com`

### Metis Review

**Metis Found 2 Critical Technical Risks** (addressed in Technical Pre-Flight below):
1. **Element Plus Shadow DOM Teleport Issue**: `el-drawer`默认teleport到`document.body`（外部），导致样式丢失。通过`provide/inject`传递`teleportTarget` + 每组件设置`append-to`解决。
2. **1688 SPA Navigation**: WXT `matches`数组仅覆盖初始加载，SPA路由切换不触发重新注入。通过`wxt:locationchange`事件 + 路径检测 + 清理/重建逻辑解决。

---

## Technical Pre-Flight (Addressing Metis Findings)

### Pattern A: Element Plus Shadow DOM Teleport Fix

```typescript
// content script: index.ts — onMount注入teleportTarget
onMount: (container, shadow) => {
  const teleportTarget = container; // 使用shadow root内的容器作为teleport目标
  const app = createApp(App);
  app.provide('teleportTarget', teleportTarget);
  app.mount(container);
  return app;
}
```

```vue
<!-- 所有overlay组件必须设置 -->
<el-drawer :append-to-body="false" :append-to="teleportTarget" />
```

### Pattern B: SPA Navigation Handling

```typescript
main(ctx) {
  handlePage(ctx);
  ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
    cleanupUI();     // 清除旧的DOM注入和MutationObserver
    handlePage(ctx); // 根据新URL重新注入
  });
}

function handlePage(ctx) {
  const pathname = location.pathname;
  if (pathname.includes('/offer/') && /\.html$/.test(pathname)) {
    mountDetailPage(ctx);
  } else if (pathname.includes('/selloffer/')) {
    mountSearchPage(ctx);
  } else {
    cleanupUI(ctx); // 非商品页，不展示按钮
  }
}
```

---

## Work Objectives

### Core Objective
开发一个WXT浏览器插件，在1688页面提供跨境价格折算功能——通过可配置抽屉设置费用参数，自动将页面上展示的RMB价格实时折算为USD跨境价并注入DOM。

### Concrete Deliverables
- WXT项目脚手架 + Vue 3 + Element Plus集成
- 类型化存储模块（所有费用参数可读写）
- 汇率获取 + 缓存模块
- 价格计算composable
- 浮动按钮 + 设置抽屉UI（Shadow DOM内）
- 搜索列表页DOM注入逻辑（含MutationObserver）
- 商品详情页DOM注入逻辑
- 后补测试（验证计算逻辑 + DOM注入）

### Definition of Done
- [ ] `npx wxt build` 生成合法的Chrome插件zip包
- [ ] 在1688搜索列表页，每个商品的 `.offer-price-row` 中出现 `($xx.xx)` 格式的折算价
- [ ] 在1688商品详情页，`.expand-view-item` 第一个 `.item-price-stock` 中出现 `($xx.xx)`
- [ ] 抽屉中修改任一费用参数后，页面注入价格实时更新
- [ ] 汇率获取失败时，使用上次缓存的汇率（无缓存时显示"汇率获取中"）
- [ ] SPA页面切换时（搜索→详情→搜索），折算价正确重新注入

### Must Have
- 悬浮按钮始终可见（1688商品页面），点击打开/关闭抽屉
- 所有费用参数可配置，修改后价格实时重算
- 搜索列表页和商品详情页均支持价格注入
- SPA导航下功能正常
- 设置持久化（关闭浏览器后不丢失）

### Must NOT Have (Guardrails)
- ❌ **禁止**使用popup弹窗或options页面（仅content script + drawer）
- ❌ **禁止**从页面抓取商品重量（仅使用固定默认值）
- ❌ **禁止**Element Plus overlay组件使用默认teleport（必须设置`append-to`）
- ❌ **禁止**在非1688页面或1688非商品页（首页等）显示悬浮按钮
- ❌ **禁止**重复注入DOM（每次注入前需清除旧内容）
- ❌ **禁止**使用`spa: true`（WXT未实现），改用`wxt:locationchange`
- ❌ **禁止**在drawer中使用`el-select`、`el-dropdown`、`el-popover`（额外teleport复杂度）
- ❌ **禁止**使用Element Plus之外的附加组件（el-table、el-tooltip等），MVP仅用el-drawer + el-form + el-input-number + el-slider
- ❌ **禁止**多语言、多币种、价格历史记录

---

## Verification Strategy (MANDATORY)

> **ZERO HUMAN INTERVENTION** - ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: NO (全新项目，将在任务中包含)
- **Automated tests**: Tests-after（后补测试）
- **Framework**: vitest（WXT内置测试支持）
- **Test task**: 最后执行，覆盖价格计算逻辑和DOM操作助手函数

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **Frontend/UI**: Use Playwright — Navigate 1688 pages, verify DOM injection, screenshot
- **Module/Logic**: Use Bash (bun test) — Run vitest suite, verify all pass
- **Build**: Use Bash — `npx wxt build` verify output exists

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately — foundation, ALL parallel):
├── Task 1: WXT项目初始化 + 脚手架配置 [quick]
├── Task 2: 类型定义 + 存储模块 [quick]
└── Task 3: 汇率获取模块 [quick]

Wave 2 (After Wave 1 — core logic, parallel):
├── Task 4: 价格计算composable [quick]
└── Task 5: 设置抽屉UI组件 [visual-engineering]

Wave 3 (After Wave 2 — DOM injection, parallel):
├── Task 6: 搜索列表页DOM注入 [unspecified-high]
└── Task 7: 商品详情页DOM注入 [unspecified-high]

Wave 4 (After Wave 3 — integration + test):
├── Task 8: 主入口整合 + SPA导航 [deep]
└── Task 9: 后补测试 [tester]

Wave FINAL (After ALL tasks — verification):
├── Task F1: Plan compliance audit [oracle]
├── Task F2: Code quality review [unspecified-high]
├── Task F3: Real manual QA [unspecified-high + playwright]
└── Task F4: Scope fidelity check [deep]
→ Present results → Get explicit user okay

Critical Path: T1 → T3 → T4 → T5 → T7 → T8
Parallel Speedup: ~60% faster than sequential
Max Concurrent: 3 (Wave 1)
```

### Dependency Matrix

| Task | Blocked By | Blocks | Wave |
|------|-----------|--------|------|
| 1 | - | 2,3,5,6,7,8 | 1 |
| 2 | 1 | 4,5 | 1 |
| 3 | 1 | 4 | 1 |
| 4 | 2,3 | 5,6,7 | 2 |
| 5 | 1,2,4 | 8 | 2 |
| 6 | 1,4 | 8 | 3 |
| 7 | 1,4 | 8 | 3 |
| 8 | 5,6,7 | 9 | 4 |
| 9 | 8 | F1-F4 | 4 |

### Agent Dispatch Summary

| Wave | Count | Agents |
|------|-------|--------|
| 1 | 3 | T1→quick, T2→quick, T3→quick |
| 2 | 2 | T4→quick, T5→visual-engineering |
| 3 | 2 | T6→unspecified-high, T7→unspecified-high |
| 4 | 2 | T8→deep, T9→test |
| FINAL | 4 | F1→oracle, F2→unspecified-high, F3→unspecified-high+playwright, F4→deep |

---

## TODOs

> Implementation + Test = ONE Task. Never separate.
> EVERY task MUST have: Recommended Agent Profile + Parallelization info + QA Scenarios.

- [x] 1. WXT项目初始化 + 脚手架配置

  **What to do**:
  - 使用 `npx wxt@latest init` 初始化项目，选择Vue模板
  - 安装依赖: `@wxt-dev/module-vue`, `element-plus`, `@element-plus/icons-vue`, `@wxt-dev/storage`
  - 配置 `wxt.config.ts`: 设置 `srcDir: 'src'`, 添加 `@wxt-dev/module-vue` 模块, `manifest.permissions: ['storage']`, `manifest.host_permissions` (Frankfurter + ExchangeRate API域名)
  - 配置 `cssInjectionMode: 'ui'` 在content script定义中
  - 创建目录结构: `src/entrypoints/price-converter.content/`, `src/utils/`, `src/composables/`
  - 创建最小可工作的content script验证框架: `defineContentScript` + `createShadowRootUi`（先挂载一个简单的"Hello" div）
  - 验证 `npx wxt build` 成功生成 `.output/chrome-mv3/` 产物

  **Must NOT do**:
  - 不要创建popup或options页面entrypoint
  - 不要使用`spa: true`配置
  - 不要添加Element Plus全局CSS（在content script内部按需导入）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 标准WXT脚手架初始化，配置文件修改，无复杂逻辑
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 2, 3)
  - **Blocks**: Tasks 2, 3, 5, 6, 7, 8
  - **Blocked By**: None (can start immediately)

  **References**:
  - Official WXT installation: `https://wxt.dev/guide/installation.html` — 脚手架命令和模板选择
  - WXT project structure: `https://wxt.dev/guide/essentials/project-structure.html` — 标准目录结构
  - WXT Vue module: `https://wxt.dev/guide/essentials/frontend-frameworks.html` — Vue 3集成配置
  - WXT manifest config: `https://wxt.dev/guide/essentials/config/manifest.html` — manifest权限声明
  - WXT content scripts: `https://wxt.dev/guide/essentials/content-scripts.html#shadow-root` — createShadowRootUi API

  **Acceptance Criteria**:
  - [ ] `npx wxt build` 退出码为0，`.output/chrome-mv3/` 存在manifest.json
  - [ ] 项目目录结构符合WXT约定（entrypoints/, utils/, composables/）
  - [ ] 简单Hello div能在Shadow DOM内渲染（验证基础框架可用）

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: WXT build succeeds and generates valid extension
    Tool: Bash
    Preconditions: package.json has all dependencies installed
    Steps:
      1. Run: npx wxt build
      2. Check exit code is 0
      3. Verify .output/chrome-mv3/manifest.json exists
      4. Read manifest.json — verify "content_scripts" array exists
      5. Read manifest.json — verify "permissions" includes "storage"
    Expected Result: Exit code 0, manifest.json exists with content_scripts and storage permission
    Failure Indicators: Non-zero exit code, missing manifest.json, missing content_scripts, missing storage permission
    Evidence: .sisyphus/evidence/task-1-build-success.txt

  Scenario: Project structure follows WXT conventions
    Tool: Bash
    Preconditions: Task completed
    Steps:
      1. ls src/entrypoints/price-converter.content/
      2. ls src/utils/
      3. ls src/composables/
    Expected Result: All three directories exist and are non-empty
    Failure Indicators: Missing directory, empty directory
    Evidence: .sisyphus/evidence/task-1-structure.txt
  ```

  **Evidence to Capture**:
  - [ ] Build output log → `task-1-build-success.txt`
  - [ ] Directory listing → `task-1-structure.txt`

  **Commit**: YES (groups with Task 2, 3)
  - Message: `feat(scaffold): init WXT project with Vue 3 + Element Plus`
  - Files: `wxt.config.ts`, `package.json`, `src/entrypoints/price-converter.content/index.ts`, `tsconfig.json`

- [x] 2. 类型定义 + 存储模块

  **What to do**:
  - 在 `src/utils/storage.ts` 中使用 `@wxt-dev/storage` 的 `storage.defineItem` 定义所有配置项的类型化存储：
    - `priceSettings`: 包含所有费用参数（头程、尾程、卸货费、退货比例、利润比例、商品重量、汇率备用值）
    - `warehouseFeeSchedule`: 仓库操作费按重量区间的映射表（默认6个区间的USD价格）
    - `cachedExchangeRate`: 缓存的汇率值 + 时间戳
  - 定义完整的TypeScript类型: `PriceSettings`, `WeightTier`, `WarehouseFeeSchedule`, `CachedExchangeRate`
  - 提供合理的默认值（fallback）: 头程9、尾程70、卸货0.58、退货0.1、利润0.3、重量1、默认汇率7.2
  - 仓库操作费默认区间: `[{max: 0.45, fee: 1.40}, {max: 1, fee: 1.45}, {max: 3, fee: 2.00}, {max: 4.5, fee: 2.40}, {max: 9, fee: 3.30}, {max: Infinity, fee: 3.70}]`
  - 导出所有storage items和类型

  **Must NOT do**:
  - 不要使用`localStorage`（必须用`@wxt-dev/storage`即chrome.storage）
  - 不要在模块顶层直接调用`storage.getItem`（必须在async context内）
  - 不要省略`version`字段（用于未来schema迁移）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 标准TypeScript类型定义和@wxt-dev/storage API使用
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 3)
  - **Blocks**: Tasks 4, 5
  - **Blocked By**: Task 1 (需要wxt项目结构)

  **References**:
  - WXT Storage docs: `https://wxt.dev/storage.html` — `storage.defineItem` API、类型化、versioning
  - WXT Storage guide: `https://wxt.dev/guide/essentials/storage.html` — 使用模式和fallback

  **Acceptance Criteria**:
  - [ ] `src/utils/storage.ts` 存在，导出 `priceSettings`, `warehouseFeeSchedule`, `cachedExchangeRate` 三个storage items
  - [ ] `PriceSettings` 类型包含所有8个参数
  - [ ] `WarehouseFeeSchedule` 类型为 `WeightTier[]`（6个区间）
  - [ ] 每个storage item有正确的`fallback`默认值

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Storage items are correctly defined with fallback values
    Tool: Bash (bun repl)
    Preconditions: Task 1 completed (WXT project exists)
    Steps:
      1. Import storage items in a test script
      2. Read each storage item's fallback value
      3. Assert priceSettings.fallback.firstMileFreight === 9
      4. Assert priceSettings.fallback.lastMileCost === 70
      5. Assert warehouseFeeSchedule.fallback.length === 6
    Expected Result: All fallback values match the default specifications
    Failure Indicators: Missing or incorrect fallback values
    Evidence: .sisyphus/evidence/task-2-storage-types.txt
  ```

  **Evidence to Capture**:
  - [ ] 类型验证结果 → `task-2-storage-types.txt`

  **Commit**: YES (groups with Task 1, 3)
  - Message: `feat(scaffold): init WXT project with Vue 3 + Element Plus`
  - Files: `src/utils/storage.ts`, `src/types/index.ts`

- [x] 3. 汇率获取模块

  **What to do**:
  - 创建 `src/utils/exchangeRate.ts`，实现 `getExchangeRate(): Promise<number>` 函数
  - 主API: `https://api.frankfurter.dev/v2/rate/USD/CNY` — 返回 `[{ date, base: "USD", quote: "CNY", rate: 7.xxx }]`
  - 备选API: `https://open.er-api.com/v6/latest/USD` — 返回 `{ rates: { CNY: 7.xxx } }`
  - 缓存策略: 使用 `cachedExchangeRate` storage item，30分钟TTL
    - 缓存未过期 → 直接返回缓存值
    - 缓存过期 → 返回缓存值 + 后台fetch更新（stale-while-revalidate）
    - 无缓存 → 等待fetch完成
  - 错误处理: 主API超时/失败 → 降级到备选API → 备选也失败 → 返回缓存值（即使过期）→ 无缓存则抛出错误
  - Timeout设为5秒（避免长时间等待）
  - 导出 `getExchangeRate()` 和 `refreshExchangeRate()` (强制刷新)

  **Must NOT do**:
  - 不要在content script中直接fetch（应通过message passing让background fetch，绕过CORS）
  - 不要硬编码API key
  - 不要使用同步fetch

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 简单fetch+cache逻辑，标准API调用模式
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 2)
  - **Blocks**: Task 4
  - **Blocked By**: Task 1 (需要wxt项目结构和storage模块)

  **References**:
  - Frankfurter API docs: `https://frankfurter.dev` — API endpoint和响应格式
  - ExchangeRate-API docs: `https://www.exchangerate-api.com/docs/free` — 免费endpoint格式
  - WXT storage: `src/utils/storage.ts` — `cachedExchangeRate` storage item

  **Acceptance Criteria**:
  - [ ] `src/utils/exchangeRate.ts` 存在，导出 `getExchangeRate()` 和 `refreshExchangeRate()`
  - [ ] `getExchangeRate()` 返回number类型的汇率值
  - [ ] 缓存30分钟内的请求不触发实际API调用
  - [ ] 主API失败时自动切换到备选API
  - [ ] 全部API失败但有过期缓存时返回过期缓存值

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Successful rate fetch from primary API
    Tool: Bash
    Preconditions: Network connectivity, Frankfurter API accessible
    Steps:
      1. Call getExchangeRate() and await result
      2. Assert result is a number > 6 and < 8 (reasonable CNY/USD range)
      3. Verify result has 4 decimal precision
    Expected Result: Returns a valid exchange rate (e.g., 7.2345)
    Failure Indicators: Result is NaN, 0, negative, or outside reasonable range
    Evidence: .sisyphus/evidence/task-3-rate-fetch.txt

  Scenario: Cache returns without API call on second request
    Tool: Bash
    Preconditions: First getExchangeRate() call completed successfully
    Steps:
      1. Call getExchangeRate() a second time within 30s of first
      2. Mock/spy on fetch to verify 0 API calls made
      3. Assert returned value matches first call's value
    Expected Result: Returns cached value, 0 additional API calls
    Failure Indicators: Makes redundant API call within TTL window
    Evidence: .sisyphus/evidence/task-3-cache-hit.txt
  ```

  **Evidence to Capture**:
  - [ ] 汇率获取成功日志 → `task-3-rate-fetch.txt`
  - [ ] 缓存命中验证 → `task-3-cache-hit.txt`

  **Commit**: YES (groups with Task 1, 2)
  - Message: `feat(scaffold): init WXT project with Vue 3 + Element Plus`
  - Files: `src/utils/exchangeRate.ts`

- [x] 4. 价格计算Composable

  **What to do**:
  - 创建 `src/composables/usePriceCalculator.ts`
  - 实现核心计算函数 `calculateCrossBorderPrice(params): CalculationResult`
  - 计算逻辑：
    1. 根据重量查找仓库操作费（遍历`warehouseFeeSchedule`，找到第一个 `max >= 重量` 的区间）
    2. `numerator = cost_price + firstMileFreight + lastMileCost + unloadingFee + warehouseFeeUSD * exchangeRate`
    3. `denominator = 1 - returnRate - profitRate`
    4. `sellingPriceRMB = numerator / denominator`
    5. `sellingPriceUSD = sellingPriceRMB / exchangeRate`
    6. 返回 `{ sellingPriceRMB, sellingPriceUSD, warehouseFeeUSD, profitAmount, returnAmount }`
  - 导出TypeScript类型: `CalculationParams`（输入）、`CalculationResult`（输出）
  - 边界条件处理: 分母为0时（退货+利润=100%）返回错误提示
  - 精度: 所有金额保留2位小数（`Math.round(x * 100) / 100`）

  **Must NOT do**:
  - 不要在composable内部直接读写storage（通过参数传入，保持纯函数）
  - 不要使用`ref`/`reactive`（这是纯计算函数，不涉及Vue响应式）
  - 不要引入Element Plus依赖

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 纯数值计算函数，无UI依赖，标准算法实现
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Task 5)
  - **Blocks**: Tasks 5, 6, 7
  - **Blocked By**: Tasks 2, 3 (需要类型定义和汇率获取)

  **References**:
  - Storage types: `src/utils/storage.ts` — `PriceSettings` 和 `WarehouseFeeSchedule` 类型
  - Exchange rate module: `src/utils/exchangeRate.ts` — `getExchangeRate()` 签名

  **Acceptance Criteria**:
  - [ ] `calculateCrossBorderPrice` 函数可被import和调用
  - [ ] 默认参数下，成本100 RMB → `sellingPriceUSD ≈ (100+9+70+0.58+1.45*7.2)/0.6/7.2 ≈ 44.12` (验证数值合理性)
  - [ ] 修改重量从1→3kg，仓库操作费从$1.45→$2.00
  - [ ] `returnRate + profitRate >= 1` 时抛出Error

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Default parameter calculation produces correct price
    Tool: Bash (bun repl)
    Preconditions: All default values as specified
    Steps:
      1. Import calculateCrossBorderPrice
      2. Call with params: { costPrice: 100, weight: 1, firstMileFreight: 9, lastMileCost: 70, unloadingFee: 0.58, returnRate: 0.1, profitRate: 0.3, exchangeRate: 7.2, warehouseFeeSchedule: [...defaults...] }
      3. Assert sellingPriceUSD is a positive number
      4. Assert sellingPriceRMB / exchangeRate ≈ sellingPriceUSD
      5. Verify: numerator = 100+9+70+0.58+1.45*7.2 = 190.02, denominator = 0.6, sellingPriceRMB = 190.02/0.6 = 316.70, sellingPriceUSD = 316.70/7.2 ≈ 43.99
    Expected Result: sellingPriceUSD ≈ 43.99
    Failure Indicators: Zero, negative, or significantly different value
    Evidence: .sisyphus/evidence/task-4-default-calc.txt

  Scenario: Weight change selects correct warehouse fee tier
    Tool: Bash (bun repl)
    Preconditions: Same as above but weight = 3
    Steps:
      1. Call calculateCrossBorderPrice with weight: 3
      2. Assert warehouseFeeUSD === 2.00 (3kg falls in 1＜X≤3 tier)
    Expected Result: warehouseFeeUSD = 2.00
    Failure Indicators: Wrong tier selected (1.45 or 2.40 instead of 2.00)
    Evidence: .sisyphus/evidence/task-4-weight-tier.txt

  Scenario: Edge case — return + profit = 100%
    Tool: Bash (bun repl)
    Preconditions: returnRate = 0.5, profitRate = 0.5
    Steps:
      1. Call calculateCrossBorderPrice with denominator = 0
      2. Assert function throws Error with message containing "denominator" or "cannot be zero"
    Expected Result: Error thrown with descriptive message
    Failure Indicators: Division by zero, NaN result, no error thrown
    Evidence: .sisyphus/evidence/task-4-zero-denom.txt
  ```

  **Evidence to Capture**:
  - [ ] 默认计算验证 → `task-4-default-calc.txt`
  - [ ] 重量区间验证 → `task-4-weight-tier.txt`
  - [ ] 零分母错误处理 → `task-4-zero-denom.txt`

  **Commit**: YES (groups with Task 5)
  - Message: `feat(logic): add price calculator composable`
  - Files: `src/composables/usePriceCalculator.ts`

- [x] 5. 设置抽屉UI组件

  **What to do**:
  - 创建 `src/entrypoints/price-converter.content/App.vue` — 根组件
    - 渲染悬浮按钮（`.floating-btn`, `position: fixed; bottom: 24px; right: 24px; z-index: 2147483647`）
    - 点击按钮切换 `drawerVisible` 状态
  - 创建 `src/entrypoints/price-converter.content/SettingsPanel.vue` — 抽屉内容
    - 使用 `el-drawer` + `el-form` + `el-input-number` 组织所有可配参数
    - 参数列表（使用`el-input-number`，带单位标签）:
      - 商品重量(kg, 默认1, step=0.1, min=0.01)
      - 头程(RMB, 默认9, step=0.5, min=0)
      - 尾程(RMB, 默认70, step=1, min=0)
      - 卸货费(RMB, 默认0.58, step=0.01, min=0)
      - 退货比例(%, 默认10, step=1, min=0, max=100)
      - 利润比例(%, 默认30, step=1, min=0, max=100)
      - 备用汇率(默认7.2, step=0.01, min=1)
    - 底部显示实时汇率状态（"当前汇率: x.xxxx | 更新时间: x分钟前"）
  - **关键**：`el-drawer`设置 `:append-to-body="false"` `:append-to="teleportTarget"`（通过`inject`获取）
  - 所有参数修改通过 `@change` emit到父组件
  - 抽屉footer: "重置默认"按钮 + "关闭"按钮
  - 样式: 悬浮按钮使用Element Plus主题色`#409eff`，圆形56px，hover放大

  **Must NOT do**:
  - 不要使用除`el-drawer`, `el-form`, `el-form-item`, `el-input-number`, `el-button`之外的Element Plus组件
  - 不要在抽屉内嵌入`el-table`或价格展示（仅参数设置）
  - 不要使用默认teleport（必须设置append-to）
  - 不要使用scoped样式（Shadow DOM内scoped不生效，使用普通class选择器）

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: 需要Element Plus组件集成、UI布局、样式设计、交互体验
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Task 4)
  - **Blocks**: Task 8
  - **Blocked By**: Tasks 1, 2, 4 (需要项目结构、类型定义、计算函数)

  **References**:
  - Element Plus Drawer API: `https://element-plus.org/en-US/component/drawer.html` — `append-to`, `append-to-body`, v-model
  - Element Plus Input Number: `https://element-plus.org/en-US/component/input-number.html` — precision, step, min, max
  - Element Plus Form: `https://element-plus.org/en-US/component/form.html` — label-width, size
  - WXT Shadow Root pattern: research finding — onMount passes `(container, shadow)` → provide teleportTarget
  - Price calculator: `src/composables/usePriceCalculator.ts` — `calculateCrossBorderPrice` 签名
  - Storage types: `src/utils/storage.ts` — 所有参数类型

  **Acceptance Criteria**:
  - [ ] 悬浮按钮在页面右下角可见，点击可打开/关闭抽屉
  - [ ] 抽屉从右侧滑出，包含所有7个参数设置项
  - [ ] 抽屉参数输入框修改数值后实时emit change事件
  - [ ] "重置默认"按钮将所有参数恢复为默认值
  - [ ] 抽屉关闭后按钮恢复可见
  - [ ] el-drawer在Shadow DOM内正确渲染（样式正常，非空白）

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Floating button renders and drawer opens
    Tool: Playwright
    Preconditions: Extension loaded in Chrome, on a 1688 product page
    Steps:
      1. Navigate to https://detail.1688.com/offer/610947572360.html
      2. Wait for floating button to appear (selector: .floating-btn, timeout: 10s)
      3. Take screenshot → verify button visible at bottom-right
      4. Click .floating-btn
      5. Wait for el-drawer to appear (selector: .el-drawer, timeout: 5s)
      6. Take screenshot → verify drawer is visible with settings form
      7. Assert drawer contains 7 input-number fields
    Expected Result: Button visible → click → drawer opens with 7 input fields
    Failure Indicators: Button not found, drawer doesn't appear, drawer is blank/unstyled
    Evidence: .sisyphus/evidence/task-5-drawer-open.png

  Scenario: Settings change persist after drawer close/reopen
    Tool: Playwright
    Preconditions: Drawer is open
    Steps:
      1. Change 头程 value from 9 to 15 (clear field, type "15", press Enter)
      2. Click "关闭" button to close drawer
      3. Click floating button to reopen drawer
      4. Assert 头程 input still shows 15
    Expected Result: Modified value persists after close/reopen
    Failure Indicators: Value reverts to default (9) after reopen
    Evidence: .sisyphus/evidence/task-5-settings-persist.png

  Scenario: Reset button restores defaults
    Tool: Playwright
    Preconditions: Drawer open, some values modified
    Steps:
      1. Change 尾程 from 70 to 100
      2. Click "重置默认" button
      3. Assert 尾程 input shows 70 again
    Expected Result: All values restored to defaults
    Failure Indicators: Values not restored, only some restored
    Evidence: .sisyphus/evidence/task-5-reset-defaults.png
  ```

  **Evidence to Capture**:
  - [ ] 抽屉打开截图 → `task-5-drawer-open.png`
  - [ ] 设置持久化截图 → `task-5-settings-persist.png`
  - [ ] 重置默认截图 → `task-5-reset-defaults.png`

  **Commit**: YES (groups with Task 4)
  - Message: `feat(logic): add price calculator and settings drawer`
  - Files: `src/entrypoints/price-converter.content/App.vue`, `src/entrypoints/price-converter.content/SettingsPanel.vue`, `src/entrypoints/price-converter.content/style.css`

- [x] 6. 搜索列表页DOM注入

  **What to do**:
  - 创建 `src/entrypoints/price-converter.content/searchInjector.ts`
  - 实现 `injectSearchPrices(ctx, settings, calculator): void` 函数
  - DOM操作逻辑:
    1. 使用 `document.querySelectorAll('.page-offerlist .price-item')` 获取所有价格元素
    2. 对每个价格元素:
       a. 提取价格文本 → parse为数字（处理 "¥12.50" 格式，去除¥和逗号）
       b. 调用 `calculateCrossBorderPrice` 计算USD价
       c. 找到该元素的父级 `.offer-price-row`
       d. 检查是否已有 `.cross-border-price` span（避免重复注入）
       e. 注入 `<span class="cross-border-price" style="color:#409eff;font-weight:bold;margin-left:8px">(${usdPrice.toFixed(2)})</span>`
  - 使用 `MutationObserver` 监听 `.page-offerlist` 的DOM变化（处理AJAX加载更多商品）
    - 当新节点添加时，重新执行注入（仅处理新增的价格元素，使用已处理元素的Set去重）
  - 清理函数 `cleanupSearchInjection()`: disconnect observer + 移除所有 `.cross-border-price` span

  **Must NOT do**:
  - 不要修改原始价格文本或DOM结构（仅在旁边追加span）
  - 不要在MutationObserver回调中对整页重新扫描（只扫描新增节点）
  - 不要假设一次querySelectorAll就能覆盖所有商品（AJAX分页）

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 需要处理DOM解析、正则提取、MutationObserver、动态页面场景，复杂度中等偏高
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with Task 7)
  - **Blocks**: Task 8
  - **Blocked By**: Tasks 1, 4 (需要项目结构和计算函数)

  **References**:
  - Price calculator: `src/composables/usePriceCalculator.ts` — `calculateCrossBorderPrice` 输入输出类型
  - Storage types: `src/utils/storage.ts` — `PriceSettings` 类型
  - MDN MutationObserver: `https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver` — observe() API
  - 1688 search page URL pattern: `/selloffer/offer_search.htm`

  **Acceptance Criteria**:
  - [ ] 搜索列表页每个 `.price-item` 旁出现 `($xx.xx)` 格式的折算价span
  - [ ] 折算价颜色为 `#409eff`（Element Plus主题色）
  - [ ] 滚动加载更多商品时，新商品自动获得折算价
  - [ ] 修改抽屉参数 → 折算价实时更新
  - [ ] 导航离开搜索页 → `.cross-border-price` span被清除

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Search page prices get USD conversion injected
    Tool: Playwright
    Preconditions: Extension loaded, drawer settings at defaults
    Steps:
      1. Navigate to https://s.1688.com/selloffer/offer_search.htm?keywords=手机壳 (or any search URL)
      2. Wait for .page-offerlist to appear (timeout: 15s)
      3. Wait for .cross-border-price spans to appear (timeout: 5s)
      4. Take screenshot → verify blue ($xx.xx) text next to each price
      5. Select first .cross-border-price span → read textContent
      6. Assert textContent matches /^\(\d+\.\d{2}\)$/ (format like ($12.50))
    Expected Result: Each product has a blue ($xx.xx) USD price
    Failure Indicators: No .cross-border-price spans, wrong format, missing spans
    Evidence: .sisyphus/evidence/task-6-search-inject.png

  Scenario: Search injected prices update when drawer settings change
    Tool: Playwright
    Preconditions: Search page loaded with injected prices visible
    Steps:
      1. Record current USD price of first product
      2. Open drawer → change 利润比例 from 30 to 50
      3. Close drawer
      4. Wait 1s for recalculation
      5. Assert first product's USD price has changed (increased, since profit rate up)
    Expected Result: USD prices recalculate after settings change
    Failure Indicators: Prices unchanged, prices disappeared
    Evidence: .sisyphus/evidence/task-6-settings-update.png

  Scenario: No duplicate injection on repeated scans
    Tool: Playwright
    Preconditions: Search page loaded
    Steps:
      1. Count .cross-border-price spans in the page
      2. Trigger a MutationObserver callback (e.g., resize window or scroll to load more)
      3. Count .cross-border-price spans again
      4. Assert count per .offer-price-row is still exactly 1
    Expected Result: Each price row has exactly one conversion span
    Failure Indicators: Duplicate spans, wrong count
    Evidence: .sisyphus/evidence/task-6-no-dup.txt
  ```

  **Evidence to Capture**:
  - [ ] 搜索页注入截图 → `task-6-search-inject.png`
  - [ ] 设置更新截图 → `task-6-settings-update.png`
  - [ ] 无重复注入验证 → `task-6-no-dup.txt`

  **Commit**: YES (groups with Task 7)
  - Message: `feat(inject): add DOM injection for search list page`
  - Files: `src/entrypoints/price-converter.content/searchInjector.ts`

- [x] 7. 商品详情页DOM注入

  **What to do**:
  - 创建 `src/entrypoints/price-converter.content/detailInjector.ts`
  - 实现 `injectDetailPrices(ctx, settings, calculator): void` 函数
  - DOM操作逻辑:
    1. 使用 `document.querySelector('.expand-view-list')` 确认在详情页
    2. 对每个 `.expand-view-item`:
       a. 取**第一个** `.item-price-stock` 元素
       b. 提取价格文本 → parse为数字（格式如 "¥ 12.50 - 15.00" → 取第一个价格或区间最低价）
       c. 调用 `calculateCrossBorderPrice` 计算USD价
       d. 注入 `<span class="cross-border-price" style="color:#409eff;font-weight:bold;margin-left:8px">(${usdPrice.toFixed(2)})</span>`
  - 使用 `MutationObserver` 监听 `.expand-view-list` 变化（处理规格切换等动态更新）
  - 清理函数 `cleanupDetailInjection()`: disconnect observer + 移除所有 `.cross-border-price` span
  - 价格提取: 支持 "¥12.50"、"¥ 12.50"、"12.50-15.00" 等格式，用正则 `/(\d+\.?\d*)/g` 提取第一个数字

  **Must NOT do**:
  - 不要修改 `.item-price-stock` 的原始内容
  - 不要对所有 `.item-price-stock` 都注入（仅每个 `.expand-view-item` 的第一个）
  - 不要在非详情页执行任何DOM操作

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 复杂DOM结构解析、价格文本提取、MutationObserver、规格切换场景
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with Task 6)
  - **Blocks**: Task 8
  - **Blocked By**: Tasks 1, 4 (需要项目结构和计算函数)

  **References**:
  - Price calculator: `src/composables/usePriceCalculator.ts` — `calculateCrossBorderPrice`
  - Search injector pattern: `src/entrypoints/price-converter.content/searchInjector.ts` — 注入模式参考
  - Storage types: `src/utils/storage.ts` — `PriceSettings`
  - 1688 detail page URL pattern: `/offer/XXXX.html`

  **Acceptance Criteria**:
  - [ ] 详情页每个 `.expand-view-item` 的第一个 `.item-price-stock` 中出现 `($xx.xx)` USD价
  - [ ] 规格切换（如切换颜色/尺寸）后折算价自动更新
  - [ ] 修改抽屉参数 → 折算价实时更新
  - [ ] 导航离开详情页 → `.cross-border-price` span被清除

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Detail page prices get USD conversion injected
    Tool: Playwright
    Preconditions: Extension loaded, default settings
    Steps:
      1. Navigate to https://detail.1688.com/offer/610947572360.html
      2. Wait for .expand-view-list to appear (timeout: 15s)
      3. Wait for .cross-border-price spans to appear (timeout: 5s)
      4. Take screenshot → verify blue ($xx.xx) text in each expand-view-item's first price-stock
      5. Select first .cross-border-price → read textContent
      6. Assert format matches ($xx.xx)
    Expected Result: Each expand-view-item's first price has a USD conversion
    Failure Indicators: No conversion spans, wrong placement, wrong format
    Evidence: .sisyphus/evidence/task-7-detail-inject.png

  Scenario: Price updates on variant/spec switch
    Tool: Playwright
    Preconditions: Detail page loaded, product has color/size variants
    Steps:
      1. Record current USD price
      2. Click a different variant option (e.g., different color)
      3. Wait 2s for DOM update
      4. Assert USD price has changed (since base price changed)
    Expected Result: USD price updates when variant changes
    Failure Indicators: Stale price, no update, error
    Evidence: .sisyphus/evidence/task-7-variant-update.png

  Scenario: Detail page cleanup on navigation away
    Tool: Playwright
    Preconditions: Detail page loaded with injections
    Steps:
      1. Navigate to 1688 homepage (or any non-detail page)
      2. Wait for page load
      3. Execute: document.querySelectorAll('.cross-border-price').length
      4. Assert count === 0
    Expected Result: No cross-border-price spans on non-detail page
    Failure Indicators: Lingering spans from previous page
    Evidence: .sisyphus/evidence/task-7-cleanup.txt
  ```

  **Evidence to Capture**:
  - [ ] 详情页注入截图 → `task-7-detail-inject.png`
  - [ ] 规格切换截图 → `task-7-variant-update.png`
  - [ ] 清理验证 → `task-7-cleanup.txt`

  **Commit**: YES (groups with Task 6)
  - Message: `feat(inject): add DOM injection for search and detail pages`
  - Files: `src/entrypoints/price-converter.content/detailInjector.ts`

- [x] 8. 主入口整合 + SPA导航支持

  **What to do**:
  - 完成 `src/entrypoints/price-converter.content/index.ts` 主入口文件
  - 实现完整的 `defineContentScript` 配置:
    - `matches`: `['https://detail.1688.com/*', 'https://s.1688.com/*', 'https://m.1688.com/*', 'https://www.1688.com/*']`
    - `cssInjectionMode: 'ui'`
  - `main(ctx)` 函数实现:
    1. 初始化storage（读取全部设置）
    2. 调用 `getExchangeRate()` 获取/缓存汇率
    3. 调用 `handlePage(ctx)` 根据当前URL决定行为
    4. 注册 `ctx.addEventListener(window, 'wxt:locationchange', ...)` 处理SPA导航
  - `handlePage(ctx)` 路由逻辑:
    - 详情页路径（`/offer/` 且 `.html` 结尾）→ `mountDetailPage(ctx)`
    - 搜索页路径（`/selloffer/` 或 `?offer_search`）→ `mountSearchPage(ctx)`
    - 其他 → `cleanupAllInjections()`（移除所有注入和按钮）
  - `mountSearchPage()`: 创建Shadow Root UI → 挂载App → 调用 `injectSearchPrices`
  - `mountDetailPage()`: 创建Shadow Root UI → 挂载App → 调用 `injectDetailPrices`
  - `cleanupAllInjections()`: disconnect所有observer → 移除所有注入span → 卸载Vue app
  - 设置变更回调: 当抽屉参数改变 → 重新读取所有页面价格 → 重新计算和注入
  - 汇率变更处理: `refreshExchangeRate()` → 触发价格重新计算
  - 使用 `provide('teleportTarget', container)` 解决Element Plus teleport问题
  - 添加防抖: SPA导航500ms内多次触发只处理最后一次

  **Must NOT do**:
  - 不要在同一个页面上重复创建Shadow Root UI
  - 不要在cleanup前不disconnect MutationObserver
  - 不要忘记在每个页面类型切换时完整清理旧状态

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需要整合所有模块、处理SPA生命周期、事件协调、状态管理，复杂度最高
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: NO (sequential, depends on Tasks 5, 6, 7)
  - **Parallel Group**: Wave 4 (before Task 9)
  - **Blocks**: Task 9
  - **Blocked By**: Tasks 5, 6, 7 (需要所有UI和注入模块完成)

  **References**:
  - WXT content script definition: `https://wxt.dev/guide/essentials/content-scripts.html` — matches, cssInjectionMode, main(ctx)
  - WXT SPA handling: `https://wxt.dev/guide/essentials/content-scripts.html#dealing-with-spas` — wxt:locationchange事件
  - WXT Shadow Root: `https://wxt.dev/guide/essentials/content-scripts.html#shadow-root` — createShadowRootUi API
  - All project modules: `src/utils/storage.ts`, `src/utils/exchangeRate.ts`, `src/composables/usePriceCalculator.ts`
  - Injectors: `src/entrypoints/price-converter.content/searchInjector.ts`, `src/entrypoints/price-converter.content/detailInjector.ts`
  - UI: `src/entrypoints/price-converter.content/App.vue`, `src/entrypoints/price-converter.content/SettingsPanel.vue`

  **Acceptance Criteria**:
  - [ ] 访问 `https://detail.1688.com/offer/*.html` → 悬浮按钮出现 → 抽屉可用 → 价格已注入
  - [ ] 访问 `https://s.1688.com/selloffer/offer_search.htm*` → 同上
  - [ ] 访问 `https://www.1688.com/`（首页）→ 无悬浮按钮，无注入
  - [ ] SPA导航: 搜索→详情→搜索 → 每步价格正确注入，无残留
  - [ ] 修改抽屉参数 → 价格实时重算更新

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: Full workflow — search to detail SPA navigation
    Tool: Playwright
    Preconditions: Extension loaded, 1688.com has SPA navigation
    Steps:
      1. Navigate to https://s.1688.com/selloffer/offer_search.htm?keywords=test
      2. Verify: floating button visible, .cross-border-price spans in .offer-price-row
      3. Click first product link to navigate to detail page (SPA)
      4. Wait for URL change to /offer/*.html (timeout: 10s)
      5. Verify: floating button visible, .cross-border-price in .item-price-stock
      6. Press browser back button
      7. Wait for URL to return to search (timeout: 10s)
      8. Verify: .cross-border-price spans reappear in search page, no duplicates
    Expected Result: Clean transitions between search and detail, injections correct on each
    Failure Indicators: Missing injections after navigation, duplicate spans, stale data
    Evidence: .sisyphus/evidence/task-8-spa-workflow.png (3 screenshots: search, detail, back to search)

  Scenario: Homepage shows no extension UI
    Tool: Playwright
    Preconditions: Extension loaded
    Steps:
      1. Navigate to https://www.1688.com/
      2. Wait 5s for any content script to load
      3. Assert: .floating-btn NOT found on page
      4. Assert: document.querySelectorAll('.cross-border-price').length === 0
    Expected Result: No extension UI on homepage
    Failure Indicators: Floating button or price spans on homepage
    Evidence: .sisyphus/evidence/task-8-homepage-clean.png

  Scenario: Error recovery — rate API failure graceful degradation
    Tool: Playwright
    Preconditions: Cached rate exists from previous successful fetch
    Steps:
      1. Block frankfurter.dev and open.er-api.com in network
      2. Navigate to a 1688 product page
      3. Verify: prices still injected using cached rate
      4. Verify: rate status in drawer shows "使用缓存汇率" warning
    Expected Result: Uses cached rate, shows warning, doesn't crash
    Failure Indicators: No prices injected, blank drawer, JavaScript error
    Evidence: .sisyphus/evidence/task-8-rate-fallback.png
  ```

  **Evidence to Capture**:
  - [ ] SPA工作流截图（3张）→ `task-8-spa-workflow.png`
  - [ ] 首页无注入截图 → `task-8-homepage-clean.png`
  - [ ] 汇率降级截图 → `task-8-rate-fallback.png`

  **Commit**: YES (groups with Task 9)
  - Message: `feat(integration): add SPA navigation support and main entry`
  - Files: `src/entrypoints/price-converter.content/index.ts`

- [x] 9. 后补测试

  **What to do**:
  - 创建 `src/__tests__/usePriceCalculator.test.ts` — 价格计算单元测试
    - 测试默认参数计算
    - 测试不同重量区间的仓库操作费选择
    - 测试边界条件（零分母、零重量、极大值）
    - 测试精度（2位小数）
  - 创建 `src/__tests__/priceExtraction.test.ts` — 价格解析单元测试
    - 测试 "¥12.50" → 12.5
    - 测试 "¥ 1,234.56" → 1234.56
    - 测试 "12.50-15.00" → 12.5（取第一个）
    - 测试空字符串、非数字、null → 返回null或抛出
  - 配置vitest: `vitest.config.ts` 或 `wxt.config.ts` 中test配置
  - 运行 `bun test` 验证全部通过

  **Must NOT do**:
  - 不要写E2E测试（Playwright场景已在各task的QA中覆盖）
  - 不要mock整个chrome API（只用vitest测试纯函数）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 标准vitest单元测试编写，测试纯函数逻辑
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: NO (runs after all implementation completes)
  - **Parallel Group**: Wave 4 (after Task 8)
  - **Blocks**: F1, F2, F3, F4
  - **Blocked By**: Task 8

  **References**:
  - Price calculator: `src/composables/usePriceCalculator.ts` — 被测试的函数
  - Price extraction helpers: `src/entrypoints/price-converter.content/searchInjector.ts` (or shared util) — 价格解析函数
  - Vitest docs: `https://vitest.dev/guide/` — 测试框架API

  **Acceptance Criteria**:
  - [ ] `bun test` 命令执行成功
  - [ ] `usePriceCalculator.test.ts` 至少包含6个测试用例
  - [ ] `priceExtraction.test.ts` 至少包含8个测试用例（覆盖各种价格格式）
  - [ ] 所有测试通过，0 failure

  **QA Scenarios (MANDATORY)**:

  ```
  Scenario: All tests pass
    Tool: Bash
    Preconditions: All source files exist, vitest configured
    Steps:
      1. Run: bun test
      2. Verify exit code 0
      3. Verify output shows all tests pass (e.g., "Tests: 14 passed")
      4. Verify no skipped or todo tests
    Expected Result: Exit code 0, all tests pass
    Failure Indicators: Non-zero exit code, failing tests, error during test run
    Evidence: .sisyphus/evidence/task-9-all-tests-pass.txt

  Scenario: Coverage meets threshold
    Tool: Bash
    Preconditions: Tests pass
    Steps:
      1. Run: bun test --coverage
      2. Verify coverage for usePriceCalculator.ts is ≥ 80%
      3. Verify coverage for price extraction functions is ≥ 80%
    Expected Result: Coverage ≥ 80% for core logic modules
    Failure Indicators: Coverage below threshold, coverage report errors
    Evidence: .sisyphus/evidence/task-9-coverage.txt
  ```

  **Evidence to Capture**:
  - [ ] 测试运行结果 → `task-9-all-tests-pass.txt`
  - [ ] 覆盖率报告 → `task-9-coverage.txt`

  **Commit**: YES
  - Message: `test(logic): add unit tests for calculator and price extraction`
  - Files: `src/__tests__/*.test.ts`, `vitest.config.ts`

---

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.

- [x] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, curl endpoint, run command). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check evidence files exist in .sisyphus/evidence/. Compare deliverables against plan.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [x] F2. **Code Quality Review** — `unspecified-high`
  Run `npx wxt build` + `bun test`. Review all changed files for: `any`/`@ts-ignore`, empty catches, console.log in prod, commented-out code. Check AI slop.
  Output: `Build [PASS/FAIL] | Tests [N pass/N fail] | VERDICT`

- [x] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill)
  Start from clean state. Execute EVERY QA scenario from EVERY task. Test SPA navigation (search→detail→search). Test edge cases: empty price, weight change, rate change, drawer toggle.
  Output: `Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [x] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff. Verify 1:1 compliance. Check "Must NOT do" compliance. Detect cross-task contamination. Flag unaccounted changes.
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | VERDICT`

---

## Commit Strategy

- **Wave 1**: `feat(scaffold): init WXT project with Vue 3 + Element Plus` — wxt.config.ts, package.json, src/
- **Wave 2**: `feat(logic): add price calculator and settings drawer` — composables/, App.vue, SettingsPanel.vue
- **Wave 3**: `feat(inject): add DOM injection for search and detail pages` — entrypoints/
- **Wave 4**: `feat(integration): add SPA navigation support + tests` — entrypoints/, tests/
- **Wave FINAL**: `chore(verify): final QA pass` — evidence/

---

## Success Criteria

### Verification Commands
```bash
npx wxt build                    # Expected: generates .output/chrome-mv3/ with valid extension
bun test                         # Expected: all tests pass
```

### Final Checklist
- [ ] WXT项目可正常build（生成chrome-mv3产物）
- [ ] 1688搜索列表页每个`.offer-price-row`有`($xx.xx)`格式折算价
- [ ] 1688商品详情页第一个`.item-price-stock`有`($xx.xx)`格式折算价
- [ ] 抽屉修改参数后价格实时更新
- [ ] 设置持久化（重新打开页面设置保留）
- [ ] SPA导航（搜索↔详情）功能正常
- [ ] 非1688页面或1688首页不显示悬浮按钮
- [ ] 所有Must NOT Have均未出现
- [ ] 所有后补测试通过
