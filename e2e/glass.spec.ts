import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from "@playwright/test";

/*
 * Main-screen glass measured in real pixels of the unpacked MV3 extension.
 * Transmission T = how much of the canvas behind a board reaches the screen, measured by
 * rendering the same board over a solid black and a solid white canvas:
 *   T = (board over white − board over black) / (white − black), 0 = opaque, 1 = clear.
 * The sample is the empty lower part of a board, so text and icons do not take part.
 * Visibility V = (board over white − board over black) / their mean: how strongly the background
 * modulates the board relative to its own brightness, so light and dark themes can be compared.
 */

const extensionPath = resolve(process.env.ASTERFOLD_EXTENSION_PATH ?? ".output/chrome-mv3");
const knownBrowserPaths = [
  process.env.ASTERFOLD_CHROMIUM_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].filter((value): value is string => Boolean(value));

type Tier = "quality" | "balanced" | "compatibility" | "software";
type Theme = Record<string, unknown>;

function browserPath(): string {
  if (process.env.ASTERFOLD_CHROMIUM_PATH && existsSync(process.env.ASTERFOLD_CHROMIUM_PATH)) return process.env.ASTERFOLD_CHROMIUM_PATH;
  try {
    const pwPath = chromium.executablePath();
    if (pwPath && existsSync(pwPath)) return pwPath;
  } catch {
    // fallback
  }
  const found = knownBrowserPaths.find(existsSync);
  if (!found) throw new Error("Chromium is missing. Set ASTERFOLD_CHROMIUM_PATH.");
  return found;
}

async function extensionWorker(context: BrowserContext): Promise<Worker> {
  return context.serviceWorkers().find((candidate) => candidate.url().startsWith("chrome-extension://"))
    ?? context.waitForEvent("serviceworker", { predicate: (candidate) => candidate.url().startsWith("chrome-extension://"), timeout: 15_000 });
}

async function seedTheme(page: Page, theme: Theme): Promise<void> {
  await page.evaluate(async (patch) => {
    const request = indexedDB.open("asterfold");
    const database = await new Promise<IDBDatabase>((resolvePromise, reject) => {
      request.onsuccess = () => resolvePromise(request.result);
      request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB"));
    });
    const transaction = database.transaction(["boards", "bookmarks", "settings"], "readwrite");
    const settingsStore = transaction.objectStore("settings");
    const settings = await new Promise<Record<string, unknown> & { activePageId: string; theme: Record<string, unknown> }>((resolvePromise, reject) => {
      const get = settingsStore.get("app");
      get.onsuccess = () => resolvePromise(get.result as Record<string, unknown> & { activePageId: string; theme: Record<string, unknown> });
      get.onerror = () => reject(get.error ?? new Error("Unable to read settings"));
    });
    const timestamp = new Date().toISOString();
    transaction.objectStore("boards").clear();
    transaction.objectStore("bookmarks").clear();
    for (let index = 0; index < 2; index += 1) {
      const boardId = `glass-board-${String(index)}`;
      transaction.objectStore("boards").put({ id: boardId, userId: null, pageId: settings.activePageId, title: `Glass ${String(index + 1)}`, icon: null, accent: null, position: `b${String(index)}`, collapsed: false, layout: "grid", bookmarkColumns: 1, gridColumn: index * 6 + 1, gridRow: 0, gridSpan: 6, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1 });
      const url = `https://example.com/glass/${String(index)}`;
      transaction.objectStore("bookmarks").put({ id: `glass-bookmark-${String(index)}`, userId: null, boardId, title: "Example", url, normalizedUrl: url, hostname: "example.com", description: null, faviconUrl: null, customIcon: null, position: "m0", openMode: "new-tab", pinned: false, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1 });
    }
    settingsStore.put({ ...settings, locale: "en", onboardingComplete: true, workspaceRows: 1, workspaceLayoutMode: "auto", workspaceAlignment: "center", theme: { ...settings.theme, wallpaperDim: 0, wallpaperBlur: 0, wallpaperSaturation: 1, lowPowerMode: false, ...patch }, updatedAt: timestamp });
    await new Promise<void>((resolvePromise, reject) => {
      transaction.oncomplete = () => resolvePromise();
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to seed glass fixture"));
    });
    database.close();
  }, theme);
  await page.reload();
  await expect(page.locator(".board")).toHaveCount(2);
  await page.waitForTimeout(350);
}

/** Mean luminance of the empty lower part of the first board, decoded from a real screenshot. */
async function boardLuminance(page: Page, decoder: Page): Promise<number> {
  const box = await page.locator(".board").first().boundingBox();
  if (!box) throw new Error("Board is not visible");
  const clip = { x: Math.round(box.x + 16), y: Math.round(box.y + box.height * 0.6), width: Math.round(box.width - 32), height: Math.max(8, Math.round(box.height * 0.3)) };
  const png = await page.screenshot({ clip });
  return decoder.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2D canvas unavailable");
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let total = 0;
    for (let index = 0; index < data.length; index += 4) total += 0.2126 * (data[index] ?? 0) + 0.7152 * (data[index + 1] ?? 0) + 0.0722 * (data[index + 2] ?? 0);
    return total / (data.length / 4);
  }, png.toString("base64"));
}

// Black and white canvases would each get their own contrast cap (--board-clear-max), so the
// tint mechanics are measured with the cap pinned to its global value; the cap is tested below.
const UNCAPPED = "html { --board-clear-max: .6 !important; }";

async function glass(page: Page, decoder: Page, theme: Theme): Promise<{ T: number; V: number }> {
  await seedTheme(page, { ...theme, backgroundMode: "solid", canvas: "#000000" });
  await page.addStyleTag({ content: UNCAPPED });
  const overBlack = await boardLuminance(page, decoder);
  await seedTheme(page, { ...theme, backgroundMode: "solid", canvas: "#ffffff" });
  await page.addStyleTag({ content: UNCAPPED });
  const overWhite = await boardLuminance(page, decoder);
  return { T: (overWhite - overBlack) / 255, V: (overWhite - overBlack) / Math.max(1, (overWhite + overBlack) / 2) };
}

async function transmission(page: Page, decoder: Page, theme: Theme): Promise<number> {
  return (await glass(page, decoder, theme)).T;
}

test("main-screen boards follow the glass settings in every rendering tier", async () => {
  test.setTimeout(240_000);
  expect(existsSync(join(extensionPath, "manifest.json"))).toBe(true);
  const context = await chromium.launchPersistentContext(join(tmpdir(), `asterfold-glass-${String(Date.now())}`), {
    executablePath: browserPath(), headless: false,
    args: ["--headless=new", "--no-sandbox", "--disable-crash-reporter", "--disable-features=DisableLoadExtensionCommandLineSwitch", `--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = await extensionWorker(context);
    const page = await context.newPage();
    const decoder = await context.newPage();
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`chrome-extension://${new URL(worker.url()).hostname}/newtab.html`);

    for (const mode of ["light", "dark"] as const) {
      const measure = (performanceMode: Tier, surfaceOpacity: number, glassVariant: "regular" | "clear" = "regular"): Promise<number> =>
        transmission(page, decoder, { mode, performanceMode, surfaceOpacity, glassVariant, blur: 16 });

      // Quality and Balanced: the Glass transparency setting is what reaches the screen.
      const quality = await measure("quality", 0.6);
      expect.soft(quality, `${mode} quality`).toBeGreaterThan(0.34);
      expect.soft(await measure("balanced", 0.6), `${mode} balanced`).toBeGreaterThan(0.34);
      expect.soft(await measure("quality", 0.45), `${mode} quality follows the slider`).toBeGreaterThan(quality + 0.06);
      expect.soft(await measure("quality", 0.7), `${mode} quality follows the slider down`).toBeLessThan(quality - 0.06);
      // Clear is a lighter tint than Regular, not only a different sheen.
      expect.soft(await measure("quality", 0.6, "clear"), `${mode} clear vs regular`).toBeGreaterThan(quality + 0.05);

      // Smooth glass: translucent without live blur, still driven by the setting, and never
      // more transparent than Maximum quality at the same setting.
      const smoothOpaque = await measure("compatibility", 0.8);
      const smoothClear = await measure("compatibility", 0.4);
      expect.soft(smoothOpaque, `${mode} smooth glass stays translucent`).toBeGreaterThan(0.05);
      expect.soft(smoothClear, `${mode} smooth glass follows the slider`).toBeGreaterThan(smoothOpaque + 0.1);
      expect.soft(await measure("compatibility", 0.6), `${mode} smooth glass ≤ quality`).toBeLessThanOrEqual(quality + 0.02);

      // Lightweight (software tier): plain alpha blending, more tint than Smooth glass, still
      // following the slider — no live blur, so it stays cheap on PCs without a GPU.
      const lightweight = await measure("software", 0.4);
      expect.soft(lightweight, `${mode} lightweight stays translucent`).toBeGreaterThan(0.05);
      expect.soft(lightweight, `${mode} lightweight ≤ smooth glass`).toBeLessThanOrEqual(smoothClear + 0.02);
      expect.soft(await measure("software", 0.8), `${mode} lightweight follows the slider`).toBeLessThan(lightweight - 0.05);

      // Glass transparency at 0% is the explicit, in-app way to get solid boards in every tier,
      // whatever the glass style.
      for (const performanceMode of ["quality", "compatibility", "software"] as const) {
        expect.soft(await measure(performanceMode, 1), `${mode} ${performanceMode} at 0% transparency`).toBeLessThan(0.01);
      }
      expect.soft(await measure("quality", 1, "clear"), `${mode} clear at 0% transparency`).toBeLessThan(0.01);

      // OS-level transparency and contrast requests win over every translucent tier.
      const client = await context.newCDPSession(page);
      for (const feature of [{ name: "prefers-reduced-transparency", value: "reduce" }, { name: "prefers-contrast", value: "more" }]) {
        await client.send("Emulation.setEmulatedMedia", { features: [feature] });
        for (const performanceMode of ["quality", "balanced", "compatibility"] as const) {
          expect.soft(await measure(performanceMode, 0.2), `${mode} ${performanceMode} with ${feature.name}`).toBeLessThan(0.01);
        }
      }
      await client.send("Emulation.setEmulatedMedia", { features: [] });
      await client.detach();
    }

    // The same setting reads comparably in both themes: a white tint hides the background far
    // more than a dark one at equal alpha, so the light theme must not look like a solid card.
    for (const performanceMode of ["quality", "compatibility", "software"] as const) {
      const light = await glass(page, decoder, { mode: "light", performanceMode, surfaceOpacity: 0.6, blur: 16 });
      const dark = await glass(page, decoder, { mode: "dark", performanceMode, surfaceOpacity: 0.6, blur: 16 });
      // 3.6.4 measured 0.38–0.44 here. The light boost is bounded by the 60% contrast cap, so the
      // gate is "clearly comparable", not equal.
      expect.soft(light.V / dark.V, `${performanceMode} light/dark visibility`).toBeGreaterThan(0.5);
    }

    // Over a known background in the opposite range (black under the light theme, white under the
    // dark theme) the board keeps AA contrast for its text at the top of the slider.
    const lin = (value: number): number => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    for (const [mode, canvas, text, performanceMode] of [["light", "#000000", 0.0103, "quality"], ["light", "#000000", 0.0103, "software"], ["dark", "#ffffff", 0.913, "software"], ["dark", "#ffffff", 0.913, "quality"]] as const) {
      await seedTheme(page, { mode, performanceMode, surfaceOpacity: 0.4, blur: 16, backgroundMode: "solid", canvas });
      expect.soft(ratio(lin(await boardLuminance(page, decoder)), text), `${mode} ${performanceMode} text over ${canvas}`).toBeGreaterThanOrEqual(4.5);
    }

    // Clear keeps responding right up to the slider's 60% top (no inert band below it).
    for (const mode of ["light", "dark"] as const) {
      const near = await transmission(page, decoder, { mode, performanceMode: "quality", surfaceOpacity: 0.48, glassVariant: "clear", blur: 16 });
      const top = await transmission(page, decoder, { mode, performanceMode: "quality", surfaceOpacity: 0.4, glassVariant: "clear", blur: 16 });
      expect.soft(top, `${mode} clear between 52% and 60%`).toBeGreaterThan(near + 0.01);
    }

    // An uploaded bright wallpaper is sampled, so dark-theme text keeps AA at the slider's top.
    await seedTheme(page, { mode: "dark", performanceMode: "quality", surfaceOpacity: 0.4, blur: 16, wallpaperDim: 0, backgroundMode: "wallpaper", wallpaperId: "builtin-aurora" });
    const white = await decoder.evaluate(async () => {
      const canvas = new OffscreenCanvas(1920, 1080);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("2D canvas unavailable");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 1920, 1080);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
    });
    await page.locator(".launcher-trigger").click();
    await page.getByRole("menuitem", { name: /settings/iu }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[type="file"][accept*=".webp"]').setInputFiles({ name: "white.png", mimeType: "image/png", buffer: Buffer.from(white, "base64") });
    await expect(dialog.getByText(/1920 × 1080/u)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.waitForTimeout(600);
    expect.soft(ratio(lin(await boardLuminance(page, decoder)), 0.913), "dark quality text over an uploaded white wallpaper").toBeGreaterThanOrEqual(4.5);

    // Solid and gradient backgrounds keep live backdrop-filter in quality/balanced (no frost copy).
    for (const [performanceMode, pattern] of [["quality", /blur\(16px\)/u], ["balanced", /blur\(8px\)/u], ["compatibility", /^none$/u], ["software", /^none$/u]] as const) {
      await seedTheme(page, { mode: "light", performanceMode, blur: 16, backgroundMode: "solid", canvas: "#3a506b" });
      await expect(page.locator("html"), `solid ${performanceMode}`).not.toHaveAttribute("data-frost", "on");
      expect(await page.locator(".board").first().evaluate((element) => getComputedStyle(element, "::before").backdropFilter), `solid ${performanceMode}`).toMatch(pattern);
    }
    await seedTheme(page, { mode: "dark", performanceMode: "quality", blur: 16, backgroundMode: "gradient" });
    await expect(page.locator("html"), "gradient quality").not.toHaveAttribute("data-frost", "on");
    expect(await page.locator(".board").first().evaluate((element) => getComputedStyle(element, "::before").backdropFilter), "gradient quality").toMatch(/blur\(16px\)/u);

    // Over a wallpaper image, ALL tiers paint a pre-blurred copy under the tint with backdrop-filter: none:
    // quality and balanced use a full-box blob: copy; Smooth glass and Lightweight use the cached WebP copy.
    for (const mode of ["light", "dark"] as const) {
      for (const performanceMode of ["quality", "balanced", "compatibility", "software"] as const) {
        const lowTier = performanceMode === "compatibility" || performanceMode === "software";
        await seedTheme(page, { mode, performanceMode, lowPowerMode: lowTier, surfaceOpacity: 0.5, blur: 16, backgroundMode: "wallpaper", wallpaperId: "builtin-aurora" });
        await expect(page.locator("html"), `${mode} ${performanceMode}`).toHaveAttribute("data-frost", "on");
        await expect(page.locator("html"), `${mode} ${performanceMode} settled`).not.toHaveAttribute("data-asterfold-entering", "true");
        await expect.poll(() => page.locator(".board").nth(1).evaluate((element) => (element as HTMLElement).style.getPropertyValue("--frost-bx")), { timeout: 5_000 }).not.toBe("");
        const frost = await page.locator(".board").nth(1).evaluate((element) => {
          const style = getComputedStyle(element, "::before");
          return { image: style.backgroundImage, filter: style.backdropFilter, offset: (element as HTMLElement).style.getPropertyValue("--frost-bx"), left: Math.round(element.getBoundingClientRect().left) };
        });
        expect(frost.image, `${mode} ${performanceMode}`).toContain(lowTier ? "data:image/webp;base64," : "blob:");
        expect(frost.filter, `${mode} ${performanceMode}`).toBe("none");
        expect(frost.offset, `${mode} ${performanceMode}`).toBe(`${String(frost.left)}px`);
      }
    }
    // The shadowed board never carries the blur itself (blur-bleed fix); its transform belongs to dnd-kit.
    await seedTheme(page, { mode: "light", performanceMode: "quality", blur: 0, backgroundMode: "wallpaper", wallpaperId: "builtin-aurora" });
    await expect(page.locator("html")).toHaveAttribute("data-frost", "on");
    expect(await page.locator(".board").first().evaluate((element) => getComputedStyle(element).backdropFilter)).toBe("none");
    expect(await page.locator(".board").first().evaluate((element) => getComputedStyle(element, "::before").backdropFilter)).toBe("none");
    // OS accessibility overrides still win over the frost copy over a wallpaper.
    const a11yClient = await context.newCDPSession(page);
    for (const feature of [
      { name: "prefers-reduced-transparency", value: "reduce" },
      { name: "prefers-contrast", value: "more" },
      { name: "forced-colors", value: "active" },
    ]) {
      await a11yClient.send("Emulation.setEmulatedMedia", { features: [feature] });
      await seedTheme(page, { mode: "dark", performanceMode: "quality", surfaceOpacity: 0.3, blur: 16, backgroundMode: "wallpaper", wallpaperId: "builtin-aurora" });
      await expect(page.locator("html"), feature.name).not.toHaveAttribute("data-frost", "on");
      expect(await page.locator(".board").first().evaluate((element) => getComputedStyle(element, "::before").backdropFilter), feature.name).toBe("none");
    }
    await a11yClient.send("Emulation.setEmulatedMedia", { features: [] });
    await a11yClient.detach();
    expect(failures).toEqual([]);
  } finally {
    await context.close();
  }
});

test("moving the pointer inside a board repaints nothing on the glass", async () => {
  // A pointer-following light that was repainted on every move left a lighter, hard-edged trail
  // along the pointer's path in Chrome on Windows. Once the hover state has settled, further moves
  // inside a board must not repaint any compositor layer, in the live-blur and the frosted tiers.
  const context = await chromium.launchPersistentContext(join(tmpdir(), `asterfold-pointer-${String(Date.now())}`), {
    executablePath: browserPath(), headless: false,
    args: ["--headless=new", "--no-sandbox", "--disable-crash-reporter", "--disable-features=DisableLoadExtensionCommandLineSwitch",
      // Report a mouse, as on a desktop, so hover-only styles apply on runners without one.
      "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
      `--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = await extensionWorker(context);
    const page = await context.newPage();
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`chrome-extension://${new URL(worker.url()).hostname}/newtab.html`);
    const cdp = await context.newCDPSession(page);
    let painted = 0;
    cdp.on("LayerTree.layerTreeDidChange", (event: { layers?: { paintCount: number }[] }) => {
      if (event.layers) painted = event.layers.reduce((sum, layer) => sum + layer.paintCount, 0);
    });
    for (const [mode, performanceMode] of [["light", "quality"], ["dark", "quality"], ["light", "compatibility"]] as const) {
      await seedTheme(page, { mode, performanceMode, surfaceOpacity: 0.6, blur: 16, backgroundMode: "wallpaper", wallpaperId: "builtin-aurora" });
      expect(await page.locator(".board__glare").count(), "no pointer highlight element").toBe(0);
      const box = await page.locator(".board").first().boundingBox();
      if (!box) throw new Error("Board is not visible");
      await page.mouse.move(2, 2);
      await expect(page.locator("html")).not.toHaveAttribute("data-asterfold-entering", "true");
      await cdp.send("LayerTree.enable");
      // Enter the empty lower part of the board and let the hover state (border) settle.
      await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.85, { steps: 3 });
      // Wait until the page is quiet (startup reveal, wallpaper, hover transitions and temporary layers all done).
      let settled = -1;
      let stableTicks = 0;
      for (let check = 0; check < 40 && stableTicks < 2; check += 1) {
        if (settled === painted) stableTicks += 1;
        else { settled = painted; stableTicks = 0; }
        await page.waitForTimeout(400);
      }
      expect(settled, "the page settles").toBe(painted);
      for (let step = 1; step <= 24; step += 1) {
        await page.mouse.move(box.x + box.width * (0.3 + step * 0.02), box.y + box.height * (0.85 - (step % 2) * 0.04));
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(300);
      expect(painted, `${mode} ${performanceMode}: no repaint while the pointer moves inside a board`).toBe(settled);
      await cdp.send("LayerTree.disable");
    }
    expect(failures).toEqual([]);
  } finally {
    await context.close();
  }
});

test("hovering a board does not bleed its border into the glass or repaint its shadow layer", async () => {
  const context = await chromium.launchPersistentContext(join(tmpdir(), `asterfold-hover-border-${String(Date.now())}`), {
    executablePath: browserPath(), headless: false,
    args: ["--headless=new", "--no-sandbox", "--disable-crash-reporter", "--disable-features=DisableLoadExtensionCommandLineSwitch",
      "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
      `--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = await extensionWorker(context);
    const page = await context.newPage();
    const decoder = await context.newPage();
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`chrome-extension://${new URL(worker.url()).hostname}/newtab.html`);

    const seedStretchedBoards = async (theme: Theme): Promise<void> => {
      await page.evaluate(async (patch) => {
        const request = indexedDB.open("asterfold");
        const database = await new Promise<IDBDatabase>((resolvePromise, reject) => {
          request.onsuccess = () => resolvePromise(request.result);
          request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB"));
        });
        const transaction = database.transaction(["boards", "bookmarks", "settings"], "readwrite");
        const settingsStore = transaction.objectStore("settings");
        const settings = await new Promise<Record<string, unknown> & { activePageId: string; theme: Record<string, unknown> }>((resolvePromise, reject) => {
          const get = settingsStore.get("app");
          get.onsuccess = () => resolvePromise(get.result as Record<string, unknown> & { activePageId: string; theme: Record<string, unknown> });
          get.onerror = () => reject(get.error ?? new Error("Unable to read settings"));
        });
        const timestamp = new Date().toISOString();
        transaction.objectStore("boards").clear();
        transaction.objectStore("bookmarks").clear();
        const counts = [12, 1, 12];
        for (let index = 0; index < counts.length; index += 1) {
          const boardId = `hover-board-${String(index)}`;
          transaction.objectStore("boards").put({ id: boardId, userId: null, pageId: settings.activePageId, title: `Hover ${String(index + 1)}`, icon: null, accent: null, position: `b${String(index)}`, collapsed: false, layout: "grid", bookmarkColumns: 1, gridColumn: index * 4 + 1, gridRow: 0, gridSpan: 4, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1 });
          for (let item = 0; item < (counts[index] ?? 0); item += 1) {
            const url = `https://example.com/hover/${String(index)}/${String(item)}`;
            transaction.objectStore("bookmarks").put({ id: `hover-bm-${String(index)}-${String(item)}`, userId: null, boardId, title: `Item ${String(item + 1)}`, url, normalizedUrl: url, hostname: "example.com", description: null, faviconUrl: null, customIcon: null, position: `m${String(item)}`, openMode: "new-tab", pinned: false, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1 });
          }
        }
        settingsStore.put({ ...settings, locale: "en", onboardingComplete: true, workspaceRows: 1, workspaceLayoutMode: "auto", workspaceAlignment: "center", theme: { ...settings.theme, wallpaperDim: 0, wallpaperBlur: 0, wallpaperSaturation: 1, lowPowerMode: false, ...patch }, updatedAt: timestamp });
        await new Promise<void>((resolvePromise, reject) => {
          transaction.oncomplete = () => resolvePromise();
          transaction.onerror = () => reject(transaction.error ?? new Error("Unable to seed hover fixture"));
        });
        database.close();
      }, theme);
      await page.reload();
      await expect(page.locator(".board")).toHaveCount(3);
      await page.waitForTimeout(1050);
    };

    const cdp = await context.newCDPSession(page);
    let latestLayers: { layerId: string; width: number; height: number; paintCount: number }[] = [];
    cdp.on("LayerTree.layerTreeDidChange", (event: { layers?: { layerId: string; width: number; height: number; paintCount: number }[] }) => {
      if (event.layers) latestLayers = event.layers;
    });
    await cdp.send("LayerTree.enable");

    for (const [mode, performanceMode, surfaceOpacity] of [
      ["dark", "quality", 0.7],
      ["dark", "quality", 0.92],
      ["light", "quality", 0.7],
      ["dark", "balanced", 0.7],
    ] as const) {
      await seedStretchedBoards({ mode, performanceMode, surfaceOpacity, blur: 16, backgroundMode: "wallpaper", wallpaperId: "builtin-aurora" });
      const board = page.locator(".board").nth(1);
      const box = await board.boundingBox();
      if (!box) throw new Error("Middle board is not visible");
      await page.mouse.move(2, 2);
      await page.waitForTimeout(260);
      await cdp.send("LayerTree.disable");
      await cdp.send("LayerTree.enable");
      const before = await page.screenshot();
      await expect.poll(() => latestLayers.length, { timeout: 5_000 }).toBeGreaterThan(0);
      const beforeLayers = latestLayers.map((layer) => ({ ...layer }));

      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.7);
      await page.waitForTimeout(300);
      const afterLayers = latestLayers.map((layer) => ({ ...layer }));
      const backdropLayerIds = new Set<string>();
      for (const layer of afterLayers) {
        const reasons = await cdp.send("LayerTree.compositingReasons", { layerId: layer.layerId }).catch(() => ({ compositingReasonIds: [] as string[] }));
        if (reasons.compositingReasonIds.includes("BackdropFilter")) backdropLayerIds.add(layer.layerId);
      }
      const after = await page.screenshot();

      // Interior glass must remain bit-exact while the outer 1px border visibly transitions.
      const stats = await decoder.evaluate(async ({ a, b, rect }) => {
        const load = async (base64: string) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const context2d = canvas.getContext("2d");
          if (!context2d) throw new Error("2D canvas unavailable");
          context2d.drawImage(bitmap, 0, 0);
          return { width: bitmap.width, height: bitmap.height, data: context2d.getImageData(0, 0, bitmap.width, bitmap.height).data };
        };
        const beforeImg = await load(a);
        const afterImg = await load(b);
        let interiorChanged = 0;
        let borderTopChanged = 0;
        const topY = Math.round(rect.y);
        for (let y = 0; y < beforeImg.height; y += 1) {
          for (let x = 0; x < beforeImg.width; x += 1) {
            const index = (y * beforeImg.width + x) * 4;
            const delta = Math.max(
              Math.abs((afterImg.data[index] ?? 0) - (beforeImg.data[index] ?? 0)),
              Math.abs((afterImg.data[index + 1] ?? 0) - (beforeImg.data[index + 1] ?? 0)),
              Math.abs((afterImg.data[index + 2] ?? 0) - (beforeImg.data[index + 2] ?? 0)),
            );
            if (delta === 0) continue;
            const inSides = x >= Math.ceil(rect.x + 2) && x <= Math.floor(rect.x + rect.width - 2)
              && y >= Math.round(rect.y + 80) && y <= Math.floor(rect.y + rect.height - 22);
            const inBottom = x >= Math.ceil(rect.x + 22) && x <= Math.floor(rect.x + rect.width - 22)
              && y >= Math.round(rect.y + 80) && y <= Math.floor(rect.y + rect.height - 2);
            if (inSides || inBottom) interiorChanged += 1;
            if (y === topY && x >= rect.x + 30 && x <= rect.x + rect.width - 30) borderTopChanged += 1;
          }
        }
        return { interiorChanged, borderTopChanged };
      }, { a: before.toString("base64"), b: after.toString("base64"), rect: box });
      expect.soft(stats.borderTopChanged, `${mode} ${performanceMode} op=${String(surfaceOpacity)}: hover border updates`).toBeGreaterThan(200);
      expect.soft(stats.interiorChanged, `${mode} ${performanceMode} op=${String(surfaceOpacity)}: zero interior glass bleed`).toBe(0);

      // Neither the shadow-expanded .board layer nor any BackdropFilter layer may repaint on hover.
      const repaintedGlassOrShadow = afterLayers.filter((layer) => {
        const previous = beforeLayers.find((candidate) => candidate.layerId === layer.layerId);
        const changed = !previous || previous.paintCount !== layer.paintCount;
        return changed && (backdropLayerIds.has(layer.layerId) || (layer.width > box.width + 20 && layer.width < 1200));
      });
      expect.soft(repaintedGlassOrShadow, `${mode} ${performanceMode} op=${String(surfaceOpacity)}: shadow/backdrop layer must not repaint on hover`).toEqual([]);
    }
    await cdp.send("LayerTree.disable");
    expect(failures).toEqual([]);
  } finally {
    await context.close();
  }
});

test("quality tier wallpaper frost matches live blur and stays unchanged after hovering rows and the add button", async () => {
  test.setTimeout(120_000);
  const context = await chromium.launchPersistentContext(join(tmpdir(), `asterfold-live-frost-${String(Date.now())}`), {
    executablePath: browserPath(), headless: false,
    args: ["--headless=new", "--no-sandbox", "--disable-crash-reporter", "--disable-features=DisableLoadExtensionCommandLineSwitch",
      "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
      `--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = await extensionWorker(context);
    const page = await context.newPage();
    const decoder = await context.newPage();
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`chrome-extension://${new URL(worker.url()).hostname}/newtab.html`);

    const seedTallBoards = async (theme: Theme): Promise<void> => {
      await page.evaluate(async (patch) => {
        const request = indexedDB.open("asterfold");
        const database = await new Promise<IDBDatabase>((resolvePromise, reject) => {
          request.onsuccess = () => resolvePromise(request.result);
          request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB"));
        });
        const transaction = database.transaction(["boards", "bookmarks", "settings"], "readwrite");
        const settingsStore = transaction.objectStore("settings");
        const settings = await new Promise<Record<string, unknown> & { activePageId: string; theme: Record<string, unknown> }>((resolvePromise, reject) => {
          const get = settingsStore.get("app");
          get.onsuccess = () => resolvePromise(get.result as Record<string, unknown> & { activePageId: string; theme: Record<string, unknown> });
          get.onerror = () => reject(get.error ?? new Error("Unable to read settings"));
        });
        const timestamp = new Date().toISOString();
        transaction.objectStore("boards").clear();
        transaction.objectStore("bookmarks").clear();
        const counts = [10, 2];
        for (let index = 0; index < counts.length; index += 1) {
          const boardId = `frost-board-${String(index)}`;
          transaction.objectStore("boards").put({ id: boardId, userId: null, pageId: settings.activePageId, title: `Frost ${String(index + 1)}`, icon: null, accent: null, position: `b${String(index)}`, collapsed: false, layout: "grid", bookmarkColumns: 1, gridColumn: index * 6 + 1, gridRow: 0, gridSpan: 6, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1 });
          for (let item = 0; item < (counts[index] ?? 0); item += 1) {
            const url = `https://example.com/frost/${String(index)}/${String(item)}`;
            transaction.objectStore("bookmarks").put({ id: `frost-bm-${String(index)}-${String(item)}`, userId: null, boardId, title: `Item ${String(item + 1)}`, url, normalizedUrl: url, hostname: "example.com", description: null, faviconUrl: null, customIcon: null, position: `m${String(item)}`, openMode: "new-tab", pinned: false, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1 });
          }
        }
        settingsStore.put({ ...settings, locale: "en", onboardingComplete: true, workspaceRows: 1, workspaceLayoutMode: "auto", workspaceAlignment: "center", theme: { ...settings.theme, wallpaperDim: 0.15, wallpaperBlur: 0, wallpaperSaturation: 1, wallpaperZoom: 1, wallpaperPosition: "center", lowPowerMode: false, ...patch }, updatedAt: timestamp });
        await new Promise<void>((resolvePromise, reject) => {
          transaction.oncomplete = () => resolvePromise();
          transaction.onerror = () => reject(transaction.error ?? new Error("Unable to seed frost fixture"));
        });
        database.close();
      }, theme);
      await page.reload();
      await expect(page.locator(".board")).toHaveCount(2);
      await expect(page.locator("html")).toHaveAttribute("data-frost", "on");
      await expect.poll(() => page.locator(".board").first().evaluate((element) => getComputedStyle(element, "::before").backgroundImage), { timeout: 5_000 }).toContain("blob:");
      await expect.poll(() => page.locator(".board").first().evaluate((element) => (element as HTMLElement).style.getPropertyValue("--frost-bx")), { timeout: 5_000 }).not.toBe("");
      await expect(page.locator("html")).not.toHaveAttribute("data-asterfold-entering", "true");
      await page.evaluate(() => new Promise<void>((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolvePromise, 400)))));
    };

    const compare = async (a: Buffer, b: Buffer): Promise<{ mean: number; max: number }> => decoder.evaluate(async ({ first, second }) => {
      const load = async (base64: string) => {
        const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas unavailable");
        ctx.drawImage(bitmap, 0, 0);
        return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
      };
      const imgA = await load(first);
      const imgB = await load(second);
      let sum = 0;
      let max = 0;
      let count = 0;
      for (let i = 0; i < imgA.length; i += 4) {
        for (let c = 0; c < 3; c += 1) {
          const delta = Math.abs((imgA[i + c] ?? 0) - (imgB[i + c] ?? 0));
          sum += delta;
          if (delta > max) max = delta;
          count += 1;
        }
      }
      return { mean: sum / Math.max(1, count), max };
    }, { first: a.toString("base64"), second: b.toString("base64") });

    for (const blur of [8, 24] as const) {
      for (const surfaceOpacity of [0.45, 0.75] as const) {
        await seedTallBoards({
          mode: "dark",
          performanceMode: "quality",
          blur,
          surfaceOpacity,
          backgroundMode: "wallpaper",
          wallpaperId: "builtin-aurora",
        });

        const board = page.locator(".board").nth(1);
        const style = await board.evaluate((element) => {
          const computed = getComputedStyle(element, "::before");
          return { backdropFilter: computed.backdropFilter, backgroundImage: computed.backgroundImage };
        });
        expect(style.backdropFilter).toBe("none");
        expect(style.backgroundImage).toContain("blob:");

        const box = await board.boundingBox();
        if (!box) throw new Error("Board is not visible");
        // Sample strictly inside the empty lower glass area of the stretched second board.
        expect(box.height).toBeGreaterThan(200);
        const clip = {
          x: Math.round(box.x + 20),
          y: Math.round(box.y + 100),
          width: Math.round(box.width - 40),
          height: Math.round(box.height - 120),
        };

        const copyShot = await page.screenshot({ clip });
        // Temporarily drop data-frost to capture the previous live backdrop-filter output.
        const liveStyle = await page.evaluate(() => {
          delete document.documentElement.dataset.frost;
          const computed = getComputedStyle(document.querySelectorAll(".board")[1]!, "::before");
          return { backdropFilter: computed.backdropFilter, backgroundImage: computed.backgroundImage };
        });
        expect(liveStyle.backdropFilter).toContain(`blur(${String(blur)}px)`);
        expect(liveStyle.backgroundImage).not.toContain("blob:");
        await page.evaluate(() => new Promise<void>((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolvePromise, 400)))));
        const liveShot = await page.screenshot({ clip });
        await page.evaluate(() => { document.documentElement.dataset.frost = "on"; });

        const delta = await compare(liveShot, copyShot);
        console.log(`LIVE_VS_COPY blur=${String(blur)} opacity=${String(surfaceOpacity)} mean=${delta.mean.toFixed(2)} max=${String(delta.max)}`);
        expect(delta.mean, `blur=${String(blur)} opacity=${String(surfaceOpacity)} mean delta`).toBeLessThan(4);
        expect(delta.max, `blur=${String(blur)} opacity=${String(surfaceOpacity)} max delta`).toBeLessThan(20);
      }
    }

    // The copy is attached to the viewport like the fixed wallpaper, so it stays lined up after scrolling.
    await page.evaluate(() => { document.body.style.paddingBottom = "1600px"; window.scrollTo(0, 180); });
    await page.evaluate(() => new Promise<void>((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolvePromise, 300)))));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    {
      const scrolledBox = await page.locator(".board").nth(1).boundingBox();
      if (!scrolledBox) throw new Error("Board is not visible after scrolling");
      const clip = { x: Math.round(scrolledBox.x + 20), y: Math.round(Math.max(scrolledBox.y, 0) + 40), width: Math.round(scrolledBox.width - 40), height: 160 };
      const copyShot = await page.screenshot({ clip });
      await page.evaluate(() => { delete document.documentElement.dataset.frost; });
      await page.evaluate(() => new Promise<void>((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolvePromise, 300)))));
      const liveShot = await page.screenshot({ clip });
      await page.evaluate(() => { document.documentElement.dataset.frost = "on"; document.body.style.paddingBottom = ""; window.scrollTo(0, 0); });
      const delta = await compare(liveShot, copyShot);
      console.log(`LIVE_VS_COPY scrolled mean=${delta.mean.toFixed(2)} max=${String(delta.max)}`);
      expect(delta.mean, "scrolled mean delta").toBeLessThan(4);
      expect(delta.max, "scrolled max delta").toBeLessThan(20);
    }

    // Hover bookmark rows and the + button, then leave the board and confirm the interior is unchanged.
    await seedTallBoards({
      mode: "dark",
      performanceMode: "quality",
      blur: 16,
      surfaceOpacity: 0.7,
      backgroundMode: "wallpaper",
      wallpaperId: "builtin-aurora",
    });
    await page.waitForTimeout(700);

    const board = page.locator(".board").nth(1);
    const box = await board.boundingBox();
    if (!box) throw new Error("Board is not visible");
    const interiorClip = {
      x: Math.round(box.x + 16),
      y: Math.round(box.y + 100),
      width: Math.round(box.width - 32),
      height: Math.round(box.height - 116),
    };
    await page.mouse.move(2, 2);
    await page.waitForTimeout(260);
    const beforeHover = await page.screenshot({ clip: interiorClip });

    const rowBox = await board.locator(".bookmark-card").first().boundingBox();
    const secondRowBox = await board.locator(".bookmark-card").nth(1).boundingBox();
    const addBox = await board.locator(".board__add").boundingBox();
    if (!rowBox || !secondRowBox || !addBox) throw new Error("Board controls are not visible");
    await page.mouse.move(rowBox.x + rowBox.width * 0.5, rowBox.y + rowBox.height * 0.5);
    await page.waitForTimeout(250);
    await page.mouse.move(secondRowBox.x + secondRowBox.width * 0.5, secondRowBox.y + secondRowBox.height * 0.5);
    await page.waitForTimeout(250);
    await page.mouse.move(addBox.x + addBox.width * 0.5, addBox.y + addBox.height * 0.5);
    await page.waitForTimeout(250);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(400);

    const afterHover = await page.screenshot({ clip: interiorClip });
    const hoverDelta = await compare(beforeHover, afterHover);
    // A tile left behind by a partial re-blur differs by tens of levels; allow only rounding noise.
    expect(hoverDelta.max, "board interior after hovering rows and + button").toBeLessThanOrEqual(2);
    expect(failures).toEqual([]);
  } finally {
    await context.close();
  }
});
