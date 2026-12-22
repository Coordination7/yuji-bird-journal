# Credits & 素材来源

## 示例照片

所有示例照片均来自 [Pixabay](https://pixabay.com/)，遵循 [Pixabay Content License](https://pixabay.com/service/license-summary/)：可免费用于商业与非商业用途，无需署名（本页仍主动列出出处以便追溯）。照片仅用于展示这本观鸟手记的版式与交互，并非作者本人拍摄。

| 页面中的鸟种 | 优化后的文件前缀 | 原始 Pixabay 图片 |
| --- | --- | --- |
| 普通翠鸟（衔鱼） | `common-kingfisher-fish` | [common-kingfisher-8863542](https://cdn.pixabay.com/photo/2024/06/30/16/50/common-kingfisher-8863542_1280.jpg) |
| 普通翠鸟（霜枝） | `common-kingfisher-branch` | [common-kingfisher-7693877](https://cdn.pixabay.com/photo/2023/01/03/08/30/common-kingfisher-7693877_1280.jpg) |
| 丹顶鹤 | `red-crowned-crane` | [red-crowned-crane-4929792](https://cdn.pixabay.com/photo/2020/03/14/06/28/red-crowned-crane-4929792_1280.jpg) |
| 红胁蓝尾鸲 | `red-flanked-bluetail` | [bird-7282395](https://cdn.pixabay.com/photo/2022/06/24/20/38/bird-7282395_1280.jpg) |
| 银喉长尾山雀 | `long-tailed-tit` | [bird-5928552](https://cdn.pixabay.com/photo/2021/01/18/16/14/bird-5928552_1280.jpg) |
| 鸳鸯 | `mandarin-duck` | [mandarinente-1537518](https://cdn.pixabay.com/photo/2016/07/23/20/32/mandarinente-1537518_1280.jpg) |
| 蓝喉蜂虎 | `blue-throated-bee-eater-flight` | [bird-8937642](https://cdn.pixabay.com/photo/2024/08/01/16/09/bird-8937642_960_720.jpg) |
| 戴胜（火棘枝） | `hoopoe-berries` | [hoopoe-4026514](https://cdn.pixabay.com/photo/2019/02/28/18/29/hoopoe-4026514_1280.jpg) |
| 戴胜（冠羽） | `hoopoe-crest` | [hoopoe-9423330](https://cdn.pixabay.com/photo/2025/02/22/03/33/hoopoe-9423330_1280.jpg) |
| 暗绿绣眼鸟 | `white-eye-blossom` | [bird-3861072](https://cdn.pixabay.com/photo/2018/12/07/03/45/bird-3861072_1280.jpg) |
| 黑翅长脚鹬 | `black-winged-stilt` | [black-winged-stilt-3239296](https://cdn.pixabay.com/photo/2018/03/19/08/03/black-winged-stilt-3239296_1280.jpg) |
| 红腹锦鸡 | `golden-pheasant` | [golden-pheasant-334658](https://cdn.pixabay.com/photo/2014/04/29/21/35/golden-pheasant-334658_1280.jpg) |
| 蓝翡翠 | `black-capped-kingfisher` | [kingfisher-8550582](https://cdn.pixabay.com/photo/2024/02/03/16/23/kingfisher-8550582_1280.jpg) |
| 红隼 | `common-kestrel` | [common-kestrel-7639733](https://cdn.pixabay.com/photo/2022/12/06/21/29/common-kestrel-7639733_1280.jpg) |
| 灰喜鹊 | `azure-winged-magpie` | [bird-7181761](https://cdn.pixabay.com/photo/2022/05/08/10/12/bird-7181761_1280.jpg) |
| 白鹭 | `little-egret-reeds` | [bird-4052359](https://cdn.pixabay.com/photo/2019/03/13/07/15/bird-4052359_1280.jpg) |
| 白鹡鸰 | `white-wagtail` | [white-wagtail-6474825](https://cdn.pixabay.com/photo/2021/07/18/06/54/white-wagtail-6474825_1280.jpg) |
| 测试图（不随站点发布） | `tests/fixtures/test-kingfisher-exif.jpg` | [common-kingfisher-8636893](https://cdn.pixabay.com/photo/2024/03/16/11/40/common-kingfisher-8636893_1280.jpg) |

图片下载于 2026-12-21；随后转为 640 px 与 1280 px 的 WebP 文件，放在 `public/images/photos/`。原始像素尺寸见 `public/images/image-manifest.json`。

> 示例中的观测日期、地点、故事手记与 EXIF 参数均为展示版式与交互而编写的演示内容，并非这些照片的真实拍摄记录。

## 地图

- 中国省级轮廓：阿里云 DataV.GeoAtlas（`https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json`），下载后由 `scripts/prepare-map.mjs` 投影为轻量 SVG 路径，仅作位置示意。
- 观测城市坐标来自手记数据（各城市记录坐标的平均值），不代表精确观测点或敏感物种位置。

## 字体

通过 Google Fonts CSS2 接口下载并本地托管（SIL Open Font License 1.1）：

- [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond)（英文展示衬线，正体 + 斜体）
- [Manrope](https://fonts.google.com/specimen/Manrope)（英文无衬线与数字）
- [DM Mono](https://fonts.google.com/specimen/DM+Mono)（EXIF 等宽数字）

中文使用访问设备自带的系统字体：标题为 Songti SC / STSong / 宋体 / Noto Serif CJK（serif），正文为 PingFang SC / Microsoft YaHei / Noto Sans CJK（sans-serif）。这样不必下载 2.5 MB 的中文 Web 字体子集，在 GitHub Pages 的跨境访问下首屏明显更快。英文字体子集由 `scripts/prepare-fonts.mjs` 生成并随站点托管。

## 开源依赖

- [React](https://react.dev/) — MIT
- [Vite](https://vite.dev/) — MIT
- [exifr](https://github.com/MikeKovarik/exifr) — MIT
- [lucide-react](https://lucide.dev/) — ISC
- [Playwright Core](https://playwright.dev/)（仅用于本仓库的验证脚本）— Apache-2.0
- [Pillow](https://python-pillow.org/)（仅用于离线图片／字体预处理）— HPND

## 器材数据（相机 / 镜头）

桌面端的机身 / 镜头下拉目录仅在编辑照片时由本机 Node 服务联网抓取（结果缓存于本机 `data/cache/equipment.json`，14 天刷新；公开的 GitHub Pages 静态站不请求，也不包含完整在线目录）。

- **LensDB**（镜头目录）：<https://github.com/Luminoid/lens-db>，许可 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。本项目仅取其中的品牌、型号、卡口、年份等事实字段用于检索/排序，并做了筛选、名称归并、中文展示与常用度排序（非原库原样分发）；不抓取图片与价格。
- **Camera Database**（机身目录）：<https://github.com/Rayan749/CameraDatabase>，许可 [MIT](https://github.com/Rayan749/CameraDatabase/blob/main/LICENSE)。本项目仅取品牌、型号、年份等事实字段用于检索/排序，并做了筛选与名称归并。
- **Nikon 本地常见基线**：`server/data/nikon-gear.json` 由 `scripts/prepare-gear.mjs` 生成（Z 卡口镜头名称/年份来自 LensDB，机身名称/年份来自 Camera Database；Nikon F 卡口常见镜头型号名按 Nikon 官方命名人工整理）。
- **常用度排序**：先按本机数据库中**本人上传照片**的 EXIF 机身 / 镜头出现次数（不使用内置示例照片），再按本地常用尼康顺序、在线品牌优先级与发布年份排序；不代表市场销量或官方排名。示例照片的 EXIF 不会计入使用次数。
