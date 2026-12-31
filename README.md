# 个人博客

纯静态个人博客，部署在 GitHub Pages（自定义域名 `yezizhuang.top`）。页面可以直接打开预览；生成站点地图、相关推荐、公共片段和资源版本号需要 Node.js。

## 当前结构

- `index.html` / `archive.html` / `about.html` / `404.html`：根目录页面
- `posts/`：文章页面，每篇一个 HTML
- `posts-data.js`：所有文章的元数据（标题、日期、分类、标签、系列等），首页、归档、推荐和站点地图都从这里读取
- `partials/`：公共片段，构建时自动填进各个页面
  - `theme-init.html`：在载入样式前选定日夜和首页景色
  - `site-header.html`：根目录页面的页头导航
  - `article-header.html`：文章页的页头导航
  - `article-assets.html`：文章页统一引用的样式和脚本
- `scripts/build-site-assets.js` 负责构建站点，`post-order.js` 统一首页、归档、日期翻页和 RSS 的排序
- `scripts/reading-links.json` 记录文章间的推荐关系和推荐理由
- `scripts/test-*.js`：浏览器测试（需要 Playwright）
- `styles.css`：全站样式；其余 `*.js` 是各页面的功能脚本
- `assets/fonts/`：本地 WOFF2 字体子集、字形缓存、生成的字体样式与 OFL 授权文本
- `scripts/build-font-assets.js`：保留现有字体，生成公共字集与每篇文章的补充字集

## 日常流程

新增或修改任何内容后，在项目根目录运行：

```
node scripts/build-site-assets.js
```

它会依次：

1. 校验 `posts-data.js`（id、日期、文件是否存在、代码块 id 是否重复等）
2. 生成 `sitemap.xml`、`feed.xml`、`post-covers-data.js` 和 `related-posts-data.js`，并根据文章元数据更新前后篇链接
3. 把 `partials/` 里的片段填进所有页面里 `<!-- partial:名字 -->` 和 `<!-- /partial:名字 -->` 之间（这两行注释之间的内容会被覆盖，不要手改）
4. 把所有本地 `.css` / `.js` 引用的 `?v=` 改成文件内容哈希——文件改了版本号自动变，不需要再手动维护

构建也会更新本地字体子集。常用界面、文章标题与备用诗句共享一份字集；文章正文按需补充缺少的字形，浏览器只加载当前页面用到的字体文件。正文、界面和代码分别使用 Noto Serif SC、Manrope 和 JetBrains Mono。

现有内容的字体文件和缓存已放在仓库中，重复构建可离线完成。新增内容引入新字形时，构建需要连接 Google Fonts 的字符子集 API；下载失败会明确报错，此时联网后重新运行构建即可，无需安装额外字体工具。不要手动编辑 `assets/fonts/` 中生成的 CSS、WOFF2 或 `catalog.json`。

随机诗句等运行时文字若包含本地子集之外的字形，会按需从原字体的 Google 字体分片补齐，继续使用相同字族。本地字集覆盖的文字无需连接 Google 字体服务。字体暂时不可用时仍可回退到原有系统字库，不阻止阅读。字体授权见 `assets/fonts/*-OFL.txt`。

脚本可以重复运行，内容没变时不会改动任何文件。

### 新增一篇文章

1. 复制 `posts/` 里任意一篇文章作为模板（保留里面的 `partial` 注释）
2. 修改正文、`<head>` 里的标题/描述/canonical，以及 `<body>` 上的 `data-post-id`
3. 在 `posts-data.js` 里加一条记录
4. 运行构建脚本

页头只显示「风迁夏回」四个字，个人头像留在作者资料区。诗句下方保留作者和出处，不放个人印章。首页和归档用标题、摘要、日期和阅读时间组织文章，不显示装饰性缩略图。图表和示例图片放在正文中需要解释的地方，配上说明文字。构建仍保留已有的 `post-covers-data.js` 插图索引，文章列表不会请求它。

### 星空云宫

导航栏的日月开关控制首页的昼夜与灯火。切到深色时，暮色渐深，窗格和庭灯逐处亮起，随后放飞一轮孔明灯。切回浅色时灯火渐熄，天色转亮。连续点击会从当前亮度平滑折返。停留在同一主题时，天色保持不变。

首次访问默认星夜，后续访问沿用全站 `blog-theme` 阅读偏好。直接打开深色页面时窗灯已亮，孔明灯不会重放。云雾与瀑布持续流动，白天有仙鹤飞过，夜里有星光和流星。背景没有独立播放控件，也不接收鼠标和触摸事件。诗句、换诗与文章入口仍然可用。

横竖两版各用一幅 Krea2 星空原画固定构图。晨景取色自作者的云宫原画，用同一套 Krea2 工作流绘制晨空，再在 ComfyUI 中按天际线合成。夜景单独调整屋瓦、墙面和石阶的曝光，保留窗格、廊下和灯笼的暖光。浏览器按屏幕宽高比选图，横版 2048 × 1152，竖版 1152 × 2048。每对底图共用裁切、建筑轮廓和瀑布坐标。

- `sky-scene.js` 负责时间、坐标和可见性。根据 `styles.css` 的底图地址与裁切参数对齐日夜。更新素材时同步调整坐标与版本号。
- `sky-painting.js` 用 WebGL 2 绘制云雾、日落和分区灯光。两张无损 WebP 用颜色通道保存原始遮罩。`sky-masks-*.webp` 的 RGB 分别是天空、窗格和庭灯，`sky-light-*.webp` 的 RG 是光晕和反射光。
- `sky-effects.js` 用透明 Canvas 绘制仙鹤、孔明灯、瀑布与流星。仙鹤取自作者云宫原图的 110 × 74 局部，鸟身和两翼分别绘制。文字周围会淡出飞过的物体。
- 不支持 WebGL 2 时使用 Canvas 2D 混合底图并保留前景动效。开启系统“减少动态效果”或素材未就绪时保留静态底图。滚出首屏或切到其他标签页后暂停绘制。

运行 `node scripts/test-sky-autoplay.js` 验证明暗开关、静置期间的灯火与飞行动效、刷新后的主题恢复。`test-sky-scene.js` 检查环境动效、诗句、离屏暂停与减少动态效果。`test-sky-alignment.js` 检查建筑对齐，`test-sky-night-lighting.js` 和 `test-sky-night-motion.js` 检查外墙、窗灯与屋檐遮挡。`test-sky-transition.js`、`test-theme-smoothness.js` 和 `test-sky-verse-contrast.js` 检查慢加载、切换中途折返、诗句平滑度和对比度。

### 四季湖景

在首页地址后加 `?season=auto` 可打开四季湖景。`lake-scene.js` 按访客当地日期选景。3 月入春，6 月入夏，9 月入秋，12 月入冬。用 `/?season=spring`、`/?season=summer`、`/?season=autumn` 或 `/?season=winter` 可以预览各季，移除参数即回到星空云宫。日夜随主题开关变化。

四季底图以 ImageGen 生成的山水构图为参考，通过本地 ComfyUI 的 Krea 2 Turbo 重绘山林和湖面。日月、飞鸟、水光、涟漪和季节动效由 Canvas 绘制。

每个季节各有日夜两种横幅和两种手机图，屏幕宽度不超过 700 像素时使用手机图。横幅为 3072 × 1024，手机图为 1776 × 1776。画布采用底图原始分辨率，动画和点击位置仍以 1536 × 512 和 888 × 888 为坐标系。替换 `assets/lake-*-v2.webp` 时请保留空白天空，检查 `wide` 和 `narrow` 中的山脊轮廓及水面位置，并同步更新文件名版本。

点击渔舟会让渔翁提竿、鱼儿跃出水面。点亭子亮灯，点松树落下当季花叶或雪，点远山惊起飞鸟，点日月切换主题，点水面泛起涟漪。键盘用户可用 Tab 聚焦渔翁、亭子、松树和山鸟，用 Enter 或空格触发。`lake-skiff.js` 在底图解码时取船两侧的水面填补原船位置，独立绘制船身、渔翁和倒影。手机沿用横幅坐标，偏移量为 (−648, +376)。

开启系统的“减少动态效果”时，首页直接展示静态的当季日景或夜景。画面离开视口后停止绘制。脚本或底图加载失败时，保留原有的静态山水。可运行 `node scripts/test-lake-scene.js` 验证换季、选图和日夜切换，用 `node scripts/test-lake-resolution.js` 检查常见屏幕下是否需要放大底图或画布。交互与水波测试分别为 `node scripts/test-lake-interactions.js` 和 `node scripts/test-lake-ripples.js`。

### 编排系列与延伸阅读

同一系列使用固定的 `series.id` 和 `series.name`。`index` 从 1 开始，决定系列阅读顺序，与周报的自然周次和发布日期分别记录。`stage` 用于目录分组。比如 Python 第一篇可以写成下面这样。

```json
"series": { "id": "python-intro", "name": "Python 入门", "index": 1, "stage": "语法与表达式" }
```

首页与普通归档按时间倒序。访问 `archive.html?series=python-intro` 会按篇序从第一课显示。文章模板需保留 `<nav class="article-pagination">`，里面的链接由构建脚本生成。独立文章按日期翻页，系列文章在同一系列内翻页。

在 `scripts/reading-links.json` 中可用当前文章的 id 作键，填写一到三条「目标文章 id → 推荐理由」。优先补充背景或不同解法，避免重复上下篇。未指定时会按系列、标签和分类自动推荐。

周报的导语用 `.article-jump` 直达重点，文末的 `.study-review` 提供四个复习问题。更新题目时，将每个链接指向对应章节的 `id`，并保留旧锚点。构建后可运行以下检查。

```sh
node scripts/test-reading-paths.js
node scripts/test-reading-discovery.js
node scripts/test-same-day-order.js
```

### 搜索文章

页头的放大镜和 `Ctrl + K` / `⌘ + K` 打开全站快捷搜索。按上下方向键选择，再按回车进入文章。按 Esc 关闭时保留原阅读位置。归档页的 `/` 直接定位筛选框。两个入口共用 `article-index.js`，可按标题、摘要、标签、分类、系列、日期或周次查找，多组词用空格分隔。新增文章后可用 `node scripts/test-quick-search.js` 检查搜索和键盘交互。

### 修改导航或公共脚本

只改 `partials/` 里对应的文件，然后运行构建脚本，所有页面会一起更新。

## 发布到 GitHub Pages

最简单的免费方案，是把仓库命名为 `你的GitHub用户名.github.io`，这样站点地址就是：

`https://你的GitHub用户名.github.io/`

### 步骤

1. 注册或登录 GitHub
2. 新建一个公开仓库，名字设为 `你的GitHub用户名.github.io`
3. 把当前目录全部文件上传到仓库根目录
4. 打开仓库的 `Settings` -> `Pages`
5. 在 `Build and deployment` 里选择 `Deploy from a branch`
6. 分支选 `main`，目录选 `/ (root)`，保存
7. 等几十秒到几分钟，GitHub 会给你一个公开网址

## 让搜索引擎收录

站点上线后，可以免费提交到搜索引擎：

1. 打开 Google Search Console
2. 添加站点 `https://yezizhuang.top/`
3. 按提示验证所有权
4. 提交 sitemap：
   `https://yezizhuang.top/sitemap.xml`
5. 再到 Bing Webmaster Tools 做同样的事

提示：

- 提交之后不会立刻搜到，通常要几天到几周
- 刚开始更容易通过搜索你的博客名搜到，而不是搜很泛的词
- 想提高被搜到的概率，要持续发内容，并让博客名足够独特
