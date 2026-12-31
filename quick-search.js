(() => {
  const actions = document.querySelector(".header-actions");
  const { posts, queryTokens } = window.blogIndex;
  if (!actions || !posts.length || typeof HTMLDialogElement === "undefined") return;

  const site = new URL(".", document.currentScript.src);
  const maxResults = 6;
  const icon = `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6.9"></circle><path d="m16 16 5 5"></path>
  </svg>`;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "quick-search-trigger";
  trigger.setAttribute("aria-label", "快速找文章");
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-keyshortcuts", "Control+k Meta+k");
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
  trigger.title = `快速找文章 (${shortcut})`;
  trigger.innerHTML = `${icon}<span>搜索文章</span><kbd>${shortcut}</kbd>`;
  actions.appendChild(trigger);

  const dialog = document.createElement("dialog");
  dialog.className = "quick-search";
  dialog.setAttribute("aria-label", "快速找文章");
  dialog.innerHTML = `
    <div class="quick-search-field">
      ${icon}
      <input type="text" role="combobox" aria-label="输入文章关键词" aria-autocomplete="list"
        aria-controls="quick-results" aria-expanded="false" autocomplete="off" autofocus
        placeholder="搜标题、标签或系列" enterkeyhint="go" spellcheck="false">
      <button type="button" aria-label="关闭搜索">×</button>
    </div>
    <p class="quick-search-count" role="status"></p>
    <div id="quick-results" role="listbox" aria-label="文章结果"></div>
    <div class="quick-search-footer">
      <span>↑ ↓ 选择　Enter 打开　Esc 关闭</span>
      <a class="quick-search-all"></a>
    </div>`;
  document.body.appendChild(dialog);

  const input = dialog.querySelector("input");
  const status = dialog.querySelector('[role="status"]');
  const list = dialog.querySelector('[role="listbox"]');
  const more = dialog.querySelector(".quick-search-all");
  let activeIndex = -1;

  function createResult(post, index) {
    const result = document.createElement("a");
    result.id = "quick-result-" + index;
    result.href = new URL(post.href, site).href;
    result.tabIndex = -1;
    result.setAttribute("role", "option");
    result.setAttribute("aria-selected", "false");
    const title = document.createElement("span");
    title.textContent = post.topic;
    const date = document.createElement("small");
    date.textContent = post.week || post.date;
    result.append(title, date);
    result.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse" && index !== activeIndex) select(index, false);
    });
    return result;
  }

  function select(index, scroll = true) {
    const options = list.children;
    options[activeIndex]?.setAttribute("aria-selected", "false");
    if (!options.length) {
      activeIndex = -1;
      input.removeAttribute("aria-activedescendant");
      return;
    }
    activeIndex = (index + options.length) % options.length;
    const current = options[activeIndex];
    current.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", current.id);
    if (scroll) current.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function renderResults() {
    const query = input.value.trim();
    const tokens = queryTokens(query);
    const matches = posts.filter((post) => tokens.every((word) => post.searchText.includes(word)));
    const archive = new URL("archive.html", site);
    if (query && matches.length) archive.searchParams.set("q", query);
    more.href = archive.href;
    more.textContent = "浏览归档 →";
    status.textContent = "最近发布";
    if (query && matches.length === 0) {
      status.textContent = "没有找到，换个关键词试试。";
    } else if (query) {
      status.textContent = "找到 " + matches.length + " 篇文章";
      more.textContent = matches.length === 1 ? "在归档中查看 →" : "查看全部 " + matches.length + " 篇 →";
    }
    list.replaceChildren(...matches.slice(0, maxResults).map(createResult));
    input.setAttribute("aria-expanded", String(matches.length > 0));
    select(0);
  }

  function openSearch() {
    if (dialog.open) return;
    input.value = "";
    dialog.showModal();
    renderResults();
  }

  trigger.addEventListener("click", openSearch);
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  // The player may intercept a link in the capture phase to keep audio playing.
  window.addEventListener("click", (event) => {
    if (!dialog.open || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.target.closest(".quick-search a")) dialog.close();
  }, true);

  input.addEventListener("input", renderResults);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter") {
      event.preventDefault();
      list.children[activeIndex]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      select(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
    if (!(event.ctrlKey || event.metaKey) || event.key?.toLowerCase() !== "k") return;
    if (dialog.open) {
      event.preventDefault();
      input.select();
      return;
    }
    if (document.querySelector("dialog[open]") || event.target.isContentEditable) return;
    if (event.target.matches?.("input, textarea, select")) return;
    event.preventDefault();
    openSearch();
  });
})();
