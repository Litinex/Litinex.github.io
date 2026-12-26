const assert = require("node:assert/strict");
const {
  browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency,
} = require("./test-helpers");
const { chromium } = requireWorkspaceDependency("playwright");

function orderedSeries(posts) {
  const groups = new Map();
  for (const post of posts) {
    const id = post.series?.id;
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(post);
  }
  for (const members of groups.values()) {
    members.sort((a, b) => a.series.index - b.series.index);
  }
  return groups;
}

async function assertArchiveOrder(page, origin, seriesId, members) {
  const archive = new URL("/archive.html", origin);
  archive.searchParams.set("series", seriesId);
  await page.goto(archive.href);
  const results = page.locator("[data-archive-list] .post-card-title:visible");
  const next = page.getByRole("button", { name: "下一页", exact: true });
  const actual = [];
  while (actual.length < members.length) {
    const links = await results.evaluateAll((elements) => elements.map((el) => el.getAttribute("href")));
    assert.ok(links.length, `${seriesId} has an empty page`);
    actual.push(...links);
    if (!(await next.isVisible()) || await next.isDisabled()) break;
    await next.click();
    await page.reload();
  }
  assert.deepEqual(actual, members.map((post) => post.href), `${seriesId} should start at lesson one and keep its order`);
  await page.getByRole("button", { name: "全部", exact: true }).click();
  const dates = await page.locator("[data-archive-list] time:visible").evaluateAll(
    (times) => times.map((time) => time.dateTime)
  );
  assert.ok(dates.length > 1);
  assert.deepEqual(dates, dates.slice().sort().reverse(), "Clearing a series restores newest first");
}

async function inspectArticle(page) {
  return page.evaluate(() => {
    const path = (link) => link ? link.pathname.slice(1) : null;
    const hrefs = (selector) => [...document.querySelectorAll(selector)].map(path);
    const shortcuts = [...document.querySelectorAll(".article-jump, .article-toc a, .study-review a")];
    return {
      previous: path(document.querySelector("a.article-pagination-link-prev")),
      next: path(document.querySelector("a.article-pagination-link-next")),
      directory: hrefs("[data-series-card] a"),
      reviewTargets: [...document.querySelectorAll(".study-review a")].map((link) => link.hash),
      marked: hrefs("[data-series-card] [aria-current=page]"),
      related: hrefs(".article-recommendation-card"),
      missingSections: shortcuts.filter((link) => !document.getElementById(decodeURIComponent(link.hash.slice(1))))
        .map((link) => link.hash),
      chapters: document.querySelectorAll(".article-toc a").length,
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
}

async function assertArticle(page, origin, post, members) {
  await page.goto(new URL(post.href, origin).href);
  const state = await inspectArticle(page);
  assert.equal(state.overflow, false, `${post.id} scrolls horizontally on mobile`);
  assert.deepEqual(state.missingSections, [], `${post.id} links to missing sections`);
  assert.ok(state.chapters > 0, `${post.id} has no chapter links`);
  if (post.series?.id === "study-weeks") {
    assert.equal(new Set(state.reviewTargets).size, 4, `${post.id} links to four different review topics`);
  }
  if (!members) return;

  const index = members.indexOf(post);
  assert.equal(state.previous, members[index - 1]?.href ?? null, `${post.id} previous lesson`);
  assert.equal(state.next, members[index + 1]?.href ?? null, `${post.id} next lesson`);
  assert.deepEqual(state.directory, members.map((item) => item.href), `${post.id} directory order`);
  assert.deepEqual(state.marked, [post.href], `${post.id} highlights only the current lesson`);
  for (const href of state.related) {
    assert.ok(![state.previous, state.next, post.href].includes(href), `${post.id} repeats ${href} in related reading`);
  }
}

async function assertContinueReading(page, origin) {
  const lesson = "/posts/python-tuple-basic-usage.html";
  const next = "/posts/python-knn-basic-algorithm.html";
  await page.goto(origin + lesson);
  await page.locator("[data-series-card] summary").press("Enter");
  assert.ok(await page.locator("[data-series-card] [aria-current=page]").isVisible());
  await page.getByRole("button", { name: "标记为已完成" }).click();
  assert.equal(await page.getByRole("progressbar").getAttribute("aria-valuenow"), "1");
  await page.goto(origin);
  const followUp = page.locator("[data-continue-learning] a");
  assert.equal(await followUp.evaluate((link) => link.pathname), next, "Finishing tuples leads into KNN");
  await followUp.click();
  await page.waitForURL(origin + next);
}

async function assertStaticPagination(browser, origin, groups) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  // Two Python lessons were published on the same date after this standalone post.
  await page.goto(origin + "/posts/llm-nlp-era-summary.html");
  const following = page.locator("a.article-pagination-link-next");
  assert.equal(await following.evaluate((link) => link.pathname), "/posts/python-literals-and-variables.html",
    "A date-based link into two same-day lessons should lead to the earlier lesson");

  const mismatches = [];
  for (const members of groups.values()) {
    for (const [index, post] of members.entries()) {
      await page.goto(new URL(post.href, origin).href);
      const pager = page.locator(".article-pagination");
      assert.ok(await pager.isVisible(), `${post.id} should have a pager before scripts load`);
      for (const [direction, offset] of [["prev", -1], ["next", 1]]) {
        const expected = members[index + offset]?.href ?? null;
        const link = pager.locator(`a.article-pagination-link-${direction}`);
        const actual = await link.isVisible() ? await link.evaluate((anchor) => anchor.pathname.slice(1)) : null;
        if (actual !== expected) mismatches.push({ article: post.id, direction, expected, actual });
      }
    }
  }
  await page.close();
  assert.deepEqual(mismatches, [], "Static previous and next links must stay within the same series in lesson order");
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const context = await browser.newContext({ viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });
    await context.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin);
    const posts = await page.evaluate(() => window.__BLOG_POSTS__);
    const groups = orderedSeries(posts);
    await assertStaticPagination(browser, origin, groups);
    for (const [id, members] of groups) await assertArchiveOrder(page, origin, id, members);
    for (const post of posts) await assertArticle(page, origin, post, groups.get(post.series?.id));
    await assertContinueReading(page, origin);
    assert.deepEqual(errors, [], "Reading pages must load without script errors");
    console.log(`PASS: ${posts.length} articles, ${groups.size} ordered series, chapter links, mobile widths and reading progress`);
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
