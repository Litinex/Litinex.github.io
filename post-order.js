(() => {
  const titles = new Intl.Collator("zh-Hans-CN");

  function dateKey(post) {
    const date = String(post.date || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "";
  }

  // 同日先按固定的系列标识分组，避免单篇文章的标题打断系列内部的篇序。
  function groupKey(post) {
    return post.series?.id ? `series:${post.series.id}` : `post:${post.title}`;
  }

  function sortPostsByDate(posts, { newestFirst }) {
    const direction = newestFirst ? -1 : 1;
    return posts.slice().sort((left, right) => {
      const order = dateKey(left).localeCompare(dateKey(right))
        || titles.compare(groupKey(left), groupKey(right))
        || (left.series?.index || 0) - (right.series?.index || 0)
        || left.href.localeCompare(right.href);
      return direction * order;
    });
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { sortPostsByDate };
  else window.blogPostOrder = { sortPostsByDate };
})();
