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
  const covers = window.__BLOG_POST_COVERS__ && typeof window.__BLOG_POST_COVERS__ === "object"
    ? window.__BLOG_POST_COVERS__
    : {};

  document.querySelectorAll("[data-home-post-count]").forEach((node) => {
    node.textContent = String(posts.length);
  });

  if (posts.length === 0) {
    return;
  }

  const orderedPosts = sortNewestFirst(posts);

  function createPostCard(post, index) {
    const isLatest = index === 0;
    const coverSrc = safeText(covers[safeText(post.id)]);
    const item = document.createElement("li");
    item.className = "essay-item post-card fuwari-card";
    item.classList.toggle("is-latest", isLatest);
    if (coverSrc) {
      item.classList.add(isLatest ? "is-featured-plate" : "has-thumb");
    }

    const card = document.createElement("div");
    card.className = "post-card-inner";

    const aside = document.createElement("div");
    aside.className = "post-toc-aside";

    if (isLatest) {
      const badge = document.createElement("span");
      badge.className = "post-featured-badge";
      badge.textContent = "LATEST";
      aside.appendChild(badge);
    }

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

    if (coverSrc) {
      const plate = document.createElement("a");
      plate.className = isLatest ? "post-card-plate" : "post-card-thumb";
      plate.href = safeText(post.href);
      plate.tabIndex = -1;
      plate.setAttribute("aria-hidden", "true");
      const img = document.createElement("img");
      img.src = coverSrc;
      img.alt = "";
      img.decoding = "async";
      plate.appendChild(img);
      card.appendChild(plate);
    }

    item.appendChild(card);
    return item;
  }

  list.innerHTML = "";

  orderedPosts
    .slice(0, pageSize)
    .forEach((post, index) => {
      list.appendChild(createPostCard(post, index));
    });

  // Populate left sidebar reading tracks and top tags from live post data.
  const tracksSection = document.querySelector("[data-colophon-tracks]");
  const trackList = document.querySelector("[data-colophon-track-list]");
  if (tracksSection && trackList) {
    const trackDefs = [
      {
        title: "深度学习与 PyTorch",
        href: "archive.html?tag=%E6%B7%B1%E5%BA%A6%E5%AD%A6%E4%B9%A0",
        match: (post) => Array.isArray(post.tags) && post.tags.includes("深度学习"),
      },
      {
        title: "Python 入门",
        href: "archive.html?series=python-intro",
        match: (post) => safeText(post?.series?.id) === "python-intro",
      },
      {
        title: "软件工程与软考",
        href: "archive.html?tag=%E8%BD%AF%E4%BB%B6%E8%AE%BE%E8%AE%A1%E5%B8%88",
        match: (post) => Array.isArray(post.tags) && post.tags.includes("软件设计师"),
      },
    ];

    const populated = trackDefs
      .map((def) => ({ ...def, count: posts.filter(def.match).length }))
      .filter((def) => def.count > 0);

    if (populated.length > 0) {
      trackList.innerHTML = "";
      populated.forEach((track) => {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = track.href;
        const name = document.createElement("span");
        name.className = "colophon-track-name";
        name.textContent = track.title;
        const count = document.createElement("span");
        count.className = "colophon-track-count";
        count.textContent = `${track.count} 篇`;
        link.append(name, count);
        li.appendChild(link);
        trackList.appendChild(li);
      });
      tracksSection.hidden = false;
    }
  }

  const tagsSection = document.querySelector("[data-colophon-tags]");
  const tagList = document.querySelector("[data-colophon-tag-list]");
  if (tagsSection && tagList) {
    const tagCounts = new Map();
    posts.forEach((post) => {
      if (!Array.isArray(post.tags)) return;
      new Set(post.tags.map(safeText).filter(Boolean)).forEach((tag) => {
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      });
    });

    const topTags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hans-CN"))
      .slice(0, 12);

    if (topTags.length > 0) {
      tagList.innerHTML = "";
      topTags.forEach(([tag, count]) => {
        const link = document.createElement("a");
        link.className = "colophon-tag-link";
        link.href = `archive.html?tag=${encodeURIComponent(tag)}`;
        link.textContent = tag;
        const badge = document.createElement("span");
        badge.className = "colophon-tag-count";
        badge.textContent = String(count);
        link.appendChild(badge);
        tagList.appendChild(link);
      });
      tagsSection.hidden = false;
    }
  }
})();
