import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceData } from "../src/domain/models";
import { db } from "../src/db/database";
import { createBookmark, ensureStarterWorkspace, getWorkspaceData, updateSettings } from "../src/db/repository";
import { looksLikeExport } from "../src/domain/pasteLinks";
import { PasteLinksDialog } from "../src/features/bookmarks/PasteLinksDialog";
import { I18nProvider } from "../src/i18n";

const state = vi.hoisted(() => ({ workspace: undefined as WorkspaceData | undefined, privacy: false }));
vi.mock("../src/app/useWorkspace", () => ({ useWorkspace: () => ({ workspace: state.workspace, failed: false, retry: vi.fn() }) }));
vi.mock("../src/app/usePrivacyMode", () => ({ usePrivacyMode: () => ({ privacy: state.privacy, setPrivacy: vi.fn().mockResolvedValue(undefined) }) }));
vi.mock("../src/features/appearance/useThemeRuntime", () => ({ useThemeRuntime: () => "software" }));
import { WorkspaceApp } from "../src/app/WorkspaceApp";

const oneTab = "https://a.example/ | First\nhttps://b.example/ | Second\n\nhttps://c.example/ | Third";

function drag(type: "dragover" | "dragleave" | "drop", file?: File, types = ["Files"]): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { types, files: file ? [file] : [], dropEffect: "" } });
  Object.defineProperty(event, "relatedTarget", { value: null });
  act(() => { window.dispatchEvent(event); });
  return event;
}
function textFile(name: string, text: string): File {
  const file = new File([text], name);
  Object.defineProperty(file, "text", { value: () => Promise.resolve(text) });
  return file;
}
function paste(text: string, target: EventTarget = window): Event {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
  act(() => { target.dispatchEvent(event); });
  return event;
}
async function mount() {
  state.workspace = await getWorkspaceData();
  return render(<WorkspaceApp />);
}

beforeEach(async () => {
  vi.stubGlobal("Worker", undefined);
  await db.delete();
  await db.open();
  await ensureStarterWorkspace();
  await updateSettings({ locale: "en", onboardingComplete: true });
  state.privacy = false;
  Object.defineProperty(performance, "mark", { configurable: true, value: vi.fn() });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
  Object.defineProperty(globalThis, "CSS", { configurable: true, value: { escape: (value: string) => value, supports: () => false } });
});
afterEach(async () => { cleanup(); await db.delete(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("dropping a file anywhere on the tab", () => {
  it("previews the file, writes nothing until confirmed and then fills one Board per section", async () => {
    await mount();
    expect(drag("dragover", undefined, ["text/plain"]).defaultPrevented).toBe(false);
    expect(drag("dragover").defaultPrevented).toBe(true);
    expect(screen.getByText("Drop the file to import it")).toBeVisible();
    drag("dragleave");
    expect(screen.queryByText("Drop the file to import it")).toBeNull();

    expect(drag("drop", textFile("onetab.txt", oneTab)).defaultPrevented).toBe(true);
    const dialog = await screen.findByRole("dialog", { name: "Import bookmarks" });
    expect(await within(dialog).findByText("Bookmarks: 3. No changes written yet.")).toBeVisible();
    expect(within(dialog).getByText("Boards: 2")).toBeVisible();
    expect(await db.bookmarks.count()).toBe(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Imported: 3")).toBeInTheDocument();
    expect((await getWorkspaceData()).bookmarks.map((item) => item.title).sort()).toEqual(["First", "Second", "Third"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers to add only new links when the Page already has them, and hides its name in Privacy Mode", async () => {
    const initial = await getWorkspaceData();
    for (const letter of ["a", "b"]) await createBookmark({ boardId: initial.boards[0]!.id, title: letter, url: `https://${letter}.example/` });
    state.privacy = true;
    await mount();
    drag("drop", textFile("onetab.txt", oneTab));
    const dialog = await screen.findByRole("dialog", { name: "Import bookmarks" });
    expect(await within(dialog).findByLabelText("Where to add them")).toHaveValue(initial.pages[0]!.id);
    expect(dialog).not.toHaveTextContent(initial.pages[0]!.title);
    fireEvent.click(within(dialog).getByRole("button", { name: "Merge" }));
    expect(await screen.findByText("New: 1. Already there: 2")).toBeInTheDocument();
    expect(await db.pages.count()).toBe(1);
  });

  it("says when a file holds no links and never lets Chrome open a dropped file", async () => {
    await mount();
    drag("drop", textFile("notes.txt", "nothing here"));
    expect(await screen.findByText("No links found here")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    paste("https://github.com\nhttps://example.com");
    await screen.findByRole("dialog", { name: "Paste links" });
    expect(drag("dragover").defaultPrevented).toBe(true);
    expect(drag("drop", textFile("onetab.txt", oneTab)).defaultPrevented).toBe(true);
    expect(screen.queryByText("Drop the file to import it")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Import bookmarks" })).toBeNull();
  });
});

describe("pasting a whole export", () => {
  it("tells an export from a few links", () => {
    expect(looksLikeExport(oneTab)).toBe(true);
    expect(looksLikeExport("# A\n- https://a.example\n## B\n- https://b.example")).toBe(true);
    expect(looksLikeExport(Array.from({ length: 201 }, (_, index) => `https://example.com/${index}`).join("\n"))).toBe(true);
    expect(looksLikeExport("https://a.example\n\nhttps://b.example")).toBe(false);
    expect(looksLikeExport("# Reading\nhttps://a.example\nhttps://b.example")).toBe(false);
    expect(looksLikeExport("https://a.example | One")).toBe(false);
  });

  it("opens the import preview from the workspace and from the paste dialog", async () => {
    await mount();
    expect(paste(oneTab).defaultPrevented).toBe(true);
    const dialog = await screen.findByRole("dialog", { name: "Import bookmarks" });
    await within(dialog).findByText("Boards: 2");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();

    const onExport = vi.fn();
    render(<I18nProvider preference="en"><PasteLinksDialog workspace={state.workspace!} boardId={state.workspace!.boards[0]!.id} initialText="" privacy={false} onClose={vi.fn()} onCreated={vi.fn()} onExport={onExport} /></I18nProvider>);
    const field = screen.getByRole("textbox");
    fireEvent.paste(field, { clipboardData: { getData: () => "https://a.example" } });
    expect(onExport).not.toHaveBeenCalled();
    fireEvent.paste(field, { clipboardData: { getData: () => oneTab } });
    expect(onExport).toHaveBeenCalledWith(oneTab);
  });
});
