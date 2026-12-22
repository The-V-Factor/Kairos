# Cloudflare Pages 发布

当前网页版由浏览器本地编辑、保存多份计划与导出历史、生成 `.workout` 文件，再由用户从 Safari 下载列表打开。没有 Kairos 服务端接口、D1、Pages Functions 或独立 Worker，也不需要 Apple 开发者账号。已有 `kairos` Worker 不作为这次发布目标。`_headers` 的 `connect-src` 允许本站、路书连接使用的 `https://prod.zh.igpsport.com` 和沙盘近景使用的 `https://tiles.mapterhorn.com`。站点无需配置服务端账号或令牌。

## 推荐：Git 集成

Git 集成部署以远端生产分支的代码为准，本地未推送的改动不会进入构建。以下为配置方法；当前站点的实际发布方式与部署提交，以 Cloudflare 项目记录为准。

需要用户在 Cloudflare 中完成 GitHub 登录与仓库授权：

1. 进入 **Workers & Pages**，创建 **Pages** 项目，选择导入现有 Git 仓库，而不是创建 Worker。
2. 授权 Cloudflare GitHub 集成访问 `The-V-Factor/Kairos`，选中该仓库。项目名可用 `kairos-web`，以实际可用名称为准。
3. 填写以下配置，确认后部署。

| 设置 | 值 |
| --- | --- |
| 生产分支 | `main` |
| 框架预设 | `None` |
| 根目录 | 仓库根目录，保持空白 |
| 构建命令 | `node tools/package-web.mjs dist` |
| 构建输出目录 | `dist` |
| 环境变量 | `NODE_VERSION=22` |

不需要安装 npm 依赖，也不需要填写 Worker 发布命令或数据库绑定。`dist/` 已忽略；脚本要求输出目录不存在，避免删除或覆盖未知文件。Pages 的干净构建可直接运行，重复本机打包时另指定新目录。

Git 集成会在匹配分支推送后自动构建和发布。可在项目构建设置中将预览部署限制到需要的分支，避免无关原生 App 分支产生网页预览。开启自动部署后，后续向生产分支推送等同于触发上线，应继续遵守仓库发布授权约定。

4. 把生成的 HTTPS 地址用于验收，检查实际 Wi-Fi 与蜂窝网络。自定义域名可后续添加；不从 `pages.dev` 的名称推定国内所有网络均可访问。

依据：[Cloudflare Git 集成](https://developers.cloudflare.com/pages/get-started/git-integration/)、[构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/)。

## 沙盘地形

完整构建用 Node 内置模块从 [Mapterhorn 的全球归档](https://mapterhorn.com/data-access/) 分段提取全国范围的全景和中景。每次构建需要联网，提取约 615 MB。无需单独的存储桶、数据库或 API 密钥。手机只下载当前沙盘需要的分块。

| 层级 | 来源 | 使用时机 |
| --- | --- | --- |
| z8 全景 | 本站 `/terrain/8/`，994 块 | 带坐标路书的全局地形 |
| z9 中景 | 本站 `/terrain/9/`，3,353 块 | 短路线自动细化，其他路线在放大超过 1.25 倍后加载 |
| z11 近景 | `https://tiles.mapterhorn.com/11/{x}/{y}.webp` | 放大超过 2.25 倍且视野所需分块在预算内 |

`web/motion/coverage.mjs` 是构建和浏览器共用的 XYZ 行区间。依据[公开区域轮廓](https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json)选取相交分块，向外多留一格并排除归档中缺省的海面。站点不分发行政边界或道路底图。更新范围时应同时复核行区间、归档索引和测试中的分块数，检查[挂载文件数量和大小限制](https://developers.cloudflare.com/pages/platform/limits/)。

`tools/package-terrain.mjs` 核对 PMTiles v3 索引、分段响应范围和同一轮构建的 ETag，逐个检查 512 × 512 无损 WebP 文件头和长度。归档不可达、版本中途变化或缺片会让构建失败，保留上一次成功部署。先检查构建日志中的归档响应和失败区间，恢复后重试完整构建。只在本机调试界面时可用 `rtk proxy node tools/package-web.mjs --ui-only`。Pages 构建始终要求完整地形。回滚时恢复上一份已验证的 Pages 部署，无需重写用户计划。

每层最多请求 16 块，同时下载最多 3 块，每个请求超时 6 秒。视野过大、超出覆盖范围、网络失败或解码失败时保留可用的较粗地形，必要时使用沿线推算。地形可用后自动过渡，恢复联网会重试。分块编号可反映大致区域，请求省略凭据和来源网址，不发送轨迹、计划或登录令牌。压缩后的地形存入同一 IndexedDB，在 200 MB 总额度中最多占 12 MB，达到 160 MB 提醒线时优先淘汰。参见[来源及署名](https://mapterhorn.com/attribution/)、[缓存说明](https://mapterhorn.com/faq/) 和发布包内的 `NOTICE.txt`。

验证时选一条带坐标的山路，核对同源 WebP 响应、近景跨域请求和页面 CSP。拦截近景检查中景保留，在没有缓存的隔离上下文拦截所有地形请求检查沿线推算。放大、平移、转动罗盘和切换剖面均应保留里程，75 km 示例不应发起地形请求。

## 可选：上传预构建目录

如果明确选择独立的 Direct Upload 项目，可把打包目录或 ZIP 上传到该 Pages 项目。ZIP 根目录必须直接是 `index.html`、脚本及 `assets/`，不要额外套一个 `web/` 或 `dist/` 目录。

Git 集成和 Direct Upload 是不同的项目创建方式，不能直接互相切换。已有 Git 集成项目不能在控制台拖拽上传，但可使用 Wrangler 发布。长期迭代建议选上面的 Git 集成，不要为一次预览误选项目类型。[官方上传说明](https://developers.cloudflare.com/pages/get-started/direct-upload/)

```sh
rtk proxy node tools/package-web.mjs /private/tmp/kairos-pages-新的目录名
```

打包白名单包含页面、编辑器、计划库、个人档案、九种骑行视图及其本地图像、路书连接与海拔交互模块、独立计算器、个人能量胶配置、共用补给模型与生成预览、图标及直接打开实验。本地 D3／QR 组件随站点交付，并保留 `NOTICE.txt` 与 `vendor/d3-zoom.LICENSE.txt`；完整清单以 `tools/package-web.mjs` 为准。不包含测试页面、Node 测试、Swift 工具、依赖构建 lock 或本地签名配置。

`open/worker.mjs` 是浏览器 Service Worker，不是 Cloudflare Worker。它只处理 `/open/` 中的本机测试文件地址，不接管计划页，也不上传计划。固定示例的响应头明确设置 `Content-Disposition: inline`；需要从真实 HTTPS 页面在 iPhone 上验证，不以本地 HTTP 模拟器结果推定线上行为。

## 发布后验收

- 页面和所有模块正常加载，`.mjs` 返回 JavaScript 内容类型，无 CSP 错误；响应保留 `_headers` 中的 CSP 和 `web-share=(self)`。
- 用 iPhone Safari 编辑计划、刷新恢复、增加／修改／删除及撤销，检查 0 公里和终点，确认其他点没有前移。
- 用真实点击分享文件，在面板选择“健身”，核对预览、添加到配对手表并在系统训练启动；网页的分享返回值不能替代设备结果。
- 记录手机、手表及系统版本，分别记录分段提示、声音／触感和终点后继续骑行。双指缩放、减少动态效果、大字号及实际手感继续在真机检查。
- 如果网络或浏览器不支持直接分享，帮助中保留下载路径，单独记录兼容性结果。

检查「设置与说明 → 本机存储」的用量和清理入口。用隔离浏览器验证长路书自动生成、保存为新计划、刷新恢复和清理一条导出记录。200 MB 边界测试使用本机独立测试页，避免占用日常浏览器的数据空间。

网页业务记录只写入当前来源的 IndexedDB。预览域名、正式域名和不同浏览器各自独立。首次上线不读取、迁移或清除旧版数据，需重新连接 iGPSPORT。回滚至旧存储版本后只能看到旧数据，重新发布后仍可读取新版数据库。两版编辑互不同步，均不影响已导入手表的训练。

## 回滚与当前状态

出问题时在 Pages 部署列表选择上一个已通过验收的版本进行回滚；没有上一版本时，先修复或暂停发布。回滚页面不删除浏览器草稿，也不会自动删除已经导入手表的训练。

2026-11-11：用户已部署 [Kairos 网页](https://kairos-2rm.pages.dev/)，并确认手机可以打开网页、下载训练内容，同意本阶段验收收口。该反馈不等于已验证直接分享至“健身”、导入真实 Apple Watch 或骑行提醒。

后续用户已完成独立 Kairos 域名的 Access Bypass 配置并确认公开访问生效，保留 All Workers 原有规则；无需为本次计划库改动再次修改 Access。用户也已确认骑行提醒闭环通过。上述结果来自用户反馈，不替代每次新部署的资源与版本核对。不要把本地模拟器输出的示例 `CF_PAGES_URL` 当成已发布地址。

个人能量胶配置保存在同一数据库的 `kairos.web.gels.v1` 记录中，计划和导出历史各自保留胶的名称与含量快照。
