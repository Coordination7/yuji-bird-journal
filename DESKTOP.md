# 羽迹桌面端 · 内容工作台（Yuji Atlas Studio）

> 本地优先的观鸟图鉴内容工作台：照片、物种词条、页面布局与展示顺序都在桌面里改；点一次 **「一键同步到网页」**，内容就会提交到 GitHub，GitHub Actions 自动重建 GitHub Pages。

![桌面工作台概览](./docs/desktop-overview.png)

## 为什么要桌面端

浏览器后台（`/admin`）解决的是「上传照片、改首页大图」。桌面端把整本站当作可编辑内容：

| 模块 | 可以编辑什么 |
| --- | --- |
| **照片** | 新增、编辑、删除照片；内置示例可改鸟种、备注、时间、地点、EXIF、标签，也可删除/恢复（原图随程序附带，删除=从站点移除，可在「已删除的示例」恢复）；上传照片可永久删除（同时清理 `uploads` 文件）；照片全局顺序；更换照片（上传新照片时自动压缩成展示图 + 缩略图） |
| **物种词条** | 35 个内置物种 + 自定义物种的全部字段：中文名、英文名、学名、目、科、居留型、IUCN、保护级别、中国特有、体长、栖息地、简介；可恢复内置默认词条；**可删除词条**（内置词条可恢复，自定义词条永久删除，并联动处理该鸟种名下的照片与页面引用） |
| **页面布局** | 首页 / 图鉴总览 / 物种档案页 / 关于页的区块顺序与启用/停用；改写标题、导语、最近收录数量与标题、快捷入口文案、关于页故事 / 三则原则 / 随身器材 / 结尾引言；首页主标题与开场文字 |
| **图片与顺序** | 首页轮播（多图自动播放，可增删、调序、设为主图）、最近收录鸟种顺序、图鉴物种顺序（决定 `S—01` 编号）、全部照片顺序、每个物种的封面 |
| **同步发布** | 查看 GitHub 连接与 Pages 地址；设备码登录或手动 Token；查看上次同步、提交、Actions 链接与逐步日志；一键发布并自动验证线上 JSON |

所有编辑先写进本机数据目录；**只有点击「保存更改」才会写入本机配置，只有点击「一键同步到网页」才会改动线上内容。**

## 使用方式（Windows 便携版）

1. 解压 `Yuji-Atlas-Studio-win32-x64.zip` 到任意**可写目录**（例如 `D:\Yuji Atlas Studio\`）。
2. 双击 `Yuji Atlas Studio.exe`。首次启动会开一个小窗口（本地服务在随机回环端口，不对外网开放）。
3. 左侧进入各个模块编辑；顶部 **「保存更改」** 写入本机；右上角 **「一键同步到网页」** 发布。
4. 菜单 **文件 → 在浏览器中打开本地预览**（`Ctrl+Shift+P`）可以先看本机预览，不经过 GitHub。
5. 首次在一台新电脑上同步：左侧 **同步发布 → 连接 GitHub**；也可以展开 **手动填写 GitHub Token（备用）**。

> 便携版没有代码签名，Windows SmartScreen 可能提示“未知发布者”；选择“仍要运行”即可。程序不会安装服务或驱动。

### 数据保存在哪里

| 用途 | 打包版（便携版） | 源码 / 开发模式 |
| --- | --- | --- |
| 站点内容、词条覆盖、布局、上传图 | `%APPDATA%\Yuji Atlas Studio\data\` | `./data/` |
| 同步日志 | `%APPDATA%\Yuji Atlas Studio\logs\server.log` | `_tmp\electron-profile\logs\server.log` |
| Chromium 缓存（可删） | `%APPDATA%\Yuji Atlas Studio\` | `_tmp\electron-profile\` |
| 便携版程序 | `release\Yuji Atlas Studio-win32-x64\` | 仓库根目录（`pnpm desktop:dev`） |

数据目录不会随程序更新而丢失；备份时直接复制 `data/` 文件夹即可（含 `uploads/`、`site.json` 等）。

`data/` 内的主要文件：

| 文件 | 内容 |
| --- | --- |
| `sightings.json` / `custom-species.json` / `settings.json` | 站主上传照片、自定义鸟种、首页主视觉设置（继承原有 Node 后台格式） |
| `site.json` | 桌面端独有：`speciesOverrides`、`sampleOverrides`、`hiddenSampleIds`、`speciesOrder`、`photoOrder`、`heroSlides`、`recentSpecies`、`speciesCovers`、四页 blocks（含文案） |
| `uploads/` | 上传照片的展示图与缩略图 |
| `places.json` | 地点标签（常用详细地址）记忆：保存照片时自动收录 province/city/site 与参考坐标，输入地点时用于联想；仅本机保存，不入库 |
| `cache/` | 联网查询缓存（省级城市列表、iNaturalist 鸟种资料、相机/镜头目录）；可删除，删除后下次重新联网获取 |
| `github-sync.json` | 本机保存的 GitHub 登录凭据（设备码或手动 Token），**只存在本机，不入库、不上传** |
| `sync-state.json` | 上次同步的时间、提交、Actions 链接与日志摘要 |

## GitHub 连接与一键同步

### 连接 GitHub

- **设备码授权（推荐）**：同步发布 → 连接 GitHub → 显示 8 位设备码与 `github.com/login/device` 链接 → 在浏览器输入设备码并授权 → 工作台自动保存 token。只需要一次。
- **手动 Token（备用）**：设备码页面打不开或网络受限时，展开「手动填写 GitHub Token（备用）」，粘贴一个有 `repo` + `workflow` 权限的 Token（classic）或具备 Contents / Actions / Metadata 读写权限的 fine-grained Token。Token 用 `/user` 验证后保存到本机。
- 当前仓库默认是 `Coordination7/yuji-bird-journal`、分支 `main`。**开发模式**下如果存在 `_tools/github-auth.json`，工作台会复用它（来源显示“本机开发凭据”），方便本地调试；打包版不包含 `_tools/`，会显示未连接，需用上面的方式连接。
- 连接凭据只保存在数据目录的 `github-sync.json`，以后端服务调用 GitHub API；不会写进 `content.json`、提交或桌面前端代码。

### 一键同步做了什么

1. 若页面有未保存修改，先保存本机配置（`site.json` + 首页设置）。
2. 将本机当前内容组装成 `public/api/content.json`（`sightings`、`species`、`settings.home`、`site`），并收集 `data/uploads/`。
3. 读取远端 `main` 的最新提交树，只为发生变化的 blob 调 GitHub Git Data API 上传；删除不再被引用的旧 `public/uploads/` 文件。
4. 创建一个提交（消息形如 `Sync from Yuji Studio · 2026/12/21 21:30:00`），更新 `main`，触发 `.github/workflows/deploy-pages.yml`。
5. 轮询 GitHub Actions，等构建/部署完成（约 1–2 分钟），再带 cache-bust 请求线上 `api/content.json` 确认内容一致；同时把本地 `public/api/content.json` 与 `public/uploads/` 镜像更新（仅在仓库工作区中执行，便于之后再做整仓推送）。
6. 全部完成后显示提交链接、Actions 链接与成功状态；失败会保留错误并显示日志。
7. 若本机内容与远端一致，直接报告「线上内容已是最新」，不会制造空提交。

**只同步** `public/api/content.json` 与 `public/uploads/`。不会上传：桌面程序本体、`_tools/`、`.env`、`data/`、GitHub token、本机路径、Node 服务端代码。

> ⚠️ **单向发布**：一键同步是「本机 → 网页」，会用本机当前内容覆盖线上公开内容。本版没有实现“从网页拉取最新内容”。请固定在自己的电脑上编辑；若在别处改过 `public/api/content.json`，请先备份/合并，避免被下一次同步覆盖。

### 删除与恢复（同样会同步到网页端）

- **删除照片**：照片页每行都有「删除」。内置示例是“软删除”：写入 `site.hiddenSampleIds`，从公开图集、首页、计数、轮播与排序中移除；可在「显示已删除的示例」中恢复（不会自动回到轮播）。上传照片是“永久删除”：调用 Studio API 删除记录并清理 `uploads` 文件。删除后相关轮播、封面、排序引用自动清理并保存到本地。
- **删除鸟种词条**：物种词条编辑器里有「删除词条」。删除前会确认并说明该鸟种名下的照片数量：
  - **内置物种**：写入 `site.hiddenSpeciesIds`，图鉴、物种页、首页最近收录/统计、地图与引用一并过滤；名下示例照片加入 `hiddenSampleIds`、上传照片真删除。内置词条可在物种词条页的「显示已删除词条」里「恢复词条」，恢复后为暂无照片状态（照片不会自动恢复）。
  - **自定义物种**：先删除它名下的上传照片与文件，再调用 `DELETE /api/studio/species/:id` 从 `custom-species.json` 真删除，并从 `speciesOverrides`、排序、最近收录、封面中清理；**不可恢复**。
- **同步删除**：`hiddenSpeciesIds`、`hiddenSampleIds` 与删除后的 `sightings[].species` 都写入 `content.json`；上传照片删除后，同步会从仓库的 `public/uploads/` 中移除对应的旧文件。网页端随后重建，删除效果在线上生效。

| 已删除的内置词条（可恢复） | 已删除的示例照片（可恢复） |
| --- | --- |
| ![已删除词条](./docs/desktop-species-deleted.png) | ![已删除示例](./docs/desktop-photos-deleted.png) |

## 联网地点与鸟种查询

桌面端会在**编辑时**通过本地服务联网获取两类公共数据（不需要 API Key；只查询当前输入所需的数据，不做整库下载）：

### 地点：联网取市 + 自动记住详细地址

- **省份 → 城市**：在添加/编辑照片的「拍摄地点」里，输入省份（如 `浙江`、`云南`）后，工作台会联网获取该省的市级行政区划列表（阿里云 DataV.GeoAtlas），显示为城市候选 / 输入联想。若网络失败或离线，会回退到随程序打包的本地行政区划索引（34 省 370 市/州/盟/县）。
- **自动填入参考坐标**：点击城市候选（或在输入后精确匹配到该市）时，如果照片没有 EXIF GPS、且经纬度尚未手动填写，会自动填入该市市政府中心的参考经纬度（提示“参考坐标，可修改”）。已有 EXIF GPS 或手动坐标不会被覆盖。
- **详细地址自动存为地点标签**：每保存一条带地点的照片，其 `province / city / site` 与坐标会自动写入本机的地点标签库（`data/places.json`；同一地点重复使用会累计次数；即使之后删除照片，地点标签仍保留）。
- **下次自动可选**：再次填写同一城市时：
  - 具体地点**未输入**时，自动展示该市下的所有已存详细地址（点击即可回填）；
  - 输入**相似名称**（如“西溪”“湿地”）时，自动筛选出匹配的地点标签（忽略空格的包含/子序列匹配，并按使用次数与最近使用排序）；
  - 选中地点后，若坐标为空或仍是参考坐标，会同时回填该地点上次记录的坐标/海拔。
- 地点标签保存在本机；现有示例/上传照片里的地点也会进入候选（无需逐个重新录入）。地点标签不随 `content.json` 同步，但每张照片本身的 `location` 会随同步到网页端。

### 足迹地图：无坐标地点不再消失

- 旧版地图只接受有经纬度的记录；在桌面端手动填写地点、或没有 EXIF GPS 的照片同步到 GitHub 后，会因为没有 `latitude/longitude` 而从「足迹」地图消失。
- 现已修复：
  - 新记录选城市时会自动填入市中心参考坐标；
  - 即使记录没有坐标（包括已同步的旧记录、手动清空坐标的记录），地图也会按 `province + city` 匹配城市中心（直辖市/无法识别具体城市时退回省中心，`CityGroup.approximate=true`）并把记录归入该城市组、显示 marker、城市 chip、记录列表与详情；
  - 完全无法匹配的记录（例如不存在的省份/城市）仍计入“未填写坐标”的提示。
  - 详情页在无坐标但可匹配城市中心时也会显示「地图中查看」。
- 城市中心 fallback 数据来自 `src/data/china-cities.json`（随站点打包，不依赖运行时网络）；地图上的位置是近似市中心，有真实 GPS/手动坐标时优先使用真实坐标。

### 相机 / 镜头：联网目录 + 本人常用排序

- 进入添加/编辑照片的「拍摄参数」并展开机身、镜头下拉时，会通过本机服务联网拉取完整目录（镜头来自 LensDB、机身来自 CameraDatabase；只取品牌/型号/年份等事实字段，来源与许可见 `CREDITS.md`）；结果缓存 14 天，首次加载不阻塞输入，加载完自动补全。
- 本地随程序附带 **25 台常见 Nikon 机身 + 40 支 Nikkor 镜头**（26 支 Z 口 + 14 支 F 口常见型号），断网也能选；其余品牌/型号可联网搜索。
- 两个下拉统一为可搜索、可滚动、可自由输入/清空的形式，按服务端顺序分组：**我的常用 → 常用器材**。`已用 N 次` 只统计**本机数据库中本人上传照片**的 `exif.camera / lens`，内置示例照片（包括示例里的 Nikon Z8 ×16）**不计入**；删除上传照片后次数也随之减少。未匹配到目录的名称也可手动输入，并会作为「我的常用」保留。
- EXIF 别名：真实照片的相机 EXIF 常写作 `Nikon Z 8`，而目录写作 `Nikon Z8`；器材接口会按别名归并次数，并在用户未手改时把输入规范为目录名称；镜头省略品牌（如 `RF 100-500mm…`）也能匹配 Canon 目录项。

### 取消生态类群：只保留规范分类（目 / 科）

- 已彻底移除「鸣禽 / 涉禽 / 游禽 / 猛禽 / 攀禽 / 陆禽」生态类群：不再有 `group` 字段、图鉴类群筛选、卡片角标、物种页/详情徽标、词条编辑下拉、联网自动推断或分享卡红标。
- 使用已有且规范的分类学字段：图鉴筛选改为**按目**（全部目 + 13 个目，带物种数）；卡片角标显示目（缺失用科）；物种页、照片详情显示「目 · 科」；物种词条只编辑中文名、英文名、学名、目、科等。
- 旧数据/旧词条里若带有 `group` 字段会被忽略；新保存的自定义词条不再写入该字段。联网鸟种仍自动填入目、科。

### 鸟种：本地没有时再联网获取，自动填词条

- **仅本地无匹配才联网**：在添加照片的鸟种输入框里输入名称时，仍先搜索本地图鉴（内置 35 种 + 自定义）。只有本地匹配为 0 且输入至少 2 个字符时，才去 iNaturalist 查询鸟纲物种，并在下拉框出现「从网络获取 · iNaturalist」候选；本地已有时不会发网络请求。
- **选中自动填入**：点击网络候选项后会自动获取并填入：中文名、英文名、学名、目、科、IUCN 等级、中文简介（来自 iNaturalist 的维基摘要）；并显示来源链接、IUCN 来源与“哪些字段未提供”的说明。
- **不编造数据**：iNaturalist 不提供中国保护级别、居留型、体长、栖息地；这些字段会保持为空 / `待核实` / `—`，并提示你核对后再保存（可在自定义面板或之后的「物种词条」里补充）。分类、学名、IUCN 等级来自 iNaturalist / IUCN Red List；**仅接受 Aves（鸟纲）species 级**结果，避免搜到昆虫/植物。
- **自动同步**：保存照片时，这个新鸟种会作为自定义物种写入 `custom-species.json` 并进入图鉴；随后一键同步会把它随 `content.json` 一起发布到 GitHub Pages。之后可在「物种词条」里继续完善它的居留型、保护级别、体长、栖息地等。
- 联网查询结果会缓存在本机 `data/cache/species-online.json`（24 小时），减少重复请求；网络不可用时仍可手动新建鸟种。城市列表同理会缓存在 `data/cache/geo.json`。

> 联网请求只由本机 Node 服务发往 `geo.datav.aliyun.com`（城市列表）与 `api.inaturalist.org`（鸟种资料）；公开的 GitHub Pages 静态站不会请求这些接口，也没有编辑入口。若处于离线环境，除联网查询与在线城市列表外，其余编辑、保存和本地预览功能仍可用。

| 联网取市 + 地点标签（未输入地点时展示该市全部） | 联网鸟种：本地无匹配时出现选项，选中自动填入 |
| --- | --- |
| ![联网城市与地点标签](./docs/desktop-online-location.png) | ![联网鸟种自动填入](./docs/desktop-online-species-filled.png) |

### 首次同步前的自动检查

- 若 GitHub 未连接：同步按钮会引导到同步发布页；`POST /api/studio/sync/run` 返回 400。
- 若另一个同步正在进行：返回 409，页面会接管现有进度并继续轮询。
- 关闭窗口不会中断已经提交到 GitHub 的构建；下次打开会在「同步发布」看到上次结果。

## 本地预览与发布后的差异

- 桌面端启动后同时提供本地公开站点：菜单「在浏览器中打开本地预览」打开 `http://127.0.0.1:<随机端口>/`。本地预览读取的是**本机数据**，因此会立即看到未同步的改动。
- 同步后，线上由 GitHub Pages 构建产物提供；受 Pages/CDN 缓存影响，偶尔会晚几秒到几十秒。工作台会在同步末尾轮询线上 JSON，若只是 CDN 延迟会显示“已发布，CDN 可能稍后生效”。

## 从源码运行与打包

环境：Windows 10/11 x64、Node.js 22.12+（构建环境使用 Node 24）、pnpm 11。

```powershell
# 安装依赖（Electron 二进制按需下载；国内网络可设镜像）
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
pnpm install

# 构建前端（含 /studio 工作台）
pnpm build

# 开发模式启动 Electron 桌面端（由应用自动启动本地服务）
pnpm desktop:dev

# 生成 Windows x64 便携包到 release/
pnpm desktop:package
```

- `pnpm desktop:package` 依次执行：`vite build` → 复制 `server/`、`dist/`、`desktop/` 到 `_tmp/desktop-stage/` → 以 hoisted 方式安装 3 个运行时依赖（`dotenv`、`express`、`multer`）→ `@electron/packager` 打包 → 生成 `release/Yuji Atlas Studio-win32-x64/` 与 `release/Yuji-Atlas-Studio-win32-x64.zip`（约 155 MB）。
- 首次打包需要 Electron 运行时 zip。脚本会从 `https://npmmirror.com/mirrors/electron/<版本>/electron-v<版本>-win32-x64.zip` 下载到 `_tmp/electron-zips/` 并缓存；也可以提前手动放入该目录。
- 若当前 shell 里带有 `ELECTRON_RUN_AS_NODE=1`（某些 Electron 宿主环境会继承），启动 Electron 前请先 `Remove-Item Env:ELECTRON_RUN_AS_NODE`。开发模式使用 `_tmp/electron-profile` 作为独立的 Chromium 配置目录，避免污染系统里其他 Electron 程序的缓存。
- 打包脚本默认使用 `_tmp/electron-zips` 里的 Electron 45.8.2 与 `_tmp/desktop-stage/node_modules`；可加 `--skip-build` / `--skip-install` 复用已有产物调试。
- 只打包了 Windows x64；没有做 macOS / Linux 包、自动更新与代码签名。

### 主要文件

| 路径 | 作用 |
| --- | --- |
| `desktop/main.cjs` | Electron 主进程：单实例、选随机端口、启动本地 Node 服务、加载 `/studio`、外部链接交给系统浏览器、菜单与日志 |
| `desktop/build.mjs` | 桌面打包脚本（vite build + 生产依赖 staging + @electron/packager + zip） |
| `desktop/icon.ico` / `icon.png` | 桌面应用图标 |
| `server/studio.mjs` | 回环地址启用的 Studio API：状态、保存 site/home、照片 CRUD、GitHub 连接、同步任务 |
| `server/sync.mjs` | GitHub 设备码/Token 管理、Git Data API 提交、Actions 轮询、线上 JSON 验证、本地镜像 |
| `src/studio/**` | 桌面工作台 React UI（6 个模块、独立 `studio.css`，通过 `src/main.tsx` 在 `/studio` 懒加载） |
| `src/lib/siteConfig.ts` | 共享的 `SiteConfig` 类型、默认配置、normalize 与合并/排序/轮播 helpers |
| `src/App.tsx` 等 | 公共站点消费 `content.site`：词条覆盖、示例覆盖、排序、封面、轮播与页面 blocks |

## 安全与边界

- Studio API 只在服务器绑定 `127.0.0.1` / `localhost` 时启用；公网部署（如 `HOST=0.0.0.0`）不会注册 `/api/studio/*`，GitHub Pages 也没有后端。可通过 `STUDIO_ENABLED=0` 显式关闭。
- 桌面窗口关闭 `nodeIntegration`、开启 `contextIsolation` 与 `sandbox`；渲染层只访问本地 HTTP API。外部 `http(s)` 链接用系统浏览器打开。
- 运行桌面端不需要知道 `.env` 里的管理员密码；Electron 启动本地服务时会用随机管理员密码与会话密钥。也请勿在不可信的网络里把本地端口转发出去。
- 本版是“本机为唯一编辑源”的单向同步；多台电脑同时编辑或云端手动改 `content.json` 时需要先自行合并/备份。
- 内置示例照片的**图片文件**不能替换（可以改文字信息与归属鸟种，删除或上传新照片）；内置示例的删除是“从站点移除 + 可恢复”，原图仍在程序包内。自定义鸟种在添加照片时创建，可在物种词条页编辑全部字段或永久删除；删除词条时其照片一并处理。
- 页面布局是在固定的内容块类型上做「开关 + 排序 + 文案」：首页（主视觉 / 跑马灯 / 图鉴概览 / 最近收录 / 快捷入口）、图鉴（标题导语 / 筛选搜索 / 网格）、物种页（档案 / 照片总览）、关于（故事 / 原则 / 器材 / 引言）。不支持任意拖拽新增自定义 HTML 区块。
- 尚未实现：从 GitHub 拉取、同步冲突检测、多选批量修改、版本历史/撤销（除浏览器页面内未保存草稿）；自动更新与签名也暂未做。
- 联网鸟种数据来源于 iNaturalist 的公开分类/维基摘要：居留型、保护级别、体长、栖息地等字段并不完整，已刻意留空/标“待核实”，不能替代权威鸟类志；保存前请核对。分类只使用目、科等规范层级（不再使用生态类群）；联网地点仅有城市中心参考坐标，详细地址来自你保存的地点标签，并非在线地图 POI 搜索。
- 器材目录的「常用程度」= 本人上传使用次数优先 + 本地常见尼康顺序 + 在线品牌/年份，不代表市场销量；LensDB 数据采用 **CC BY-NC-SA 4.0（非商业）**，CameraDatabase 为 MIT，商业用途请先确认许可或换源。
- 地点标签（`places.json`）只保存在当前电脑，不随同步上传；换电脑后仅能使用现有照片中的地点，直到再次保存。若需要，可手动复制 `data/places.json` 到另一台电脑的对应数据目录。

## 分享卡预览与下载

- 在照片详情点「生成分享卡片」不再直接下载，而是先打开居中的**分享卡片预览**：左卡片图 / 右标题与 `1200 × 1500 · PNG`、`下载 PNG`、`关闭`。
- 只有点「下载 PNG」才产生一次下载（`羽迹-017-普通翠鸟-2026.12.16.png` 等）；下载后预览保留。ESC、遮罩、关闭/X 只关闭预览，不关闭照片详情；支持焦点恢复、Tab 循环、预览时不自切换照片、手机单列与短屏滚动、生成失败重试。
- 分享卡最终为暖色编辑风（纸白/墨/松绿深 EXIF 条/陶土红目标签），去掉了诗句、英文口号与旧生态类群；顶标 `羽迹 · 观鸟图鉴`，底部仅 `羽迹 · 私人观鸟图鉴`。

## 验证清单（开发时）

```powershell
# 公共站回归（独立测试库，空目录）
$env:TEST_BASE_URL='http://127.0.0.1:4180/'; $env:TEST_ADMIN_PASSWORD='<test-password>'
node scripts/visual-check.mjs
node scripts/interaction-test.mjs
node scripts/verify-build.mjs

# Studio：同一测试服务上（会修改 site 后恢复空 site）
node scripts/studio-test.mjs

# Studio 删除/恢复专项（4181 + _testdata_studio_delete；不会触发真实同步）
node scripts/studio-delete-test.mjs

# 联网地点 / 地点标签 / 联网鸟种专项（4182 + _testdata_online_editor；会真实调用 DataV 与 iNaturalist）
node scripts/studio-online-test.mjs

# 相机 / 镜头下拉、常用度（本人上传）、EXIF 别名与离线回退（4182 + _testdata_gear_editor）
node scripts/gear-editor-test.mjs

# 足迹地图无坐标 fallback 专项（4180 + _testdata_map；用真实 Studio API 建无坐标记录后清理）
node scripts/map-fallback-test.mjs

# 分享卡预览框 + 显式下载 + 分享卡/详情回归（自包含 4189）
node scripts/share-preview-test.mjs

# Electron 外壳：开发/打包后可用 Playwright 的 _electron 启动验证
# 也可直接双击 release\Yuji Atlas Studio-win32-x64\Yuji Atlas Studio.exe
```

> `interaction-test.mjs` 等公共脚本会修改测试数据，连续运行前请清空 `_testdata_main` 并重启测试服务。`scripts/studio-test.mjs` 是桌面工作台的最小端到端检查（如有缺失，以仓库当前脚本为准）。
>
> 本机验证记录（2026-12-21）：`tsc -b`、`vite build`、visual / interaction / responsive / keyboard / verify-build 全通过；桌面内容流（词条修改→保存→刷新→公开页生效→恢复默认、布局重排/隐藏→公开页、首页轮播→公开页、示例备注→公开页）通过；删除/恢复专项 137 项断言通过（内置示例删除/恢复、内置词条级联删除/恢复、自定义词条+上传照片真删除、409 重试、保存失败重试）；真实「一键同步」提交与 Pages 构建通过并验证线上 `content.json`；真实删除同步验证：临时新建自定义鸟种 + 照片 → 同步上线 → 在桌面 UI 删除词条（照片/文件/引用一并清理）→ 一键同步 → 线上恢复为 35 种/0 张上传照片、临时物种页 NotFound、上传文件 404；Windows 便携包可启动并加载 `/studio`。
>
> 本机验证记录（2026-12-22，联网地点 / 鸟种 + 地图修复）：`tsc -b`、`vite build`、visual / interaction / responsive / keyboard / verify-build 全通过；`scripts/studio-online-test.mjs` **110/110** 通过（真实 DataV 省市接口、在线/本地 fallback、无 GPS 自动参考坐标且不覆盖 EXIF/手改坐标、地点标签全部/相似筛选/回填/保存收录、联网鸟种 suggestion→detail→自动填字段→保存→公共页、本地命中 0 次 suggest 请求、手动 custom 回退、390px 无溢出、无 console/page 错误）；`scripts/map-fallback-test.mjs` **63** 项断言通过（无坐标 杭州/宁波/大理 按城市中心显示并合并同城组、火星仍 unmapped、无坐标详情「地图中查看」跳转聚焦、清理回基线）；`studio-test` 21 项、`studio-delete-test` 137/137、`_tmp/site-config-test.mjs` 178 项通过。
>
> 历史验证记录（2026-12-22，联网地点 / 鸟种 + 地图修复，当时仍含旧分类字段）：Studio 输入「白胸翡翠」（本地图鉴无此物种）→ 下拉出现 iNaturalist 联网候选 → 选中自动填入 白胸翡翠 / White-throated Kingfisher / *Halcyon smyrnensis* / 佛法僧目 / 翠鸟科 / IUCN LC / 中文简介，来源与未核实字段提示正确；地点选 浙江 → 宁波（在线取市）→ 填「东钱湖测试点」，清空经纬度模拟无 GPS 记录 → 保存（地点标签自动收录）→ 一键同步成功（commit `1877f6843be9`）。线上验证：`content.json` 含 1 新鸟种 + 1 条无经纬度记录；`/map` 由 14 → **15 个 marker**，出现 **宁波** 城市 chip，选中后记录列表含「东钱湖测试点 / 白胸翡翠」，**无「未填写坐标」提示**；`/atlas` 由 35 → **36** 张卡片；新物种页正确显示英文名/学名/目科/IUCN/照片。随后在 Studio「物种词条」删除该自定义词条（级联删除照片与文件）→ 同步成功（commit `29f36f833bfc`）：线上回 **35 种 / 0 张上传照片 / 14 个 marker**，宁波 chip 与未填坐标提示消失，临时鸟种从图鉴移除。全部临时数据已清理，`/studio` 在线上仍为隐藏 404。

> 本机验证记录（2026-12-22 晚，取消生态类群 / 器材下拉 / 极简与统计）：	sc -b、ite build、erify-build 通过；公共 visual / interaction / responsive / keyboard 全通过；_tmp/site-config-test.mjs **227** 断言（目筛选 13 个目、动态计数、无类群）；_tmp/map-fallback-test.mjs **63** 断言；_tmp/gear-editor-test.mjs **86/86**、scripts/studio-online-test.mjs **123/123**、studio-test **21**、studio-delete-test **137/137**。重点：Atlas 目筛选（全部目 + 13 目）、卡片/详情/词条只显示目·科；RecordModal 无 #custom-group / 生态类群；联网鸟种自动填目科、保存不写 group；器材别名 Nikon Z 8 ↔ Nikon Z8、示例不计 usedCount（Z8=上传数而非 +16）、省份/器材滚动下拉、离线回退；全部源码 src/server 无面向用户的生态类群字样。**此轮只做本地预览与样例，尚未 push / 同步 / 打包 / 更新 AppData 或正式 data**。

> 最终发布验证（2026-12-23）：用户审批「美工保留上一版 + 文案用新版 + 直接发布」。最终源码公共回归：visual/interaction/responsive/keyboard 全通过；site-config **251**、map-fallback **63**；分享卡自包含 E2E **300/300**；Studio gear **88/88**、online **124/124**、studio **28**、delete **137/137**；`tsc -b`、`vite build`、`verify-build` 通过。真实用户数据（AppData 11 条上传 / 8 自定义物种 / 22 个上传文件 / 17 张示例隐藏 / 11 个 heroSlides & photoOrder / heroRecordId）完整保留并在打包桌面端与发布流程中验证未改动；旧 `site.pages` 文案覆盖仅清空以应用新版默认文案，其他数据/偏好原样保留。

## 下一步可加

- 从 GitHub 拉取（pull）与冲突提示/三路合并；同步前 diff 预览；
- 更多页面块与主题变量（色彩、字体、圆角、首页版式预设）；
- 批量照片整理（拖拽多选、标签、地点批量修改）；
- 应用自动更新、代码签名、安装器与 macOS 构建；
- 桌面端把照片批量导出为静态站点目录（离线发布包）。
