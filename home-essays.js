(() => {
  const list = document.querySelector(".essay-list");
  if (!list) return;

  const safeText = (value) => (typeof value === "string" ? value.trim() : "");

  const normalizeDate = (value) => {
    const text = safeText(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
  };

  const dateValue = (value) => {
    const normalized = normalizeDate(value);
    if (!normalized) return 0;
    const date = new Date(`${normalized}T00:00:00+08:00`);
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
  };

  const formatDotDate = (value) => {
    const normalized = normalizeDate(value);
    return normalized ? normalized.replace(/-/g, ".") : safeText(value);
  };

  const seriesIndex = (post) => {
    const raw = post?.series?.index;
    const parsed = Number.isFinite(raw) ? raw : Number.parseInt(String(raw || ""), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const sortNewestFirst = (posts) => {
    return posts.slice().sort((a, b) => {
      const dateDiff = dateValue(b?.date) - dateValue(a?.date);
      if (dateDiff !== 0) return dateDiff;

      const aSeries = safeText(a?.series?.id);
      const bSeries = safeText(b?.series?.id);
      if (aSeries && aSeries === bSeries) {
        return seriesIndex(b) - seriesIndex(a);
      }

      return safeText(a?.title).localeCompare(safeText(b?.title), "zh-Hans-CN");
    });
  };

  const pageSize = (() => {
    const raw = list.dataset.homeEssaysMax || "6";
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 6;
  })();

  const posts = Array.isArray(window.__BLOG_POSTS__)
    ? window.__BLOG_POSTS__.filter((post) => safeText(post?.href) && safeText(post?.title))
    : [];

  document.querySelectorAll("[data-home-post-count]").forEach((node) => {
    node.textContent = String(posts.length);
  });

  if (posts.length === 0) {
    return;
  }

  function createPostCard(post, index) {
    const item = document.createElement("li");
    item.className = "essay-item post-card fuwari-card";
    item.classList.toggle("is-latest", index === 0);

    const card = document.createElement("div");
    card.className = "post-card-inner";

    const aside = document.createElement("div");
    aside.className = "post-toc-aside";

    const time = document.createElement("time");
    time.className = "post-toc-date";
    const isoDate = normalizeDate(post.date);
    if (isoDate) time.dateTime = isoDate;
    time.textContent = formatDotDate(post.date);
    aside.appendChild(time);

    if (safeText(post.category)) {
      const cat = document.createElement("span");
      cat.className = "post-toc-category";
      cat.textContent = safeText(post.category);
      aside.appendChild(cat);
    }

    const body = document.createElement("div");
    body.className = "post-card-body";

    const heading = document.createElement("h3");
    heading.className = "post-toc-heading";
    const title = document.createElement("a");
    title.className = "essay-title post-card-title";
    title.href = safeText(post.href);
    title.textContent = safeText(post.title);
    heading.appendChild(title);

    const excerpt = document.createElement("p");
    excerpt.className = "essay-excerpt post-card-excerpt";
    excerpt.textContent = safeText(post.excerpt);

    body.append(heading, excerpt);

    if (Number.isFinite(post.words) || Number.isFinite(post.readTime)) {
      const foot = document.createElement("div");
      foot.className = "post-toc-foot";
      const words = Number.isFinite(post.words) ? `${post.words.toLocaleString("zh-CN")} 字` : "";
      const readTime = Number.isFinite(post.readTime) ? `约 ${post.readTime} 分钟` : "";
      foot.textContent = [words, readTime].filter(Boolean).join(" · ");
      body.appendChild(foot);
    }

    card.append(aside, body);
    item.appendChild(card);
    return item;
  }

  list.innerHTML = "";

  sortNewestFirst(posts)
    .slice(0, pageSize)
    .forEach((post, index) => {
      list.appendChild(createPostCard(post, index));
    });
})();
