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
});
