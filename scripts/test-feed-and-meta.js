const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const rootDir = path.resolve(__dirname, "..");

function readPosts() {
  const file = path.join(rootDir, "posts-data.js");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  return sandbox.window.__BLOG_POSTS__;
}

function listHtmlPages() {
  const rootPages = fs
    .readdirSync(rootDir)
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.join(rootDir, name));
  const postPages = fs
    .readdirSync(path.join(rootDir, "posts"))
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.join(rootDir, "posts", name));
  return [...rootPages, ...postPages].sort();
}

const posts = readPosts();
const publicPosts = posts.filter((post) => post.indexable !== false);
const excludedPosts = posts.filter((post) => post.indexable === false);

// 1. Validate feed.xml
const feed = fs.readFileSync(path.join(rootDir, "feed.xml"), "utf8");
assert.match(feed, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
assert.match(feed, /<rss version="2\.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/);
assert.match(feed, /<atom:link href="https:\/\/yezizhuang\.top\/feed\.xml" rel="self" type="application\/rss\+xml"\/>/);

const items = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
assert.equal(items.length, publicPosts.length, "RSS item count should match indexable posts");

excludedPosts.forEach((post) => {
  assert.doesNotMatch(feed, new RegExp(post.href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "Non-indexable post must stay out of feed.xml");
});

let previousTime = Infinity;
items.forEach((item, index) => {
  const pubDate = (item.match(/<pubDate>([^<]+)<\/pubDate>/) || [])[1];
  assert.ok(pubDate, `RSS item ${index + 1} missing pubDate`);
  const time = Date.parse(pubDate);
  assert.ok(Number.isFinite(time), `RSS item ${index + 1} invalid pubDate: ${pubDate}`);
  assert.ok(time <= previousTime, `RSS item ${index + 1} is out of newest-first order`);
  previousTime = time;
});

// 2. Validate og:image and RSS link across pages
for (const page of listHtmlPages()) {
  const rel = path.relative(rootDir, page);
  const html = fs.readFileSync(page, "utf8");
  if (path.basename(page) === "404.html") {
    assert.match(html, /<base href="\/">/, "404.html must declare <base href=\"/\">");
    assert.doesNotMatch(html, /Built for long-form thinking/, "404.html should not contain legacy English footer copy");
    continue;
  }

  const ogImages = html.match(/property="og:image"/g) || [];
  assert.equal(ogImages.length, 1, `${rel} should have exactly one og:image (found ${ogImages.length})`);
  assert.match(
    html,
    /<link rel="alternate" type="application\/rss\+xml" title="风迁夏回" href="https:\/\/yezizhuang\.top\/feed\.xml">/,
    `${rel} is missing RSS autodiscovery link`
  );
}

console.log(`PASS: feed.xml (${items.length} items), 404 base href, and og:image across ${listHtmlPages().length} pages.`);
