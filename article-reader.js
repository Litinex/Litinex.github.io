(() => {
  if (!document.body.classList.contains("article-page")) return;

  const safeText = (value) => (typeof value === "string" ? value.trim() : "");

  function renderReadingProgress() {
    if (document.querySelector("[data-reading-progress]")) return;

    const progress = document.createElement("div");
    progress.className = "article-read-progress";
    progress.setAttribute("aria-hidden", "true");
    progress.setAttribute("data-reading-progress", "");

    const bar = document.createElement("span");
    progress.appendChild(bar);
    document.body.prepend(progress);

    let ticking = false;

    function update() {
      ticking = false;
      const root = document.documentElement;
      const scrollTop = window.scrollY || root.scrollTop || 0;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, scrollTop / max));
      bar.style.transform = `scaleX(${ratio})`;
    }

    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
  }

  function slugBase(text) {
    return safeText(text)
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
  }

  function ensureUniqueId(element, text, usedIds, fallbackIndex) {
    const existing = safeText(element.id);
    if (existing) {
      usedIds.add(existing);
      return existing;
    }

    const base = slugBase(text) || `section-${fallbackIndex + 1}`;
    let id = base;
    let counter = 2;
    while (usedIds.has(id) || document.getElementById(id)) {
      id = `${base}-${counter}`;
      counter += 1;
    }

    element.id = id;
    usedIds.add(id);
    return id;
  }

  function isStrongOnlyParagraph(element) {
    if (!element || element.tagName !== "P") return false;
    const children = Array.from(element.children);
    if (children.length !== 1 || children[0].tagName !== "STRONG") return false;
    return safeText(element.textContent).length > 0;
  }

  function strongParagraphLevel(text) {
    return /^\d+\s*[.．、]/.test(safeText(text)) ? 3 : 2;
  }

  function collectTocTargets(articleBody) {
    const targets = [];

    Array.from(articleBody.children).forEach((element) => {
      if (/^H[2-6]$/.test(element.tagName)) {
        targets.push({
          element,
          text: safeText(element.textContent),
          level: Number(element.tagName.slice(1)),
        });
        return;
      }

      if (isStrongOnlyParagraph(element)) {
        const text = safeText(element.textContent);
        element.classList.add("article-section-heading");
        targets.push({
          element,
          text,
          level: strongParagraphLevel(text),
        });
      }
    });

    return targets.filter((target) => target.text);
  }

  async function copyToClipboard(text) {
    const value = safeText(text);
    if (!value) return false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (error) {
        // Fall through to the legacy path.
      }
    }

    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";

    try {
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      return Boolean(document.execCommand("copy"));
    } catch (error) {
      return false;
    } finally {
      textarea.remove();
    }
  }

  function addHeadingAnchor(target, title, id) {
    if (target.querySelector(":scope > .heading-anchor")) return;

    const anchor = document.createElement("a");
    anchor.className = "heading-anchor";
    anchor.href = `#${id}`;
    anchor.textContent = "#";
    anchor.setAttribute("aria-label", `复制“${title}”的小节链接`);

    anchor.addEventListener("click", async (event) => {
      event.preventDefault();
      const url = new URL(window.location.href);
      url.hash = id;
      window.history.replaceState({}, "", url.toString());

      const copied = await copyToClipboard(url.toString());
      anchor.dataset.copied = copied ? "true" : "false";
      window.setTimeout(() => {
        delete anchor.dataset.copied;
      }, 1400);
    });

    target.appendChild(anchor);
  }

  function renderTableOfContents() {
    const shell = document.querySelector(".article-shell");
    const header = document.querySelector(".article-header");
    const articleBody = document.querySelector(".article-body");
    if (!shell || !header || !articleBody) return;

    const targets = collectTocTargets(articleBody);
    if (targets.length === 0) return;
    shell.classList.add("has-article-toc");

    const usedIds = new Set();
    const entries = targets.map((target, index) => {
      const id = ensureUniqueId(target.element, target.text, usedIds, index);
      addHeadingAnchor(target.element, target.text, id);
      return { ...target, id };
    });

    const toc = document.createElement("nav");
    toc.className = "article-toc";
    toc.setAttribute("aria-label", "文章目录");

    const disclosure = document.createElement("details");
    disclosure.className = "article-toc-disclosure";
    const desktopLayout = window.matchMedia("(min-width: 1200px)");
    disclosure.open = desktopLayout.matches;
    desktopLayout.addEventListener("change", (event) => {
      disclosure.open = event.matches;
    });

    const heading = document.createElement("summary");
    heading.className = "article-toc-heading";

    const title = document.createElement("span");
    title.className = "article-toc-title";
    title.textContent = "本文目录";

    heading.append(title);
    disclosure.appendChild(heading);

    const list = document.createElement("ol");
    list.className = "article-toc-list";

    entries.forEach((entry) => {
      const item = document.createElement("li");
      item.className = `article-toc-item article-toc-level-${Math.min(Math.max(entry.level, 2), 6)}`;

      const link = document.createElement("a");
      link.href = `#${entry.id}`;
      link.textContent = entry.text;
      link.dataset.tocTarget = entry.id;

      item.appendChild(link);
      list.appendChild(item);
    });

    disclosure.appendChild(list);
    toc.appendChild(disclosure);
    list.addEventListener("click", (event) => {
      const link = event.target.closest("[data-toc-target]");
      if (link && !desktopLayout.matches) {
        disclosure.open = false;
        // Closing the list removes the focused link from keyboard navigation.
        heading.focus({ preventScroll: true });
      }
    });
    header.insertAdjacentElement("afterend", toc);

    const readingLayout = document.createElement("div");
    readingLayout.className = "article-reading-layout";
    toc.replaceWith(readingLayout);
    readingLayout.append(toc, articleBody);

    const links = Array.from(toc.querySelectorAll("[data-toc-target]"));
    let ticking = false;

    function setActive(id) {
      links.forEach((link) => {
        const active = link.getAttribute("data-toc-target") === id;
        if (active) {
          link.setAttribute("aria-current", "true");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }

    function updateActiveLink() {
      ticking = false;
      const threshold = 120;
      let current = entries[0];

      entries.forEach((entry) => {
        const rect = entry.element.getBoundingClientRect();
        if (rect.top <= threshold) {
          current = entry;
        }
      });

      if (current) {
        setActive(current.id);
      }
    }

    function requestActiveUpdate() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateActiveLink);
    }

    updateActiveLink();
    window.addEventListener("scroll", requestActiveUpdate, { passive: true });
    window.addEventListener("resize", requestActiveUpdate);

    if (window.location.hash) {
      const initialId = decodeURIComponent(window.location.hash.slice(1));
      const target = document.getElementById(initialId);
      if (target) {
        window.setTimeout(() => {
          target.scrollIntoView({ block: "start" });
          setActive(initialId);
        }, 0);
      }
    }
  }

  function renderArticleColophon() {
    const articleBody = document.querySelector(".article-body");
    if (!articleBody || articleBody.querySelector(".article-end-colophon")) return;

    const currentFile = String(window.location.pathname || "").replace(/\\/g, "/").split("/").pop();
    const post = Array.isArray(window.__BLOG_POSTS__)
      ? window.__BLOG_POSTS__.find((entry) => String(entry?.href || "").split("/").pop() === currentFile)
      : null;

    const colophon = document.createElement("footer");
    colophon.className = "article-end-colophon";
    colophon.setAttribute("aria-label", "完稿落款");

    const note = document.createElement("p");
    const dateMatch = String(post?.date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const dateLabel = dateMatch
      ? `${dateMatch[1]} 年 ${Number(dateMatch[2])} 月 ${Number(dateMatch[3])} 日`
      : "";
    const parts = [
      dateLabel ? `完稿于 ${dateLabel}` : "录于《风迁夏回》",
      post?.category ? `录于「${post.category}」` : "",
    ].filter(Boolean);
    note.textContent = parts.join(" · ");

    colophon.appendChild(note);
    articleBody.appendChild(colophon);
  }

  renderReadingProgress();
  renderTableOfContents();
  renderArticleColophon();
})();
