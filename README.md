# 羽迹 · 观鸟图鉴（Yuji Field Atlas）

一本可以持续收集与归纳的私人观鸟图鉴：**站主上传照片，所有访客公开浏览；照片按鸟种自动归档，不必为每张图写长文。**

首页只留一张可自定义的展示大图与收集概览；图鉴、物种档案、观测地图与关于页各自是独立页面，不再把所有内容堆在一条长滚动页里。

> **在线地址：** <https://coordination7.github.io/yuji-bird-journal/>  
> **源码仓库：** <https://github.com/Coordination7/yuji-bird-journal>

项目支持两种发布形态：

- **GitHub Pages 只读展示版（当前公网发布方式）**：纯静态、免费、免 ICP 备案，使用 `https://<用户名>.github.io/yuji-bird-journal/`；没有在线管理员入口，数据由站主同步进仓库后自动重建发布。
- **Node 完整后台版（本地 / VPS）**：在浏览器里登录管理员、实时上传与编辑；数据与首页设置保存在服务器磁盘。本地开发、自托管时使用此模式。
- **桌面内容工作台（Yuji Atlas Studio，新增）**：本地优先的 Windows 桌面程序。照片、全部物种词条、页面布局、首页轮播、展示顺序与物种封面都在桌面里编辑；点一次「一键同步到网页」即可提交到 GitHub 并等 Pages 自动重建。详见 [DESKTOP.md](./DESKTOP.md)。

![首页：自定义展示大图](./docs/preview.png)

## 视觉与文案

- 最终视觉保留暖色编辑风（奶油纸、松绿、陶土红、金色小面积、纸纹、Hero 印章/倾斜大图、跑马灯、深绿概览卡与 Footer CTA、深绿 Atlas 头部）。
- 文案采用平实简明版：`记录我见过的鸟`、`记录概览`、`最近记录`、`飞羽图鉴`、`关于羽迹`、`图鉴与足迹`；不显示诗句/英文口号，不按生态类群分类。

## 页面结构

| 路径 | 页面 | 做什么 |
| --- | --- | --- |
| `/` | **首页** | 自定义展示大图（可换图、改主标题与开场文字）、已记录物种与走过的城市、最近收录的鸟种、三个快捷入口 |
| `/atlas` | **飞羽图鉴** | 完整的 35 种鸟类清单 + 站主自定义鸟种；已记录有照片，未记录保留档案位；按「全部 / 已记录 / 未记录」、目（分类学）与关键词筛选 |
| `/species/:id` | **物种档案** | 该鸟种的大图、名称、分类、体长、居留型、保护级别、栖息地与简介；下方自动汇总这个鸟种的所有照片 |
| `/map` | **观测足迹** | 中国省级 SVG 地图，按城市聚合观测点；支持缩放、拖动、城市切换与查看记录 |
| `/about` | **关于这本图鉴** | 观鸟原则、随身器材与图鉴的由来 |
| `/admin` | **站主登录** | 仅在本地 / Node 后台版可用；GitHub Pages 展示版不提供管理员入口，访问 `/admin` 会显示未找到页面 |

- 照片详情是有一条可分享链接的弹层：`/species/<物种ID>?photo=<照片ID>`。链接直接发给朋友也能打开对应照片；关闭弹层回到物种档案页。
- 顶部导航是真正的页面切换（History API，无刷新）。Node 版刷新任何页面都由后台返回 SPA；GitHub Pages 版用 `404.html` 回退，同样能直接访问和刷新 `/atlas`、`/species/common-kingfisher`（HTTP 状态码会是 404，但页面正常渲染）。
- 手机端使用同一套页面结构，底部导航收进菜单。

![飞羽图鉴：35 种清单与按目筛选](./docs/atlas.png)

| 物种档案页 | 照片详情与完整 EXIF |
| --- | --- |
| ![物种档案](./docs/species.png) | ![照片详情](./docs/detail.png) |
| **未记录的鸟种也保留一页档案** | **未记录清单** |
| ![未记录鸟种档案](./docs/species-uncollected.png) | ![未记录清单](./docs/atlas-uncollected.png) |

## 以图鉴为主，拍摄备注为辅

- **上传可以很快**：上传照片并自动读取 EXIF / GPS → 选择鸟种 → 确认时间与地点 → 点击「加入图鉴」。全程不需要写标题或备注。
- **照片卡片以拍摄时间与地点为标题**：物种页的照片总览、首页大图里，大字显示「拍摄时间 + 拍摄地点」，小字显示焦距、光圈、快门、ISO；不再展示诗意标题。
- **备注只在照片详情中出现**：表单里可展开「添加拍摄备注（选填）」，记录光线、天气、拍摄距离、等待过程等；备注不会出现在总览和首页。示例照片原来的诗意标题与手记已合并进备注，只在点开照片时可见。
- **图鉴自动归纳**：每条照片按鸟种归入 `species`；图鉴页自动统计已记录物种、走过的城市、每个鸟种的照片数与最近一次记录；物种页自动聚合同一鸟种的全部照片。
- **未记录档案**：内置 35 种鸟类资料，没拍到的鸟种不会从图鉴里消失，而是以虚线空卡与「暂未记录」档案页保留位置，方便查阅。
- **规范的分类学**：不使用「鸣禽 / 涉禽 / 游禽 / 猛禽 / 攀禽 / 陆禽」这类生态类群；图鉴按**目**筛选（雀形目、佛法僧目、鹈形目…），卡片与物种页展示 **目 · 科** 与居留型、IUCN 等资料。
- **自己的新鸟种**：清单里找不到的鸟，可在添加照片时现场建档（中文名、英文名、学名、体长、栖息地、简介等），会公开进入图鉴并拥有自己的物种页。
- **首页由你定义**：首页的展示大图可以是任何一张已收录照片（包括示例照片）；主标题、开场文字也可自定义，留空则使用默认文案。

| 自定义首页展示大图 | 快速添加照片（备注选填） |
| --- | --- |
| ![首页展示设置](./docs/admin-hero.png) | ![添加照片到图鉴](./docs/admin-record.png) |

设置入口有两个：

1. 管理员登录后，首页大图下方会多出「自定义首页展示大图」按钮；页脚「站主管理 · 数据与备份」里也有「首页展示设置」。
2. 打开任意一张照片的详情，站主可以在操作栏点击「设为首页大图」一键更换，无需再进设置面板。

修改后立即保存到服务器的 `data/settings.json`；所有访客刷新首页即可看到新的展示大图与文案。

访客看到的站主照片详情仍然是只读视图，没有编辑、删除或设置首页入口：

![访客看到的已发布照片（只读）](./docs/public-view.png)

## 桌面内容工作台（Yuji Atlas Studio）

桌面端把“编辑网站”做成了一个独立工作台：**编辑只写本机，点「一键同步到网页」才会发布**。除了照片，它还补齐了浏览器后台没有的整站编辑能力：

- **照片**：内置示例与上传照片统一管理；新增 / 编辑 / **删除**；内置示例可改备注、时间、地点、鸟种（图片保持内置），删除后在「已删除的示例」中可恢复；上传照片删除会同时移除文件；调整全局照片顺序。
- **物种词条**：35 个内置物种 + 自定义物种的全部字段（中英文名、学名、分类、居留型、IUCN、保护级别、体长、栖息地、简介）都能改；可恢复内置词条；**可删除词条**——内置词条软删除并可恢复、自定义词条永久删除，均联动处理该鸟种名下的照片与页面引用。修改写进 `site.speciesOverrides`，图鉴、物种页、分享卡片同步生效。
- **页面布局**：首页、图鉴、物种档案页、关于页都由内容块按顺序拼成；可以启用/停用、调整先后，改写标题、导语、最近收录数量、快捷入口，以及关于页的故事 / 原则 / 器材 / 引言。首页主标题与开场文字也在桌面端统一编辑。
- **图片与顺序**：首页轮播（多张图片自动播放、可调顺序与主图）、最近收录鸟种顺序、图鉴物种顺序（决定编号）、照片顺序、每个物种的封面。
- **联网地点**：输入省份自动获取该省城市列表（阿里云 DataV）；选市自动填参考坐标；保存过的详细地址自动沉淀为该市「地点标签」，下次未输入时展示全部、输入相似名称时自动筛选回填。
- **联网鸟种**：本地图鉴没有匹配时，输入框下拉出现「从网络获取 · iNaturalist」选项；选中后自动填入中文名/英文名/学名/目/科/IUCN/简介（并标注来源与未提供字段），保存后作为自定义物种进入图鉴并随内容同步；本地已有时不会联网。
- **相机 / 镜头**：联网目录（LensDB 镜头、CameraDatabase 机身）；本地保留 25 台常见 Nikon 机身 + 40 支 Nikkor 镜头兜底。机身 / 镜头下拉可搜索滚动，按「我的常用 → 常用器材」排序；**常用次数只统计本人上传照片的 EXIF**，内置示例不计。支持 EXIF 别名（如 `Nikon Z 8` ↔ `Nikon Z8`）与离线手输。
- **取消生态类群**：不提供「鸣禽 / 涉禽 / 游禽 / 猛禽 / 攀禽 / 陆禽」字段、筛选或自动推断；只用目 / 科等分类学信息（联网鸟种也会自动填入目、科）。
- **足迹地图修复**：没有经纬度的地点（手动填写或同步过来的记录）不再从地图消失——按城市/省中心近似标注，新记录选市时也会自动补参考坐标。
- **分享卡预览**：照片详情点「生成分享卡片」先打开预览框（1200×1500 PNG，纸白/墨/松绿/陶土暖色、无诗句/英文口号）；确认后点「下载 PNG」才真正下载，支持 Esc/遮罩/焦点/错误重试与手机适配。
- **一键同步**：保存后点右上角「一键同步到网页」→ 只提交 `public/api/content.json` 与 `public/uploads/` → GitHub Actions 自动构建 Pages → 自动验证线上内容。支持 GitHub 设备码授权与手动 Token 备用连接。

| 工作台概览 | 照片管理 |
| --- | --- |
| ![桌面工作台概览](./docs/desktop-overview.png) | ![桌面照片管理](./docs/desktop-photos.png) |
| **物种词条编辑** | **页面布局编辑** |
| ![桌面物种词条编辑](./docs/desktop-species.png) | ![桌面页面布局编辑](./docs/desktop-layout.png) |
| **图片与顺序** | **一键同步发布** |
| ![桌面图片与顺序](./docs/desktop-order.png) | ![桌面同步发布](./docs/desktop-sync.png) |
| **删除内置词条（可恢复）** | **已删除的示例照片与恢复** |
| ![桌面已删除词条](./docs/desktop-species-deleted.png) | ![桌面已删除示例](./docs/desktop-photos-deleted.png) |
| **联网城市 + 地点标签** | **联网鸟种自动填入（含来源）** |
| ![联网地点与地点标签](./docs/desktop-online-location.png) | ![联网鸟种自动填入](./docs/desktop-online-species-filled.png) |

打包成 Windows 便携版后，解压并双击 `Yuji Atlas Studio.exe` 即可使用；源码方式、数据目录、GitHub 连接与同步细节、验证命令见 **[DESKTOP.md](./DESKTOP.md)**。

## 权限模型

| 能力 | 访客（未登录） | 站主管理员（登录后） |
| --- | --- | --- |
| 浏览首页、图鉴、物种页、地图、关于 | ✅ | ✅ |
| 查看照片详情、EXIF、复制照片链接、生成分享卡片 | ✅ | ✅ |
| 收藏照片（只保存在访客自己的浏览器） | ✅ | ✅ |
| 上传照片 / 加入图鉴 | ❌ | ✅ |
| 编辑 / 删除已发布照片 | ❌ | ✅ |
| 新建鸟种档案 | ❌ | ✅ |
| 自定义首页展示大图与文案 | ❌ | ✅ |
| 导出 / 导入整站备份 | ❌ | ✅ |

- 上表的管理员能力与权限校验适用于 **本地 / VPS Node 后台版**。在 **GitHub Pages 只读展示版**中，没有管理员登录和写入接口：所有管理入口隐藏，`/admin` 显示未找到页面；更新内容只能由站主通过仓库（或以后用本地同步工具）发布。
- Node 版访客界面没有上传、编辑、删除、备份或首页设置按钮；`/admin` 对访客只显示登录弹层。
- 权限不靠界面隐藏：Node 版的 `POST / PUT / DELETE /api/admin/*`、`PUT /api/admin/settings/home` 与 `/api/admin/export` 都在服务器端校验管理员 Cookie，未登录返回 `401`。
- Node 版管理员会话是 HMAC 签名的 HttpOnly Cookie，7 天有效；登录失败 15 分钟内最多 8 次会触发限流。

## 功能清单

### 访客可以做什么

- **首页**：单张自定义展示大图（首页精选）、大号「已记录物种」+ 小号「走过的城市」、最近收录的 4 个鸟种、飞羽图鉴 / 观测足迹 / 关于三个入口；首页不再把照片墙、图鉴、地图全部堆在一页，也不再有收集进度条 / 百分比 / 目标数。
- **飞羽图鉴**：全部 35 种（+ 自定义种）；「全部 / 已记录 / 未记录」状态筛选；按**目**筛选（13 个目，带物种数）；中文名、英文名、学名、目、科、栖息地、简介搜索；已记录显示封面照片、照片数；未记录显示虚线占位与「未记录」。
- **物种档案页**：大图、中文名、英文名、学名、分类、居留型、保护级别、IUCN、中国特有标记、体长、栖息地、简介；照片总览以拍摄日期与地点为大字、EXIF 为小字；点击打开照片详情。
- **照片详情弹层**：大图、以拍摄时间与地点为大标题、鸟种信息、只在详情显示的「备注」、完整 EXIF 参数（可展开全部）、地点与经纬度、海拔与标签；上一张 / 下一张只在该物种的照片内切换；`Esc` 关闭；长按/点击复制可分享的 `?photo=` 链接；生成 1200 × 1500 PNG 分享卡片。
- **观测足迹**：中国省级地图、按城市聚合的观测点、城市切换、最高 4× 缩放、拖动、点击记录打开对应照片并定位到物种页。
- **关于**：野外三原则、随身器材、图鉴自述与引语。
- **手机端**：390 × 844 起完整适配；菜单、图鉴双列、物种页、地图、照片详情与管理员表单都可操作。

### 站主管理员

- **登录**：页脚「管理员入口」→ `/admin`；支持显示/隐藏密码；登录后回到首页、页头变成「添加照片」、页脚出现站主管理工具。
- **最近一次记录 / 图片**：照片随拍随传；浏览器端先压缩成长边最多 2200 px 的展示图与最多 720 px 的缩略图（WebP）。
- **快速归档**：EXIF / GPS 自动读取并填入拍摄时间、机身、镜头、快门、光圈、ISO、焦距、曝光参数与经纬度、海拔；你只需确认鸟种、时间与地点。
- **鸟种与地点**：从 35 种清单搜索选择；或新建自定义鸟种。省 / 市 / 具体地点必填；经纬度、海拔可选；敏感物种可模糊公开坐标。
- **备注选填**：表单只保留「拍摄备注（选填）」与标签；标题输入已取消。没有备注的照片仍然完整显示在物种页与首页，详情里会显示「这张照片没有填写备注」。
- **首页展示**：从任意已收录照片中选大图，改标题与开场文字；或在照片详情里一键「设为首页大图」。删除当前首页大图时，设置会自动清空并回退到默认大图。
- **编辑 / 删除**：编辑可保留或更换照片；删除会同时清理服务器上的图片文件；目录号保持不变。
- **整站备份**：导出包含全部站主照片、自定义鸟种、内嵌图片与首页设置的 JSON (`version: 2`)；导入会校验、按 ID 去重并恢复记录、图片和首页设置。
- **会话**：HttpOnly Cookie 7 天；刷新页面不掉线；退出后同一浏览器的所有页面立即回到访客只读视图。

## 技术架构

```text
浏览器（React 19 + TypeScript + Vite 6；History API 页面路由）
   │  静态资源 / 公开 GET /api/content（sightings + species + settings）
   │  管理员：POST/PUT/DELETE /api/admin/*（HttpOnly Cookie）
   ▼
Node.js 22 + Express 5（server/index.mjs）
   ├─ GET  /api/health、/api/session、/api/content        公开只读
   ├─ POST /api/admin/login、/api/admin/logout            管理员认证
   ├─ POST /api/admin/sightings、PUT/DELETE …/:id         发布 / 编辑 / 删除照片
   ├─ PUT  /api/admin/settings/home                       首页展示大图与文案
   ├─ GET  /api/admin/export、POST /api/admin/import      整站备份与恢复
   ├─ /uploads/*                                          公开照片文件（30 天缓存）
   ├─ /assets、/fonts、/images…                          构建后的前端静态文件
   ├─ 其它 GET 请求 → dist/index.html                     SPA 回退（/atlas、/species/… 可直接访问）
   └─ ./data
        ├─ sightings.json        站主照片元数据
        ├─ custom-species.json   站主自定义鸟种
        ├─ settings.json         首页展示大图与文案
        ├─ uploads/              展示图与缩略图（随机文件名）
        └─ admin-password.txt    仅未设置 ADMIN_PASSWORD 时自动生成
```

- **前端**：React 19、TypeScript、Vite 6、exifr、lucide-react、原生 CSS 与设计变量；本地托管英文字体子集（Cormorant Garamond、Manrope、DM Mono），中文使用系统宋体 / 苹方 / 微软雅黑，避免在慢速跨境链路上加载 2.5 MB 的中文字体包。
- **后台**：Express 5、multer 2、dotenv；无原生编译依赖，Node 20+ 即可（开发使用 Node 24，Docker 使用 Node 22）。
- **持久化**：JSON 文件 + 磁盘图片，原子写入（临时文件 + rename）+ 串行写入队列；适合个人网站体量、单实例部署。部署时必须把 `DATA_DIR` 放在持久卷 / 持久磁盘上。
- **安全要点**：
  - 管理员密码只在服务器端比较（SHA-256 摘要后 `timingSafeEqual`），不写入前端代码或日志
  - 会话 Cookie 为 HMAC-SHA256 签名、HttpOnly、SameSite=Lax、7 天过期，支持 Secure
  - 登录失败 15 分钟内最多 8 次（内存限流）；生产环境可设 `TRUST_PROXY=1` 按真实 IP 限流
  - 只接受 WebP / JPEG / PNG，通过文件魔数校验，单文件上限 16 MB
  - 服务端白名单清洗全部字符串字段与坐标范围；文件名随机化；导入进行严格校验
  - 不提供公开注册或访客写入接口

## 本地运行

环境要求：**Node.js 20+** 与 pnpm（或 npm；开发使用 pnpm 11）。

```bash
cd yuji-bird-journal

# 1) 配置管理员密码与会话密钥
cp .env.example .env
# 编辑 .env：修改 ADMIN_PASSWORD（强密码）与 SESSION_SECRET（至少 32 位随机字符串）

# 2) 安装依赖并构建前端
pnpm install
pnpm build

# 3) 启动带后台的完整网站（默认 http://127.0.0.1:4173）
pnpm start
```

打开 `http://127.0.0.1:4173` 看到访客首页；点击页脚 **「管理员入口」**（或直接打开 `http://127.0.0.1:4173/admin`），输入 `.env` 里的 `ADMIN_PASSWORD` 即可看到「添加照片」「首页展示设置」等站主功能。

- 本工作区已经生成了本地 `.env`（被 `.gitignore` 忽略，不会进入 Git 或 Docker 镜像），可直接查看其中的 `ADMIN_PASSWORD` 登录本地站点；对外部署时请换成新的强密码与密钥。
- 如果没有设置 `ADMIN_PASSWORD`，服务器会在首次启动时生成强随机密码并保存到 `data/admin-password.txt`（终端会提示文件位置）。
- 如果没有设置 `SESSION_SECRET`，服务器会用临时随机密钥，重启后管理员需要重新登录；生产环境务必设置。

### 开发模式（热更新 + 同时启动 API）

```bash
pnpm dev
```

同时启动：
- API 服务：`http://127.0.0.1:8787`（`node --watch server/index.mjs --port 8787`）
- Vite 前端：`http://127.0.0.1:5173`（已配置 `/api` 与 `/uploads` 代理到 8787，并支持 History 路由回退）

也可分别使用 `pnpm dev:api`、`pnpm dev:web`。

### 桌面工作台（开发 / 打包）

```powershell
pnpm build              # 先构建包含 /studio 的前端
pnpm desktop:dev        # 启动 Electron 工作台（自动拉起本地服务）
pnpm desktop:package    # 生成 release/Yuji-Atlas-Studio-win32-x64.zip 便携包
```

详细说明（数据目录、GitHub 连接、同步机制、打包依赖）见 **[DESKTOP.md](./DESKTOP.md)**。

### 本地脚本与测试

验证脚本使用 `playwright-core` 驱动本机 Microsoft Edge。请先用**独立的数据目录**启动测试服务器（避免把测试记录写进正式数据）：

```bash
# 终端 A（Linux / macOS；PowerShell 请把 VAR=value 写成 $env:VAR='value'）
PORT=4180 DATA_DIR=./_testdata_main ADMIN_PASSWORD=test-admin-pass \
SESSION_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef \
node server/index.mjs

# 终端 B
export TEST_BASE_URL=http://127.0.0.1:4180/
export TEST_ADMIN_PASSWORD=test-admin-pass

node scripts/visual-check.mjs       # 首页 / 图鉴 / 物种页 / 照片弹层 / 地图 / 关于 / 404 视觉与路由
node scripts/interaction-test.mjs   # 访客只读、图鉴筛选、公开上传、自定义首页、自定义鸟种、越权 401、编辑删除、备份、退出
node scripts/responsive-check.mjs   # 390 / 768 / 1024 三档页面、弹窗与横向溢出
node scripts/keyboard-test.mjs      # 下拉框 Esc 局部关闭、弹层 Tab 焦点陷阱
node scripts/studio-test.mjs        # 桌面工作台：词条 / 布局 / 轮播 / 示例备注 → 公开页（不触发真实同步）
node scripts/studio-delete-test.mjs # 桌面工作台：照片 / 内置词条 / 自定义词条的删除与恢复、级联清理（4181 + _testdata_studio_delete；不触发真实同步）
node scripts/studio-online-test.mjs # 桌面工作台：联网取市 / 自动坐标 / 地点标签 / 联网鸟种 / 取消生态类群（4182 + _testdata_online_editor；使用真实 DataV 与 iNaturalist）
node scripts/gear-editor-test.mjs # 相机 / 镜头联网滚动下拉、常用度排序（仅本人上传）、EXIF 别名与离线回退（4182 + _testdata_gear_editor）
node scripts/map-fallback-test.mjs  # 无经纬度记录按城市中心显示在足迹地图、详情可跳转（4180 + _testdata_map）
node scripts/share-preview-test.mjs # 分享卡预览框 / 显式下载 / 分享卡与详情回归（自包含 4189 + 临时 dist）
node scripts/verify-build.mjs       # 构建产物、README 链接、本地服务器响应检查
```

`interaction-test.mjs` 需要测试服务器是**空数据目录**；重复运行前请重启并清空 `_testdata_main`。`tests/fixtures/test-kingfisher-exif.jpg` 是带完整 EXIF + GPS 的测试图片，可用 `scripts/make-test-photo.py` 重新生成。

## 数据与备份

### 服务器数据目录（`DATA_DIR`，默认 `./data`）

| 路径 | 内容 |
| --- | --- |
| `sightings.json` | 站主发布的照片数组（不含内置示例照片） |
| `custom-species.json` | 站主新建的鸟种档案 |
| `settings.json` | 首页展示大图与文案（`heroRecordId`、`title`、`subtitle`） |
| `site.json` | 桌面端编辑的站点配置：物种词条覆盖、示例照片覆盖、隐藏示例、已删除物种、排序、轮播、封面、四页 blocks 与文案（也随 `content.json` 发布） |
| `uploads/` | 上传的展示图与缩略图，文件名为 `<记录ID>-<随机串>-full.webp` 等 |
| `github-sync.json` | 仅桌面端：本机保存的 GitHub 同步凭据（不入库、不同步） |
| `sync-state.json` | 仅桌面端：上次同步摘要与日志 |
| `places.json` | 仅桌面端：地点标签记忆（常用详细地址 + 参考坐标；自动收录、用于地点联想，不入库） |
| `cache/` | 仅桌面端：在线城市列表与鸟种资料缓存（可删） |
| `admin-password.txt` | 仅未设置 `ADMIN_PASSWORD` 时自动生成的管理员初始密码 |

- 内置的 17 张示例照片（15 个已收录鸟种）与 35 种鸟类资料在 `src/data/` 中，随前端一起发布；站主照片与示例照片合并展示，站主照片从编号 `018` 开始。
- 35 种清单中尚未拍到的 20 种以内置鸟类资料呈现；新增自定义鸟种后，图鉴总数会相应增加。
- 照片按 `speciesId` 归入物种。同一物种可以有很多张照片；物种页、图鉴进度与地图都从这些照片自动汇总。
- 访客的「收藏」只保存在访客自己的浏览器 `localStorage`（键 `yuji.v2.favorites`），不会上传服务器，也不影响其他访客。
- 备份整个站点时，除了导出 JSON，也可以直接定期备份 `DATA_DIR`（含 `uploads/` 与各 JSON 文件）。

### 备份的导出 / 导入（站主）

管理员登录后，页脚「站主管理 · 数据与备份」提供：

- **导出网站图鉴**：导出 `yuji-atlas-backup-YYYYMMDD-HHmm.json`，`version: 2`，包含 `sightings`、`species`、`images`（按记录 ID 内嵌完整图与缩略图的 Data URL）以及 `settings`（首页展示设置）。
- **导入备份**：校验后恢复缺失的照片、自定义鸟种、图片与首页设置，按记录 ID 去重；恢复的照片会按当前最大目录号重新顺延编号；不会覆盖已有同 ID 记录。
- 删除当前首页大图的记录时，服务器自动把 `settings.json` 的 `heroRecordId` 清空，首页回到默认的大图，不会出现坏图。

## 部署

完整步骤见 **[DEPLOY.md](./DEPLOY.md)**。当前有两种发布形态：

### A. GitHub Pages 只读展示版（当前公网发布方式）

仓库内置 [GitHub Actions 工作流](./.github/workflows/deploy-pages.yml)。把代码推送到 `main` 后会自动：

1. 安装依赖并执行 `pnpm build`，构建时注入 `VITE_STATIC_SITE=1` 与 `VITE_BASE_PATH=/<仓库名>/`；
2. 复制 `dist/index.html` → `dist/404.html`，让 `/atlas`、`/species/...` 等独立页面可以直接访问和刷新（GitHub Pages 会以 404.html 返回，但页面能正常渲染）；
3. 通过官方 Pages Actions 发布到 `https://<用户名>.github.io/<仓库名>/`。

GitHub Pages 版是**公开只读**的：没有管理员登录、上传或编辑接口，线上不会出现管理按钮，访问 `/admin` 会显示未找到页面。访客可以浏览、搜索、收藏、生成分享卡片、查看 EXIF 与地图。

**更新线上内容**：

- 静态数据源是仓库里的 `public/api/content.json`（`sightings`、`species`、`settings`）和 `public/uploads/` 里的图片；工作流会把它们发布为 `/api/content.json` 与 `/uploads/`。
- 目前需要手工修改这两处并推送到 `main`（提交后约 1–2 分钟自动发布）；计划中的 **Windows 本地图鉴管理软件 +「同步到 GitHub」按钮** 尚未制作，完成后会自动完成这一步。
- `sightings[].image.small` / `image.large` 使用相对路径，例如 `uploads/<文件>.webp`；`settings.home.heroRecordId` 指向某张照片的 `id` 即可自定义首页展示大图与文案。
- 静态内容合并规则：`public/api/content.json` 里的记录会与 `src/data/sampleSightings.ts` 的 17 条内置示例一起展示；未在其中的物种仍显示为「未记录」。

**平台限制**：仓库与 Pages 站点约 1 GB、每月约 100 GB 流量的软限制；Actions 构建约 1–2 分钟；`*.github.io` 在大陆不同运营商可能偏慢或不稳定，但不需要 ICP 备案；图片会随仓库历史累积，长期大量使用时应清理或改用对象存储。

### B. Node 完整后台版（本地 / VPS / 支持持久磁盘的平台）

需要在线网页后台上传时，部署 Node 后台 + 持久化磁盘：

- **Docker Compose + VPS**：仓库提供 [Dockerfile](./Dockerfile) 与 [docker-compose.yml](./docker-compose.yml)，数据存于命名卷 `yuji_data`。先配置 `.env`，再 `docker compose up -d --build`，用宿主机 Nginx / Caddy 反代并配置 HTTPS。
- **VPS 直接运行 Node**：`pnpm install && pnpm build`，用 `pm2` / systemd 守护 `node server/index.mjs`，Nginx 反代到 `127.0.0.1:4173` 并签发 HTTPS。
- **支持持久磁盘的 Node 托管平台**：挂载持久卷并把 `DATA_DIR` 指到卷内，设置 `ADMIN_PASSWORD`、`SESSION_SECRET`、`HOST=0.0.0.0`，启动命令 `node server/index.mjs`，只运行单实例。
- Node 版需部署在**域名根路径 `/`**（前端使用绝对资源路径与 History 路由；GitHub Pages 版由工作流自动处理 `/<仓库名>/` 前缀）。生产 HTTPS 环境建议设置 `COOKIE_SECURE=1`，位于可信反向代理后设置 `TRUST_PROXY=1`。

Node 后台版上线后自检：

- [ ] 首页只包含展示大图、收集概览、最近收录与快捷入口，不再把图鉴/地图/照片墙全部堆在一页
- [ ] 顶部「图鉴 / 足迹 / 关于」能在独立页面之间切换；直接刷新 `/atlas`、`/species/common-kingfisher` 均正常渲染
- [ ] 未登录时没有「添加照片」、编辑、删除、首页设置、导出 / 导入按钮
- [ ] 管理员从页脚「管理员入口」登录后，页头变成「添加照片」，页脚出现数据与首页设置工具
- [ ] 上传一张带 EXIF / GPS 的照片（不填写标题或备注），能加入图鉴并从 `018` 开始编号；用另一台设备或隐身窗口能打开物种页与照片链接
- [ ] 首页「自定义首页展示大图」可换图、改标题；保存后隐身窗口刷新能看到，照片详情里「设为首页大图」也生效
- [ ] 未登录直接调用 `/api/admin/*` 写接口返回 `401`
- [ ] 重启容器 / 进程后上传记录、首页设置与图片仍存在（确认 `DATA_DIR` 持久卷已正确挂载）
- [ ] HTTPS 生效、管理员退出后回到只读视图

## 替换成你自己的内容

- **最推荐**：登录管理员后直接在图鉴/物种页添加照片或设置首页大图；不需要改代码。
- 想改物种词条、页面布局、轮播与展示顺序：直接打开桌面工作台（[DESKTOP.md](./DESKTOP.md)）编辑并一键同步，不需要改代码；桌面端改的是 `content.site` 里的覆盖与配置，不修改内置源数据。
- 若想定制图鉴自述、随身器材、示例照片、鸟类清单或全文案：
  - `src/data/sampleSightings.ts`：17 张示例照片（15 个物种）
  - `src/data/species.ts`：35 种鸟类的资料与目 / 科分类；想要空的未记录清单，可以保留 `species.ts`、清空示例照片数据
  - `src/lib/siteConfig.ts`：页面 blocks、关于页文案、默认首页与图鉴标题等默认配置
  - `src/components/Hero.tsx`：首页大图区的默认文案（管理员自定义值优先）
  - `src/styles/index.css` 顶部 `:root`：全站配色与字体变量
  - 改完运行 `pnpm build` 重启服务
- 如果修改了示例照片数量（当前 17 条）或目录编号规则，请同步修改 `server/store.mjs` 中的 `SAMPLE_MAX_CATALOG`，这样新照片编号才会接着示例编号继续递增。
- 示例照片来自 Pixabay，详见 [CREDITS.md](./CREDITS.md)。

## 项目结构

```text
yuji-bird-journal/
├─ server/
│  ├─ index.mjs               # Express 入口：公开 API、管理员 API、首页设置、SPA 回退
│  ├─ auth.mjs                # 签名 Cookie 会话、登录限流、鉴权中间件
│  ├─ store.mjs               # JSON + uploads 持久化、首页设置、导入导出、图片管理
│  ├─ studio.mjs              # 回环地址启用的桌面 Studio API（保存 layout / 词条 / 照片 CRUD）
│  ├─ sync.mjs                # GitHub 设备码/Token、Git Data API 提交、Actions 等待与线上验证
│  ├─ geo.mjs                 # 在线省→市行政区划（阿里云 DataV）+ 本地缓存/备用数据
│  ├─ species-online.mjs      # 本地无匹配时的联网鸟种查询（iNaturalist，仅 Aves）+ 缓存
│  ├─ data/china-cities.json  # 离线省级/市级行政区划备用索引（由 scripts/prepare-geo.mjs 生成）
│  └─ validation.mjs          # 字段白名单、图片魔数校验、Data URL 解码
├─ desktop/
│  ├─ main.cjs                # Electron 主进程：启动本地服务、加载 /studio、菜单与日志
│  ├─ build.mjs               # 便携版打包脚本（vite build + staging + packager + zip）
│  └─ icon.ico / icon.png     # 桌面图标
├─ src/
│  ├─ App.tsx                 # 内容加载、History 路由分发、管理员状态与弹层编排
│  ├─ studio/                 # 桌面工作台 UI：概览 / 照片 / 物种词条 / 页面布局 / 图片与顺序 / 同步发布
│  ├─ pages/                  # HomePage / AtlasPage / SpeciesPage / MapPage / AboutPage / NotFoundPage
│  ├─ components/             # Header / Footer / Hero / Marquee / BirdMap / FieldNotes / SightingDetail / RecordModal / HeroSettingsModal / AdminLoginModal
│  ├─ data/                   # 内置示例照片、35 种鸟类资料、预投影地图 JSON
│  ├─ lib/
│  │  ├─ router.tsx           # History API 路由、Link、GitHub Pages 子路径前缀
│  │  ├─ api.ts               # Node API 客户端 + GitHub Pages 静态 content.json 读取
│  │  ├─ site.ts              # VITE_STATIC_SITE 构建模式标记
│  │  ├─ exif.ts              # EXIF 解析与格式化
│  │  ├─ image.ts             # 浏览器端图片缩放与压缩
│  │  ├─ shareCard.ts         # Canvas 分享卡片
│  │  ├─ siteConfig.ts        # 站点配置类型、默认值、normalize、覆盖/排序/轮播 helpers
│  │  ├─ geo.ts               # 离线省市索引、城市中心解析（地图 fallback / 表单自动坐标）
│  │  ├─ storage.ts           # 仅访客收藏偏好
│  │  └─ map.ts / format.ts / types.ts
│  ├─ styles/index.css
│  └─ main.tsx
├─ public/                    # 示例照片、字体子集、OG 封面、favicon
│  ├─ api/content.json        # GitHub Pages 公开数据源（同步写入）
│  └─ uploads/                # GitHub Pages 同步照片（public/uploads）
├─ .github/workflows/deploy-pages.yml  # GitHub Pages 自动构建与发布
├─ docs/                      # README 使用的界面预览图
├─ scripts/                   # 验证脚本（含 studio-test.mjs）、字体 / 地图 / 测试素材生成脚本
├─ tests/fixtures/            # 带 EXIF 的测试图片
├─ Dockerfile / docker-compose.yml / .dockerignore
├─ .env.example               # 环境变量模板（实际 .env 不入库）
├─ DEPLOY.md                  # 完整部署指南
├─ DESKTOP.md                 # 桌面工作台使用、同步机制与打包说明
├─ CREDITS.md                 # 第三方素材与许可
└─ dist/                      # 构建产物（本地 Node 托管；已 .gitignore）
```

## 已知边界

- **单实例**：JSON 文件 + 本地磁盘适合个人观鸟图鉴（数百到数千条记录）；不支持多实例同时写入。需要横向扩展时，把 `store.mjs` 换成数据库 + 对象存储（S3 / R2 / OSS 等）。
- **访客无账号**：需求是访客仅浏览；本站没有评论、公开注册、访客上传或多人协作编辑。收藏只保存在访客本地。
- **目录编号**：删除记录不会回填旧号；重新导入备份时，恢复记录会使用当前最大号 + 1。记录的原始 `id` 会保留以用于链接去重。
- **子目录部署**：Node 版暂不支持把站点挂在 `example.com/birds/` 下；请使用根路径或独立子域。GitHub Pages 版通过 `VITE_BASE_PATH` 自动适配 `/<仓库名>/`。
- **GitHub Pages 只读版**：没有在线管理员；更新由桌面工作台「一键同步」提交内容数据后自动重建，或直接推送仓库；仓库与 Pages 站点约 1 GB、每月约 100 GB 流量的软限制；Actions 发布约 1–2 分钟；深层链接经 `404.html` 返回（浏览器会显示 404 状态但页面正常渲染）。
- **桌面端同步是单向的**：本版为「本机 → 网页」发布，没有实现从 GitHub 拉取或冲突合并；请固定在一台电脑上编辑，若线上 `content.json` 被其他方式改过，先备份再同步。Windows 便携包未做代码签名，首次运行可能出现 SmartScreen 提示。
- **多设备管理**：管理员可同时从多台设备登录同一账号；并发写入由服务器串行队列保证不丢数据。
- **无邮件 / 找回密码**：忘记管理员密码时，修改 `.env` 的 `ADMIN_PASSWORD` 并重启服务即可。
- **不要提交 `.env` 与 `data/`**：两者都已加入 `.gitignore`；`.dockerignore` 也会排除 `.env` 与本地数据。
- 更多部署说明见 [DEPLOY.md](./DEPLOY.md)，素材许可见 [CREDITS.md](./CREDITS.md)。

更多界面：[手机首页](./docs/mobile-home.png) · [手机图鉴](./docs/mobile-atlas.png) · [手机物种页](./docs/mobile.png) · [手机照片详情](./docs/mobile-detail.png) · [分享卡片](./docs/share-card.png) · [站主登录](./docs/admin-login.png) · [桌面工作台使用说明](./DESKTOP.md)
