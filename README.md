# 学汇 XueHui

> 把想学的，一次找齐。

学汇是一款覆盖 **小学、初中、高中、大学、成人技能** 五个学段的三端学习应用：**Windows 桌面端、Android 安卓端、网页版**。按年级与科目找课，课程在应用内直接播放或阅读，不跳转外部网站；示例视频与开放教材正文全部随应用打包，运行时不再访问境外站点，国内网络环境可直接流畅使用；三端都支持应用内一键更新。

- GitHub 仓库：<https://github.com/f-engtang/xuehui>
- 作者：FENGTANG
- 许可：代码 [MIT](LICENSE)；学汇自制内容与开放教材整理 [CC BY-NC-SA 4.0](CONTENT-LICENSE.md)；第三方内容署名见 [NOTICE.md](NOTICE.md)

> **当前版本说明（v1.3.0）**
> - **学汇自制示例课程**：20 门课 / 60 节视频微课（小学到成人技能），CC BY-NC-SA 4.0。
> - **OpenStax 开放教材**：84 本开放教材（英文原版 73 本 + 西班牙语版 11 本）、8884 节站内精读课时、267 节随堂单选题；80 本 CC BY-NC-SA 4.0，4 本 CC BY 4.0。
> - **MIT OpenCourseWare 开放课程**：2498 门 MIT 公开课、9462 节站内精读课时，全部 CC BY-NC-SA 4.0，只收录公开课程页面的英文原文（不含视频与图片）。
> - **Chemistry LibreTexts 开放教材**：75 本教材、477 节精读课时，逐页核验 CC BY / CC BY-NC-SA 许可后提取英文原文。
> - **合计 2677 门课程、18883 节课时**，覆盖 22 个科目；逐课署名、许可与原课程链接见应用内课程详情与 [NOTICE.md](NOTICE.md)。
> - **账号与数据**：支持本机多账号注册 / 登录 / 切换（密码加盐 PBKDF2 派生，学习数据按账号隔离），并支持导出 / 导入 JSON 备份。**跨设备云同步尚未上线**：托管云服务当前未开通，已预留 `SyncAdapter` 接口，开通后接入，不做假云同步。
> - **应用内更新**：统一走 `updates/latest.json` 清单，下载后校验 SHA-256。

---

## 一、三端形态

| 端 | 产物 | 运行方式 |
| --- | --- | --- |
| Windows 桌面端 | `release/windows/XueHui-Setup-<version>.exe` | NSIS 安装包，Electron 33 + 本地 `dist/` |
| Android 安卓端 | `release/android/XueHui-Android-<version>.apk` | 原生 WebView 壳，离线前端打包在 `assets/www` |
| 网页版 | `dist/`（静态文件） | 任意静态托管，刷新页面即更新 |

三端共用同一套前端产物（`vite build` 输出单文件 IIFE + 相对路径资源），因此界面、交互、学习记录逻辑完全一致。开放教材正文按书拆分为 `dist/courses/open-*.js`，打开对应课程时才加载，首屏主包约 200 KB（gzip）。

## 二、功能特性

- **选学段 / 年级 / 科目**：5 大学段（小学、初中、高中、大学、成人技能）、23 个年级、12 个科目，引导页首次选择，之后随时在顶栏胶囊切换。
- **课程中心**：学段、年级、科目、关键词、排序多维筛选；没有课程的年级以虚线样式提示。
- **两种课时形态**：
  - 视频微课：自定义控制条（播放 / 进度 / 音量 / 倍速 / 全屏）、键盘快捷键（空格、←/→、M、F）、记忆播放进度、播完自动下一讲。
  - 教材精读（OpenStax 开放教材）：站内滚动阅读英文原版正文，滚动自动记录阅读进度，读到末尾自动完成；保留提示框、例题、代码块与列表；按需加载，不跳转外站。
- **随堂练习与笔记**：每节至多 1 道单选题，提交后即时判定并给出答案说明；笔记自动保存到本机。
- **内容署名与许可**：开放教材在课程详情、阅读页脚与“来源与要点”标签页展示原书、作者、许可名称与链接、原文小节链接，以及“英文原文未改写”的改动说明。
- **我的学习 / 学习报告 / 我的收藏**：在学与已学完筛选、连续学习天数、近 7 天学习时长柱状图、科目时长分布、成就徽章。
- **账号与同步**：本机多账号注册 / 登录 / 退出，首个账号自动继承访客数据，之后新建账号数据互相隔离；同步适配器区分「本机存储（已启用）」与「云端同步（待开通）」。
- **数据备份**：设置页可导出 / 导入 JSON 备份，可重置全部学习数据。
- **应用内更新**：统一更新清单 + SHA-256 校验；Windows 静默安装、Android 拉起系统安装器、网页版刷新即更新。

## 三、技术栈

- 前端：React 19 + TypeScript 5.7 + Vite 6，图标 lucide-react，自研 hash 路由与轻量状态管理（`src/store.tsx`）。
- 桌面端：Electron 33（`contextIsolation: true`，preload 通过 `contextBridge` 暴露 `xuehuiNative`），electron-builder 25 打包 NSIS。
- 安卓端：原生 `Activity + WebView`，不依赖 Gradle / AndroidX，直接由 `scripts/build_android.sh` 调用 Android SDK build-tools 与 JDK 手工构建、签名 APK。
- 示例媒体：Pillow 绘制幻灯片 + edge-tts 中文配音 + ffmpeg 合成 1280×720 H.264/AAC MP4（`scripts/generate_media.py`）。
- 开放教材：`scripts/fetch_open_courses.mjs` 在构建前抓取 OpenStax 公开 CMS API 与阅读页归档，解析为课程目录（`src/data/open-catalog.json`）与按书拆分的内容文件（`public/courses/open-*.js`）。

```
├─ src/                       前端源码（pages / components / lib / content / data）
│  ├─ content/                可插拔内容源：ContentProvider 接口与注册表
│  │  └─ providers/           localDemoProvider.ts（示例微课）、openStaxProvider.ts（开放教材）
│  ├─ data/seed.json          示例课程数据（20 门课 × 3 节）
│  ├─ data/open-catalog.json  OpenStax 开放教材目录与署名（脚本生成，随仓库提交）
│  ├─ lib/account.ts          本机多账号与加盐密码派生
│  ├─ lib/sync.ts             同步适配器（本机已启用 / 云端待开通）
│  └─ lib/update.ts           三端更新逻辑（平台识别、清单解析、下载与事件）
├─ electron/                  桌面端主进程、preload、图标
├─ android/                   安卓原生壳（Manifest、Java 源码、资源、keystore 目录）
├─ public/                    静态资源（icons、update-config.json、courses/ 教材正文、media/ 示例视频）
├─ scripts/                   构建 / 发布 / 抓取开放教材 / 媒体生成 / 测试脚本
├─ updates/latest.json        发布脚本生成的更新清单
├─ dist/                      前端构建产物（三端共用）
└─ release/                   安装包输出目录（Windows / Android）
```

## 四、快速开始

环境要求：Node.js 20+、npm；仅开发网页版无需其他依赖。

```bash
npm install
npm run dev          # 本地开发 http://127.0.0.1:5173
npm run typecheck    # TypeScript 类型检查
npm run build:web    # 生产构建 -> dist/
npm run preview      # 预览 dist/
```

开放教材快照已经随仓库提交（`src/data/open-catalog.json` 与 `public/courses/open-*.js`），克隆后无需联网抓取即可直接构建。需要更新教材内容时再执行：

```bash
npm run courses:fetch                              # 重新拉取全部 84 本 OpenStax 教材
npm run courses:ocw                                # 重新拉取全部 MIT OpenCourseWare 课程
npm run courses:libretexts                         # 重新拉取 Chemistry LibreTexts 教材
npm run courses:fetch:all                          # 拉取全部开放源并生成 NOTICE.md
npm run notice:generate                            # 按目录重新生成 NOTICE.md 署名清单
node scripts/fetch_open_courses.mjs --only=python  # 只拉取指定教材（key 见 scripts/openstax-books.json）
```

示例视频与海报（`public/media/`，约 22 MB）**不提交进公开仓库**。克隆后若要本地完整复现示例视频：

```bash
npm run media   # 需要 Python、Pillow、edge-tts（联网调用微软朗读）、ffmpeg
```

不生成媒体也能正常构建和运行：示例课程会提示“视频加载失败”，开放教材课程不受影响。

## 五、三端构建

### 1. 网页端

```bash
npm run build:web
```

把 `dist/` 整个目录部署到任意静态托管即可（已包含 `updates/latest.json`、`courses/` 教材正文、`media/` 示例视频与图标）。`public/update-config.json` 里的 `feedUrl` 是桌面端 / 安卓端使用的更新源地址，部署到自己的域名后请改成对应地址。

### 2. Windows 安装包

```bash
npm run dist:win
# 等价于 npm run build:web && electron-builder --win nsis --x64 --config electron-builder.yml
```

产物：`release/windows/XueHui-Setup-<version>.exe`（NSIS，可选安装目录、创建桌面与开始菜单快捷方式、安装完成后可立即运行）。

- 首次打包时 electron-builder 会下载 NSIS 与 winCodeSign 到 `%LOCALAPPDATA%\electron-builder\Cache`。
- 如果 winCodeSign 解压时报 `Cannot create symbolic link`（未开启开发者模式的 Windows 无法创建符号链接），把 `Cache\winCodeSign\<随机名>.7z` 手动解压到 `Cache\winCodeSign\winCodeSign-2.6.0` 并排除 `darwin` 目录即可。
- 远程桌面 / 无 GPU 环境启动白屏时，可设置环境变量 `XUEHUI_DISABLE_GPU=1` 降级为软件渲染。
- 安装包未做代码签名，首次运行 Windows SmartScreen 可能提示“未知发布者”，选择“仍要运行”即可；正式分发请配置自己的代码签名证书。

### 3. Android APK

```bash
npm run build:android
# 等价于 bash scripts/build_android.sh
```

产物：`release/android/XueHui-Android-<version>.apk`（minSdk 24 / targetSdk 34，含 v1+v2 签名；含开放教材正文约 32 MB）。

构建脚本不依赖 Gradle 与 Android Studio，需要：

| 依赖 | 说明 |
| --- | --- |
| Android SDK | 需包含 `build-tools`（建议 35.x，34.x 的 d8 在 JDK 21 上可能内部报错）与 `platforms/android-34` 或 `android-35`；通过 `ANDROID_SDK_ROOT` / `ANDROID_HOME` 指定，或放到默认探测路径 |
| JDK | 需含 `javac` 与 `keytool`（JDK 17 / 21 均可），通过 `XUEHUI_JDK` 或 `JAVA_HOME` 指定 |
| Python | 仅用于合并 `classes.dex` 与创建目录联接（Windows 中文 SDK 路径时） |

可选环境变量：`ANDROID_BUILD_TOOLS`（指定 build-tools 版本）、`SKIP_WEB=1`（跳过前端构建）、`XUEHUI_VERSION`（覆盖版本号）、`XUEHUI_KEYSTORE_PASS` / `XUEHUI_KEY_ALIAS`（签名口令与别名，默认 `xuehui2026` / `xuehui`）。

签名密钥首次构建时自动生成到 `android/keystore/xuehui-release.jks`，**已在 `.gitignore` 中排除，请勿提交**；正式分发前请替换为你自己的密钥并妥善备份，否则后续版本无法覆盖安装。

## 六、应用内更新

### 更新清单 `updates/latest.json`

```json
{
  "version": "1.0.0",
  "notes": "本次更新说明",
  "releaseDate": "2026-12-28T03:00:00.000Z",
  "url": "https://github.com/f-engtang/xuehui/releases/download/v1.0.0/XueHui-Setup-1.0.0.exe",
  "sha256": "<windows exe 的 sha256>",
  "size": 0,
  "platforms": {
    "windows": { "version": "1.0.0", "url": "...", "sha256": "...", "size": 0, "notes": "...", "releaseDate": "..." },
    "android":   { "version": "1.0.0", "url": "...", "sha256": "...", "size": 0, "notes": "...", "releaseDate": "..." },
    "web":       { "version": "1.0.0", "notes": "网页版刷新页面即可获取最新版本。", "releaseDate": "..." }
  }
}
```

三端读取逻辑：

- **Windows**：主进程读取 `XUEHUI_UPDATE_URL` 或默认 `https://wbapp-vy9jisdqbxb8bh6nv4y8sl.app.workbuddy.cc/updates/latest.json?sharecode=CY6ELAJIZL` → 取 `platforms.windows` → 下载到临时目录并流式计算 SHA-256 → 校验通过后以 `/S --updated` 静默运行 `XueHui-Setup-<version>.exe` 并退出应用。
- **Android**：读取 `assets/www/update-config.json` 的 `feedUrl` → 取 `platforms.android` → 下载到应用专属目录并校验 SHA-256 → 通过 `ApkProvider`（content://）拉起系统安装器；Android 8.0+ 首次更新需要允许“安装未知来源应用”，已下载且校验通过的安装包会复用，无需重复下载。
- **网页版**：读取同源 `./updates/latest.json`（会带上当前页面的查询参数，如托管平台的 `sharecode`），有新版本时提示“立即刷新更新”。

### 发布新版本步骤

1. 修改 `package.json` 的 `version`（例如 `1.0.1`），补充 `release.config.json` 的 `notes`。
2. 构建三端：`npm run dist:win`、`npm run build:android`、`npm run build:web`。
3. 生成清单：`node scripts/release.mjs` → 按 `release.config.json` 的 `repo` 生成 GitHub Releases 下载地址，写入 `updates/latest.json` 与 `dist/updates/latest.json`。
4. 上传安装包：`node scripts/release.mjs --upload`（调用 GitHub CLI 创建 / 更新 `v<version>` Release 并上传 exe / apk，需要 `gh auth login`）。
5. 重新部署 `dist/`（网页端与在线更新清单同源），线上客户端即可在“设置与更新”中检查到新版本并一键更新。

> 更新源地址默认指向 `https://wbapp-vy9jisdqbxb8bh6nv4y8sl.app.workbuddy.cc/updates/latest.json?sharecode=CY6ELAJIZL`；部署到自己的域名后，请同步修改 `electron/main.cjs` 的 `DEFAULT_FEED_URL` 与 `public/update-config.json` 的 `feedUrl`（桌面端可用环境变量 `XUEHUI_UPDATE_URL` 临时覆盖）。

## 七、内容源接入

所有课程来自 `src/content/providers/` 中已启用的 `ContentProvider`。接口定义见 `src/content/types.ts`：

```ts
export interface ContentProvider {
  id: string;
  label: string;                                   // 展示给用户的内容源名称
  kind: 'bundled' | 'official-api' | 'licensed';  // 内置示例 / 官方接口 / 授权内容
  enabled: boolean;                                // 未完成授权校验必须保持 false
  description: string;
  listCourses(): Course[];
  getCourse(id: string): Course | undefined;
}
```

当前已启用：

| 内容源 | 类型 | 内容 | 许可 |
| --- | --- | --- | --- |
| 学汇示例课程 `xuehui-sample` | `bundled` | 20 门自制微课、60 节视频（随应用打包） | 学汇自制 · CC BY-NC-SA 4.0 |
| OpenStax 开放教材 `openstax` | `licensed` | 84 本教材（英文 73 + 西班牙语 11）、8884 节阅读课时、267 节随堂单选题（正文按需加载） | 逐书保留原许可：80 本 CC BY-NC-SA 4.0；4 本 CC BY 4.0 |
| MIT OpenCourseWare `mit-ocw` | `licensed` | 2498 门 MIT 公开课、9462 节阅读课时（正文按科目按需加载） | 全部 CC BY-NC-SA 4.0 |
| Chemistry LibreTexts `libretexts` | `licensed` | 75 本化学教材、477 节阅读课时（正文按分类按需加载） | 逐页核验：CC BY-NC-SA 3.0/4.0、CC BY 3.0/4.0 |

### 开放教材是怎么接入的

1. `scripts/fetch_open_courses.mjs` 读取 OpenStax 公开的 CMS API（`/apps/cms/api/v2/pages/<id>/`）与公开阅读页归档（`/apps/archive/<version>/contents/...`），只选取 `live` 状态且许可明确的教材，清单与学段 / 年级 / 科目映射写在 `scripts/openstax-books.json`。
2. 解析每节 XHTML：提取标题、段落、列表、提示框（note）、例题（example）、代码块，将 MathML 线性化为可读文本，并从 `injected-exercise` 中抽取可自动判分的单选题；不下载、不镜像教材图片。
3. 产物分两层：`src/data/open-catalog.json` 是目录（课程信息、课时标题 / 摘要 / 要点 / 时长 / 练习题、完整署名 `source`），进入主包；`public/courses/open-<key>.js` 是每本书的正文块，`openStaxProvider.ts` 在打开课程时用 `<script>` 按需加载（兼容网页、Electron 与 Android WebView 的 `file://`，网页托管时自动携带 `sharecode` 等查询参数）。
4. 课程详情、阅读页脚与“来源与要点”标签页展示原书、作者、许可名称与链接、原书页面、小节原文链接与改动说明；`NOTICE.md` 同步列出全部教材署名。
5. MIT OpenCourseWare 由 `scripts/fetch_mit_ocw.mjs` 从官方 `sitemap.xml` 遍历全部 42 个系别组、2498 门以 CC BY-NC-SA 4.0 发布的课程，提取公开 `/pages/*` 页面的文字正文（大纲、讲义说明、阅读与作业清单），按科目合并为 `public/courses/ocw-<subjectId>.js`，与 OpenStax 共用 `readingCatalogProvider.ts` 的按需加载器；不含视频与图片。
6. Chemistry LibreTexts 由 `scripts/fetch_libretexts.mjs` 通过公开 MindTouch API 遍历 Bookshelves，逐页核验许可标签，仅收录 `license:ccbyncsa` 与 `license:ccby` 页面（排除 CK-12、CC BY-SA 等其他许可），按分类合并为 `public/courses/libretexts-<order>.js`；不含视频与图片。

### 接入其他平台时

1. 新建 `src/content/providers/<platform>Provider.ts`，实现 `ContentProvider`，把平台官方接口返回的数据映射为 `Course / Lesson`（字段见 `src/types.ts`；阅读型课时设置 `mode: 'reading'` 并通过 `contentFile` 按需加载正文）。
2. 在 `src/content/index.ts` 的 `providers` 数组追加该适配器并设置 `enabled: true`。
3. 课程视频 / 海报地址需能在应用内直接播放；离线内容请放到 `public/media/` 并随应用打包。

**合规底线（写死在接口注释与产品中）**：

- 只接入官方开放接口、明确标注开放许可（CC 等）或自有 / 已授权内容；
- 不抓取未授权内容、不破解防盗链、不整站镜像境外站点；
- 课程必须在应用内播放或阅读，不跳转外部网站；
- 国外平台内容在构建阶段拉取并随应用分发，运行时不再请求境外域名。

## 八、数据与隐私

- 学习状态保存在 `localStorage`：当前活动状态为 `xuehui.state.v1`，访客态为 `xuehui.state.v1:guest`，各账号为 `xuehui.state.v1:<accountId>`；账号列表与会话分别在 `xuehui.accounts.v1` 与 `xuehui.session.v1`。
- 账号包含昵称、账号名、随机盐与 PBKDF2 密码摘要（无 `crypto.subtle` 的旧 WebView 退化为加盐摘要）；这是本机多用户隔离，不等同于服务端身份认证。
- 不采集、不上传任何个人信息；当前版本没有云端同步，`src/lib/sync.ts` 已预留 `SyncAdapter` 接口。
- 设置页提供 JSON 备份导出 / 导入，换设备可手动迁移。
- 阅读型课时的学习时长按每 5 秒一次计入学习活动；阅读位置按滚动比例换算，读到 94% 以上自动标记完成，也可手动点击“我已读完，标记完成”。

## 九、测试

```bash
node scripts/e2e_electron.cjs        # 桌面端 E2E（Playwright 驱动 Electron）：21 项断言
node scripts/e2e_open_courses.cjs    # 开放教材阅读链路（Electron）：21 项断言
node scripts/e2e_accounts.cjs        # 本机多账号注册 / 登录 / 隔离 / 会话保持（Electron）：10 项断言
node scripts/e2e_update_win.cjs      # Windows 应用内更新链路（本地 HTTP 更新源 + 占位安装包）：6 项断言
node scripts/e2e_android_bridge.cjs  # 安卓 JS 桥接契约 + 移动端布局（Chromium 390×844）：17 项断言
node scripts/e2e_web_live.cjs "https://<线上地址>/?sharecode=..."   # 线上网页版冒烟测试：7 项断言
```

- 桌面端 E2E 覆盖：引导页 → 首页 → 课程详情 → 视频播放器真实解码与进度落盘 → 笔记 / 练习 / 收藏 → 多维筛选 → 继续学习 → 学习报告 → 年级弹窗切换 → 更新源不可达提示 → 导出备份。
- 开放教材 E2E 覆盖：搜索命中 → 详情页署名与许可链接 → 阅读模式按需加载正文（无视频元素）→ 滚动到底自动完成并写入本机进度 → OpenStax 单选题作答 → 笔记落盘 → 来源与要点标签页 → 下一讲切换 → 详情页回显已完成。
- 账号 E2E 覆盖：访客学习数据 → 首个账号继承 → 同步适配器状态 → 退出后访客数据保留 → 新账号数据隔离 → 错误密码拦截 → 重新登录恢复进度 → 刷新后会话保持。
- Windows 更新链路测试在本机起一个 HTTP 更新源，分别验证 SHA-256 不一致时拦截并清理临时文件、校验通过后落盘到临时目录并尝试启动安装程序（用占位 exe 代替真实安装包，不会真正安装）。
- 安卓桥接测试通过注入 `window.XueHuiAndroid` 模拟原生层，覆盖：平台识别、`checkUpdateAsync` 三种结果、`downloadAndInstall` 入参、下载 / 校验 / 安装事件链、移动端底部导航、开放教材阅读页与横向溢出检查。
- 线上网页版冒烟测试验证线上页面可访问、首页课程加载、视频真实解码播放、同源更新清单可读取。
- 安卓原生层（WebView 加载、视频全屏、返回键、FileProvider 拉起安装器）已在 vivo V1934A / Android 9 真机完成安装、引导、阅读、视频、账号、更新检查与覆盖升级验证。

## 十、已知限制

1. 示例课程只覆盖部分年级（有课程的年级才会在列表中出现数字）；开放教材与 MIT 公开课为英文/西班牙文原版，面向初中到大学及成人技能，未提供中文翻译。小学与初中年级的真实开放课程极少，中文 K-12 同步课与国内视频平台课程均无合法批量再分发授权，因此不收录、不镜像。
2. OpenStax 84 本教材中共有 267 节含可自动判分的随堂单选题；其余教材与 MIT 公开课的课后习题为静态内容，暂未纳入随堂练习。
3. 仅支持本机多账号，跨设备云同步尚未开通（托管云服务未启用）；已预留 `SyncAdapter`，开通后可直接接入，当前换设备需通过 JSON 备份迁移。
4. Windows 安装包与 APK 均为自签名，未做商业代码签名；APK 使用本地生成的签名密钥。
5. 安卓端视频使用系统 WebView 内置解码器，H.264/AAC 在绝大多数设备可用，极老旧设备可能无法播放 720p。

## 十一、开源与版权

| 范围 | 许可 | 版权 |
| --- | --- | --- |
| 源代码（`src/**/*.ts(x)`、`electron/`、`android/java/`、`scripts/`、构建配置） | [MIT](LICENSE) | © 2026 FENGTANG |
| 学汇自制内容（示例课程文字、口播稿、图标、界面文案、生成的示例视频） | [CC BY-NC-SA 4.0](CONTENT-LICENSE.md) | © 2026 FENGTANG |
| OpenStax 开放教材整理内容（`src/data/open-catalog.json`、`public/courses/open-*.js`） | 逐书保留原许可：80 本 CC BY-NC-SA 4.0，4 本 CC BY 4.0 | 原文 © OpenStax 及作者；学汇仅做结构化提取，未改写原文 |
| MIT OpenCourseWare 整理内容（`src/data/ocw-catalog.json`、`public/courses/ocw-*.js`） | CC BY-NC-SA 4.0 | 原文 © Massachusetts Institute of Technology；学汇仅做结构化提取，未改写英文原文 |
| Chemistry LibreTexts 整理内容（`src/data/libretexts-catalog.json`、`public/courses/libretexts-*.js`） | 逐页保留原许可：CC BY-NC-SA 3.0/4.0、CC BY 3.0/4.0 | 原文 © Chemistry LibreTexts 及各原作者；学汇仅做结构化提取，未改写英文原文 |
| 第三方依赖 | 各自开源许可 | 见 `package-lock.json` 与 [NOTICE.md](NOTICE.md) |

- 示例视频与海报（`public/media/`）与签名密钥（`android/keystore/`）不提交进公开仓库；前者用 `npm run media` 重新生成，后者首次构建自动生成。
- 转载或再分发学汇自制内容须署名 **FENGTANG / 学汇 XueHui**、附许可链接、非商业使用并以相同方式共享；OpenStax、MIT OCW 与 Chemistry LibreTexts 内容须同时保留 [NOTICE.md](NOTICE.md) 中的逐课署名与改动说明。
- 学汇与 OpenStax 无关联，也不代表其认可本应用；OpenStax 名称归 OpenStax 所有。
