#!/usr/bin/env node
/*
 * Captures the Chrome Web Store screenshots from the real, unpacked production build.
 *
 *   npm run build
 *   node scripts/capture-store-screenshots.mjs
 *
 * 1. Builds a neutral demo workspace with Asterfold's own repository code (tests/storeDemoSeed.test.ts).
 * 2. Loads .output/chrome-mv3 into a fresh Chromium profile and moves the demo in through the
 *    regular welcome screen, exactly as a person restoring a backup would.
 * 3. Captures each scene at 2x and sets it under a short caption on a 1280×800 canvas.
 *    The product area is an unedited capture of the running extension; only the caption band is added.
 *
 * Set ASTERFOLD_CHROMIUM_PATH to a Chromium or Chrome for Testing binary: branded Google Chrome
 * ignores --load-extension. Site icons are loaded from the demo sites, so run it online.
 */
/* global document, Image, window, DataTransfer, DragEvent, File -- these run inside the captured pages */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const root = resolve(".");
const extensionPath = resolve(process.env.ASTERFOLD_EXTENSION_PATH ?? ".output/chrome-mv3");
const outDir = resolve(process.env.STORE_SCREENSHOT_DIR ?? "store-assets/screenshots");
const promoDir = resolve(process.env.STORE_PROMO_DIR ?? "store-assets/promo");
const rawDir = process.env.STORE_RAW_DIR ? resolve(process.env.STORE_RAW_DIR) : null;
const size = { width: 1280, height: 800 };

const SCENES = [
  { file: "01-workspace-1280x800.png", title: "Your bookmarks on glass, in every new tab", body: "Pages and Boards of the sites you use most. No account, no permissions." },
  { file: "02-import-1280x800.png", title: "Drop a file, get your boards", body: "Bookmarks from Chrome, Arc, Toby, OneTab or Markdown. Later, only new links are added." },
  { file: "03-styles-1280x800.png", title: "Six ready styles, one click", body: "Wallpaper, glass and accent colour change together. Or use your own photo." },
  { file: "04-search-1280x800.png", title: "Find any link in a keystroke", body: "Press Ctrl+K (⌘K on Mac) and type a few letters." },
  { file: "05-privacy-1280x800.png", title: "Private by design", body: "No permissions, no tracking, no cloud. Privacy Mode hides titles from onlookers." },
];

function browserPath() {
  const candidates = [process.env.ASTERFOLD_CHROMIUM_PATH, chromium.executablePath()].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error("Chromium is missing. Set ASTERFOLD_CHROMIUM_PATH to Chromium or Chrome for Testing.");
  return found;
}

async function extensionWorker(context) {
  return context.serviceWorkers().find((worker) => worker.url().startsWith("chrome-extension://"))
    ?? context.waitForEvent("serviceworker", { predicate: (worker) => worker.url().startsWith("chrome-extension://"), timeout: 20_000 });
}

/** Drops a file on the window, as a person dragging it from the desktop would. */
async function dropFile(page, type, name, text) {
  await page.evaluate(({ type, name, text }) => {
    const data = new DataTransfer();
    data.items.add(new File([text], name));
    window.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
  }, { type, name, text });
}

async function setWallpaper(page, name) {
  await page.locator(".launcher-trigger").click();
  await page.getByRole("menuitem", { name: /settings/iu }).click();
  await page.locator(".settings-modal").waitFor();
  await page.locator(".settings-modal").getByRole("button", { name }).first().click();
  await settle(page, 500);
  await page.keyboard.press("Escape");
  await page.locator(".settings-modal").waitFor({ state: "detached" });
  await page.mouse.move(1270, 790);
  await page.locator(".toast").first().waitFor({ state: "detached", timeout: 10_000 }).catch(() => undefined);
  await settle(page, 700);
}

/** A small file in the format browsers export, with folders that become Boards. */
function browserExport() {
  const folders = { Research: 14, Recipes: 9, "Home office": 11, Music: 8, Travel: 12 };
  const lists = Object.entries(folders).map(([folder, count]) => `<DT><H3>${folder}</H3><DL><p>${Array.from({ length: count }, (_, index) => `<DT><A HREF="https://example.com/${encodeURIComponent(folder)}/${index}">${folder} ${index + 1}</A>`).join("")}</DL><p>`);
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p>${lists.join("")}</DL><p>`;
}

async function settle(page, ms = 600) {
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(ms);
}

async function compose(context, raw, scene) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  // Several captures of the same screen are shown side by side as slanted slices.
  const shots = [raw].flat().map((buffer) => `data:image/png;base64,${buffer.toString("base64")}`);
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:1280px;height:800px;overflow:hidden}
    body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",sans-serif;color:#f4f5fb;
      background:#0b0d1f}
    .glow{position:absolute;inset:-90px;width:1460px;height:980px;object-fit:cover;filter:blur(60px) saturate(1.25) brightness(.85)}
    .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgb(8 9 20 / .62),rgb(8 9 20 / .18) 60%)}
    header{position:absolute;left:96px;right:96px;top:34px}
    h1{margin:0;font-size:36px;line-height:1.15;font-weight:700;letter-spacing:-.02em}
    p{margin:8px 0 0;font-size:17px;line-height:1.4;color:#dfe2f2}
    figure{position:absolute;left:96px;top:150px;margin:0;width:1088px;height:680px;border-radius:16px;overflow:hidden;
      box-shadow:0 30px 80px rgb(0 0 0 / .55),0 0 0 1px rgb(255 255 255 / .10)}
    figure img{position:absolute;inset:0;display:block;width:1088px;height:680px}
  </style></head><body>
    <img class="glow" alt=""><div class="shade"></div>
    <header><h1></h1><p></p></header>
    <figure></figure>
  </body></html>`);
  await page.evaluate(({ shots, title, body }) => {
    document.querySelector("h1").textContent = title;
    document.querySelector("p").textContent = body;
    document.querySelector(".glow").src = shots[0];
    const step = 100 / shots.length;
    const slant = shots.length > 1 ? 5 : 0;
    shots.forEach((shot, index) => {
      const image = document.createElement("img");
      image.src = shot;
      const left = index * step;
      const right = index === shots.length - 1 ? 110 : left + step;
      const start = index === 0 ? -10 : left;
      image.style.clipPath = `polygon(${start + slant}% 0, ${right + slant}% 0, ${right - slant}% 100%, ${start - slant}% 100%)`;
      if (shots.length === 1) image.style.clipPath = "none";
      document.querySelector("figure").append(image);
    });
    return Promise.all([...document.images].map((image) => image.decode()));
  }, { shots, title: scene.title, body: scene.body });
  const output = join(outDir, scene.file);
  await page.screenshot({ path: output });
  await page.close();
  console.log(`wrote ${output}`);
}

const MARK = `<g fill="#ffffff"><path d="M32 3 41 24 35 29 28 24Z"/><path d="m61 32-21 9-5-6 5-7Z"/><path d="m32 61-9-21 6-5 7 5Z"/><path d="M3 32 24 23l5 6-5 7Z"/></g><path d="m32 28 4 4-4 4-4-4Z" fill="#141733"/>`;
const FONT = `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif`;

function escapeXml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** Editable promo sources: vector text and mark over one embedded, unedited capture of the workspace. */
function marqueeSvg(capture) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="560" viewBox="0 0 1400 560">
  <defs>
    <radialGradient id="bg" cx="18%" cy="0%" r="120%"><stop offset="0" stop-color="#2a2f6b"/><stop offset=".46" stop-color="#141733"/><stop offset="1" stop-color="#0b0d1f"/></radialGradient>
    <clipPath id="shot"><rect x="600" y="64" width="880" height="550" rx="18"/></clipPath>
  </defs>
  <rect width="1400" height="560" fill="url(#bg)"/>
  <rect x="600" y="64" width="880" height="550" rx="18" fill="#000" opacity=".45" transform="translate(0 18)"/>
  <image href="${capture}" x="600" y="64" width="880" height="550" preserveAspectRatio="xMinYMin slice" clip-path="url(#shot)"/>
  <rect x="600.5" y="64.5" width="879" height="549" rx="18" fill="none" stroke="#ffffff" stroke-opacity=".12"/>
  <g transform="translate(88 150) scale(1.05)">${MARK}</g>
  <text x="86" y="300" fill="#f4f5fb" font-family="${FONT}" font-size="66" font-weight="700" letter-spacing="-1.5">Asterfold</text>
  <text x="88" y="352" fill="#e4e6f6" font-family="${FONT}" font-size="27" font-weight="500">${escapeXml("Your bookmarks on glass boards")}</text>
  <text x="88" y="396" fill="#b9bdda" font-family="${FONT}" font-size="19">${escapeXml("No account. No tracking. No permissions.")}</text>
</svg>
`;
}

function smallPromoSvg(capture) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="280" viewBox="0 0 440 280">
  <defs>
    <radialGradient id="bg" cx="10%" cy="0%" r="130%"><stop offset="0" stop-color="#2a2f6b"/><stop offset=".5" stop-color="#141733"/><stop offset="1" stop-color="#0b0d1f"/></radialGradient>
    <clipPath id="shot"><rect x="226" y="40" width="260" height="270" rx="14"/></clipPath>
  </defs>
  <rect width="440" height="280" fill="url(#bg)"/>
  <image href="${capture}" x="200" y="12" width="704" height="440" preserveAspectRatio="xMinYMin slice" clip-path="url(#shot)"/>
  <rect x="226.5" y="40.5" width="259" height="269" rx="14" fill="none" stroke="#ffffff" stroke-opacity=".14"/>
  <g transform="translate(26 70) scale(.6)">${MARK}</g>
  <text x="24" y="150" fill="#f4f5fb" font-family="${FONT}" font-size="38" font-weight="700" letter-spacing="-.8">Asterfold</text>
  <text x="26" y="180" fill="#e4e6f6" font-family="${FONT}" font-size="16" font-weight="500">${escapeXml("Bookmarks on")}</text>
  <text x="26" y="201" fill="#e4e6f6" font-family="${FONT}" font-size="16" font-weight="500">${escapeXml("every new tab")}</text>
</svg>
`;
}

async function renderPromo(context, svg, sourcePath, pngPath, width, height) {
  await writeFile(sourcePath, svg, "utf8");
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b0d1f">${svg}</body></html>`);
  await page.locator("svg image").evaluateAll((images) => Promise.all(images.map((image) => new Promise((done) => {
    const probe = new Image();
    probe.onload = done;
    probe.onerror = done;
    probe.src = image.getAttribute("href");
  }))));
  await page.waitForTimeout(200);
  await page.screenshot({ path: pngPath, clip: { x: 0, y: 0, width, height } });
  await page.close();
  console.log(`wrote ${pngPath}`);
}

async function main() {
  if (!existsSync(join(extensionPath, "manifest.json"))) throw new Error(`Build the extension first: ${extensionPath} has no manifest.json`);
  const work = await mkdtemp(join(tmpdir(), "asterfold-store-"));
  const seed = join(work, "demo-backup.json");
  execFileSync("npx", ["vitest", "run", "tests/storeDemoSeed.test.ts"], { cwd: root, env: { ...process.env, STORE_SEED_OUT: seed }, stdio: "inherit" });
  if (!existsSync(seed)) throw new Error("Demo workspace was not generated");
  await mkdir(outDir, { recursive: true });
  if (rawDir) await mkdir(rawDir, { recursive: true });

  const context = await chromium.launchPersistentContext(join(work, "profile"), {
    executablePath: browserPath(),
    headless: false,
    viewport: size,
    deviceScaleFactor: 2,
    locale: "en-US",
    args: [
      "--headless=new",
      "--no-sandbox",
      "--disable-crash-reporter",
      "--hide-scrollbars",
      "--lang=en-US",
      "--disable-features=DisableLoadExtensionCommandLineSwitch",
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });

  const raws = new Map();
  const capture = async (page, file) => {
    const buffer = await page.screenshot();
    raws.set(file, buffer);
    if (rawDir) await writeFile(join(rawDir, file), buffer);
  };

  try {
    const worker = await extensionWorker(context);
    const extensionId = new URL(worker.url()).hostname;
    // Close the welcome tab Chrome opened on install; the capture drives its own tab.
    await delay(800);
    const page = await context.newPage();
    for (const other of context.pages()) if (other !== page) await other.close();
    await page.goto(`chrome-extension://${extensionId}/newtab.html`);

    // Welcome screen, as a new user sees it, with the appearance a person would pick there.
    await page.locator(".onboarding-tile").first().waitFor();
    await page.locator(".onboarding-walls").getByRole("radio", { name: /dusk/iu }).click();
    await settle(page, 900);
    if (rawDir) await writeFile(join(rawDir, "welcome.png"), await page.screenshot());

    // Move the demo workspace in through the backup option of the same screen.
    await page.locator(".onboarding-walls").getByRole("radio", { name: /quiet aurora/iu }).click();
    await dropFile(page, "drop", "asterfold-backup.json", await readFile(seed, "utf8"));
    await page.locator(".onboarding-status.is-ready").waitFor();
    await page.locator(".onboarding-open").click();
    await page.locator(".onboarding-modal").waitFor({ state: "detached" });
    const tour = page.getByTestId("guide-tour");
    // The first-run tips arrive a moment later; end them the way a person would.
    if (await tour.waitFor({ timeout: 6_000 }).then(() => true, () => false)) {
      await page.keyboard.press("Escape");
      await tour.waitFor({ state: "detached" });
    }
    await page.mouse.move(1270, 790);
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await settle(page, 2500);
    await capture(page, SCENES[0].file);

    // Dropping a browser export on the tab: the preview over the workspace, then cancelled.
    await dropFile(page, "drop", "bookmarks.html", browserExport());
    await page.getByRole("dialog").getByRole("button", { name: /^(create|merge)$/iu }).waitFor();
    await settle(page, 900);
    await capture(page, SCENES[1].file);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });

    // Search.
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").first().waitFor();
    await page.keyboard.type("go", { delay: 60 });
    await settle(page, 900);
    await capture(page, SCENES[3].file);
    await page.keyboard.press("Escape");
    await settle(page, 400);

    // The same workspace in other built-in styles, switched in Settings.
    const styles = [raws.get(SCENES[0].file)];
    for (const name of [/blue mesh/iu, /dusk/iu]) {
      await setWallpaper(page, name);
      styles.push(await page.screenshot());
    }
    raws.set(SCENES[2].file, styles);
    await setWallpaper(page, /quiet aurora/iu);

    // Privacy Mode from the Asterfold menu, then the workspace with titles hidden.
    await page.locator(".launcher-trigger").click();
    await page.getByRole("menuitemcheckbox", { name: /privacy mode/iu }).click();
    await page.mouse.move(1270, 790);
    await page.locator(".toast").first().waitFor({ state: "detached", timeout: 15_000 }).catch(() => undefined);
    await settle(page, 900);
    await capture(page, SCENES[4].file);
  } finally {
    await context.close();
  }

  const composer = await chromium.launch({ executablePath: browserPath(), headless: true });
  const composeContext = await composer.newContext({ viewport: size, deviceScaleFactor: 1 });
  try {
    for (const scene of SCENES) {
      const raw = raws.get(scene.file);
      if (raw) await compose(composeContext, raw, scene);
      else console.warn(`skipped ${scene.file}: not captured`);
    }
    const workspace = raws.get(SCENES[0].file);
    if (workspace && promoDir) {
      // A 1920×1200 JPEG keeps the editable SVG sources small; the tiles show it at about 1×.
      const shrink = await composer.newContext({ viewport: size, deviceScaleFactor: 1.5 });
      const shrinkPage = await shrink.newPage();
      await shrinkPage.setContent(`<!doctype html><body style="margin:0"><img style="display:block;width:1280px;height:800px" src="data:image/png;base64,${workspace.toString("base64")}"></body>`);
      await shrinkPage.locator("img").evaluate((img) => img.decode());
      const jpeg = await shrinkPage.screenshot({ type: "jpeg", quality: 82 });
      await shrink.close();
      const capture = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
      await mkdir(promoDir, { recursive: true });
      await renderPromo(composeContext, marqueeSvg(capture), join(promoDir, "marquee-source.svg"), join(promoDir, "marquee-1400x560.png"), 1400, 560);
      await renderPromo(composeContext, smallPromoSvg(capture), join(promoDir, "small-promo-source.svg"), join(promoDir, "small-promo-440x280.png"), 440, 280);
    }
  } finally {
    await composer.close();
    await rm(work, { recursive: true, force: true });
  }
}

await main();
