# 数据更新守则

适用于 `fishing-data` 的 YAML 数据、`src/map` 采集构建，以及同步到 `creelwise` 的发布流程。

## 1. 真实性优先

- 只写入官方来源可核对的数据；不编造、不推断坐标、物种、数量或日期。
- 不确定、存在歧义或无法映射的条目必须剔除，并在 `map:report` 与数据备注中标记。宁可缺数据，不可写错数据。
- 每个 `geo`、`access_points`、`stocking`、`attractors` 块都必须带 `source_id` 与 `verified`；不得复用模糊来源。
- `verified.by` 要写清来源与快照日期；Wayback 抓取时记录快照日期。

## 2. 放养记录（stocking）

- 记录粒度为 `species_id` + `year` + 可选 `size`；同物种/年/规格聚合 `count`。
- TPWD 标签必须先在 `data/states/tx/map/stocking-species.yml` 显式映射，不得运行时猜测。
- 已核实的语义：
  - `Bass, Palmetto`、`Bass, Sunshine` → `hybrid-striped-bass`（TPWD 将 Palmetto/Sunshine 定义为杂交条纹鲈）。
  - `Bass, Largemouth`、`Kemp's Largemouth`、`Mixed Largemouth`、`Florida Largemouth`、`Lone Star`、`Northern Largemouth`、`ShareLunker largemouth` → `largemouth-bass`。
  - `Black crappie x White crappie` → `crappie`；`Sunfish, Green x Redear` 等太阳鱼变种 → `sunfish`；`Trout, Rainbow` / `Trout, Brown` → `trout`。
- 目录中无对应物种的标签（如 Rock Bass、Grass Carp、Yellow Perch、Tarpon）：不写入记录，保留在 `stocking_note` 的省略清单里，并让 `map:report` 标记 `unmapped-species`。
- 快照没有放养表：不生成 `stocking`，写入 `stocking_note: "Stocking history unavailable: ..."`；`map:report` 标记 `missing`。
- 覆盖完整的湖不写 `stocking_note`。备注只解释缺失/省略，不得改变或补全记录。
- 规格文本统一 Title Case（`fingerling` / `FINGERLING` → `Fingerling`）。
- 年份范围 1900..当前 UTC 年；未来年份丢弃。

## 3. 鱼礁分类（attractors）

- 只做保守归类：明确天然木质（brush、cedar、timber、juniper、pallet、crib、christmas tree）→ `brush_pile`；明确石质/混凝土（concrete、stone、gravel、rubble）→ `reef`。
- 含 artificial、PVC、pipe、Mossback、Fishiding、cube 或混合描述 → 一律 `other`。无法确定时选 `other`，不得为了好看归类。

## 4. 准入点（access_points）

- 只接受 `AccessType = Lake/Reservoir`；其他类型（River/Stream 等）排除并在报告中列出。
- 超出湖泊边界 0.02° 容差的点、同一湖内重复坐标（4 位小数）剔除并列出，不得静默删除。
- TPWD 坡道层没有坡道名，名称使用 TPWAID（`Public boat ramp (TPWD ...)`），不得编造名称。
- 边界来自 TPWD Lakes 图层的 extent，中心点也来自官方图层。

## 5. 构建与验证门禁

每次数据变更必须全部通过：

1. `npm run typecheck`
2. `npm test`（含 `map-parse`、`waterbody-map-schema`）
3. `npm run validate`：0 errors / 0 warnings
4. `npm run verify:data`：证据引文、数字与快照哈希全部通过；多州改动可先加 `-- --state mn`；修改 Michigan 时还必须运行 `npm run verify:mi`
5. `npm run map:build` 连续运行两次，`map.yml` sha256 相同（确定性）
6. `npm run map:report`：确认无未解释的 issue；核对 `stocking_note` 数量 = `missing` + `unmapped-species` 湖数
7. 站点：`npm run sync:data:published` → `npm run check` → `npm test` → `PUBLIC_INDEXABLE=true npm run build` → `npm run verify:indexing` → `npx playwright test`

Wayback 抓取说明：`web.archive.org` 对 undici/fetch 可能返回 429，使用 `node:https` 下载；保持 8 秒间隔与 429 退避，不伪造 User-Agent。

## 6. 部署后核对

- 记录本次 deployment ID 与线上 URL。
- 从生产环境抓取 keeper 页面，确认包含 `stocking_note` 文本（Canyon/Proctor/Ray Hubbard 为 unavailable；Lake Fork/Conroe/Texoma/Meredith/Victor Braunig 为 partial）。
- 确认 Palmetto 湖泊（Victor Braunig、Casa Blanca、Conroe、Walter E. Long、Falcon、Lewisville、Grapevine、Hubbard Creek、O' the Pines、Lavon、Nasworthy、Palestine、Richland-Chambers、Sam Rayburn、Tawakoni、Waco）的 `hybrid-striped-bass` 记录与原始聚合一致；不得再出现 Palmetto 计入 `largemouth-bass`。
- 线上资源与本地构建一致（页面数、sitemap、hreflang、deployment 版本）。

## 7. 多州与 Minnesota 数据

- Minnesota 只使用 Revisor 官方规则页（6262.0200、6264.0300、6264.0400）与 Minn. Stat. 97A.411；DNR HTML/PDF 返回 403 时不得绕过，执照页只做外链。
- MN 季节按 2026–27 license year 计算（`2026-03-01..2027-02-28`）；跨年或依赖节日的窗口写绝对日期，并在验证记录中保留换算过程。
- 州级 bass/pike 的分区规则使用 `zone`，不得根据湖泊名称、地图或常识自动把水域映射到某个 zone；只有规则原文明确写出归属时才写死（如 Vermilion pike）。
- 本地 set 必须补齐 keeper 要评估的尺寸、袋数、季节；继承州级数值时复制数字，并用 `evidence.source_id` 单独引用州级条文，不得把 6262 的数字写成 6264 的引文。
- 无法确定的袋数或规则用 `notes`、`conditions.note` 或 blocking 条件指向官方来源，不得省略后让 keeper 误用州级值。
- MN v1 不写地图、坐标、放养、入口、栖息地、照片或执照费用；湖泊页隐藏对应区块。
- 证据验证使用 `npm run verify:data -- --state mn`；`raw/` 仍然不入库。

## 8. 多州与 Michigan 数据

- Michigan 只使用官方 DNR ArcGIS `DNRFisheriesTroutRegsOPENDATA` 图层作为自动来源；`michigan.gov` 的 HTML/PDF 对自动请求返回 403，不得绕过，法规页/PDF 仅作人工外链，执照页只做外链。
- MI 执照年 `2026-04-01..2027-03-31`；Type A/D/Special 开渔期为 4 月最后一个周六，2026 年为 `2026-04-25`，结束 `2026-10-31`；Type E/F 记为 `year_round`。日期推导必须写入验证记录。
- 共享 ArcGIS 快照包含 10 个湖泊；证据引文必须通过 `npm run verify:mi` 限定在对应 MDNRID 的 feature table 内，不能只证明它出现在共享页面的任意位置。
- `isActive=1` 必须保留；Manistee 的 inactive 重复记录不得进入数据。
- Michigan 发布的是 daily possession limit（DPL），`possession_multiplier` 为 1，`daily` 与 `possession` 使用同一数字，不得再乘 2。
- 只建模 DPL 明确点名的物种：Type E 只含五种鳟鱼 + Atlantic salmon，不因存在尺寸字段而推断 Chinook/coho/pink 的袋数；跨鱼种总量和尺寸子限额写入 `bag.note`。
- 不猜温水鱼、未列湖泊、五大湖或河流规则；MI v1 的 `statewide.yml` 为空，keeper 必须 fail closed 到 “Choose the waterbody / Check the official rule”。
- MI v1 不写地图、坐标、放养、入口、栖息地、照片或执照费用；湖泊页隐藏对应区块。
- 修改 MI 数据后依次运行 `npm run fetch:mi`（需要刷新时）、`npm run verify:data`、`npm run verify:mi`、`npm run validate`、`npm test`、`npm run build`；`raw/` 仍然不入库。

## 9. 流程与安全

- 不得打印 `.env`、API token 或任何密钥。
- 未经明确授权，不 commit、不 push、不部署。
- 提交时只包含本次数据改动；不要改写无关的 `data/changelog/*` 或其他进行中的修改。
- 数据源 URL、快照与原始缓存（`raw/`）仅本地使用；`raw/` 不入库。
