import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultSettings } from "../src/db/defaults";
import { activeLook, LOOKS } from "../src/features/appearance/looks";
import { validateTheme } from "../src/domain/themes";
import { drawTabPicture, fitText } from "../src/features/share/tabPicture";
import { TabPictureOption } from "../src/features/share/TabPictureOption";
import { I18nProvider } from "../src/i18n";

const theme = createDefaultSettings().theme;
const texts: string[] = [];
let encode: Blob | null = new Blob(["png"]);

function workspaceDom(privacy = false): void {
  document.body.innerHTML = `<div class="app-shell ${privacy ? "privacy-mode" : ""}"><div class="wallpaper"></div>
    <section data-board-id="b"><header class="board__header"><button class="board__title"><strong>Secret board</strong></button></header>
      <article class="bookmark-card" data-bookmark-id="k"><span class="favicon"><span class="favicon__monogram">S</span></span><strong>Secret site</strong></article>
    </section></div>`;
}

beforeEach(() => {
  texts.length = 0;
  encode = new Blob(["png"]);
  const context = new Proxy<Record<string, unknown>>({}, {
    get: (target, key: string) => key in target ? target[key]
      : key === "measureText" ? (text: string) => ({ width: text.length * 5 })
      : key === "createRadialGradient" ? () => ({ addColorStop: vi.fn() })
      : key === "fillText" ? (text: string) => texts.push(text) : () => undefined,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => { callback(encode); });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 10, 200, 40));
});
afterEach(() => { cleanup(); document.body.innerHTML = ""; vi.restoreAllMocks(); });

describe("picture of the tab", () => {
  it("draws no names by default, draws them on request and never in Privacy Mode", async () => {
    workspaceDom();
    await expect(drawTabPicture(theme, false)).resolves.toBe(encode);
    expect(texts).toEqual(["Asterfold"]);
    await drawTabPicture({ ...theme, backgroundMode: "gradient" }, true);
    expect(texts).toEqual(["Asterfold", "Secret board", "S", "Secret site", "Asterfold"]);
    texts.length = 0;
    workspaceDom(true);
    await drawTabPicture(theme, true);
    expect(texts).toEqual(["Asterfold"]);
  });

  it("shortens long names by whole characters", () => {
    const context = { measureText: (text: string) => ({ width: Array.from(new Intl.Segmenter().segment(text)).length * 10 }) as TextMetrics };
    expect(fitText(context, "Short", 50)).toBe("Short");
    expect(fitText(context, "Долгое название", 80)).toBe("Долгое…");
    expect(fitText(context, "👩‍👩‍👧 family", 5)).toBe("");
  });

  it("saves a PNG and reports a failure", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }));
    const onSaved = vi.fn();
    const onError = vi.fn();
    render(<I18nProvider preference="en"><TabPictureOption theme={theme} onSaved={onSaved} onError={onError} /></I18nProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Save picture" }));
    await waitFor(() => expect(onError).toHaveBeenCalledWith("Could not save the picture"));
    const shell = document.createElement("div");
    shell.className = "app-shell";
    document.body.append(shell);
    fireEvent.click(screen.getByLabelText("Show names"));
    fireEvent.click(screen.getByRole("button", { name: "Save picture" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("PNG exported"));
    expect(click).toHaveBeenCalledOnce();
    encode = null;
    await expect(drawTabPicture(theme, false)).rejects.toThrow("could not be encoded");
  });
});

describe("ready styles", () => {
  it("are valid themes that keep the user's other choices and are recognised afterwards", () => {
    expect(new Set(LOOKS.map((look) => look.id)).size).toBe(6);
    for (const look of LOOKS) {
      const applied = validateTheme({ ...theme, density: "compact", ...look.patch });
      expect(applied).toMatchObject(look.patch);
      expect(applied.density).toBe("compact");
      expect(activeLook(applied)).toBe(look.id);
    }
    expect(activeLook({ ...theme, backgroundMode: "wallpaper", wallpaperId: "uploaded" })).toBeNull();
  });
});
