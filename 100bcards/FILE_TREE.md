# 100bcards 文件结构

以 `090d401` 为上游基线，另记录本地增加的《超光档案》主题。根目录、`original/`、`multi/` 和 `ultra/` 都可直接打开对应的 `index.html`，无需安装依赖或构建。

## 仓库文件树

```text
100bcards/
├── .nojekyll             # GitHub Pages 标记文件，用于跳过 Jekyll 处理
├── LICENSE               # MIT 许可证。游戏内容与素材的适用范围见 README
├── README.md             # 中文项目说明，含版本入口、运行方法和存档操作
├── README_en.md          # 英文项目说明
├── FILE_TREE.md          # 本文，记录文件职责和源码定位入口
│
├── index.html            # 无限制版入口，市场常驻供货，礼物领取无每日配额
├── contact.html          # 联系方式与反馈说明，链接到同目录的配套页面和游戏
├── privacy.html          # 隐私政策页面，说明浏览器存储、托管和分析服务
├── terms.html            # 使用条款页面，说明虚拟卡片、自填姓名和本地存档等事项
├── site.css              # 配套页面的公共样式，包括页头、正文、页脚和窄屏布局
│
├── original/             # 原版目录，在线入口为 /100bcards/original/
│   ├── index.html        # 原版入口，市场按时段轮换，礼物每天最多领 3 份
│   ├── contact.html      # 联系页面副本，返回本目录的游戏入口
│   ├── privacy.html      # 隐私政策副本
│   ├── terms.html        # 使用条款副本
│   └── site.css          # 本目录配套页面引用的样式副本
│
├── multi/                # 连抽版目录，在线入口为 /100bcards/multi/
│   ├── index.html        # 连抽版入口，也承载超光档案的界面与交互
│   ├── contact.html      # 联系页面副本，返回本目录的游戏入口
│   ├── privacy.html      # 隐私政策副本
│   ├── terms.html        # 使用条款副本
│   └── site.css          # 本目录配套页面引用的样式副本
│
└── ultra/                # 超光档案资源与入口
    ├── index.html        # 转到 multi/index.html?edition=ultra
    ├── catalog.js        # 来自压缩包的 428 条卡池快照，含稳定 ID、稀有度和官方资料链接
    ├── engine.js         # 来自压缩包的免费领包、卡包库存、抽取权重和保底规则
    ├── profiles.js       # 来自压缩包的六项属性和分数生成，雷达图沿用连抽版界面
    ├── match-art.cjs     # 联网读取资料页面，按角色和形态匹配图源并生成清单
    ├── official-art-sources.cjs # 需要按剧集、形态或公告单独匹配的来源
    ├── official-art.js   # 生成的图片地址、出处和匹配类型，按卡片 ID 索引
    ├── traits.js         # 按卡片 ID 维护原作特性、建议评级、说明及出处
    └── edition.js        # 卡包键、存档及图鉴适配，负责图片加载和来源标注
```

三组 `contact.html`、`privacy.html`、`terms.html` 和 `site.css` 在基线提交中逐文件相同，页面通过相对路径引用本目录文件。各游戏入口约 7.34 MB，游戏样式、内嵌字体、人物数据和 JavaScript 都在 HTML 内。仓库当前采用直接维护三个入口的方式，目录中没有生成这些入口的脚本。

## 游戏入口内部索引

以下行号取自根目录的无限制版。到其他版本定位同一功能时，优先搜索标识符。游戏界面由同一份 HTML 内的多个 `<section>` 组成，`show()` 负责切换视图。

- **页面布局和配色**（约第 104–1248 行）。`<style>` 包含 Base64 字体、首页和底部导航、结果卡、图鉴、市场、弹窗与动画样式。正文从第 1250 行起，可按 `homeView`、`resultView`、`marketView`、`trophyView`、`binderView`、`sharedDock` 查找 DOM 入口。
- **人物数据与卡片生成**（第 1351 行进入 `<script>`）。`HISTORICAL_ROWS` 是筛选后的历史人物记录，`HISTORICAL_PROFILES` 包含人物属性、天赋与愿望资料。`loadPerson()`（第 6523 行）根据卡片键还原人物。人物 ID、卡片键格式或数据映射的改动会影响已收录卡片的读取。
- **卡图、卡包和开包演出**。`portrait()`（第 7748 行）绘制像素头像，`initPack3d()`（第 8270 行）初始化 WebGL 卡包，`PACK_ART` 定义不同包的视觉元素，`sfx()`（第 11397 行）处理音效。`renderPerson()`（第 12009 行）渲染结果卡，`radarMarkup()`（第 11943 行）负责六轴雷达图。中文 README 目前写的是「五维」。
- **稀有度、卡包与开包结算**。先查 `RARITIES`、`BASE_CARD_WEIGHTS`、`PACK_KINDS`（第 8887 行），再查 `drawFromPack()`（第 12197 行）、`collectCard()`、`finishPack()`。这些位置分别对应配置、抽取、收录和单次开包的结算。`load()` 还会读取未揭完的卡包记录，修改开包流程时可一并定位 `pending`、`parked`。
- **界面文案和语言切换**。`LANGS`、`I18N` 和 `tr()`（第 9709 行）是语言与翻译入口，`setLang()` 应用语言。`ABOUT_INFO` 管理游戏内「关于」弹窗和版本链接。显示内容也可能出现在 DOM 模板或功能自己的文案函数中，例如存档的 `TXT()` 和连抽版的 `D()`。
- **图鉴、市场和卡包库存**。`renderBinder()`（第 12580 行）管理图鉴列表，`renderMarket()`（第 12955 行）渲染市场，旁边的 `marketView` 点击监听负责领取。`renderTray()`、`syncCurrentPack()` 更新卡包托盘和当前卡包。
- **分享与礼物**（约第 13060–13282 行）。`giftSeal`、`giftPicture()`、`readGiftPicture()` 处理分享码和分享图片，`openGift()`、`redeemGift()`、`confirmGift()` 处理领取交互。配额是否生效取决于版本的领取路径。
- **等级、宝箱与奖杯**（约第 13283–13926 行）。分别查 `renderLevel()` / `addCharge()`、`chestPack()` / `openChest()`、`TROPHY_TRACKS` / `trophyOnPack()`。
- **存档读写与导入导出**。`STORE`、`load()` / `storeSave()`（约第 9459–9538 行）负责启动读取、旧字段兼容和保存；脚本末尾的 `savePayload()`、`openData()`、`applyImported()`（第 13961 行起）负责导出 JSON、导入和清除进度。

## 版本差异与改动入口

- **改无限制市场**时，从 `index.html` 和 `multi/index.html` 的 `MARKET_SECTIONS`、`marketSections()`、`renderMarket()` 及领取事件入手。两份代码保留了一些原版市场与礼物常量，实际规则以渲染和领取路径为准。
- **改原版配额或刷新规则**时，在 `original/index.html` 查 `marketState()`、`renderMarket()`、`BASE_CD` 及领取监听。每日礼物限制由 `GIFT_DAILY_LIMIT` 和 `redeemGift()` / `confirmGift()` 等领取环节执行。
- **改普通连抽版**时，在 `multi/index.html` 查 `drawRow`、`multiView`、`multiSwitch`、`drawMany()` 和 `renderMulti()`。上限是当前类型的 **10 包**，每包张数由 `packCards()` 决定。批量开包复用抽卡、收录、保底、奖杯和经验逻辑，并在批次结算后保存。
- **改共用玩法、游戏样式或翻译**时，用同一标识符对照三个 `index.html`，确认改动要覆盖哪些版本。**改配套页面或页脚样式**时，按相对路径检查同名 HTML 和 `site.css` 的三份副本。
- **改超光档案**时，先看 `ultra/` 中的卡池、数值和规则。界面与交互由 `multi/index.html` 内的 `ultraEdition` 分支接入。存档使用 `100bcards-ultra-v1`，可通过游戏内存档面板导出和导入。
- **维护天赋标签**时，用 `catalog.js` 的卡片 ID 在 `traits.js` 中填写 1–3 条可核查的原作特性，每条附说明和出处。形态和装甲优先引用对应形态的资料。S、A、B 分别表示标志性、主要和辅助特性，评级按代表性拟定。
- **更新角色图源**时，在仓库根目录运行 `node ultra/match-art.cjs`。脚本用 Node.js 和 `curl` 读取圆谷图鉴与补充资料页，按角色资料页或已核实的图片文件匹配。单独的形态和剧照来源配置在 `official-art-sources.cjs`。
- **查看匹配结果**时，用 `catalog.js` 的卡片 ID 查 `official-art.js`。现有 389 张为角色或形态对应图片，39 张为明确标注的同角色本体图。图片在本地联网试玩时按需加载，卡面链接指向实际出处。形态图片加载失败时可改用本体图并同步更新出处，最后回退到分类符号。公开托管时显示分类符号和出处链接。

## 存档关联

- 三版在**同一浏览器、同一源**下使用同一个 `localStorage` 进度键 `human-archive-pixel-2`。GitHub Pages 上的几个版本由路径区分，打开其他版本会读到同一份进度。验证跨版本兼容时，可在同一个静态站点打开三个入口。
- 界面语言通过 `archive-lang` 单独读取。导出的 JSON 包装包含 `lang`，当前 `applyImported()` 写入进度键，语言仍从 `archive-lang` 读取。连抽开关通过连抽版自己的 `archive-multi` 保存。
- 涉及人物键、卡包键、保底、开包中途状态或存档字段时，优先从三版的 `load()`、`storeSave()` 和导入入口核对兼容性。验证可用同一份旧存档在三个入口分别检查图鉴、库存与进度。
