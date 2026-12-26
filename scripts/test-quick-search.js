const assert = require("node:assert/strict");
const {
  browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency,
} = require("./test-helpers");
const { chromium } = requireWorkspaceDependency("playwright");

const findButton = (page) => page.getByRole("button", { name: "快速找文章" });
const searchField = (page) => page.getByRole("combobox", { name: "输入文章关键词" });

async function checkKeyboard(page, origin) {
  await page.goto(origin + "/index.html");
  await page.keyboard.press("Control+k");
  const field = searchField(page);
  await field.waitFor();
  assert.ok(await field.evaluate((input) => document.activeElement === input));

  await field.fill("  RNN ");
  const results = page.getByRole("option");
  assert.ok(await results.count() >= 2, "RNN returns more than one article");
  await field.press("ArrowUp");
  assert.equal(await results.last().getAttribute("aria-selected"), "true");
  await field.press("ArrowDown");
  await field.press("ArrowDown");
  const selected = results.nth(1);
  assert.equal(await field.getAttribute("aria-activedescendant"), await selected.getAttribute("id"));
  const destination = await selected.getAttribute("href");
  await field.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.ok(await field.isVisible(), "Confirming an IME candidate must not follow a link");
  await field.press("Enter");
  await page.waitForURL(destination);

  await page.keyboard.press("Meta+k");
  await field.fill("第23周");
  const weekly = await results.first().getAttribute("href");
  assert.match(weekly, /posts\/week23-/);
  await field.fill("第二十三周");
  assert.equal(await results.first().getAttribute("href"), weekly);
  await field.fill("<img src=x>");
  assert.equal(await results.count(), 0);
  assert.equal(await field.getAttribute("aria-activedescendant"), null);
  await field.press("Enter");
  assert.equal(page.url(), destination);
  await field.press("Escape");
  await field.waitFor({ state: "hidden" });
}

async function checkMobile(page, origin) {
  for (const [path, width] of [["/about.html", 320], ["/posts/python-tuple-basic-usage.html", 360],
    ["/archive.html", 375], ["/index.html", 390], ["/404.html", 768]]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto(origin + path);
    const trigger = findButton(page);
    await trigger.click();
    const popup = page.getByRole("dialog", { name: "快速找文章" });
    const bounds = await popup.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, path + " keeps search on screen");
    assert.ok(await popup.evaluate((el) => el.scrollWidth === el.clientWidth), path + " fits its results");
    await popup.getByRole("button", { name: "关闭搜索" }).click();
    assert.ok(await trigger.evaluate((button) => document.activeElement === button), "Focus returns to search");
  }
}

async function checkArchiveHandoff(page, origin) {
  await page.goto(origin + "/posts/python-tuple-basic-usage.html");
  await findButton(page).click();
  await searchField(page).fill("PyTorch 卷积");
  const popup = page.getByRole("dialog", { name: "快速找文章" });
  const count = await popup.getByRole("status").innerText();
  assert.match(count, /找到 \d+ 篇文章/);
  await popup.getByRole("link", { name: /查看全部/ }).click();
  await page.waitForURL("**/archive.html?*");
  const search = page.getByRole("searchbox", { name: "搜索文章关键词" });
  assert.equal(await search.inputValue(), "PyTorch 卷积");
  assert.ok((await page.locator("[data-archive-search-count]").innerText()).includes(count));
  await search.focus();
  await search.dispatchEvent("keydown", { key: "k", ctrlKey: true, bubbles: true });
  assert.equal(await popup.isVisible(), false, "Shortcuts leave text editing alone");
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await checkKeyboard(page, origin);
    await checkMobile(page, origin);
    await checkArchiveHandoff(page, origin);
    assert.deepEqual(errors, []);
    console.log("PASS: quick search keyboard, composition, mobile layouts, empty state and archive handoff");
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
