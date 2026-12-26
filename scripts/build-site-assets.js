const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { buildFontAssets, renderFontAssets } = require("./build-font-assets");
const { sortPostsByDate } = require("../post-order");

const rootDir = path.resolve(__dirname, "..");
const baseUrl = "https://yezizhuang.top";
const siteTitle = "风迁夏回";
const siteDescription = "一个关于写作、技术与日常观察的个人博客。记录长期学习、项目复盘和生活片段。";
const defaultOgImage = `${baseUrl}/assets/lake-morning.webp`;

const staticPages = [
  { path: "/", lastmod: "2026-06-20", changefreq: "weekly", priority: "1.0", useLatestPostDate: true },
  { path: "/about.html", lastmod: "2026-12-26", changefreq: "monthly", priority: "0.7" },
  { path: "/archive.html", changefreq: "weekly", priority: "0.8", useLatestPostDate: true },
];

function readPostsData() {
  const file = path.join(rootDir, "posts-data.js");
  const source = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: file });

  const posts = sandbox.window.__BLOG_POSTS__;
  if (!Array.isArray(posts)) {
    throw new Error("posts-data.js did not expose window.__BLOG_POSTS__ as an array.");
  }

  return posts;
}

function safeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeDate(value) {
  const text = safeText(value);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizePost(post, index) {
  const id = safeText(post && post.id);
  const href = safeText(post && post.href);
  const title = safeText(post && post.title);
  const date = normalizeDate(post && post.date);
  const updated = normalizeDate((post && post.updated) || date);

  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error(`Post ${href || index + 1} is missing a stable kebab-case id.`);
  }

  if (!href) {
    throw new Error(`Post ${index + 1} is missing href.`);
  }

  if (!title) {
    throw new Error(`Post ${href} is missing title.`);
  }

  if (!date) {
    throw new Error(`Post ${href} is missing a YYYY-MM-DD date.`);
  }

  const absoluteFile = path.join(rootDir, href.replace(/\//g, path.sep));
  if (!fs.existsSync(absoluteFile)) {
    throw new Error(`Post file does not exist: ${href}`);
  }

  return { ...post, id, href, title, date, updated: updated || date };
}

function validateUniquePostMetadata(posts) {
  const ids = new Set();
  const hrefs = new Set();
  const seriesPositions = new Map();

  posts.forEach((post) => {
    if (ids.has(post.id)) {
      throw new Error(`Duplicate post id: ${post.id}`);
    }
    ids.add(post.id);

    if (hrefs.has(post.href)) {
      throw new Error(`Duplicate post href: ${post.href}`);
    }
    hrefs.add(post.href);

    const seriesId = safeText(post.series && post.series.id);
    const seriesIndex = Number(post.series && post.series.index);
    if (!seriesId) return;
    if (!Number.isInteger(seriesIndex) || seriesIndex < 1) {
      throw new Error(`Post ${post.id} has an invalid series index.`);
    }

    const positionKey = `${seriesId}:${seriesIndex}`;
    if (seriesPositions.has(positionKey)) {
      throw new Error(
        `Duplicate series position ${positionKey}: ${seriesPositions.get(positionKey)} and ${post.id}.`
      );
    }
    seriesPositions.set(positionKey, post.id);
  });
}

function validateArticleMarkup(posts) {
  const globalCodeIds = new Map();

  posts.forEach((post) => {
    const absoluteFile = path.join(rootDir, post.href.replace(/\//g, path.sep));
    const html = fs.readFileSync(absoluteFile, "utf8");
    const bodyTag = html.match(/<body\b[^>]*>/i)?.[0] || "";
    const declaredPostId = bodyTag.match(/\bdata-post-id="([^"]+)"/i)?.[1] || "";
    if (declaredPostId !== post.id) {
      throw new Error(`Post ${post.href} must declare data-post-id="${post.id}" on its body element.`);
    }

    const codeBlocks = Array.from(html.matchAll(/<pre\b([^>]*)>\s*<code\b/gi));
    codeBlocks.forEach((match, index) => {
      const codeId = match[1].match(/\bdata-code-id="([^"]+)"/i)?.[1] || "";
      if (!codeId) {
        throw new Error(`Code block ${index + 1} in ${post.href} is missing data-code-id.`);
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(codeId)) {
        throw new Error(`Code block id ${codeId} in ${post.href} must use kebab-case.`);
      }
      if (globalCodeIds.has(codeId)) {
        throw new Error(`Duplicate code block id ${codeId}: ${globalCodeIds.get(codeId)} and ${post.href}.`);
      }
      globalCodeIds.set(codeId, post.href);
    });
  });
}

function newestDate(posts) {
  return posts.reduce((latest, post) => {
    const value = post.updated || post.date;
    return value > latest ? value : latest;
  }, "1970-01-01");
}

function indexablePosts(posts) {
  return posts.filter((post) => post.indexable !== false);
}

function pageLastmod(page, latestPostDate) {
  if (!page.useLatestPostDate) {
    return page.lastmod;
  }

  return page.lastmod && page.lastmod > latestPostDate ? page.lastmod : latestPostDate;
}

function buildUrlEntry({ loc, lastmod, changefreq, priority }) {
  return [
    "  <url>",
    `    <loc>${xmlEscape(loc)}</loc>`,
    `    <lastmod>${xmlEscape(lastmod)}</lastmod>`,
    `    <changefreq>${xmlEscape(changefreq)}</changefreq>`,
    `    <priority>${xmlEscape(priority)}</priority>`,
    "  </url>",
  ].join("\n");
}

function buildSitemap(posts) {
  const postsForSitemap = indexablePosts(posts);
  const latest = newestDate(postsForSitemap);
  const entries = [];

  staticPages.forEach((page) => {
    entries.push({
      loc: `${baseUrl}${page.path}`,
      lastmod: pageLastmod(page, latest),
      changefreq: page.changefreq,
      priority: page.priority,
    });
  });

  postsForSitemap.forEach((post) => {
    entries.push({
      loc: `${baseUrl}/${post.href}`,
      lastmod: post.updated || post.date,
      changefreq: "monthly",
      priority: "0.8",
    });
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries.map(buildUrlEntry).join("\n"),
    "</urlset>",
    "",
  ].join("\n");
}

function rfc2822Date(isoDate) {
  const date = new Date(`${isoDate}T08:00:00+08:00`);
  return Number.isNaN(date.getTime()) ? "" : date.toUTCString();
}

function buildRssItem(post) {
  const url = `${baseUrl}/${post.href}`;
  const pubDate = rfc2822Date(post.date);
  const category = safeText(post.category);
  const description = safeText(post.excerpt) || post.title;
  const lines = [
    "    <item>",
    `      <title>${xmlEscape(post.title)}</title>`,
    `      <link>${xmlEscape(url)}</link>`,
    `      <guid isPermaLink="true">${xmlEscape(url)}</guid>`,
  ];
  if (pubDate) lines.push(`      <pubDate>${xmlEscape(pubDate)}</pubDate>`);
  if (category) lines.push(`      <category>${xmlEscape(category)}</category>`);
  lines.push(`      <description>${xmlEscape(description)}</description>`);
  lines.push("    </item>");
  return lines.join("\n");
}

function buildRssFeed(posts) {
  const publicPosts = sortPostsByDate(indexablePosts(posts), { newestFirst: true });
  const lastBuildDate = rfc2822Date(newestDate(publicPosts));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${xmlEscape(siteTitle)}</title>`,
    `    <link>${xmlEscape(`${baseUrl}/`)}</link>`,
    `    <description>${xmlEscape(siteDescription)}</description>`,
    "    <language>zh-CN</language>",
    ...(lastBuildDate ? [`    <lastBuildDate>${xmlEscape(lastBuildDate)}</lastBuildDate>`] : []),
    `    <atom:link href="${xmlEscape(`${baseUrl}/feed.xml`)}" rel="self" type="application/rss+xml"/>`,
    publicPosts.map(buildRssItem).join("\n"),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

function ensureDefaultOgImage(html, pageFile) {
  if (path.basename(pageFile) === "404.html") return html;
  if (/\bproperty="og:image"/i.test(html)) return html;
  return html.replace(
    /^([ \t]*)(<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>)$/m,
    `$1$2\n$1<meta property="og:image" content="${defaultOgImage}">`
  );
}

function postTags(post) {
  return Array.isArray(post.tags)
    ? Array.from(new Set(post.tags.map(safeText).filter(Boolean)))
    : [];
}

function editorialLinks(posts) {
  const links = require("./reading-links.json");
  const byId = new Map(posts.map((post) => [post.id, post]));
  const result = new Map();
  for (const [source, targets] of Object.entries(links)) {
    const entries = Object.entries(targets);
    if (!byId.has(source) || entries.length < 1 || entries.length > 3) {
      throw new Error(`Expected one to three reading links for a known post: ${source}`);
    }
    result.set(source, entries.map(([id, reason]) => {
      const target = byId.get(id);
      if (!target || target.indexable === false || source === id || !safeText(reason)) {
        throw new Error(`Invalid reading link: ${source} → ${id}`);
      }
      return { id, reason };
    }));
  }
  return result;
}

function buildRelatedPosts(posts) {
  const selected = editorialLinks(posts);
  const publicPosts = indexablePosts(posts);
  const tagCounts = new Map();

  publicPosts.forEach((post) => {
    postTags(post).forEach((tag) => tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1));
  });

  const related = {};

  posts.forEach((current) => {
    if (selected.has(current.id)) {
      related[current.id] = selected.get(current.id);
      return;
    }
    const currentTags = new Set(postTags(current));
    const currentSeriesId = safeText(current.series && current.series.id);
    const currentSeriesIndex = Number(current.series && current.series.index);

    const candidates = publicPosts
      .filter((candidate) => candidate.id !== current.id)
      .map((candidate) => {
        const candidateSeriesId = safeText(candidate.series && candidate.series.id);
        const candidateSeriesIndex = Number(candidate.series && candidate.series.index);
        const sameSeries = Boolean(currentSeriesId && currentSeriesId === candidateSeriesId);
        const sharedTags = postTags(candidate).filter((tag) => currentTags.has(tag));
        let score = sameSeries ? 10 : 0;

        sharedTags.forEach((tag) => {
          const frequency = tagCounts.get(tag) || 1;
          score += frequency <= 2 ? 4 : frequency <= 4 ? 2 : 1;
        });

        if (safeText(current.category) && current.category === candidate.category) {
          score += 2;
        }

        // The article pager already points to immediate neighbours in this series.
        if (sameSeries && Math.abs(currentSeriesIndex - candidateSeriesIndex) === 1) return null;

        const reasons = [];
        if (sameSeries) reasons.push(`同属“${safeText(current.series.name) || currentSeriesId}”系列`);
        if (sharedTags.length > 0) reasons.push(`共同标签：${sharedTags.slice(0, 3).join("、")}`);
        if (reasons.length === 0 && current.category === candidate.category) {
          reasons.push(`同属“${safeText(current.category)}”分类`);
        }

        return { candidate, reasons, score };
      })
      .filter((entry) => entry && entry.score >= 2)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (b.candidate.updated || b.candidate.date).localeCompare(a.candidate.updated || a.candidate.date);
      })
      .slice(0, 3)
      .map(({ candidate, reasons }) => ({ id: candidate.id, reason: reasons.join(" · ") }));

    if (candidates.length > 0) {
      related[current.id] = candidates;
    }
  });

  return related;
}

function buildRelatedPostsScript(posts) {
  const related = buildRelatedPosts(posts);
  return [
    "/* eslint-disable */",
    "(() => {",
    `  window.__BLOG_RELATED_POSTS__ = ${JSON.stringify(related, null, 2)};`,
    "})();",
    "",
  ].join("\n");
}

function extractPostCover(post) {
  const absoluteFile = path.join(rootDir, post.href.replace(/\//g, path.sep));
  const html = fs.readFileSync(absoluteFile, "utf8");
  const bodyMatch = html.match(/<article\b[^>]*class="[^"]*\barticle-body\b[^"]*"[^>]*>([\s\S]*?)<\/article>/i);
  const scope = bodyMatch ? bodyMatch[1] : html;
  const figureMatch = scope.match(/<figure\b(?![^>]*\bcode-editor\b)[^>]*>([\s\S]*?)<\/figure>/i);
  const searchArea = figureMatch ? figureMatch[1] : scope;

  const webpMatch = searchArea.match(/srcset="([^"]*assets\/[^"\s]+-800\.webp)/i);
  const imgMatch = searchArea.match(/<img\b[^>]*\bsrc="([^"]*assets\/[^"]+)"[^>]*>/i);
  const rawSrc = webpMatch
    ? webpMatch[1].split(",").map((part) => part.trim().split(/\s+/)[0]).find((src) => /assets\/.+\.webp$/i.test(src))
    : imgMatch && imgMatch[1];
  if (!rawSrc || /hero-sky|avatar/i.test(rawSrc)) return null;

  const normalized = rawSrc.replace(/^(?:\.\.\/)+/, "").split("?")[0];
  if (!fs.existsSync(path.join(rootDir, normalized.replace(/\//g, path.sep)))) return null;
  return normalized;
}

function buildPostCoversScript(posts) {
  const covers = {};
  posts.forEach((post) => {
    const src = extractPostCover(post);
    if (src) covers[post.id] = src;
  });
  return [
    "/* eslint-disable */",
    "(() => {",
    `  window.__BLOG_POST_COVERS__ = ${JSON.stringify(covers, null, 2)};`,
    "})();",
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// 公共片段（partials）
// 页面里用一对注释标记位置：
//   <!-- partial:site-header -->
//   <!-- /partial:site-header -->
// 构建时会把 partials/site-header.html 渲染后填到这对注释之间。
// 片段里可用的占位符：
//   {{root}}             到站点根目录的相对路径（根目录页面为空，posts/ 下为 "../"）
//   {{current:xxx.html}} 当前页面是 xxx.html 时输出 aria-current="page"
// ---------------------------------------------------------------------------

const partialsDir = path.join(rootDir, "partials");
const requiredArticlePartials = ["article-assets", "article-header"];

function readPartial(name) {
  const file = path.join(partialsDir, `${name}.html`);
  if (!fs.existsSync(file)) {
    throw new Error(`Partial not found: partials/${name}.html`);
  }
  return fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "");
}

function renderPartial(name, pageFile, indent) {
  const relativeDir = path.relative(path.dirname(pageFile), rootDir).replace(/\\/g, "/");
  const root = relativeDir ? `${relativeDir}/` : "";
  const pageName = path.basename(pageFile);

  return readPartial(name)
    .replace(/\{\{root\}\}/g, root)
    .replace(/\{\{current:([^}]+)\}\}/g, (_, target) =>
      target.trim() === pageName ? ' aria-current="page"' : ""
    )
    .split("\n")
    .map((line) => (line ? indent + line : line))
    .join("\n");
}

function applyPartials(html, pageFile) {
  const pattern = /^([ \t]*)<!-- partial:([a-z0-9-]+) -->\n[\s\S]*?^[ \t]*<!-- \/partial:\2 -->$/gm;
  return html.replace(pattern, (_, indent, name) =>
    [
      `${indent}<!-- partial:${name} -->`,
      renderPartial(name, pageFile, indent),
      `${indent}<!-- /partial:${name} -->`,
    ].join("\n")
  );
}

// ---------------------------------------------------------------------------
// 静态资源版本号
// 所有本地 .css / .js 引用（以及原本就带 ?v= 的本地资源）都会改成
// ?v=<文件内容哈希前 8 位>。文件内容不变，版本号就不变；一改就自动刷新缓存。
// ---------------------------------------------------------------------------

const assetHashCache = new Map();

function assetHash(absoluteFile) {
  if (!assetHashCache.has(absoluteFile)) {
    let content = fs.readFileSync(absoluteFile);
    // 文本文件统一按 LF 计算，避免 Windows(CRLF) 和 GitHub(LF) 上算出不同的版本号。
    if (/\.(?:css|js|svg|html|json)$/i.test(absoluteFile)) {
      content = content.toString("utf8").replace(/\r\n/g, "\n");
    }
    const hash = crypto.createHash("sha256").update(content).digest("hex").slice(0, 8);
    assetHashCache.set(absoluteFile, hash);
  }
  return assetHashCache.get(absoluteFile);
}

function stampAssetVersions(html, pageFile) {
  return html.replace(/\b(src|href)="([^"#?]+)(\?v=[^"]*)?"/g, (match, attr, ref, version) => {
    if (/^(?:[a-z]+:|\/\/|\/)/i.test(ref)) return match;
    const isCodeAsset = /\.(?:css|js)$/i.test(ref);
    if (!isCodeAsset && !version) return match;

    const absoluteFile = path.join(path.dirname(pageFile), ref);
    if (!fs.existsSync(absoluteFile)) {
      if (isCodeAsset) {
        throw new Error(`${path.relative(rootDir, pageFile)} references missing asset: ${ref}`);
      }
      return match;
    }

    return `${attr}="${ref}?v=${assetHash(absoluteFile)}"`;
  });
}

function listHtmlPages() {
  const rootPages = fs
    .readdirSync(rootDir)
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.join(rootDir, name));
  const postPages = fs
    .readdirSync(path.join(rootDir, "posts"))
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.join(rootDir, "posts", name));
  return [...rootPages, ...postPages].sort();
}

function renderPageLink(neighbour, direction, inSeries) {
  const previous = direction === "prev";
  const classes = `article-pagination-link article-pagination-link-${direction}`;
  if (!neighbour) {
    const label = inSeries
      ? (previous ? "已是系列首篇" : "已读到系列末篇")
      : (previous ? "已经是最早一篇" : "已经是最新一篇");
    return `<span class="${classes} is-disabled" aria-disabled="true"><span class="article-pagination-link-text">${label}</span></span>`;
  }

  const word = previous ? "上一篇" : "下一篇";
  const label = inSeries ? `系列${word}` : `${word} · 按日期`;
  const arrow = `<span class="article-pagination-link-arrow" aria-hidden="true">${previous ? "←" : "→"}</span>`;
  const href = xmlEscape(path.posix.basename(neighbour.href));
  return [
    `<a class="${classes}" href="${href}">`,
    `  <span class="article-pagination-label">${previous ? arrow + label : label + arrow}</span>`,
    `  <span class="article-pagination-link-text">${xmlEscape(neighbour.title)}</span>`,
    "</a>",
  ].join("\n      ");
}

function renderArticlePagination(html, post, posts) {
  const series = post.series;
  const ordered = series
    ? posts.filter((other) => other.series?.id === series.id).sort((a, b) => a.series.index - b.series.index)
    : sortPostsByDate(posts, { newestFirst: false });
  const index = ordered.indexOf(post);
  const label = series ? `${series.name}系列翻页` : "按日期翻页";
  const pager = [
    `<nav class="article-pagination" aria-label="${xmlEscape(label)}">`,
    `      ${renderPageLink(ordered[index - 1], "prev", Boolean(series))}`,
    `      ${renderPageLink(ordered[index + 1], "next", Boolean(series))}`,
    "    </nav>",
  ].join("\n");
  const slot = /<nav class="article-pagination"[^>]*>[\s\S]*?<\/nav>/;
  if (!slot.test(html)) throw new Error(`Missing article pager in ${post.href}`);
  return html.replace(slot, () => pager);
}

function buildHtmlPages(fontAssets, posts) {
  const postsByFile = new Map(posts.map((post) => [path.join(rootDir, post.href), post]));
  let changed = 0;
  const pages = listHtmlPages();

  pages.forEach((pageFile) => {
    const raw = fs.readFileSync(pageFile, "utf8");
    const usesCrlf = raw.includes("\r\n");
    let html = raw.replace(/\r\n/g, "\n");

    if (path.basename(path.dirname(pageFile)) === "posts") {
      requiredArticlePartials.forEach((name) => {
        if (!html.includes(`<!-- partial:${name} -->`)) {
          throw new Error(
            `${path.relative(rootDir, pageFile)} is missing <!-- partial:${name} --><!-- /partial:${name} --> markers.`
          );
        }
      });
    }

    const post = postsByFile.get(pageFile);
    if (post) html = renderArticlePagination(html, post, posts);
    html = ensureDefaultOgImage(renderFontAssets(applyPartials(html, pageFile), pageFile, rootDir, fontAssets), pageFile);
    html = stampAssetVersions(html, pageFile);
    const output = usesCrlf ? html.replace(/\n/g, "\r\n") : html;
    if (output !== raw) {
      fs.writeFileSync(pageFile, output, "utf8");
      changed += 1;
    }
  });

  return { total: pages.length, changed };
}

// ---------------------------------------------------------------------------
// 内容一致性体检
// posts-data.js 是站点唯一数据源，文章正文里手写的 <title>/<meta name="description">
// 一旦和数据源分叉，列表、搜索、站点地图和 SEO 元信息就会互相打架。
// 这里只打印报告，不阻断构建——摘要属于人工重写，天然不会逐字相同。
// ---------------------------------------------------------------------------

function normalizeText(text) {
  return String(text || "")
    .replace(/\s*[|｜]\s*风迁夏回\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function auditContentConsistency(posts) {
  const postsDir = path.join(rootDir, "posts");
  const registered = new Set(posts.map((post) => post.href));
  const unregistered = fs
    .readdirSync(postsDir)
    .filter((name) => name.endsWith(".html"))
    .map((name) => `posts/${name}`)
    .filter((href) => !registered.has(href));

  const titleDrift = [];
  const headingDrift = [];
  const descNotes = [];
  const lazyMissing = [];

  posts.forEach((post) => {
    const html = fs.readFileSync(path.join(rootDir, post.href), "utf8");
    const expected = normalizeText(post.title);
    const title = normalizeText((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    const heading = normalizeText(
      ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "").replace(/<[^>]+>/g, "")
    );
    const description = normalizeText((html.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1]);

    if (title !== expected) titleDrift.push(`${post.href}: <title>=${title} ≠ ${post.title}`);
    if (heading && heading !== expected) headingDrift.push(`${post.href}: <h1>=${heading} ≠ ${post.title}`);
    if (description !== normalizeText(post.excerpt)) {
      descNotes.push(`${post.href}: <meta description> 与 posts-data.js 的 excerpt 不是同一句`);
    }

    const heavyImages = [...html.matchAll(/<img\b[^>]*>/g)].filter(
      (match) => /assets\//.test(match[0]) && !/loading="lazy"/.test(match[0])
    );
    if (heavyImages.length > 0) {
      lazyMissing.push(`${post.href}: ${heavyImages.length} 张内容图缺少 loading="lazy"`);
    }
  });

  // 首页侧栏的统计数字是手写的，分类数或起始年份一变就会悄悄过期。
  const statDrift = [];
  const homeHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const categoryCount = new Set(posts.map((post) => post.category).filter(Boolean)).size;
  const startYear = Math.min(
    ...posts.map((post) => Number.parseInt(String(post.date || "").slice(0, 4), 10)).filter((year) => year > 0)
  );
  const homeCategoryCount = (homeHtml.match(/<strong>(\d+)<\/strong>\s*<small>分类<\/small>/) || [])[1];
  const homeStartYear = (homeHtml.match(/<strong>(\d{4})<\/strong>\s*<small>开始<\/small>/) || [])[1];
  if (homeCategoryCount && Number(homeCategoryCount) !== categoryCount) {
    statDrift.push(`index.html: 侧栏写着 ${homeCategoryCount} 个分类，posts-data.js 里实际是 ${categoryCount} 个`);
  }
  if (homeStartYear && Number(homeStartYear) !== startYear) {
    statDrift.push(`index.html: 侧栏起始年份写着 ${homeStartYear}，最早文章是 ${startYear} 年`);
  }

  // 统一用 console.log：PowerShell 会把 console.warn 当成错误记录，弄脏退出码。
  const describe = (label, list, limit = 5) => {
    if (list.length === 0) return;
    console.log(`  - ${label} ${list.length} 处`);
    list.slice(0, limit).forEach((line) => console.log(`      ${line}`));
    if (list.length > limit) console.log(`      …另有 ${list.length - limit} 处`);
  };

  const issues = unregistered.length + titleDrift.length + headingDrift.length + lazyMissing.length + statDrift.length;
  if (issues === 0) {
    console.log(`Content audit: ${posts.length} posts consistent with posts-data.js.`);
  } else {
    console.log(`Content audit: ${issues} issue(s) found (warnings only, build continues).`);
    describe("文章文件未登记进 posts-data.js", unregistered);
    describe("<title> 与数据源标题不一致", titleDrift);
    describe("<h1> 与数据源标题不一致", headingDrift);
    describe('内容图缺少 loading="lazy"', lazyMissing);
    describe("首页侧栏统计数字与实际数据不符", statDrift);
  }

  if (descNotes.length > 0) {
    console.log(`  - 摘要差异 ${descNotes.length} 篇（<meta description> 为人工重写，属正常）`);
  }
}

async function main() {
  const posts = readPostsData().map(normalizePost);
  validateUniquePostMetadata(posts);
  validateArticleMarkup(posts);
  auditContentConsistency(posts);
  const sitemap = buildSitemap(posts);
  const rssFeed = buildRssFeed(posts);
  const sitemapPath = path.join(rootDir, "sitemap.xml");
  const rssFeedPath = path.join(rootDir, "feed.xml");
  const relatedPostsPath = path.join(rootDir, "related-posts-data.js");
  const postCoversPath = path.join(rootDir, "post-covers-data.js");

  fs.writeFileSync(sitemapPath, sitemap, "utf8");
  fs.writeFileSync(rssFeedPath, rssFeed, "utf8");
  fs.writeFileSync(relatedPostsPath, buildRelatedPostsScript(posts), "utf8");
  fs.writeFileSync(postCoversPath, buildPostCoversScript(posts), "utf8");
  console.log(`Generated sitemap.xml, feed.xml, post-covers-data.js and related-posts-data.js from ${posts.length} posts.`);

  // 必须放在 related-posts-data.js 写完之后，版本号才能反映最新内容。
  const fontAssets = await buildFontAssets(rootDir, listHtmlPages(), posts);
  const pages = buildHtmlPages(fontAssets, posts);
  console.log(`Rendered partials and asset versions for ${pages.total} pages (${pages.changed} updated).`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
