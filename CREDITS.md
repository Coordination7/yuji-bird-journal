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
- [Noto Serif SC](https://fonts.google.com/noto/specimen/Noto+Serif+SC)（中文标题衬线，500 / 700 / 900）
- [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC)（中文正文黑体，400 / 500 / 600）

中文子集按页面实际用字以 `unicode-range` 分片生成，脚本见 `scripts/prepare-fonts.mjs`。

## 开源依赖

- [React](https://react.dev/) — MIT
- [Vite](https://vite.dev/) — MIT
- [exifr](https://github.com/MikeKovarik/exifr) — MIT
- [lucide-react](https://lucide.dev/) — ISC
- [Playwright Core](https://playwright.dev/)（仅用于本仓库的验证脚本）— Apache-2.0
- [Pillow](https://python-pillow.org/)（仅用于离线图片／字体预处理）— HPND
