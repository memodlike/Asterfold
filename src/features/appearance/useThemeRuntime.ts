import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { db } from "../../db/database";
import type { ThemeConfig } from "../../domain/models";
import { browserPerformanceSignals, classifyPerformanceMode, type ResolvedPerformanceMode } from "../performance/performanceProfile";
import { extractCssImageUrl, storeStartupThemeSnapshot } from "./startupSnapshot";
import { THEME_PREVIEW_EVENT, themePreviewFromEvent } from "./themePreview";
import { BUILTIN_WALLPAPERS, boardFrostFilter, themeStyle } from "./themeRuntime";
import { applyFrost, buildFrost, buildLiveFrost, readFrost, storeFrost } from "./frost";
import { sampleWallpaperExtremes } from "./boardContrast";

const LIVE_FROST_DEBOUNCE_MS = 120;

interface WallpaperUrls {
  normal: string | null;
  compatibility: string | null;
  resolved: boolean;
  sourceId: string | null;
  /** Dark and bright ends of the uploaded wallpaper, for the board contrast cap. */
  sample?: readonly string[] | null;
}

function isUploadedWallpaper(id: string | null | undefined): id is string {
  return Boolean(id && !id.startsWith("builtin-"));
}

async function waitForWallpaperAsset(cssValue: unknown): Promise<void> {
  const url = extractCssImageUrl(cssValue);
  if (!url || typeof Image === "undefined") return;
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  if (typeof image.decode !== "function") return;
  await Promise.race([
    image.decode().catch(() => undefined),
    new Promise<void>((resolvePromise) => window.setTimeout(resolvePromise, 650)),
  ]);
}

function nextFrame(callback: () => void): number {
  if (typeof requestAnimationFrame === "function") return requestAnimationFrame(() => callback());
  return window.setTimeout(callback, 0);
}

export function useThemeRuntime(theme: ThemeConfig | undefined): ResolvedPerformanceMode {
  const [previewTheme, setPreviewTheme] = useState<ThemeConfig | null>(null);
  const activeTheme = previewTheme ?? theme;
  const [wallpaperUrls, setWallpaperUrls] = useState<WallpaperUrls>(() => ({
    normal: null,
    compatibility: null,
    resolved: !isUploadedWallpaper(theme?.wallpaperId),
    sourceId: theme?.wallpaperId ?? null,
  }));
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [viewport, setViewport] = useState(() => (typeof window === "undefined"
    ? { width: 1280, height: 720 }
    : { width: window.innerWidth, height: window.innerHeight }));
  const signals = useMemo(() => browserPerformanceSignals(), []);
  const previousVariables = useRef(new Map<string, string>());
  const revealTimer = useRef<number | null>(null);
  const liveFrostUrl = useRef<string | null>(null);
  const liveFrostRevokeTimer = useRef<number | null>(null);
  const pendingRevokeUrls = useRef<string[]>([]);
  const performanceMode = useMemo(() => activeTheme
    ? classifyPerformanceMode(activeTheme.performanceMode, activeTheme.lowPowerMode, signals)
    : "quality", [activeTheme, signals]);
  const dark = Boolean(activeTheme && (activeTheme.mode === "dark" || (activeTheme.mode === "system" && systemDark)));
  const isLiveFrostMode = Boolean(activeTheme && activeTheme.backgroundMode === "wallpaper" && (performanceMode === "quality" || performanceMode === "balanced"));

  const flushPendingRevokes = useCallback((): void => {
    if (liveFrostRevokeTimer.current !== null) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(liveFrostRevokeTimer.current);
      else window.clearTimeout(liveFrostRevokeTimer.current);
      liveFrostRevokeTimer.current = null;
    }
    for (const url of pendingRevokeUrls.current.splice(0)) URL.revokeObjectURL(url);
  }, []);
  const clearLiveFrostUrl = useCallback((): void => {
    flushPendingRevokes();
    if (liveFrostUrl.current) {
      URL.revokeObjectURL(liveFrostUrl.current);
      liveFrostUrl.current = null;
    }
  }, [flushPendingRevokes]);
  const scheduleRevoke = useCallback((url: string): void => {
    pendingRevokeUrls.current.push(url);
    if (liveFrostRevokeTimer.current !== null) return;
    liveFrostRevokeTimer.current = nextFrame(() => {
      liveFrostRevokeTimer.current = null;
      for (const oldUrl of pendingRevokeUrls.current.splice(0)) URL.revokeObjectURL(oldUrl);
    });
  }, []);

  useEffect(() => {
    const handlePreview = (event: Event): void => setPreviewTheme(themePreviewFromEvent(event));
    window.addEventListener(THEME_PREVIEW_EVENT, handlePreview);
    return () => window.removeEventListener(THEME_PREVIEW_EVENT, handlePreview);
  }, []);

  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = (): void => setSystemDark(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!isLiveFrostMode) return;
    const update = (): void => {
      setViewport((current) => (current.width === window.innerWidth && current.height === window.innerHeight
        ? current
        : { width: window.innerWidth, height: window.innerHeight }));
    };
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, [isLiveFrostMode]);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    const wallpaperId = activeTheme?.wallpaperId ?? null;
    if (!isUploadedWallpaper(wallpaperId)) {
      setWallpaperUrls({ normal: null, compatibility: null, resolved: true, sourceId: wallpaperId });
      return;
    }
    setWallpaperUrls({ normal: null, compatibility: null, resolved: false, sourceId: wallpaperId });
    void db.wallpapers.get(wallpaperId).then(async (record) => {
      // Sampled before the wallpaper is revealed, so the board tint does not change after it appears.
      const sourceBlob = record?.thumbnail ?? record?.blob;
      const sample = sourceBlob ? await sampleWallpaperExtremes(sourceBlob) : null;
      if (!active) return;
      const normal = record?.blob ? URL.createObjectURL(record.blob) : null;
      const compatibility = record?.thumbnail ? URL.createObjectURL(record.thumbnail) : normal;
      if (normal) objectUrls.push(normal);
      if (compatibility && compatibility !== normal) objectUrls.push(compatibility);
      setWallpaperUrls({ normal, compatibility, resolved: true, sourceId: wallpaperId, sample });
    }).catch(() => {
      if (active) setWallpaperUrls({ normal: null, compatibility: null, resolved: true, sourceId: wallpaperId });
    });
    return () => {
      active = false;
      for (const url of objectUrls) URL.revokeObjectURL(url);
    };
  }, [activeTheme?.wallpaperId]);

  const style = useMemo(() => activeTheme ? themeStyle(
    activeTheme, wallpaperUrls.normal, wallpaperUrls.compatibility,
    dark, performanceMode, wallpaperUrls.sample,
  ) : undefined, [activeTheme, dark, performanceMode, wallpaperUrls.compatibility, wallpaperUrls.normal, wallpaperUrls.sample]);

  useLayoutEffect(() => {
    if (!activeTheme || !style) return;
    const root = document.documentElement;
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.performance = performanceMode;
    root.dataset.asterfoldMotion = activeTheme.motion ? "on" : "off";
    root.style.colorScheme = dark ? "dark" : "light";
    const next = new Map<string, string>();
    for (const [name, rawValue] of Object.entries(style)) {
      if (!name.startsWith("--") || rawValue === undefined) continue;
      const value = String(rawValue);
      next.set(name, value);
      if (previousVariables.current.get(name) !== value) root.style.setProperty(name, value);
    }
    for (const name of previousVariables.current.keys()) if (!next.has(name)) root.style.removeProperty(name);
    previousVariables.current = next;
  }, [activeTheme, dark, performanceMode, style]);

  // Pre-blurred wallpaper copy for every tier over a wallpaper image:
  // - Smooth glass / Lightweight use a tiny 96×60 copy cached per wallpaper in localStorage.
  // - Maximum quality / Balanced render the full `.wallpaper` box to a `blob:` URL (never in
  //   localStorage) so boards never rely on live backdrop-filter, keeping the previous copy while
  //   a debounced rebuild is pending and keeping live backdrop-filter until the first copy exists.
  const frostWallpaperId = activeTheme && activeTheme.backgroundMode === "wallpaper"
    ? activeTheme.wallpaperId ?? null
    : null;
  const lowFrostSource = !frostWallpaperId || isLiveFrostMode
    ? null
    : isUploadedWallpaper(frostWallpaperId)
      ? (wallpaperUrls.sourceId === frostWallpaperId ? wallpaperUrls.compatibility : null)
      : extractCssImageUrl(BUILTIN_WALLPAPERS.find((item) => item.id === frostWallpaperId)?.compatibilityValue);
  const liveFrostSource = !frostWallpaperId || !isLiveFrostMode
    ? null
    : isUploadedWallpaper(frostWallpaperId)
      ? (wallpaperUrls.sourceId === frostWallpaperId ? wallpaperUrls.normal : null)
      : extractCssImageUrl(BUILTIN_WALLPAPERS.find((item) => item.id === frostWallpaperId)?.value);
  const liveFrostFilter = isLiveFrostMode && activeTheme && (performanceMode === "quality" || performanceMode === "balanced")
    ? boardFrostFilter(performanceMode, activeTheme)
    : null;
  const liveBlur = liveFrostFilter?.totalBlur ?? 0;
  const liveSaturation = liveFrostFilter?.totalSaturation ?? 1;
  const liveZoom = liveFrostFilter?.wallpaperZoom ?? 1;
  const wallpaperPosition = activeTheme?.wallpaperPosition ?? "center";

  useLayoutEffect(() => {
    const root = document.documentElement;
    const solid = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)").matches;
    if (!frostWallpaperId || solid) {
      clearLiveFrostUrl();
      applyFrost(root, null);
      return;
    }
    if (!isLiveFrostMode) {
      clearLiveFrostUrl();
      const cached = readFrost(frostWallpaperId);
      applyFrost(root, cached);
      if (cached || !lowFrostSource) return;
      let active = true;
      void buildFrost(frostWallpaperId, lowFrostSource).then((entry) => {
        if (!entry) return;
        storeFrost(entry);
        if (active) applyFrost(root, entry);
      });
      return () => { active = false; };
    }
    // Wait without clearing the previous copy while an uploaded wallpaper record is loading.
    if (isUploadedWallpaper(frostWallpaperId) && (wallpaperUrls.sourceId !== frostWallpaperId || !wallpaperUrls.resolved)) return;
    if (!liveFrostSource) {
      clearLiveFrostUrl();
      applyFrost(root, null);
      return;
    }
    let active = true;
    const run = (): void => {
      void buildLiveFrost(frostWallpaperId, liveFrostSource, {
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        devicePixelRatio: typeof window === "undefined" ? 1 : window.devicePixelRatio || 1,
        position: wallpaperPosition,
        zoom: liveZoom,
        totalBlur: liveBlur,
        totalSaturation: liveSaturation,
      }).then((entry) => {
        if (!entry) return;
        if (!active) {
          URL.revokeObjectURL(entry.url);
          return;
        }
        const previous = liveFrostUrl.current;
        liveFrostUrl.current = entry.url;
        applyFrost(root, entry);
        if (previous && previous !== entry.url) scheduleRevoke(previous);
      });
    };
    if (liveFrostUrl.current === null) {
      // Coming from a lower tier: drop its small copy so live blur shows until the full copy exists.
      applyFrost(root, null);
      run();
      return () => { active = false; };
    }
    const timer = window.setTimeout(run, LIVE_FROST_DEBOUNCE_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [clearLiveFrostUrl, frostWallpaperId, isLiveFrostMode, liveBlur, liveFrostSource, liveSaturation, liveZoom, lowFrostSource, scheduleRevoke, viewport.height, viewport.width, wallpaperPosition, wallpaperUrls.resolved, wallpaperUrls.sourceId]);

  useEffect(() => {
    if (!activeTheme || !style || !wallpaperUrls.resolved || wallpaperUrls.sourceId !== (activeTheme.wallpaperId ?? null)) return;
    let active = true;
    let firstFrame: number | null = null;
    let secondFrame: number | null = null;
    const root = document.documentElement;
    storeStartupThemeSnapshot(dark, style as Record<string, unknown>, localStorage, activeTheme.motion, performanceMode);
    if (root.dataset.asterfoldReady === "true") return;

    const activeWallpaperImage = performanceMode === "compatibility"
      ? (style["--wallpaper-compat-image" as keyof typeof style] ?? style["--wallpaper-image" as keyof typeof style])
      : performanceMode === "software"
        ? (style["--wallpaper-software-image" as keyof typeof style] ?? style["--wallpaper-image" as keyof typeof style])
        : style["--wallpaper-image" as keyof typeof style];
    void Promise.all([
      waitForWallpaperAsset(activeWallpaperImage),
      document.fonts?.ready?.catch(() => undefined) ?? Promise.resolve(),
    ]).then(() => {
      if (!active) return;
      const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (activeTheme.motion && !reducedMotion) root.dataset.asterfoldEntering = "true";
      else delete root.dataset.asterfoldEntering;
      firstFrame = nextFrame(() => {
        secondFrame = nextFrame(() => {
          if (!active) return;
          root.dataset.asterfoldReady = "true";
          root.dataset.asterfoldBoot = "ready";
          window.dispatchEvent(new Event("asterfold:ready"));
          performance.mark("asterfold-visual-ready");
          if (root.dataset.asterfoldEntering === "true") {
            revealTimer.current = window.setTimeout(() => {
              delete root.dataset.asterfoldEntering;
              revealTimer.current = null;
            }, 900);
          }
        });
      });
    });

    return () => {
      active = false;
      if (firstFrame !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(firstFrame);
      if (secondFrame !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(secondFrame);
    };
  }, [activeTheme, dark, performanceMode, style, wallpaperUrls.resolved, wallpaperUrls.sourceId]);

  useEffect(() => () => {
    const root = document.documentElement;
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current);
    clearLiveFrostUrl();
    for (const name of previousVariables.current.keys()) root.style.removeProperty(name);
    previousVariables.current.clear();
    delete root.dataset.performance;
    delete root.dataset.asterfoldMotion;
    applyFrost(root, null);
  }, [clearLiveFrostUrl]);

  return performanceMode;
}
