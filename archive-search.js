(() => {
  const searchInput = document.querySelector("[data-archive-search]");
  const clearButton = document.querySelector("[data-archive-search-clear]");
  const listElement = document.querySelector("[data-archive-list]");
  const emptyElement = document.querySelector("[data-archive-empty]");
  const countElement = document.querySelector("[data-archive-search-count]");
  const paginationElement = document.querySelector("[data-archive-pagination]");
  const paginationPrev = document.querySelector("[data-archive-pagination-prev]");
  const paginationNext = document.querySelector("[data-archive-pagination-next]");
  const paginationPages = document.querySelector("[data-archive-pagination-pages]");
  const categoryFilters = document.querySelector("[data-archive-categories]");
  const taxonomyPanel = document.querySelector("[data-archive-taxonomy-panel]");
  const resetButton = document.querySelector("[data-archive-reset]");

  if (!searchInput || !listElement) {
    return;
  }

  const safeText = (value) => (typeof value === "string" ? value.trim() : "");

  function normalizeDate(value) {
    const text = safeText(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
  }

  function seriesIndex(post) {
    const raw = post?.series?.index;
    const parsed = Number.isFinite(raw) ? raw : Number.parseInt(String(raw || ""), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatDotDate(value) {
    const normalized = normalizeDate(value);
    return normalized ? normalized.replace(/-/g, ".") : safeText(value);
  }

  function createTagList(tags) {
    const wrap = document.createElement("div");
    wrap.className = "post-tags tag-list";

    tags.slice(0, 5).forEach((tag) => {
      const label = safeText(tag);
      if (!label) return;

      const chip = document.createElement("a");
      chip.className = "tag-chip";
      chip.href = `archive.html?tag=${encodeURIComponent(label)}`;
      chip.textContent = label;
      chip.setAttribute("data-tag", label);
      wrap.appendChild(chip);
    });

    return wrap;
  }

  const seriesNames = new Map();

  function renderArchiveListFromData() {
    const { posts } = window.blogIndex;
    if (posts.length === 0) {
      return;
    }

    listElement.innerHTML = "";

    posts.forEach((post) => {
      const item = document.createElement("li");
      item.className = "post-card fuwari-card";

      const href = safeText(post.href);
      const titleText = safeText(post.title);
      const isoDate = normalizeDate(post.date);
      const dotDateText = formatDotDate(post.date);
      const categoryText = safeText(post.category);
      const tags = Array.isArray(post.tags) ? post.tags.map(safeText).filter(Boolean) : [];
      const seriesName = safeText(post?.series?.name);

      item.dataset.category = categoryText;
      const seriesId = safeText(post.series?.id);
      if (seriesId) {
        item.dataset.series = seriesId;
        item.dataset.position = String(seriesIndex(post));
        seriesNames.set(seriesId, seriesName || seriesId);
      }
      item.dataset.tags = JSON.stringify(tags);
      item.dataset.searchText = post.searchText;

      const card = document.createElement("div");
      card.className = "post-card-inner";

      const aside = document.createElement("div");
      aside.className = "post-toc-aside";

      if (seriesId) {
        const position = document.createElement("span");
        position.className = "post-series-position";
        const label = post.week || `第 ${seriesIndex(post)} 篇`;
        position.textContent = `${label} · ${post.series.stage || seriesName}`;
        aside.appendChild(position);
      }

      const time = document.createElement("time");
      time.className = "post-toc-date";
      if (isoDate) time.dateTime = isoDate;
      time.textContent = dotDateText;
      aside.appendChild(time);

      if (categoryText) {
        const cat = document.createElement("span");
        cat.className = "post-toc-category";
        cat.textContent = categoryText;
        aside.appendChild(cat);
      }
      if (post.week) {
        const week = document.createElement("span");
        week.className = "post-toc-category";
        week.textContent = post.week;
        aside.appendChild(week);
      }

      const body = document.createElement("div");
      body.className = "post-card-body";

      const heading = document.createElement("h3");
      heading.className = "post-toc-heading";
      const title = document.createElement("a");
      title.className = "post-card-title";
      title.href = href;
      title.textContent = post.topic;
      if (post.week) title.setAttribute("aria-label", titleText);
      heading.appendChild(title);

      const excerpt = document.createElement("p");
      excerpt.className = "post-card-excerpt";
      excerpt.textContent = safeText(post.excerpt);

      body.append(heading, excerpt);

      const hasMetrics = Number.isFinite(post.words) || Number.isFinite(post.readTime);
      if (hasMetrics || tags.length > 0) {
        const foot = document.createElement("div");
        foot.className = "post-toc-foot";
        if (hasMetrics) {
          const metrics = document.createElement("span");
          metrics.className = "post-toc-metrics";
          const words = Number.isFinite(post.words) ? `${post.words.toLocaleString("zh-CN")} 字` : "";
          const readTime = Number.isFinite(post.readTime) ? `约 ${post.readTime} 分钟` : "";
          metrics.textContent = [words, readTime].filter(Boolean).join(" · ");
          foot.appendChild(metrics);
        }
        if (tags.length > 0) {
          foot.appendChild(createTagList(tags));
        }
        body.appendChild(foot);
      }

      card.append(aside, body);
      item.appendChild(card);
      listElement.appendChild(item);
    });
  }

  renderArchiveListFromData();

  const items = Array.from(listElement.querySelectorAll("li"));
  const itemTexts = items.map((item) => {
    const indexed = safeText(item.dataset.searchText);
    return (indexed || safeText(item.textContent)).toLowerCase();
  });
  const pageSize = (() => {
    const raw = safeText(listElement.dataset.archivePageSize);
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 7;
  })();
  let results = items;
  let displayedSeries = "";
  let matchedCount = items.length;
  let currentPage = 1;
  let currentTokens = [];
  let currentQuery = "";
  let currentCategory = "";
  let currentSeries = "";
  let currentTag = "";
  const categories = [...new Set(items.map((item) => safeText(item.dataset.category)).filter(Boolean))];
  const itemTagLists = items.map((item) => {
    try {
      const parsed = JSON.parse(item.dataset.tags || "[]");
      return Array.isArray(parsed) ? parsed.map((tag) => safeText(tag)).filter(Boolean) : [];
    } catch (error) {
      return [];
    }
  });
  const itemTagKeys = itemTagLists.map((tags) => tags.map((tag) => tag.toLowerCase()));
  const canonicalTags = new Map();
  itemTagLists.flat().forEach((tag) => {
    const key = tag.toLowerCase();
    if (!canonicalTags.has(key)) canonicalTags.set(key, tag);
  });
  const highlightFields = items.flatMap((item) => Array.from(
    item.querySelectorAll(".post-card-title, .post-card-excerpt, .post-toc-date, .post-toc-category, .post-tags .tag-chip"),
    (element) => ({ element, text: element.textContent })
  ));

  // Construct text nodes instead of HTML so arbitrary search input stays literal.
  function highlightMatches() {
    const tokens = [...new Set(currentTokens)].sort((a, b) => b.length - a.length);
    highlightFields.forEach(({ element, text }) => {
      const fragment = document.createDocumentFragment();
      const lowerText = text.toLowerCase();
      let cursor = 0;
      while (cursor < text.length) {
        let matchIndex = -1;
        let matchToken = "";
        tokens.forEach((token) => {
          const index = lowerText.indexOf(token, cursor);
          if (index !== -1 && (matchIndex === -1 || index < matchIndex)) {
            matchIndex = index;
            matchToken = token;
          }
        });
        if (matchIndex === -1) {
          fragment.append(document.createTextNode(text.slice(cursor)));
          break;
        }
        fragment.append(document.createTextNode(text.slice(cursor, matchIndex)));
        const mark = document.createElement("mark");
        mark.className = "search-match";
        mark.textContent = text.slice(matchIndex, matchIndex + matchToken.length);
        fragment.append(mark);
        cursor = matchIndex + matchToken.length;
      }
      element.replaceChildren(fragment);
    });
  }

  function renderCategoryFilters() {
    if (!categoryFilters) return;
    ["", ...categories].forEach((category) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tag-chip tag-chip-button";
      button.dataset.category = category;
      button.textContent = category || "全部";
      button.addEventListener("click", () => {
        if (searchInput.value === seriesNames.get(currentSeries)) searchInput.value = "";
        currentCategory = category;
        currentSeries = "";
        currentTag = "";
        applyFilter(searchInput.value, { resetPage: true });
      });
      categoryFilters.appendChild(button);
    });
  }

  function normalizeQuery(value) {
    return safeText(value);
  }

  function setUrlState(query, page) {
    try {
      const url = new URL(window.location.href);
      const normalized = normalizeQuery(query);
      if (normalized) {
        url.searchParams.set("q", normalized);
      } else {
        url.searchParams.delete("q");
      }
      if (currentCategory) {
        url.searchParams.set("category", currentCategory);
      } else {
        url.searchParams.delete("category");
      }
      if (currentSeries) {
        url.searchParams.set("series", currentSeries);
      } else {
        url.searchParams.delete("series");
      }

      if (currentTag) {
        url.searchParams.set("tag", currentTag);
      } else {
        url.searchParams.delete("tag");
      }

      const normalizedPage = Number.isFinite(page) ? Math.max(1, Math.trunc(page)) : 1;
      if (normalizedPage > 1) {
        url.searchParams.set("p", String(normalizedPage));
      } else {
        url.searchParams.delete("p");
      }

      window.history.replaceState({}, "", url.toString());
    } catch (error) {
      // Ignore URL rewrite failures, for example when previewing by file://.
    }
  }

  function setFocus(element) {
    if (!element || typeof element.focus !== "function") {
      return;
    }

    try {
      element.focus({ preventScroll: true });
    } catch (error) {
      element.focus();
    }
  }

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) {
      return min;
    }
    return Math.min(max, Math.max(min, value));
  }

  function totalPagesFor(count) {
    if (!Number.isFinite(count) || count <= 0) {
      return 1;
    }
    return Math.max(1, Math.ceil(count / pageSize));
  }

  function buildPageModel(page, totalPages) {
    if (totalPages <= 1) {
      return [];
    }

    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const neighborWindow = 1;
    const left = Math.max(2, page - neighborWindow);
    const right = Math.min(totalPages - 1, page + neighborWindow);
    const model = [1];

    if (left > 2) {
      model.push("ellipsis");
    }

    for (let value = left; value <= right; value += 1) {
      model.push(value);
    }

    if (right < totalPages - 1) {
      model.push("ellipsis");
    }

    model.push(totalPages);
    return model;
  }

  function scrollToListTop() {
    if (!listElement || typeof listElement.scrollIntoView !== "function") {
      return;
    }

    try {
      listElement.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      listElement.scrollIntoView(true);
    }
  }

  function renderPagination(totalPages) {
    if (!paginationElement || !paginationPages || !paginationPrev || !paginationNext) {
      return;
    }

    paginationElement.hidden = matchedCount === 0 || totalPages <= 1;
    paginationPrev.disabled = currentPage <= 1;
    paginationNext.disabled = currentPage >= totalPages;

    paginationPages.innerHTML = "";
    const model = buildPageModel(currentPage, totalPages);

    model.forEach((token) => {
      if (token === "ellipsis") {
        const ellipsis = document.createElement("span");
        ellipsis.className = "archive-pagination-ellipsis";
        ellipsis.textContent = "…";
        ellipsis.setAttribute("aria-hidden", "true");
        paginationPages.appendChild(ellipsis);
        return;
      }

      const pageNumber = Number(token);
      if (!Number.isFinite(pageNumber)) {
        return;
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "archive-page-button";
      button.textContent = String(pageNumber);
      button.setAttribute("data-archive-page", String(pageNumber));
      button.setAttribute("aria-label", `跳转到第 ${pageNumber} 页`);
      if (pageNumber === currentPage) {
        button.setAttribute("aria-current", "page");
      }
      paginationPages.appendChild(button);
    });
  }

  function applyPagination() {
    const startIndex = (currentPage - 1) * pageSize;
    const visible = new Set(results.slice(startIndex, startIndex + pageSize));
    items.forEach((item) => { item.hidden = !visible.has(item); });
  }

  function compareSeriesPosition(left, right) {
    return Number(left.dataset.position) - Number(right.dataset.position);
  }

  // DOM order must follow the reading order for both pagination and keyboard navigation.
  function syncReadingOrder() {
    if (displayedSeries === currentSeries) return;
    displayedSeries = currentSeries;
    listElement.classList.toggle("is-series", Boolean(currentSeries));
    const ordered = currentSeries
      ? items.filter((item) => item.dataset.series === currentSeries).sort(compareSeriesPosition)
      : items;
    listElement.append(...ordered);
  }

  function renderState(options = {}) {
    const total = items.length;
    const totalPages = totalPagesFor(matchedCount);
    currentPage = clamp(currentPage, 1, totalPages);

    applyPagination();
    renderPagination(totalPages);

    if (emptyElement) {
      emptyElement.hidden = matchedCount !== 0;
    }

    if (countElement) {
      const filters = [
        currentCategory,
        currentSeries ? `系列“${seriesNames.get(currentSeries)}”` : "",
        currentTag ? `标签“${currentTag}”` : "",
        currentQuery && currentQuery !== seriesNames.get(currentSeries) ? `搜索“${currentQuery}”` : "",
      ].filter(Boolean);
      let text = filters.length ? `${filters.join("，")}：找到 ${matchedCount} 篇文章` : `共 ${total} 篇文章`;
      if (totalPages > 1) {
        text = `${text} · 第 ${currentPage} / ${totalPages} 页`;
      }
      countElement.textContent = text;
    }

    if (clearButton) {
      clearButton.hidden = currentTokens.length === 0 && !currentTag && !currentSeries;
    }

    categoryFilters?.querySelectorAll("button[data-category]").forEach((button) => {
      const category = button.dataset.category;
      const selected = category ? category === currentCategory : !currentCategory && !currentSeries;
      button.setAttribute("aria-pressed", String(selected));
    });

    taxonomyPanel?.querySelectorAll("button[data-series]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.series === currentSeries));
    });

    if (options.updateUrl) {
      setUrlState(currentQuery, currentPage);
    }

    if (options.scroll) {
      scrollToListTop();
    }
  }

  function applyFilter(rawQuery, options = {}) {
    const normalized = normalizeQuery(rawQuery);
    const tokens = window.blogIndex.queryTokens(normalized);
    currentQuery = normalized;
    currentTokens = tokens;
    results = items.filter((item, index) => {
      const text = itemTexts[index] || "";
      const matchesCategory = !currentCategory || item.dataset.category === currentCategory;
      const matchesSeries = !currentSeries || item.dataset.series === currentSeries;
      const matchesTag = !currentTag || itemTagKeys[index].includes(currentTag.toLowerCase());
      return matchesCategory && matchesSeries && matchesTag && tokens.every((token) => text.includes(token));
    });
    if (currentSeries) results.sort(compareSeriesPosition);
    matchedCount = results.length;
    syncReadingOrder();

    if (options.resetPage) {
      currentPage = 1;
    }

    highlightMatches();
    renderState({ updateUrl: true });
  }

  function goToPage(page, options = {}) {
    const totalPages = totalPagesFor(matchedCount);
    const nextPage = clamp(Math.trunc(page), 1, totalPages);
    if (nextPage === currentPage) {
      return;
    }

    currentPage = nextPage;
    renderState({ updateUrl: true, scroll: Boolean(options.scroll) });
  }

  if (clearButton) {
    clearButton.addEventListener("click", (event) => {
      event.preventDefault();
      currentSeries = "";
      currentTag = "";
      searchInput.value = "";
      applyFilter("", { resetPage: true });
      setFocus(searchInput);
    });
  }

  searchInput.addEventListener("input", () => {
    applyFilter(searchInput.value, { resetPage: true });
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (target instanceof Element && (target.closest("input, textarea, select") || target.isContentEditable)) return;
    event.preventDefault();
    searchInput.focus();
  });

  resetButton?.addEventListener("click", () => {
    currentCategory = "";
    currentSeries = "";
    currentTag = "";
    searchInput.value = "";
    applyFilter("", { resetPage: true });
    setFocus(searchInput);
  });

  searchInput.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }

    searchInput.value = "";
    applyFilter("", { resetPage: true });
  });

  const mobileLayout = window.matchMedia("(max-width: 1040px)");
  if (taxonomyPanel) {
    const syncDisclosure = () => { taxonomyPanel.open = !mobileLayout.matches; };
    syncDisclosure();
    mobileLayout.addEventListener("change", syncDisclosure);
  }

  listElement.closest("main")?.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = event.target instanceof Element
      ? event.target.closest("[data-archive-list] a[data-tag], [data-archive-taxonomy-panel] button")
      : null;
    const tag = canonicalTags.get(safeText(target?.dataset.tag).toLowerCase());
    const seriesId = safeText(target?.dataset.series);
    if (!tag && !seriesNames.has(seriesId)) return;

    event.preventDefault();
    if (tag) currentTag = tag;
    if (seriesId) {
      currentSeries = seriesId;
      searchInput.value = seriesNames.get(seriesId);
    }
    applyFilter(searchInput.value, { resetPage: true });
    setFocus(searchInput);
    if (mobileLayout.matches && taxonomyPanel?.contains(target)) {
      taxonomyPanel.open = false;
      searchInput.scrollIntoView({ block: "center", behavior: "instant" });
    }
  });

  if (paginationPrev) {
    paginationPrev.addEventListener("click", (event) => {
      event.preventDefault();
      goToPage(currentPage - 1, { scroll: true });
    });
  }

  if (paginationNext) {
    paginationNext.addEventListener("click", (event) => {
      event.preventDefault();
      goToPage(currentPage + 1, { scroll: true });
    });
  }

  if (paginationPages) {
    paginationPages.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("button[data-archive-page]") : null;
      if (!target) {
        return;
      }

      const pageValue = Number.parseInt(target.getAttribute("data-archive-page") || "", 10);
      if (!Number.isFinite(pageValue)) {
        return;
      }

      goToPage(pageValue, { scroll: true });
    });
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const initialCategory = safeText(params.get("category"));
    if (categories.includes(initialCategory)) currentCategory = initialCategory;
    const initialSeries = safeText(params.get("series"));
    if (seriesNames.has(initialSeries)) currentSeries = initialSeries;
    const initialTag = safeText(params.get("tag"));
    if (initialTag) {
      const canonical = canonicalTags.get(initialTag.toLowerCase());
      if (canonical) currentTag = canonical;
    }
    const initialPage = Number.parseInt(params.get("p") || "", 10);
    if (Number.isFinite(initialPage) && initialPage > 1) {
      currentPage = initialPage;
    }
  } catch (error) {
    // Ignore parsing failures.
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const initialQuery = params.get("q");
    if (initialQuery) {
      searchInput.value = initialQuery;
    }
  } catch (error) {
    // Ignore parsing failures.
  }

  renderCategoryFilters();
  applyFilter(searchInput.value);
})();
