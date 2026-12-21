# 部署指南（GitHub Pages 展示 / Node 完整后台）

> 当前已上线的公开地址：<https://coordination7.github.io/yuji-bird-journal/>（仓库：<https://github.com/Coordination7/yuji-bird-journal>，`Coordination7/yuji-bird-journal`）。

现在的网站是**多页面图鉴**：`/` 首页、`/atlas` 飞羽图鉴、`/species/:id` 物种档案、`/map` 观测足迹、`/about` 关于，以及本地 / Node 版的 `/admin` 登录弹层。项目支持两种发布形态：

- **GitHub Pages 只读展示版**：免费、免 ICP 备案，使用 `https://<用户名>.github.io/yuji-bird-journal/`。没有在线管理员，内容由站主同步进仓库后自动重建发布；适合以展示、收集为主的公开展示。
- **Node 完整后台版**：同时提供前端与 Node/Express 后台，支持在网页里登录管理员并上传、编辑照片及首页设置；需要服务器或支持持久磁盘的托管平台。

---

## 方案 A：GitHub Pages 只读展示版（当前公网发布方式）

适合：不需要在网页上直接上传/编辑，只需把图鉴公开给大家看；免费、无需服务器、无需 ICP 备案、无需数据库。

仓库内置工作流 [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)，推送到 `main` 后会自动：

1. 用 `pnpm install --frozen-lockfile` 安装依赖；
2. 以 `VITE_STATIC_SITE=1`、`VITE_BASE_PATH=/<仓库名>/` 构建纯静态前端；
3. 复制 `dist/index.html` → `dist/404.html`，让 `/atlas`、`/species/...` 等独立页面的直接访问和刷新可用；
4. 用官方 Pages Actions 发布。

### 1. 创建仓库并推送

1. 在 GitHub 新建**公开**仓库 `yuji-bird-journal`（GitHub Free 账号的 Pages 需要公开仓库）。不要在创建时额外选 README / .gitignore / License，避免和本地文件冲突。
2. 把本项目推送到 `main` 分支（项目根目录就是仓库根目录，确保 `.github/workflows/deploy-pages.yml` 在仓库的 `.github/workflows/` 下）。
3. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。首次运行工作流时 `configure-pages` 通常会自动启用；若没有，手动在这里切换一次即可。
4. 打开 **Actions**，等待 “Deploy static atlas to GitHub Pages” 完成。
5. 上线地址：`https://<你的用户名>.github.io/yuji-bird-journal/`。

### 2. 更新线上内容（目前手工方式）

- 线上公开数据源是仓库中的 **`public/api/content.json`**（`sightings`、`species`、`settings`）和 **`public/uploads/`** 图片文件夹。构建时分别发布为 `/api/content.json` 与 `/uploads/`。
- 初始的 `public/api/content.json` 是空数组；此时页面只显示 `src/data/` 里的 17 张示例照片与 35 种鸟类清单。往里添加记录/鸟种/首页设置后，会合并展示。
- 把更新后的 `content.json` 和图片提交并推送到 `main`，约 1–2 分钟后 Pages 自动更新。
- 照片记录中 `image.small` / `image.large` 使用**相对站点根的路径**，例如 `uploads/<文件名>.webp`；`settings.home.heroRecordId` 指向记录 `id` 即可设置首页展示大图，`title` / `subtitle` 为首页主标题与开场文字（留空用默认文案）。
- 本地完整后台的 `data/sightings.json`、`data/custom-species.json`、`data/settings.json` 与静态 `content.json` 的字段一致；以后完成「本地图鉴同步工具」后会自动写入这里，目前需手工合并并复制图片。示例：

```json
{
  "sightings": [
    {
      "id": "rec-xxxxxxxx",
      "catalogNo": "018",
      "speciesId": "common-kingfisher",
      "title": "普通翠鸟 · 西溪国家湿地公园",
      "note": "",
      "date": "2026-11-02T07:35",
      "location": { "province": "浙江", "city": "杭州", "site": "西溪国家湿地公园", "latitude": 30.2672, "longitude": 120.0638, "altitude": 8 },
      "exif": { "camera": "Nikon Z 8", "lens": "NIKKOR Z 600mm f/4 TC VR S", "focalLength": "840 mm", "aperture": "f/5.6", "shutter": "1/1250 s", "iso": 640 },
      "tags": [],
      "image": { "small": "uploads/rec-xxxxxxxx-thumb.webp", "large": "uploads/rec-xxxxxxxx-full.webp", "width": 1280, "height": 854 },
      "createdAt": 1793585700000
    }
  ],
  "species": [],
  "settings": { "home": { "heroRecordId": "rec-xxxxxxxx", "title": "", "subtitle": "" } }
}
```

### 3. GitHub Pages 版的限制与说明

- **只读**：没有管理员登录、在线上传、编辑、删除、首页设置或备份界面；页脚不再有「管理员入口」，访问 `/admin` 显示未找到页面。后台功能还请在本地 Node 版中操作。
- **存储与流量**：GitHub 对 Pages 站点/仓库约 1 GB、每月约 100 GB 流量的软限制；每次提交都会进入 Git 历史，大量原图会快速占用空间。上传前请压缩图片（本地 Node 版的上传流程会自动压缩成长边 2200 px / 720 px 的 WebP）。
- **发布延迟**：推送到 `main` 后 Actions 通常需要 1–2 分钟；GitHub Pages 自身还有约 10 分钟缓存。刚更新完请耐心刷新或强刷。
- **深层链接状态码**：`/atlas`、`/species/...` 会经 `404.html` 返回（HTTP 状态是 404，页面能正常渲染），这是静态托管的 SPA 回退方式；首页和常规入口链接正常返回 200。
- **国内访问**：`*.github.io` 无需 ICP 备案，但国内不同运营商/地区的速度与可达性可能波动（比 Railway 免费子域通常更稳，但不是国内加速方案）。若要稳定高速的国内访问，需要自有域名 + 国内节点并办理 ICP 备案，或使用香港/新加坡服务器。
- **费用**：GitHub Pages 在公开仓库上免费；私有仓库的 Pages 需要 GitHub 付费方案。

---

## 方案 B：Node 完整后台版（本地 / VPS）

需要「网页登录管理员后实时上传/编辑、首页设置、导出备份」时使用。它由两部分组成：

1. **前端**：构建到 `dist/` 的 React 静态文件（图鉴清单、物种档案、地图、照片详情与首页主视觉）
2. **后台**：`server/index.mjs` 提供的 Node/Express API，负责管理员登录、照片上传与编辑、自定义鸟种、首页展示设置、备份与持久化存储

Node 版需要把这两部分一起部署在一台**有持久化磁盘的 Node 服务器**上。照片、拍摄备注、自定义鸟种与首页设置保存在磁盘上的 `DATA_DIR`，重启服务或重新部署后依然存在。

> 如果你只需要公开只读展示，优先用上面的 GitHub Pages 方案；下面的环境变量与步骤仅在需要网页后台时使用。Node 版必须部署在**域名根路径 `/`**（例如 `https://photos.example.com/`），因为前端使用绝对资源路径与 History 路由。

### 先看环境变量

复制 `.env.example` 为 `.env`（或在部署平台的环境变量面板里设置）：

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | 推荐 | 管理员登录密码。请使用至少 16 位、无规律的强密码。未设置时服务器会生成随机密码到 `data/admin-password.txt` |
| `SESSION_SECRET` | 生产必填 | 给管理员登录 Cookie 签名的密钥，至少 32 位随机字符串。修改后所有管理员会被要求重新登录 |
| `PORT` | 否 | Node 监听端口，默认 `4173` |
| `HOST` | 否 | Node 监听地址。本机/反代后默认 `127.0.0.1`；容器内或直接对外监听时设为 `0.0.0.0` |
| `DATA_DIR` | 否 | 持久化目录，默认 `./data`；Docker 中为 `/app/data` |
| `COOKIE_SECURE` | HTTPS 时 | 设为 `1` 时管理员 Cookie 仅通过 HTTPS 发送。用纯 HTTP 本地访问时保持 `0` |
| `TRUST_PROXY` | 反代时 | 部署在 Nginx / Caddy 等可信反向代理后设为 `1`，让登录限流按真实访客 IP 统计 |

生成随机密钥：

```bash
# 任意一种都可以
openssl rand -base64 48
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

本工作区里的 `.env` 已生成了一份本地开发用的随机密码与密钥（不会进入 Git，也不会进入 Docker 镜像）。**正式上线前请换成新的 `ADMIN_PASSWORD` 与 `SESSION_SECRET`。**

---

## 方案一：Docker Compose + Nginx + HTTPS（推荐）

适合：一台公网 Linux VPS（阿里云轻量、腾讯云轻量、Hetzner、DigitalOcean 等）和已解析到服务器 IP 的域名。下面以 Ubuntu 22.04/24.04 为例。

### 1. 安装运行环境

```bash
# Docker 与 Compose 插件（已安装可跳过）
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # 重新登录后生效
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
```

在域名服务商处添加一条 **A 记录**，把 `photos.example.com` 指向服务器公网 IP。

### 2. 上传项目并配置 `.env`

把整个 `yuji-bird-journal/` 目录上传到服务器，例如 `/opt/yuji/`：

```bash
# 在本地项目目录执行（也可用 git clone）
rsync -av --exclude node_modules --exclude dist --exclude data --exclude .env \
  ./yuji-bird-journal/ user@服务器IP:/opt/yuji/

# 登录服务器
ssh user@服务器IP
cd /opt/yuji
cp .env.example .env
nano .env
```

编辑 `.env`：

```dotenv
ADMIN_PASSWORD=换成长随机密码
SESSION_SECRET=换成至少32位的随机字符串
COOKIE_SECURE=1
TRUST_PROXY=1
```

`HOST`、`PORT`、`DATA_DIR` 在 `docker-compose.yml` 中已为容器设置好；`.env` 中不设置也没关系，`docker compose` 会读取同一目录的 `.env` 用于变量替换。

### 3. 构建并启动

```bash
sudo docker compose up -d --build
sudo docker compose ps
curl http://127.0.0.1:4173/api/health
# => {"ok":true,"name":"yuji-bird-journal"}
```

此时服务只绑定在服务器本机 `127.0.0.1:4173`，还没有对公网开放，这是预期行为；下一步由 Nginx 接管 HTTPS。

数据保存在 Docker 命名卷 `yuji_data`（容器内 `/app/data`），包含 `sightings.json`、`custom-species.json`、`settings.json` 与 `uploads/`。`docker compose down` 不会删除它；**不要运行 `docker compose down -v`**，否则卷和数据会被删除。

### 4. 配置 Nginx 反向代理

新建 `/etc/nginx/sites-available/yuji`：

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name photos.example.com;

    # 单张处理后的照片通常 < 3 MB；放宽到 20 MB 以容纳上传表单
    client_max_body_size 20m;

    location / {
        # 注意：必须把所有路径都代理到 Node（包括 /atlas、/species/...），
        # 这样前端页面、/api 与 /uploads 才能正常工作。
        proxy_pass http://127.0.0.1:4173;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}
```

启用站点并签发 Let's Encrypt 证书：

```bash
sudo ln -s /etc/nginx/sites-available/yuji /etc/nginx/sites-enabled/yuji
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d photos.example.com
```

Certbot 会自动把 443 与证书配置写入 Nginx 并设置 HTTP → HTTPS 跳转。用浏览器访问 `https://photos.example.com`。

> 请将网站挂在**域名根路径 `/`**；不要把 `location /birds/` 之类的子路径反代到本服务，前端路由和资源路径按根路径设计。

### 5. 登录、添加第一张照片、设置首页展示大图

1. 打开 `https://photos.example.com`，此时是访客首页（自定义展示大图 + 收集概览）。
2. 点击页脚 **「管理员入口」**，输入 `.env` 中的 `ADMIN_PASSWORD` 登录。
3. 页头出现 **「添加照片」** → 上传照片，确认鸟种、拍摄时间与地点（EXIF / GPS 一般会自动填入）→ 直接点 **「加入图鉴」**。拍摄备注默认折叠，不写也可以；标题输入已取消。
4. 照片会进入对应物种的档案页，并计入图鉴收集进度与地图。
5. 想换首页大图：管理员登录后，首页大图下面有 **「自定义首页展示大图」**；页脚也有 **「首页展示设置」**。选任意一张已收录照片、可改主标题与开场文字。也可以在任意照片详情里点 **「设为首页大图」**。
6. 用手机或浏览器隐身窗口打开同一网址，应该能看到刚发布的照片、物种页与新首页大图；隐身窗口里没有添加 / 编辑 / 删除 / 首页设置 / 导出按钮。

### 6. 更新网站

```bash
cd /opt/yuji
# 用 git pull 或 rsync 上传新代码后：
sudo docker compose up -d --build
```

数据在 `yuji_data` 卷里，重新构建镜像不会影响已发布内容与首页设置。

### 7. 备份 Docker 数据卷

```bash
cd /opt/yuji
sudo docker compose exec -T yuji tar czf - -C /app/data . > yuji-data-$(date +%F).tgz
```

也可以登录管理员后在页脚点击 **「导出网站图鉴」**，会下载一个内嵌照片的 JSON 备份（包含自定义鸟种与首页展示设置），之后可通过「导入备份」恢复。

---

## 方案二：VPS 直接运行 Node（不用 Docker）

适合已安装 Node.js 22+ 与 pnpm 的服务器。

```bash
# 安装 Node 22 LTS（如果尚未安装）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo corepack enable

# 进入项目
cd /opt/yuji
cp .env.example .env
nano .env     # 设置 ADMIN_PASSWORD / SESSION_SECRET / HOST=127.0.0.1 / COOKIE_SECURE=1 / TRUST_PROXY=1

pnpm install --frozen-lockfile
pnpm build
```

### 用 systemd 守护进程

新建 `/etc/systemd/system/yuji.service`（将 `User`、`WorkingDirectory` 和 `node` 路径按实际修改）：

```ini
[Unit]
Description=Yuji Field Atlas
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/yuji
EnvironmentFile=/opt/yuji/.env
ExecStart=/usr/bin/node /opt/yuji/server/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo chown -R www-data:www-data /opt/yuji/data 2>/dev/null || true
sudo mkdir -p /opt/yuji/data && sudo chown -R www-data:www-data /opt/yuji/data
sudo systemctl daemon-reload
sudo systemctl enable --now yuji
sudo systemctl status yuji
```

注意：`.env` 里的 `HOST` 默认为 `127.0.0.1`（只让本机 Nginx 访问）；`PORT` 默认 `4173`。Nginx 配置与上一方案第 4 步相同。`DATA_DIR` 为默认的 `./data`（即 `/opt/yuji/data`），请确保 `www-data` 用户可写。

查看日志：`sudo journalctl -u yuji -f`。

---

## 方案三：带持久磁盘的 Node 托管平台

Render、Railway、Fly.io、Koyeb 等平台若支持 **Persistent Disk / Volume**，也可以直接托管后台。各平台按钮和套餐会变化，通用设置如下：

- **Build Command**：`pnpm install --frozen-lockfile && pnpm build`（平台若没有 pnpm，可先启用 Corepack 或使用仓库里的 pnpm-lock）
- **Start Command**：`node server/index.mjs`
- **环境变量**：`HOST=0.0.0.0`、`PORT` 按平台要求（通常平台会注入，也可用默认 4173）、`ADMIN_PASSWORD`、`SESSION_SECRET`、`DATA_DIR=/data`（或挂载磁盘的路径）、`COOKIE_SECURE=1`
- **持久卷**：挂载到 `/data`（必须；否则重新部署会丢照片、自定义鸟种与首页设置）
- **实例数**：只运行 **1 个实例**。本项目的 JSON + 本地文件存储不支持多实例并发写入
- **健康检查**：`GET /api/health` → `{"ok":true,"name":"yuji-bird-journal"}`
- 平台通常自动提供 HTTPS 域名；绑定自定义域名后同样可访问。请确保站点根路径是 `/`

> 免费套餐经常没有持久磁盘，或会在休眠 / 重建时清空本地文件；请选择带持久卷的方案，并在部署后按「上线自检」测试：重启实例再刷新页面，上传的照片、首页设置与自定义鸟种仍然存在。

---

## 上线自检清单

- [ ] 打开 `https://你的域名/api/health` 返回 `{"ok":true,"name":"yuji-bird-journal"}`
- [ ] 首页是单张大图 + 收集概览 + 最近收录 + 快捷入口，不再是所有模块堆在一页的长滚动
- [ ] 顶部导航「图鉴 / 足迹 / 关于」切换为独立页面；直接访问或刷新 `/atlas`、`/species/common-kingfisher` 不出现 404
- [ ] 未登录打开任意页面：页头是「翻开图鉴」，页脚只有「管理员入口」；没有「添加照片」、编辑、删除、首页设置、导出 / 导入按钮
- [ ] 点击页脚「管理员入口」登录后：页头变成「添加照片」，页脚出现「首页展示设置 / 导出网站图鉴 / 导入备份 / 退出管理员」
- [ ] 上传一张带 EXIF 与 GPS 的照片，**不填写备注**，也能成功加入图鉴；照片总览大字显示时间与地点、小字显示 EXIF；详情里备注只在该处出现
- [ ] 用手机或另一台电脑 / 隐身窗口访问同一网址：能看到刚发布的照片与物种页，且仍然没有编辑按钮
- [ ] 管理员在首页或页脚打开「首页展示设置」，更换展示大图并保存；隐身窗口刷新首页能看到新图
- [ ] 未登录直接 POST `/api/admin/sightings` 或 DELETE 某条记录，返回 `401`
- [ ] 重启网站服务（`docker compose restart` 或 `systemctl restart yuji`）后照片、首页设置、自定义鸟种仍存在
- [ ] 管理员退出后，同一浏览器访问物种页与照片链接回到访客只读视图
- [ ] 确认 HTTPS 生效、`.env` 未被提交到 Git、`.env` 中 `ADMIN_PASSWORD` 不是示例值

## 常见问题排查

**刷新 `/atlas` 或 `/species/...` 出现 404 / 空白页**

- 多半是只部署了 `dist/` 或 Nginx 只代理了 `/api`。本项目需要把所有路径都交给 `node server/index.mjs`；Nginx 要像上文一样用 `location / { proxy_pass http://127.0.0.1:4173; }`。
- 确认使用的是最新构建（`pnpm build`）；旧版单页代码不支持这些独立路径。
- 请部署在域名根路径 `/`，不要反代到子目录。

**登录后刷新又回到访客视图，或登录请求成功但一直未登录**

- 如果通过 HTTPS 访问，请把 `.env` 里的 `COOKIE_SECURE` 设为 `1`；若你还在用 `http://服务器IP:4173` 调试，则暂时设回 `0`。
- 确认 `.env` 的 `SESSION_SECRET` 没有在两次请求之间变化；修改它会使所有旧登录失效，重新登录即可。
- 通过 Nginx 反代时，确认 Nginx 配置了 `X-Forwarded-Proto` 并设置 `TRUST_PROXY=1`。

**上传成功，但重启 / 重新部署后照片或首页设置不见了**

- 数据写进了容器临时文件系统。确认 `docker-compose.yml` 的 `yuji_data:/app/data` 挂载存在，并查看 `docker compose exec yuji ls -la /app/data`（应有 `sightings.json`、`custom-species.json`、`settings.json`、`uploads/`）。
- 如果改过 `DATA_DIR`，确认它指向持久卷并且进程用户对该目录有写权限。

**上传时提示 413 或「单张照片不能超过 16 MB」**

- 浏览器会先把照片压缩成长边最多 2200 px 的 WebP，正常远小于 16 MB；若仍出现 413，检查 Nginx 的 `client_max_body_size` 是否至少为 `20m`。
- 若通过其他反向代理 / 平台，也要放宽其请求体限制。

**登录提示「登录尝试过于频繁」**

- 同一 IP 在 15 分钟内失败 8 次会暂时被限流，等待窗口结束，或重启服务清除内存中的计数（不会影响数据）。请确认密码后再试。

**忘记管理员密码**

修改 `.env` 的 `ADMIN_PASSWORD`，然后重启服务（Docker：`docker compose up -d`；systemd：`sudo systemctl restart yuji`）即可。无须改代码或重建数据。

**所有人都能看到图鉴，但看不到我刚发布的新记录**

- 前端在打开页面时请求 `/api/content` 并设置 `no-store`，刷新页面即可看到最新内容。
- 如果通过 CDN 缓存了整个 HTML / API，请把 `/api/*` 设为不缓存，或只缓存 `/assets` 与图片。

**首页展示大图坏了或想恢复默认**

- 删除当前设为首页的站主照片时，服务器会自动清空首页设置并回退到默认大图。
- 管理员可在「首页展示设置」里重新选择任意一张照片；想恢复默认标题与开场文字，点弹窗里的「恢复默认文案」并保存即可。默认大图是编号 017 的普通翠鸟示例照片。

**页面能打开，但图片 404**

- 检查 `DATA_DIR/uploads` 是否有文件、是否被错误清理；`/uploads` 由后台直接提供。不要只把 `dist/` 单独部署到静态主机，否则 `/api/content` 与 `/uploads/*` 都不可用。

**为什么不能部署多个实例 / 用 Serverless 函数？**

- 当前持久化是本地 JSON 文件与本地 `uploads/` 目录，所有实例必须共享同一份数据。多实例会各自写各自的 JSON，导致记录丢失；Serverless 的文件系统通常是临时的，重启 / 缩容后照片就没了。若要横向扩展，需要将 `server/store.mjs` 改为数据库 + 对象存储（如 SQLite/PostgreSQL + S3/OSS/R2）。

## 安全与维护建议

- 使用独立、足够长的 `ADMIN_PASSWORD`，不要与其他网站复用；把 `.env` 权限设为 `600`。
- 全站使用 HTTPS；不要把后台的 `4173` 端口直接暴露到公网，让 Nginx / Caddy 终止 TLS 后转发。
- 定期备份 `DATA_DIR`（或使用管理员的「导出网站图鉴」），并离线保存一份 `.env` 的密码管理记录。
- 关注服务器与依赖更新：`pnpm update` / `pnpm audit` 后可重新构建部署。
- 若更换 `SESSION_SECRET`，所有管理员会话立即失效；这是泄露时的应急手段。
- 本站没有评论、访客上传、公开注册或第三方分析脚本；访客收藏仅保存在访客浏览器本地。

更多说明见 [README.md](./README.md)；照片与字体来源见 [CREDITS.md](./CREDITS.md)。
