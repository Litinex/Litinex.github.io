(() => {
  const list = document.querySelector(".essay-list");
  if (!list) return;

  const safeText = (value) => (typeof value === "string" ? value.trim() : "");

  const normalizeDate = (value) => {
    const text = safeText(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
  };

  const formatDotDate = (value) => {
    const normalized = normalizeDate(value);
    return normalized ? normalized.replace(/-/g, ".") : safeText(value);
  };

  const pageSize = (() => {
    const raw = list.dataset.homeEssaysMax || "6";
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 6;
  })();

  const { posts } = window.blogIndex;
  document.querySelectorAll("[data-home-post-count]").forEach((node) => {
    node.textContent = String(posts.length);
  });

  if (posts.length === 0) {
    return;
  }

  const randomLink = document.querySelector("[data-random-essay]");
  if (randomLink) {
    const chooseArticle = () => {
      randomLink.href = posts[Math.floor(Math.random() * posts.length)].href;
    };
    chooseArticle();
    randomLink.hidden = false;
    // Keep the link usable with keyboard shortcuts, the context menu and Back.
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) chooseArticle();
    });
  }

  function createPostCard(post, index) {
    const isLatest = index === 0;
    const fullTitle = safeText(post.title);
    const item = document.createElement("li");
    item.className = "essay-item post-card fuwari-card";
    item.classList.toggle("is-latest", isLatest);

    const card = document.createElement("div");
    card.className = "post-card-inner";

    const aside = document.createElement("div");
    aside.className = "post-toc-aside";

    if (isLatest) {
      const badge = document.createElement("span");
      badge.className = "post-featured-badge";
      badge.textContent = "最新";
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
      cat.textContent = post.week ? `学习周报 · ${post.week}` : safeText(post.category);
      aside.appendChild(cat);
    }

    const body = document.createElement("div");
    body.className = "post-card-body";

    const heading = document.createElement("h3");
    heading.className = "post-toc-heading";
    const title = document.createElement("a");
    title.className = "essay-title post-card-title";
    title.href = safeText(post.href);
    title.textContent = post.topic;
    if (post.week) title.setAttribute("aria-label", fullTitle);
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

  posts
    .slice(0, pageSize)
    .forEach((post, index) => {
      list.appendChild(createPostCard(post, index));
    });

  // Populate reading tracks and top tags from live post data.
  const tracksSection = document.querySelector("[data-colophon-tracks]");
  const trackList = document.querySelector("[data-colophon-track-list]");
  if (tracksSection && trackList) {
    const tracks = new Map();
    for (const { series } of posts) {
      if (!series?.id || !series.name) continue;
      const track = tracks.get(series.id) || { title: series.name, count: 0, href: `archive.html?series=${encodeURIComponent(series.id)}` };
      track.count += 1;
      tracks.set(series.id, track);
    }
    const populated = Array.from(tracks.values()).sort((a, b) => b.count - a.count);
    const seriesCount = document.querySelector("[data-series-count]");
    if (seriesCount) {
      seriesCount.textContent = String(populated.length);
      seriesCount.parentElement.hidden = !populated.length;
    }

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
