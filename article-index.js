(() => {
  const text = (value) => typeof value === "string" ? value.trim() : "";
  const source = Array.isArray(window.__BLOG_POSTS__) ? window.__BLOG_POSTS__ : [];
  const articles = source.filter((post) => text(post?.title) && text(post?.href));

  function indexPost(post) {
    const title = text(post.title);
    const weekly = title.match(/^(第.+?周)学习复盘：(.+)$/);
    const weekNumber = weekly && text(post.id).match(/^week(\d+)-/)?.[1];
    const date = text(post.date);
    const keywords = [
      title, post.excerpt, post.category, date, date.replace(/-/g, "."),
      post.series?.name, post.series?.stage, ...(Array.isArray(post.tags) ? post.tags : []),
      weekNumber && ("第" + weekNumber + "周"),
    ];
    return {
      ...post,
      topic: weekly ? weekly[2] : title,
      week: weekly ? weekly[1] : "",
      searchText: keywords.filter(Boolean).join(" ").toLowerCase(),
    };
  }

  function queryTokens(value) {
    return text(value).toLowerCase().split(/\s+/).filter(Boolean);
  }

  const posts = window.blogPostOrder.sortPostsByDate(articles, { newestFirst: true }).map(indexPost);
  window.blogIndex = { posts, queryTokens };
})();
