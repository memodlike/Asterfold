import type { ThemeConfig } from "../../domain/models";
import { MONOGRAM_PALETTE } from "../../domain/bookmarkNaming";
import { hexToRgba } from "../appearance/gradientEngine";

/*
 * A picture of the current Page, drawn from what is already laid out on the tab. A real tab capture
 * would need a browser permission; reading our own elements and repainting them on a canvas does not.
 * Site icons loaded from the web are replaced by letters: the canvas may only hold local pixels.
 */

interface Box { x: number; y: number; width: number; height: number }

const MAX_WIDTH = 3_840;
/** Placeholder lengths. They depend on the row only, so a hidden name does not reveal its length. */
const BAR_WIDTHS = [0.72, 0.5, 0.86, 0.62, 0.78, 0.44, 0.68] as const;

const splitCharacters = (text: string): string[] => Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);

const boxOf = (element: Element): Box => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};
const isVisible = (box: Box, width: number, height: number): boolean =>
  box.width > 0 && box.height > 0 && box.x < width && box.y < height && box.x + box.width > 0 && box.y + box.height > 0;

function roundedPath(context: CanvasRenderingContext2D, box: Box, radius: number): void {
  context.beginPath();
  context.roundRect(box.x, box.y, box.width, box.height, Math.max(0, Math.min(radius, box.width / 2, box.height / 2)));
}

export function fitText(context: Pick<CanvasRenderingContext2D, "measureText">, text: string, width: number): string {
  if (context.measureText(text).width <= width) return text;
  const characters = splitCharacters(text);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (context.measureText(`${characters.slice(0, middle).join("").trimEnd()}…`).width <= width) low = middle;
    else high = middle - 1;
  }
  return low > 0 ? `${characters.slice(0, low).join("").trimEnd()}…` : "";
}

async function loadImage(source: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  image.src = source;
  await image.decode();
  return image;
}

async function paintBackground(context: CanvasRenderingContext2D, shell: Element, theme: ThemeConfig, width: number, height: number): Promise<void> {
  const layer = shell.querySelector(".wallpaper");
  const style = layer ? getComputedStyle(layer) : null;
  context.fillStyle = style?.backgroundColor || theme.canvas;
  context.fillRect(0, 0, width, height);
  const source = theme.backgroundMode === "wallpaper" ? /url\("([^"]+)"\)/u.exec(style?.backgroundImage ?? "")?.[1] : undefined;
  if (source) {
    const image = await loadImage(source);
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawn = { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (width - drawn.width) / 2, (height - drawn.height) / 2, drawn.width, drawn.height);
  } else if (theme.backgroundMode === "gradient") {
    // CSS paints the first layer on top; its circles reach the farthest corner.
    for (const point of (theme.gradient?.points ?? []).filter((item) => item.enabled).reverse()) {
      const x = point.x / 100 * width;
      const y = point.y / 100 * height;
      const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      const glow = context.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, hexToRgba(point.color, point.opacity ?? 0.35));
      glow.addColorStop(Math.min(1, (point.spread ?? 65) / 100), hexToRgba(point.color, 0));
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);
    }
  }
  if (source || theme.backgroundMode === "gradient") {
    context.fillStyle = `rgb(0 0 0 / ${theme.wallpaperDim})`;
    context.fillRect(0, 0, width, height);
  }
}

function paintText(context: CanvasRenderingContext2D, element: Element, names: boolean, index: number): void {
  const box = boxOf(element);
  const style = getComputedStyle(element);
  context.fillStyle = style.color;
  if (!names) {
    const size = Math.min(10, box.height * 0.55);
    const available = element.closest(".bookmark-card, .board__header")?.getBoundingClientRect().right ?? box.x + box.width;
    context.globalAlpha = 0.34;
    roundedPath(context, { x: box.x, y: box.y + (box.height - size) / 2, width: Math.max(24, Math.min(150, (available - box.x - 12) * BAR_WIDTHS[index % BAR_WIDTHS.length]!)), height: size }, size / 2);
    context.fill();
    context.globalAlpha = 1;
    return;
  }
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.textBaseline = "middle";
  context.fillText(fitText(context, element.textContent.trim(), box.width + 1), box.x, box.y + box.height / 2 + 0.5);
}

async function paintIcon(context: CanvasRenderingContext2D, element: Element, names: boolean, index: number): Promise<void> {
  const outer = boxOf(element);
  const size = Math.min(outer.width, outer.height);
  const box = { x: outer.x + (outer.width - size) / 2, y: outer.y + (outer.height - size) / 2, width: size, height: size };
  const stored = names ? element.querySelector<HTMLImageElement>("img")?.getAttribute("src") : null;
  if (stored?.startsWith("data:image/")) {
    try {
      context.drawImage(await loadImage(stored), box.x, box.y, box.width, box.height);
      return;
    } catch {
      // A damaged stored icon falls back to the letter below.
    }
  }
  const letter = element.querySelector<HTMLElement>(".favicon__monogram");
  context.fillStyle = names && letter ? getComputedStyle(letter).backgroundColor : MONOGRAM_PALETTE[index * 3 % MONOGRAM_PALETTE.length]!;
  roundedPath(context, box, size * 0.26);
  context.fill();
  if (!names) return;
  const card = element.closest(".bookmark-card")?.querySelector("strong")?.textContent.trim() ?? "";
  context.fillStyle = "#fff";
  context.font = `650 ${Math.round(size * 0.55)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.fillText(letter?.textContent.trim() || splitCharacters(card)[0]?.toUpperCase() || "•", box.x + size / 2, box.y + size / 2 + 0.5);
  context.textAlign = "start";
}

/** Draws the boards that are on screen and returns a PNG. Names are left out unless asked for, and always in Privacy Mode. */
export async function drawTabPicture(theme: ThemeConfig, showNames: boolean): Promise<Blob> {
  const shell = document.querySelector(".app-shell");
  if (!shell) throw new Error("The workspace is not on screen");
  const names = showNames && !shell.classList.contains("privacy-mode");
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(Math.max(2, window.devicePixelRatio || 1), MAX_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  const backdrop = document.createElement("canvas");
  backdrop.width = width;
  backdrop.height = height;
  const backdropContext = backdrop.getContext("2d");
  if (!context || !backdropContext) throw new Error("Canvas is unavailable");
  context.scale(scale, scale);
  await paintBackground(context, shell, theme, width, height);
  backdropContext.drawImage(canvas, 0, 0, width, height);

  let row = 0;
  for (const board of shell.querySelectorAll("[data-board-id]")) {
    const box = boxOf(board);
    if (!isVisible(box, width, height)) continue;
    const style = getComputedStyle(board);
    const radius = Number.parseFloat(style.borderTopLeftRadius) || theme.radius;
    const surface = style.getPropertyValue("--surface-rgb").trim() || "28 29 33";
    context.save();
    context.shadowColor = "rgb(0 0 0 / .22)";
    context.shadowBlur = 24 * scale;
    context.shadowOffsetY = 8 * scale;
    context.fillStyle = `rgb(${surface})`;
    roundedPath(context, box, radius);
    context.fill();
    context.restore();
    context.save();
    roundedPath(context, box, radius);
    context.clip();
    context.filter = `blur(${Math.max(8, theme.blur) * scale}px) saturate(1.5)`;
    context.drawImage(backdrop, 0, 0, width, height);
    context.filter = "none";
    context.fillStyle = `rgb(${surface} / ${theme.surfaceOpacity})`;
    context.fillRect(box.x, box.y, box.width, box.height);
    const title = board.querySelector(".board__title strong");
    if (title) paintText(context, title, names, row);
    for (const card of board.querySelectorAll("[data-bookmark-id]")) {
      row += 1;
      if (!isVisible(boxOf(card), width, height)) continue;
      const icon = card.querySelector(".favicon");
      const label = card.querySelector("strong");
      if (icon) await paintIcon(context, icon, names, row);
      if (label) paintText(context, label, names, row);
    }
    context.restore();
    context.strokeStyle = "rgb(255 255 255 / .2)";
    context.lineWidth = 1;
    roundedPath(context, { x: box.x + 0.5, y: box.y + 0.5, width: box.width - 1, height: box.height - 1 }, radius);
    context.stroke();
    row += 1;
  }

  context.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  context.textAlign = "right";
  context.textBaseline = "alphabetic";
  context.shadowColor = "rgb(0 0 0 / .5)";
  context.shadowBlur = 6 * scale;
  context.fillStyle = "rgb(255 255 255 / .82)";
  context.fillText("Asterfold", width - 18, height - 16);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => { if (blob) resolve(blob); else reject(new Error("The picture could not be encoded")); }, "image/png");
  });
}
