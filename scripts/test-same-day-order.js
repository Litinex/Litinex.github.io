const assert = require("node:assert/strict");
const fs = require("node:fs");
const { isDeepStrictEqual } = require("node:util");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const {
  browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency,
} = require("./test-helpers");
const { chromium } = requireWorkspaceDependency("playwright");

const before = { id: "before", title: "Before", date: "2026-04-27" };
const after = { id: "after", title: "After", date: "2026-04-29" };
const lesson2 = { id: "variables", title: "Python Z", series: { id: "python", name: "Python", index: 2 } };
const lesson3 = { id: "strings", title: "Python A", series: { id: "python", name: "Python", index: 3 } };
const note = { id: "note", title: "Python M" };
const permutations = [
  [lesson2, lesson3, note], [lesson2, note, lesson3],
  [lesson3, lesson2, note], [lesson3, note, lesson2],
  [note, lesson2, lesson3], [note, lesson3, lesson2],
];

function prepareSite(root) {
  const scripts = path.join(root, "scripts");
  fs.mkdirSync(scripts);
  const project = path.resolve(__dirname, "..");
  for (const file of fs.readdirSync(project).filter((name) => name.endsWith(".js"))) {
    fs.copyFileSync(path.join(project, file), path.join(root, file));
  }
  fs.mkdirSync(path.join(root, "posts"));
  fs.copyFileSync(path.join(__dirname, "build-site-assets.js"), path.join(scripts, "build-site-assets.js"));
  fs.writeFileSync(path.join(scripts, "reading-links.json"), "{}");
  // No font downloads are needed to verify generated HTML and RSS links.
  fs.writeFileSync(path.join(scripts, "build-font-assets.js"),
    "exports.buildFontAssets = async () => ({}); exports.renderFontAssets = (html) => html;");
  fs.writeFileSync(path.join(root, "index.html"), "<title>Test</title>");
  for (const post of [before, lesson2, lesson3, note, after]) {
    fs.writeFileSync(path.join(root, "posts", post.id + ".html"), [
      `<title>${post.title}</title><body data-post-id="${post.id}">`,
      "<!-- partial:article-assets --><!-- partial:article-header -->",
      `<article><h1>${post.title}</h1></article>`,
      '<nav class="article-pagination"></nav></body>',
    ].join("\n"));
  }
}

function fixturePosts(sameDay, reverseTitles = false) {
  return [before, ...sameDay, after].map((post) => ({
    date: "2026-04-28", ...post,
    title: reverseTitles && post.series ? (post.id === "strings" ? "Python Z" : "Python A") : post.title,
    href: "posts/" + post.id + ".html",
  }));
}

function generateOrders(root, sameDay, reverseTitles) {
  const posts = fixturePosts(sameDay, reverseTitles);
  fs.writeFileSync(path.join(root, "posts-data.js"), "window.__BLOG_POSTS__ = " + JSON.stringify(posts));
  execFileSync(process.execPath, ["scripts/build-site-assets.js"], { cwd: root, windowsHide: true });

  const feed = fs.readFileSync(path.join(root, "feed.xml"), "utf8");
  const rss = [...feed.matchAll(/<link>[^<]*\/posts\/([\w-]+)\.html<\/link>/g)].map((match) => match[1]);
  const navigation = [before, note, after].map(({ id }) => {
    const html = fs.readFileSync(path.join(root, "posts", id + ".html"), "utf8");
    return [...html.matchAll(/href="([\w-]+)\.html"/g)].map((match) => match[1]);
  });
  return { rss, navigation };
}

async function displayedOrders(reverseTitles) {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const orders = [];
    for (const sameDay of permutations) {
      const script = "window.__BLOG_POSTS__ = " + JSON.stringify(fixturePosts(sameDay, reverseTitles));
      await page.route("**/posts-data.js?*", (route) => route.fulfill({ contentType: "text/javascript", body: script }));
      for (const file of ["index.html", "archive.html"]) {
        await page.goto(origin + "/" + file);
        const ids = await page.locator(".post-card-title").evaluateAll(
          (titles) => titles.map((link) => link.pathname.split("/").pop().replace(".html", ""))
        );
        orders.push({ file, ids });
      }
      await page.unroute("**/posts-data.js?*");
    }
    return orders;
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "blog-date-order-"));
  try {
    prepareSite(root);
    const examples = [];
    for (const reverseTitles of [false, true]) {
      const orders = permutations.map((sameDay) => generateOrders(root, sameDay, reverseTitles));
      const displayed = await displayedOrders(reverseTitles);
      const variants = new Set(displayed.map(({ ids }) => ids.join(", ")));
      console.log("Homepage and archive output:", [...variants]);
      examples.push({ orders, displayed });
    }
    for (const { orders, displayed } of examples) assertStableOrder(orders, displayed);
    console.log("PASS: stable date navigation, RSS, home and archive in six orders and both title directions");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function assertStableOrder(orders, displayed) {
  assert.deepEqual(orders, orders.map(() => orders[0]),
    "Permuting the same day's metadata must not change date navigation or RSS");
  const { rss, navigation } = orders[0];
  for (const { file, ids } of displayed) assert.deepEqual(ids, rss, file + " should follow RSS order");
  assert.deepEqual(rss.slice().sort(), ["after", "before", "note", "strings", "variables"]);
  assert.equal(rss[0], "after");
  assert.equal(rss.at(-1), "before");
  assert.ok(rss.indexOf("strings") < rss.indexOf("variables"), "RSS shows the later lesson first");

  // Each entry lists the links on the earlier post, the same-day note and the later post.
  const validNavigation = [
    [["note"], ["before", "variables"], ["strings"]],     // note, lesson 2, lesson 3
    [["variables"], ["variables", "strings"], ["strings"]], // lesson 2, note, lesson 3
    [["variables"], ["strings", "after"], ["note"]],      // lesson 2, lesson 3, note
  ];
  assert.ok(validNavigation.some((expected) => isDeepStrictEqual(navigation, expected)),
    `All three pagers must agree on the order of both lessons and the note: ${JSON.stringify(navigation)}`);
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
