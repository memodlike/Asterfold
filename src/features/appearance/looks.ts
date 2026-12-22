import type { ThemeConfig } from "../../domain/models";
import type { MessageKey } from "../../i18n";
import { compileGradientCss, GRADIENT_PRESETS } from "./gradientEngine";
import { BUILTIN_WALLPAPERS } from "./themeRuntime";

/** A complete appearance chosen with one click: background, light or dark, and the glass that suits it. */
export interface Look {
  id: string;
  labelKey: MessageKey;
  /** CSS background of the thumbnail; null shows the plain canvas. */
  thumbnail: string | null;
  patch: Partial<ThemeConfig>;
}

const wallpaper = (id: typeof BUILTIN_WALLPAPERS[number]["id"], glass: Partial<ThemeConfig>): Look => {
  const item = BUILTIN_WALLPAPERS.find((candidate) => candidate.id === id)!;
  return { id, labelKey: item.labelKey, thumbnail: item.compatibilityValue, patch: { wallpaperId: id, backgroundMode: "wallpaper", accentMode: "auto", ...glass } };
};
const gradient = (id: "cool" | "warm", labelKey: MessageKey, mode: "light" | "dark"): Look => ({
  id: `gradient-${id}`,
  labelKey,
  thumbnail: `${compileGradientCss(GRADIENT_PRESETS[id], mode === "dark", "compatibility")}, linear-gradient(${mode === "dark" ? "#16171a, #16171a" : "#f5f6f8, #f5f6f8"})`,
  patch: { wallpaperId: null, backgroundMode: "gradient", gradient: structuredClone(GRADIENT_PRESETS[id]), accentMode: "auto", mode, glassVariant: "regular", surfaceOpacity: 0.5, blur: 24, wallpaperDim: 0 },
});

export const LOOKS: readonly Look[] = [
  { id: "plain", labelKey: "settings.noWallpaper", thumbnail: null, patch: { wallpaperId: null, backgroundMode: "auto", mode: "system", accentMode: "auto", glassVariant: "regular", surfaceOpacity: 0.62, blur: 24, wallpaperDim: 0.2 } },
  wallpaper("builtin-aurora", { mode: "dark", glassVariant: "clear", surfaceOpacity: 0.46, blur: 22, wallpaperDim: 0.12 }),
  wallpaper("builtin-mesh", { mode: "dark", glassVariant: "regular", surfaceOpacity: 0.5, blur: 26, wallpaperDim: 0.1 }),
  wallpaper("builtin-dusk", { mode: "dark", glassVariant: "clear", surfaceOpacity: 0.44, blur: 24, wallpaperDim: 0.14 }),
  gradient("cool", "settings.gradientPresetCool", "dark"),
  gradient("warm", "settings.gradientPresetWarm", "light"),
];

/** The look whose background is on screen now. Fine tuning in Settings does not deselect it. */
export function activeLook(theme: ThemeConfig): string | null {
  if (theme.backgroundMode === "gradient") return LOOKS.find((look) => look.id === `gradient-${theme.gradient?.preset}`)?.id ?? null;
  return LOOKS.find((look) => (look.patch.wallpaperId ?? null) === theme.wallpaperId && look.patch.backgroundMode === theme.backgroundMode)?.id ?? null;
}
