(() => {
  const { posts } = window.blogIndex;
  if (posts.length === 0) return;

  const rootPathname = String(window.location?.pathname || "").replace(/\\/g, "/");
  const inPostsDirectory = rootPathname.includes("/posts/");
  const archiveHref = inPostsDirectory ? "../archive.html" : "archive.html";

  function safeText(value) {
    return typeof value === "string" ? value : "";
  }

  function normalizeTag(tag) {
    return safeText(tag).trim();
  }

  function uniqueStrings(items) {
    const seen = new Set();
    const result = [];
    items.forEach((item) => {
      const value = safeText(item).trim();
      if (!value) return;
      if (seen.has(value)) return;
      seen.add(value);
      result.push(value);
    });
    return result;
  }

  function getCurrentPostKey() {
    const pathname = String(window.location?.pathname || "").replace(/\\/g, "/");
    const segments = pathname.split("/").filter(Boolean);
    const file = segments[segments.length - 1] || "";
    if (!file.endsWith(".html")) return "";
    return `posts/${file}`;
  }

  function findPostByHref(href) {
    const key = safeText(href).trim();
    if (!key) return null;
    return posts.find((post) => safeText(post.href) === key) || null;
  }

  function postTags(post) {
    const raw = post && Array.isArray(post.tags) ? post.tags : [];
    return uniqueStrings(raw.map(normalizeTag));
  }

  function seriesMeta(post) {
    const raw = post?.series;
    if (!raw || typeof raw !== "object") return null;
    const id = safeText(raw.id).trim();
    const name = safeText(raw.name).trim();
    const index = Number.isFinite(raw.index) ? Math.trunc(raw.index) : Number.parseInt(String(raw.index || ""), 10);
    if (!id || !name || !Number.isFinite(index) || index <= 0) return null;
    return { id, name, index, stage: safeText(raw.stage).trim() };
  }

  function seriesPosts(seriesId) {
    const id = safeText(seriesId).trim();
    if (!id) return [];
    const matches = posts
      .map((post) => {
        const meta = seriesMeta(post);
        if (!meta || meta.id !== id) return null;
        return { post, index: meta.index };
      })
      .filter(Boolean);

    matches.sort((a, b) => {
      if (a.index !== b.index) return a.index - b.index;
      // Fallback to newest first if same index.
      const ad = safeText(a.post?.date);
      const bd = safeText(b.post?.date);
      if (ad !== bd) return bd.localeCompare(ad);
      return safeText(a.post?.title).localeCompare(safeText(b.post?.title));
    });

    return matches.map((item) => item.post);
  }

  function postLinkFromHere(post) {
    const href = safeText(post?.href);
    if (!href) return "";
    if (!inPostsDirectory) return href;
    const file = href.split("/").filter(Boolean).pop();
    return file ? file : href;
  }

  function buildTagChip(tag) {
    const label = normalizeTag(tag);
    if (!label) return null;
    const link = document.createElement("a");
    link.className = "tag-chip";
    link.href = `${archiveHref}?tag=${encodeURIComponent(label)}`;
    link.textContent = label;
    link.setAttribute("data-tag", label);
    return link;
  }

  function renderArticleTaxonomy() {
    if (!document.body.classList.contains("article-page")) return;

    const currentKey = getCurrentPostKey();
    const currentPost = findPostByHref(currentKey);
    if (!currentPost) return;

    const header = document.querySelector(".article-header");
    if (!header) return;

    const tags = postTags(currentPost);
    const series = seriesMeta(currentPost);

    if (!series && tags.length === 0) {
      return;
    }

    const taxonomy = document.createElement("div");
    taxonomy.className = "article-taxonomy";
    taxonomy.setAttribute("data-article-taxonomy", "");

    if (series) {
      const seriesList = seriesPosts(series.id);
      const total = seriesList.length;
      const seriesRow = document.createElement("div");
      seriesRow.className = "article-series-row";

      const label = document.createElement("span");
      label.className = "article-series-label";
      label.textContent = "系列";

      const nameLink = document.createElement("a");
      nameLink.className = "article-series-name";
      nameLink.href = `${archiveHref}?series=${encodeURIComponent(series.id)}`;
      nameLink.textContent = series.name;

      const progress = document.createElement("span");
      progress.className = "article-series-progress";
      progress.textContent = series.id === "study-weeks" && series.stage
        ? series.stage
        : `第 ${series.index} 篇，共 ${total} 篇`;

      seriesRow.append(label, nameLink, progress);
      taxonomy.appendChild(seriesRow);
    }

    if (tags.length > 0) {
      const tagsRow = document.createElement("div");
      tagsRow.className = "article-tags-row";

      const tagsLabel = document.createElement("span");
      tagsLabel.className = "article-tags-label";
      tagsLabel.textContent = "标签";
      tagsRow.appendChild(tagsLabel);

      const list = document.createElement("div");
      list.className = "tag-list";
      tags.forEach((tag) => {
        const chip = buildTagChip(tag);
        if (chip) list.appendChild(chip);
      });
      tagsRow.appendChild(list);

      taxonomy.appendChild(tagsRow);
    }

    header.appendChild(taxonomy);

    if (series) {
      renderSeriesCard({ currentPost, series });
    }

  }

  function renderSeriesCard({ currentPost, series }) {
    const shell = document.querySelector(".article-shell");
    const pagination = shell?.querySelector(".article-pagination");
    if (!shell) return;

    const seriesList = seriesPosts(series.id);
    if (seriesList.length <= 1) return;

    const card = document.createElement("details");
    card.className = "article-series-card";
    card.setAttribute("data-series-card", "");

    const summary = document.createElement("summary");
    summary.textContent = "系列目录";
    const subtitle = document.createElement("span");
    subtitle.textContent = currentPost.series.stage || series.name;
    summary.appendChild(subtitle);
    card.appendChild(summary);

    let stage;
    let list;
    for (const post of seriesList) {
      if (!list || post.series.stage !== stage) {
        stage = post.series.stage;
        if (stage) {
          const heading = document.createElement("h3");
          heading.textContent = stage;
          card.appendChild(heading);
        }
        list = document.createElement("ol");
        list.className = "article-series-list";
        list.start = post.series.index;
        card.appendChild(list);
      }
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = postLinkFromHere(post);
      if (post.week) {
        item.className = "series-week";
        const label = document.createElement("span");
        label.textContent = post.week;
        link.append(label, post.topic);
        link.setAttribute("aria-label", post.title);
      } else {
        link.textContent = post.topic;
      }
      if (post === currentPost) link.setAttribute("aria-current", "page");
      item.appendChild(link);
      list.appendChild(item);
    }
    if (pagination) pagination.before(card);
    else shell.appendChild(card);
  }

  function renderArchiveSidebarPanel() {
    const panel = document.querySelector("[data-archive-taxonomy-panel]");
    if (!panel) return;
    const options = panel.querySelector(".archive-taxonomy-options");

    const tagCounts = new Map();
    const seriesCounts = new Map();

    posts.forEach((post) => {
      postTags(post).forEach((tag) => {
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      });

      const meta = seriesMeta(post);
      if (!meta) return;

      const existing = seriesCounts.get(meta.id) || { id: meta.id, name: meta.name, count: 0 };
      existing.name = meta.name;
      existing.count += 1;
      seriesCounts.set(meta.id, existing);
    });

    const tagEntries = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.tag.localeCompare(b.tag)));

    const seriesEntries = Array.from(seriesCounts.values()).sort((a, b) =>
      b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)
    );

    if (tagEntries.length === 0 && seriesEntries.length === 0) return;

    const buildBlock = (titleText) => {
      const block = document.createElement("div");
      block.className = "archive-taxonomy-block";

      const title = document.createElement("h3");
      title.className = "archive-taxonomy-title";
      title.textContent = titleText;

      block.append(title);
      return block;
    };

    if (seriesEntries.length > 0) {
      const block = buildBlock("系列");
      const list = document.createElement("div");
      list.className = "archive-taxonomy-list tag-list";

      seriesEntries.forEach((entry) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "tag-chip tag-chip-button";
        button.dataset.series = entry.id;

        const text = document.createElement("span");
        text.className = "tag-chip-text";
        text.textContent = entry.name;

        const count = document.createElement("span");
        count.className = "tag-chip-count";
        count.textContent = String(entry.count);

        button.append(text, count);
        list.appendChild(button);
      });

      block.appendChild(list);
      options.appendChild(block);
    }

    if (tagEntries.length > 0) {
      const block = buildBlock("标签");
      const list = document.createElement("div");
      list.className = "archive-taxonomy-list tag-list";

      tagEntries.forEach((entry) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "tag-chip tag-chip-button";
        button.dataset.tag = entry.tag;

        const text = document.createElement("span");
        text.className = "tag-chip-text";
        text.textContent = entry.tag;

        const count = document.createElement("span");
        count.className = "tag-chip-count";
        count.textContent = String(entry.count);

        button.append(text, count);
        list.appendChild(button);
      });

      block.appendChild(list);
      options.appendChild(block);
    }

    panel.hidden = false;
  }

  renderArchiveSidebarPanel();
  renderArticleTaxonomy();
})();
