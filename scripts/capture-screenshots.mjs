/**
 * Live visual capture + render assertions, run in CI (GitHub runners have
 * network access to the live Sefaria API and can download Chromium — the
 * development sandbox cannot).
 *
 * What it does, for the same build served by `npm start`:
 *   1. Desktop viewport (1440×900) and mobile viewport (412×915) screenshots
 *      of the home page, library, search, and two reader chapters.
 *   2. A "capacitor-shell simulation": same mobile viewport with
 *      `window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' }`
 *      injected before page load — this exercises the exact NativeShell render path
 *      the Android WebView uses (top app bar, bottom navigation, drawer).
 *      NOTE: this is Chromium approximating the Android System WebView, not a
 *      physical device — see ANDROID_READING_REPAIR_REPORT.md §6.
 *   3. Automated "no raw HTML leaks" assertions on the rendered DOM text of
 *      reader pages (no tag-shaped substrings, no entity artifacts).
 *   4. Direction assertions: .verse-he is dir=rtl, .verse-en is dir=ltr.
 *
 * Usage: node scripts/capture-screenshots.mjs [baseURL] [outDir]
 * Exits non-zero if any assertion fails. Screenshots are always written.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const outDir = path.resolve(process.argv[3] ?? "screenshots");
mkdirSync(outDir, { recursive: true });

const PAGES = [
  { path: "/", name: "home" },
  { path: "/library", name: "library" },
  { path: "/search?q=Torah", name: "search" },
  { path: "/read/Genesis/1", name: "read-genesis-1", reader: true },
  { path: "/read/Psalms/23", name: "read-psalms-23", reader: true },
];

let failures = 0;
const ok = (name, cond) => {
  console.log(`${cond ? "  ✓" : "  ✗"} ${name}`);
  if (!cond) {
    console.error(`::error::${name}`);
    failures += 1;
  }
};

const browser = await chromium.launch();

async function shoot(pathname, name, viewport, initScript) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    ...(initScript ? { javaScriptEnabled: true } : {}),
  });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  // The cantillation-audio API calls Sefaria's multi-MB related_api — far too
  // heavy (and needlessly flaky) for screenshots; the player is out of scope.
  await page.route("**/api/audio-cantillation**", (r) => r.abort());
  await page.route("**/api/progress/sync**", (r) => r.abort());
  const response = await page.goto(base + pathname, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page
    .waitForSelector(pathname.startsWith("/read") ? ".verse-he, .verse-en" : "main", {
      // searchVerses retries Sefaria's search-wrapper 5x (~60s) before the
      // page can render during an upstream outage — allow for it.
      timeout: pathname.startsWith("/search") ? 90000 : 60000,
    })
    .catch(() => console.error(`::error::${name}-${viewport.label}: content selector never appeared`));
  await page.waitForTimeout(1200); // fonts, hero orb, first paint settle
  await page.screenshot({
    path: path.join(outDir, `${name}-${viewport.label}.png`),
    fullPage: Boolean(readerFullPage(name)),
  });
  return { page, response };
}

function readerFullPage(name) {
  return name.startsWith("read-");
}

const VIEWPORTS = [
  { width: 1440, height: 900, label: "desktop" },
  { width: 412, height: 915, label: "mobile" },
];

for (const { path: pathname, name, reader } of PAGES) {
  for (const viewport of VIEWPORTS) {
    try {
      const { page, response } = await shoot(pathname, name, viewport);
      console.log(`captured ${name}-${viewport.label}.png (HTTP ${response?.status()})`);
      if (reader) {
        const text = await page.locator("article").innerText();
        const tagLeak = /<\/?(sup|sub|span|i|b|em|strong|br|p|div|script|style|a)(\s[^>]*)?>/i.test(text);
        ok(`${name}/${viewport.label}: no tag-shaped substrings in rendered text`, !tagLeak);
        const entityLeak = /&(lt|gt|amp|quot|#\d+);/.test(text);
        ok(`${name}/${viewport.label}: no undecoded entity artifacts`, !entityLeak);
        const heDir = await page.locator(".verse-he").first().getAttribute("dir");
        const enDir = await page.locator(".verse-en").first().getAttribute("dir");
        ok(`${name}/${viewport.label}: Hebrew paragraph dir=rtl`, heDir === "rtl");
        ok(`${name}/${viewport.label}: English paragraph dir=ltr`, enDir === "ltr");
        // Hebrew glyphs actually painted (not tofu boxes is not detectable, but the
        // characters must be present in the DOM).
        const heText = await page.locator(".verse-he").first().innerText();
        ok(`${name}/${viewport.label}: Hebrew text present`, /[\u0590-\u05FF]/.test(heText));
      }
      await page.close();
    } catch (e) {
      failures += 1;
      console.error(`✗ FAILED ${name}-${viewport.label}: ${e.message}`);
    }
  }
}

// Capacitor-shell simulation (Android WebView approximation) — mobile viewport
// with the native-platform global set before any script runs.
const CAPACITOR_INIT = () => {
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => "android",
    Plugins: {},
  };
};

for (const { path: pathname, name } of PAGES) {
  try {
    const { page } = await shoot(pathname, name, { width: 412, height: 915, label: "capacitor" }, CAPACITOR_INIT);
    console.log(`captured ${name}-capacitor.png`);
    await page.waitForSelector('[data-testid="native-bottomnav"]', { timeout: 10000 });
    ok(`${name}/capacitor: native bottom navigation rendered`, true);
    const topbar = await page.locator('[data-testid="native-topbar"]').count();
    ok(`${name}/capacitor: native top app bar rendered`, topbar === 1);
    const siteChromeVisible = await page.evaluate(() => {
      const el = document.querySelector(".site-chrome");
      return el ? getComputedStyle(el).display !== "none" : false;
    });
    ok(`${name}/capacitor: website header/footer hidden`, !siteChromeVisible);
    if (name.startsWith("read-")) {
      // aria-label is "Đọc tập trung, ẩn toàn bộ giao diện" — match case-insensitively.
      const focusBtn = page.getByRole("button", { name: /tập trung/i });
      ok(`${name}/capacitor: distraction-free toggle present`, (await focusBtn.count()) === 1);
    }
    await page.close();
  } catch (e) {
    failures += 1;
    console.error(`✗ FAILED ${name}-capacitor: ${e.message}`);
  }
}

// Drawer interaction check (capacitor simulation only).
{
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  await context.addInitScript(CAPACITOR_INIT);
  const page = await context.newPage();
  try {
    await page.goto(base + "/", { waitUntil: "networkidle", timeout: 90000 });
    await page.getByRole("button", { name: "Mở menu điều hướng" }).click();
    await page.waitForSelector("#native-drawer", { timeout: 5000 });
    await page.screenshot({ path: path.join(outDir, "home-capacitor-drawer.png") });
    const drawerLinks = await page.locator("#native-drawer a").count();
    ok("capacitor/drawer: drawer opens with destinations", drawerLinks >= 8);
    await page.keyboard.press("Escape");
    await page.waitForSelector("#native-drawer", { state: "detached", timeout: 5000 });
    ok("capacitor/drawer: Escape closes the drawer", true);
  } catch (e) {
    failures += 1;
    console.error(`✗ FAILED capacitor/drawer: ${e.message}`);
  }
  await context.close();
}

await browser.close();

if (failures > 0) {
  console.error(`\n${failures} assertion(s) failed — see log above.`);
  process.exit(1);
}
console.log(`\nAll visual assertions passed. Screenshots in ${outDir}`);
