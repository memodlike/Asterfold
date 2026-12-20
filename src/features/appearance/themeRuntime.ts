import type { CSSProperties } from "react";
import type { ThemeConfig } from "../../domain/models";
import type { ResolvedPerformanceMode } from "../performance/performanceProfile";
import { automaticAccent, onAccentColor, readableAccent } from "./accent";
import { BOARD_CLEAR_MAX, BUILTIN_WALLPAPER_EXTREMES, boardClearMax, cssShare, dimmed, parseRgb } from "./boardContrast";
import { compileGradientCss } from "./gradientEngine";
import { semanticPalette } from "./semanticPalette";

export const BUILTIN_WALLPAPERS = [
  { id: "builtin-aurora", labelKey: "settings.wallpaperAurora", value: 'url("/wallpapers/quiet-aurora.webp")', compatibilityValue: 'url("/wallpapers/quiet-aurora-compat.webp")' },
  { id: "builtin-mesh", labelKey: "settings.wallpaperMesh", value: 'url("/wallpapers/blue-mesh.webp")', compatibilityValue: 'url("/wallpapers/blue-mesh-compat.webp")' },
  { id: "builtin-dusk", labelKey: "settings.wallpaperDusk", value: 'url("/wallpapers/dusk.webp")', compatibilityValue: 'url("/wallpapers/dusk-compat.webp")' },
] as const;

export const GLASS_BLUR_MAX = 32;
export const BALANCED_WALLPAPER_BLUR_MAX = 6;
export const BALANCED_BOARD_BLUR_MAX = 8;
export const QUALITY_BOARD_SATURATION = 1.65;
export const BALANCED_BOARD_SATURATION = 1.4;

export interface BoardFrostFilter {
  wallpaperBlur: number;
  wallpaperSaturation: number;
  wallpaperZoom: number;
  boardBlur: number;
  boardSaturation: number;
  totalBlur: number;
  totalSaturation: number;
}

/** Exact wallpaper + board filter values used by `themeStyle` and `material.css` for live-blur tiers. */
export function boardFrostFilter(performanceMode: "quality" | "balanced", theme: ThemeConfig): BoardFrostFilter {
  const rawWallpaperBlur = Number.isFinite(theme.wallpaperBlur) ? Math.max(0, theme.wallpaperBlur) : 0;
  const rawWallpaperSaturation = Number.isFinite(theme.wallpaperSaturation) && theme.wallpaperSaturation >= 0 ? theme.wallpaperSaturation : 1;
  const rawGlassBlur = Number.isFinite(theme.blur) ? Math.max(0, Math.min(GLASS_BLUR_MAX, theme.blur)) : 0;
  const rawZoom = Number.isFinite(theme.wallpaperZoom) && theme.wallpaperZoom > 1 ? theme.wallpaperZoom : 1;
  const wallpaperBlur = performanceMode === "balanced" ? Math.min(BALANCED_WALLPAPER_BLUR_MAX, rawWallpaperBlur) : rawWallpaperBlur;
  const wallpaperZoom = performanceMode === "quality" ? rawZoom : 1;
  const boardBlur = performanceMode === "balanced" ? Math.min(BALANCED_BOARD_BLUR_MAX, rawGlassBlur) : rawGlassBlur;
  const boardSaturation = performanceMode === "balanced" ? BALANCED_BOARD_SATURATION : QUALITY_BOARD_SATURATION;
  return {
    wallpaperBlur,
    wallpaperSaturation: rawWallpaperSaturation,
    wallpaperZoom,
    boardBlur,
    boardSaturation,
    totalBlur: Math.hypot(wallpaperBlur * wallpaperZoom, boardBlur),
    totalSaturation: rawWallpaperSaturation * boardSaturation,
  };
}

export function themeStyle(
  theme: ThemeConfig,
  wallpaperUrl: string | null,
  compatibilityWallpaperOrDark: string | null | boolean,
  darkValue?: boolean,
  performanceMode: ResolvedPerformanceMode = "quality",
  /** Dark and bright ends of an uploaded wallpaper; null/undefined while it is being sampled. */
  wallpaperSample?: readonly string[] | null,
): CSSProperties {
  const legacyCall = typeof compatibilityWallpaperOrDark === "boolean";
  const compatibilityWallpaperUrl = legacyCall ? wallpaperUrl : compatibilityWallpaperOrDark;
  const dark = legacyCall ? compatibilityWallpaperOrDark : darkValue ?? false;
  const palette = semanticPalette(dark);
  const builtin = BUILTIN_WALLPAPERS.find((item) => item.id === theme.wallpaperId);
  const isGradient = theme.backgroundMode === "gradient";
  const gradientQuality = isGradient ? compileGradientCss(theme.gradient, dark, "quality") : "none";
  const gradientCompat = isGradient ? compileGradientCss(theme.gradient, dark, "compatibility") : "none";
  const gradientSoftware = isGradient ? compileGradientCss(theme.gradient, dark, "software") : "none";

  const wallpaperImage = isGradient
    ? gradientQuality
    : theme.backgroundMode === "wallpaper"
      ? wallpaperUrl ? `url("${wallpaperUrl}")` : builtin?.value ?? "none"
      : "none";
  const compatibilityImage = isGradient
    ? gradientCompat
    : theme.backgroundMode === "wallpaper"
      ? wallpaperUrl ? wallpaperImage : builtin?.compatibilityValue ?? wallpaperImage
      : "none";
  const softwareImage = isGradient
    ? gradientSoftware
    : theme.backgroundMode === "wallpaper"
      ? compatibilityWallpaperUrl ? `url("${compatibilityWallpaperUrl}")` : builtin?.compatibilityValue ?? compatibilityImage
      : "none";
  const canvas = theme.backgroundMode === "solid" ? theme.canvas : palette.canvas;
  const wallpaperFilter = !isGradient && (performanceMode === "quality" || performanceMode === "balanced") && (theme.wallpaperBlur > 0 || theme.wallpaperSaturation !== 1)
    ? `blur(${performanceMode === "balanced" ? Math.min(BALANCED_WALLPAPER_BLUR_MAX, theme.wallpaperBlur) : theme.wallpaperBlur}px) saturate(${theme.wallpaperSaturation})`
    : "none";
  const accent = readableAccent(theme.accentMode === "custom" ? theme.accent : automaticAccent(theme) ?? theme.accent, dark);
  // Known background colours cap how much of them a board may show, so text stays AA: the canvas,
  // gradient points and an uploaded wallpaper's sampled ends (black and white until sampled), all
  // under the wallpaper dim layer. Built-in wallpapers use their measured ends.
  const dim = wallpaperImage === "none" ? 0 : theme.wallpaperDim;
  const uploaded = theme.backgroundMode === "wallpaper" && !builtin && wallpaperImage !== "none";
  const knownBackgrounds = theme.backgroundMode === "wallpaper"
    ? (uploaded ? (wallpaperSample ?? ["#000000", "#ffffff"]) : builtin ? BUILTIN_WALLPAPER_EXTREMES[builtin.id] ?? [] : []).map((color) => dimmed(color, dim) ?? color)
    : [canvas, ...(isGradient ? (theme.gradient?.points ?? []).filter((point) => point.enabled).map((point) => dimmed(point.color, dim) ?? point.color) : [])];
  const surfaceRgb = parseRgb(palette.surface);
  const textRgb = parseRgb(palette.text);
  const backgroundRgbs = knownBackgrounds.map(parseRgb).filter((value): value is NonNullable<typeof value> => value !== null);
  // Contrast headroom for white light on top of a board (hover states). It was sized for the former
  // pointer highlight and is kept so board transparency stays exactly as it was.
  const lightHeadroom = performanceMode === "software" ? 0 : dark ? 0.08 : 0.32;
  const clearMax = surfaceRgb && textRgb ? boardClearMax(surfaceRgb, textRgb, backgroundRgbs, lightHeadroom) : BOARD_CLEAR_MAX;
  const wallpaperTransform = !isGradient && performanceMode === "quality" && wallpaperImage !== "none" && theme.wallpaperZoom > 1 ? `scale(${theme.wallpaperZoom})` : "none";
  return {
    "--color-canvas": canvas, "--surface-rgb": palette.surface, "--color-surface": `rgb(${palette.surface} / ${theme.surfaceOpacity})`, "--surface-opacity": theme.surfaceOpacity,
    "--color-surface-solid": palette.surfaceSolid, "--color-surface-elevated": palette.surfaceElevated, "--color-text": palette.text, "--color-text-secondary": palette.secondary, "--color-text-secondary-base": palette.secondary,
    "--border-rgb": palette.border, "--color-border": `rgb(${palette.border} / ${dark ? ".15" : ".10"})`, "--color-accent": accent, "--color-on-accent": onAccentColor(accent), "--color-danger": palette.danger,
    "--color-success": palette.success, "--shadow-panel": palette.shadow, "--glass-blur": `${Math.min(GLASS_BLUR_MAX, theme.blur)}px`,
    "--overlay-blur": theme.blur <= 0 ? "0px" : `${Math.round(Math.min(40, Math.max(10, theme.blur * 1.3 + 6)))}px`,
    "--glass-highlight": dark ? "rgb(255 255 255 / .14)" : "rgb(255 255 255 / .70)", "--glass-sheen": theme.glassVariant === "clear" ? ".09" : ".18",
    "--glass-clear-boost": theme.glassVariant === "clear" ? "1" : "0", "--board-clear-max": cssShare(clearMax),
    "--radius-card": `${theme.radius}px`, "--font-scale": theme.fontScale, "--board-width": `${theme.boardWidth}px`, "--favicon-size": `${theme.faviconSize}px`,
    "--bookmark-row-height": theme.density === "compact" ? "20px" : theme.density === "spacious" ? "26px" : "22px",
    "--wallpaper-image": wallpaperImage, "--wallpaper-compat-image": compatibilityImage, "--wallpaper-software-image": softwareImage, "--wallpaper-dim": wallpaperImage === "none" ? 0 : theme.wallpaperDim,
    "--wallpaper-filter": wallpaperFilter, "--wallpaper-position": theme.wallpaperPosition, "--wallpaper-transform": wallpaperTransform,
    "--density-space": theme.density === "compact" ? "8px" : theme.density === "spacious" ? "16px" : "12px",
  } as CSSProperties;
}

export function isDarkTheme(theme: ThemeConfig): boolean {
  return theme.mode === "dark" || (theme.mode === "system" && typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches);
}
