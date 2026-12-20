import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("Board rendering & pointer highlight invariants", () => {
  const globalCssPath = resolve("src/styles/global.css");
  const globalCss = readFileSync(globalCssPath, "utf-8");

  it("enforces rounded-corner clipping with overflow: hidden instead of rectangular contain: paint on .board", () => {
    // Extract .board rule
    const boardRuleMatch = /\.board\s*\{([^}]+)\}/.exec(globalCss);
    expect(boardRuleMatch).not.toBeNull();
    const boardBody = boardRuleMatch![1]!;

    // Must have overflow: hidden so inner layers clip to border-radius
    expect(boardBody).toContain("overflow: hidden");

    // Must NOT have contain: paint or layout style paint (which forces rectangular border-box clipping in Blink)
    expect(boardBody).not.toMatch(/contain:[^;]*paint/);

    // Must retain safe layout and style containment
    expect(boardBody).toContain("contain: layout style");
  });

  it("does not force content-visibility: auto or contain-intrinsic-size on workspace boards to avoid synthetic seam lines", () => {
    const boardRuleMatch = /\.board\s*\{([^}]+)\}/.exec(globalCss);
    expect(boardRuleMatch).not.toBeNull();
    const boardBody = boardRuleMatch![1]!;

    expect(boardBody).not.toContain("content-visibility: auto");
    expect(boardBody).not.toContain("contain-intrinsic-size");
  });

  it("has no pointer-following highlight that repaints the glass on every pointer move", () => {
    // A moving light over the boards, composited or painted, left a lighter rectangular trail along
    // the pointer's path in Chrome on Windows. The boards must change only on enter and leave.
    expect(globalCss).not.toMatch(/board__glare|is-lit/u);
    const sources = ["src/features/boards/BoardColumn.tsx", "src/features/boards/BoardCanvas.tsx"].map((path) => readFileSync(resolve(path), "utf-8")).join("\n");
    expect(sources).not.toMatch(/board__glare|useBoardGlare|pointermove/u);
  });

  it("contains negative z-index glass layers with an integer z-index without creating a backdrop root (DEFECT-04)", () => {
    const boardRuleMatch = /\.board\s*\{([^}]+)\}/.exec(globalCss);
    expect(boardRuleMatch).not.toBeNull();
    const boardBody = boardRuleMatch![1]!;

    expect(boardBody).toContain("z-index: 0");
    expect(boardBody).not.toContain("isolation: isolate");
  });

  it("keeps the board border on ::after above ::before so live backdrop-filter never blurs or repaints the border on hover", () => {
    const boardRule = /\.board\s*\{([^}]+)\}/.exec(globalCss)?.[1] ?? "";
    const beforeRule = /\.board::before\s*\{([^}]+)\}/.exec(globalCss)?.[1] ?? "";
    const afterRule = /\.board::after\s*\{([^}]+)\}/.exec(globalCss)?.[1] ?? "";

    // No border or border-color transition on .board itself (it paints behind ::before at z-index: -2).
    expect(boardRule).toMatch(/border:\s*0\b/u);
    expect(boardRule).not.toMatch(/transition:[^;]*border-color/u);
    expect(globalCss).not.toMatch(/\.board:hover\s*\{[^}]*border-color/u);
    expect(globalCss).not.toMatch(/\.board\.is-over\s*\{[^}]*border-color/u);

    // ::before sits flush with the borderless board, behind ::after.
    expect(beforeRule).toContain("inset: 0");
    expect(beforeRule).toContain("z-index: -2");

    // ::after paints the border above ::before and owns the hover/drag-over border-color transitions.
    expect(afterRule).toContain("inset: 0");
    expect(afterRule).toContain("border: 1px solid var(--color-border)");
    expect(afterRule).toContain("pointer-events: none");
    expect(globalCss).toMatch(/\.board:hover::after\s*\{[^}]*border-color:/u);
    expect(globalCss).toMatch(/\.board\.is-over::after\s*\{[^}]*border-color:/u);

    // Accessibility overrides keep .board/.board::before borderless and style ::after.
    expect(globalCss).toMatch(/@media \(prefers-contrast: more\) \{[^\n]*\.app-shell \.board::after \{ border-width: 2px; \}/u);
    expect(globalCss).toMatch(/@media \(forced-colors: active\) \{[^\n]*\.app-shell \.board::after \{ border: 1px solid CanvasText; \}/u);
  });

  it("removes live backdrop-filter on .board::before in quality and balanced while a pre-blurred wallpaper copy is applied", () => {
    const materialCss = readFileSync(resolve("src/styles/material.css"), "utf-8");
    const mediaStart = materialCss.indexOf("@media (prefers-reduced-transparency: no-preference) and (prefers-contrast: no-preference) and (forced-colors: none) {\n  html[data-frost=\"on\"]");
    expect(mediaStart).toBeGreaterThan(-1);
    const frostMediaBlock = materialCss.slice(mediaStart);
    const rule = /html\[data-frost="on"\]:is\(\[data-performance="quality"\], \[data-performance="balanced"\]\) \.board-track > \.board::before\s*\{([^}]+)\}/u.exec(frostMediaBlock)?.[1] ?? "";

    expect(rule).toMatch(/-webkit-backdrop-filter:\s*none;/u);
    expect(rule).toMatch(/\bbackdrop-filter:\s*none;/u);
    expect(rule).toContain("var(--frost-image)");
    expect(rule).toContain("linear-gradient(145deg, rgb(255 255 255 / var(--glass-sheen)), transparent 34%)");
    expect(rule).toContain("var(--wallpaper-dim, 0)");
    expect(rule).toContain("var(--frost-size, cover)");
    // Attached to the viewport like the fixed wallpaper, so scrolling keeps the copy lined up.
    expect(rule).toContain("var(--frost-x, 0px) var(--frost-y, 0px)");
    expect(rule).toMatch(/background-attachment:\s*scroll, scroll, scroll, fixed;/u);

    // First paint and non-wallpaper backgrounds still use --board-filter.
    expect(globalCss).toMatch(/\.board::before\s*\{[^}]*backdrop-filter:\s*var\(--board-filter\)/u);
  });
});
