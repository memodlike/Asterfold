import { afterEach, describe, expect, it, vi } from "vitest";
import { createDefaultSettings } from "../src/db/defaults";
import { applyFrost, buildFrost, buildLiveFrost, FROST_CACHE_KEY, FROST_EVENT, frostGeometry, liveFrostPlan, readFrost, storeFrost } from "../src/features/appearance/frost";
import { boardFrostFilter } from "../src/features/appearance/themeRuntime";

const URL_OK = "data:image/webp;base64,UklGRgQAAABXRUJQ";

describe("frosted boards without live blur", () => {
  afterEach(() => {
    localStorage.clear();
    applyFrost(document.documentElement, null);
    vi.unstubAllGlobals();
  });

  it("caches one validated copy per wallpaper", () => {
    expect(readFrost("builtin-aurora")).toBeNull();
    storeFrost({ id: "builtin-aurora", url: URL_OK, aspect: 1.6 });
    expect(readFrost("builtin-aurora")).toEqual({ id: "builtin-aurora", url: URL_OK, aspect: 1.6 });
    expect(readFrost("builtin-dusk"), "another wallpaper never reuses the copy").toBeNull();

    for (const bad of [
      { id: "x", url: "https://tracker.invalid/a.webp", aspect: 1.6 },
      { id: "x", url: "data:text/html;base64,PGI+", aspect: 1.6 },
      { id: "x", url: `data:image/webp;base64,${"A".repeat(60_000)}`, aspect: 1.6 },
      { id: "x", url: URL_OK, aspect: 0 },
      { id: "", url: URL_OK, aspect: 1.6 },
      "nonsense",
    ]) {
      localStorage.setItem(FROST_CACHE_KEY, JSON.stringify(bad));
      expect(readFrost("x"), JSON.stringify(bad).slice(0, 60)).toBeNull();
    }
    localStorage.setItem(FROST_CACHE_KEY, "{broken");
    expect(readFrost("x")).toBeNull();
    expect(readFrost("x", null)).toBeNull();
    expect(() => storeFrost({ id: "x", url: URL_OK, aspect: 1 }, { setItem: () => { throw new Error("denied"); } })).not.toThrow();
  });

  it("publishes the copy to CSS, announces it and removes it again", () => {
    const root = document.documentElement;
    const heard = vi.fn();
    window.addEventListener(FROST_EVENT, heard);
    applyFrost(root, { id: "builtin-aurora", url: URL_OK, aspect: 1.6 });
    expect(root.dataset.frost).toBe("on");
    expect(root.dataset.frostAspect).toBe("1.6");
    expect(root.style.getPropertyValue("--frost-image")).toBe(`url("${URL_OK}")`);
    applyFrost(root, null);
    expect(root.dataset.frost).toBeUndefined();
    expect(root.dataset.frostAspect).toBeUndefined();
    expect(root.style.getPropertyValue("--frost-image")).toBe("");
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener(FROST_EVENT, heard);
  });

  it("lines the copy up with the real wallpaper, which covers the viewport plus 3% on every side", () => {
    // Same aspect as the box: the copy is exactly the box.
    expect(frostGeometry(1000, 500, 2)).toEqual({ width: 1060, height: 530, x: -30, y: -15 });
    // A taller image is cropped top and bottom, centred by default.
    expect(frostGeometry(1000, 500, 1)).toEqual({ width: 1060, height: 1060, x: -30, y: -280 });
    expect(frostGeometry(1000, 500, 1, "center top").y).toBe(-15);
    expect(frostGeometry(1000, 500, 1, "bottom").y).toBe(-545);
    // A wider image is cropped left and right.
    expect(frostGeometry(1000, 500, 4)).toEqual({ width: 2120, height: 530, x: -560, y: -15 });
    expect(frostGeometry(1000, 500, 4, "left").x).toBe(-30);
    expect(frostGeometry(1000, 500, 4, "right center").x).toBe(-1090);
    expect(frostGeometry(1000, 500, 4, "25% 50%").x).toBe(-295);
    expect(frostGeometry(1000, 500, 4, "nonsense").x).toBe(-560);
  });

  it("blurs the wallpaper once into a small data URL and gives up quietly when it cannot", async () => {
    const drawImage = vi.fn();
    const context = { drawImage, filter: "", imageSmoothingEnabled: false, imageSmoothingQuality: "low" };
    const createElement = document.createElement.bind(document);
    const spy = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag !== "canvas") return createElement(tag);
      return { width: 0, height: 0, getContext: () => context, toDataURL: () => URL_OK } as unknown as HTMLCanvasElement;
    });
    class FakeImage {
      public decoding = "";
      public src = "";
      public naturalWidth = 1920;
      public naturalHeight = 1200;
      public decode(): Promise<void> { return this.src.includes("broken") ? Promise.reject(new Error("decode")) : Promise.resolve(); }
    }
    vi.stubGlobal("Image", FakeImage);

    await expect(buildFrost("builtin-aurora", "/wallpapers/quiet-aurora-compat.webp")).resolves.toEqual({ id: "builtin-aurora", url: URL_OK, aspect: 1.6 });
    expect(context.filter).toContain("blur(");
    expect(drawImage).toHaveBeenCalledTimes(1);
    await expect(buildFrost("x", "/broken.webp")).resolves.toBeNull();
    spy.mockRestore();
  });

  it("composes wallpaper and board filters using the real tier limits", () => {
    const base = createDefaultSettings().theme;
    const quality = boardFrostFilter("quality", { ...base, wallpaperBlur: 10, wallpaperSaturation: 0.8, wallpaperZoom: 1.5, blur: 16 });
    expect(quality.wallpaperBlur).toBe(10);
    expect(quality.wallpaperZoom).toBe(1.5);
    expect(quality.boardBlur).toBe(16);
    expect(quality.boardSaturation).toBe(1.65);
    expect(quality.totalBlur).toBeCloseTo(Math.hypot(15, 16), 6);
    expect(quality.totalSaturation).toBeCloseTo(0.8 * 1.65, 6);

    const balanced = boardFrostFilter("balanced", { ...base, wallpaperBlur: 10, wallpaperSaturation: 1.2, wallpaperZoom: 1.5, blur: 20 });
    expect(balanced.wallpaperBlur).toBe(6);
    expect(balanced.wallpaperZoom).toBe(1);
    expect(balanced.boardBlur).toBe(8);
    expect(balanced.boardSaturation).toBe(1.4);
    expect(balanced.totalBlur).toBeCloseTo(Math.hypot(6, 8), 6);
    expect(balanced.totalSaturation).toBeCloseTo(1.2 * 1.4, 6);
  });

  it("plans live-tier canvas size, blur sigma, padding and cover/zoom draw rect", () => {
    // Blur 16 on 1280×720 dpr=1 scales box (1356.8×763.2) by 3/16 so sigmaCanvas ≈ 3.
    const plan = liveFrostPlan({
      viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1,
      position: "center", zoom: 1, totalBlur: 16, totalSaturation: 1.65,
    }, 16 / 9);
    expect(plan.width).toBe(254);
    expect(plan.height).toBe(143);
    expect(plan.sigmaCanvas).toBeCloseTo(3, 1);
    expect(plan.pad).toBe(Math.ceil(plan.sigmaCanvas * 3));
    expect(plan.draw.x).toBeCloseTo(0, 1);
    expect(plan.draw.y).toBeCloseTo(0, 1);
    expect(plan.draw.width).toBeCloseTo(plan.width, 1);
    expect(plan.draw.height).toBeCloseTo(plan.height, 1);

    // Low blur is capped to viewport × dpr while preserving the box aspect ratio.
    const capped = liveFrostPlan({
      viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1,
      position: "center", zoom: 1, totalBlur: 0, totalSaturation: 1.65,
    }, 16 / 9);
    expect(capped.width).toBe(1280);
    expect(capped.height).toBe(720);
    expect(capped.sigmaCanvas).toBe(0);
    expect(capped.pad).toBe(0);

    // Very high blur keeps a minimum width of 64 px and adjusts sigmaCanvas to match physical px.
    const tiny = liveFrostPlan({
      viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1,
      position: "left top", zoom: 1.5, totalBlur: 80, totalSaturation: 1.4,
    }, 16 / 9);
    expect(tiny.width).toBe(64);
    expect(tiny.height).toBe(36);
    expect(tiny.sigmaCanvas).toBeCloseTo(80 * (64 / (1280 * 1.06)), 4);
    expect(tiny.draw.width).toBeCloseTo(64 * 1.5, 4);
    expect(tiny.draw.x).toBeCloseTo(-64 * 0.25, 4);
    expect(tiny.draw.y).toBeCloseTo(-36 * 0.25, 4);
  });

  it("renders live-tier frost to a blob URL without touching localStorage", async () => {
    const drawImage = vi.fn();
    const contexts: { drawImage: ReturnType<typeof vi.fn>; filter: string; imageSmoothingEnabled: boolean; imageSmoothingQuality: string }[] = [];
    const created: HTMLCanvasElement[] = [];
    const createElement = document.createElement.bind(document);
    const spy = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag !== "canvas") return createElement(tag);
      const context = { drawImage, filter: "", imageSmoothingEnabled: false, imageSmoothingQuality: "low" };
      contexts.push(context);
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => context,
        toBlob: (callback: BlobCallback) => callback(new Blob(["png"], { type: "image/png" })),
      } as unknown as HTMLCanvasElement;
      created.push(canvas);
      return canvas;
    });
    const originalCreateObjectUrl = URL.createObjectURL.bind(URL);
    const createObjectURL = vi.fn(() => "blob:live-frost");
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    class FakeImage {
      public decoding = "";
      public src = "";
      public naturalWidth = 1920;
      public naturalHeight = 1080;
      public decode(): Promise<void> { return this.src.includes("broken") ? Promise.reject(new Error("decode")) : Promise.resolve(); }
    }
    vi.stubGlobal("Image", FakeImage);

    try {
      const entry = await buildLiveFrost("builtin-aurora", "/wallpapers/quiet-aurora.webp", {
        viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1,
        position: "center", zoom: 1, totalBlur: 16, totalSaturation: 1.65,
      });
      expect(entry).toEqual({ id: "builtin-aurora", url: "blob:live-frost", aspect: 1280 / 720 });
      expect(localStorage.getItem(FROST_CACHE_KEY)).toBeNull();
      expect(created).toHaveLength(2);
      expect(created[0]!.width).toBe(254);
      expect(created[1]!.width).toBe(254 + 18);
      expect(contexts[0]!.filter).toMatch(/^blur\(.*px\) saturate\(1\.65\)$/u);
      // 1 crisp draw + 9 clamp-to-edge tiles + 1 blurred composite draw.
      expect(drawImage).toHaveBeenCalledTimes(11);
      expect(createObjectURL).toHaveBeenCalledOnce();
      await expect(buildLiveFrost("x", "/broken.webp", {
        viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1,
        position: "center", zoom: 1, totalBlur: 16, totalSaturation: 1.65,
      })).resolves.toBeNull();
      await expect(buildLiveFrost("x", "/wallpapers/quiet-aurora.webp", {
        viewportWidth: 0, viewportHeight: 720, devicePixelRatio: 1,
        position: "center", zoom: 1, totalBlur: 16, totalSaturation: 1.65,
      })).resolves.toBeNull();
    } finally {
      Object.defineProperty(URL, "createObjectURL", { configurable: true, value: originalCreateObjectUrl });
      spy.mockRestore();
    }
  });
});
