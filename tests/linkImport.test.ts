import "fake-indexeddb/auto";
import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AsterfoldDatabase } from "../src/db/database";
import { createBookmark, ensureStarterWorkspace, getWorkspaceData, moveBookmarkToIndex, updateBoard } from "../src/db/repository";
import { analyzePastedLinks } from "../src/domain/pasteLinks";
import { createBackup, findImportedPage, folderPathId, importRecords, parseNetscapeHtml, serializeBackup, toMarkdown, type ImportRecord } from "../src/services/exportImport";
import { countSections, parseImport, parseLinkText } from "../src/services/linkImport";

const summary = (records: ImportRecord[]): string[] => records.map((record) => `${record.folderPath.join(" / ")} :: ${record.title} -> ${record.url}`);
const recordsOf = (text: string): ImportRecord[] => {
  const parsed = parseImport(text);
  if (parsed.kind !== "records") throw new Error("Expected records");
  return parsed.records;
};

beforeEach(() => { vi.stubGlobal("Blob", NodeBlob); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("names next to pasted links", () => {
  it("keeps Markdown, OneTab and tab-separated names instead of guessing from the address", () => {
    expect(analyzePastedLinks([
      "- [Q3 roadmap draft](https://www.notion.so/abc)",
      "https://news.ycombinator.com/item?id=1 | Show HN: Something | Hacker News",
      "Team calendar\thttps://calendar.google.com/",
      "https://example.com/report\tAnnual report",
      "see https://github.com/ for code",
    ].join("\n")).items.map((item) => item.title)).toEqual([
      "Q3 roadmap draft", "Show HN: Something | Hacker News", "Team calendar", "Annual report", "GitHub",
    ]);
  });

  it("reads escaped and nested brackets and escaped parentheses in a target", () => {
    expect(analyzePastedLinks("[Array \\[docs\\] [v2]](https://en.wikipedia.org/wiki/Function_\\(mathematics\\))").items).toEqual([
      { url: "https://en.wikipedia.org/wiki/Function_(mathematics)", title: "Array [docs] [v2]" },
    ]);
  });

  it("stays linear on one huge line", () => {
    const line = Array.from({ length: 20_000 }, (_, index) => `[n${index}](https://example.com/${index})`).join(" ");
    const started = performance.now();
    expect(parseLinkText(line)).toHaveLength(20_000);
    expect(performance.now() - started).toBeLessThan(4_000);
  });
});

describe("import formats", () => {
  it("turns an Arc export into one folder per section", () => {
    expect(summary(recordsOf([
      "# Arc Data Export", "", "# Work", "", "## Favorites", "- https://mail.google.com/mail/u/0/#inbox", "",
      "## Dev tools", "- [Our repo](https://github.com/)", "", "### Docs", "- https://developer.mozilla.org/en-US/docs/Web", "",
      "# Personal", "", "## Favorites", "- https://www.youtube.com/", "- not a link",
    ].join("\n")))).toEqual([
      "Work / Favorites :: Gmail -> https://mail.google.com/mail/u/0/#inbox",
      "Work / Dev tools :: Our repo -> https://github.com/",
      "Work / Dev tools / Docs :: Mozilla -> https://developer.mozilla.org/en-US/docs/Web",
      "Personal / Favorites :: YouTube -> https://www.youtube.com/",
    ]);
  });

  it("reads folders written as nested lists", () => {
    expect(summary(recordsOf("## Space\n- Reading\n  - [One](https://one.example/)\n  - Deep\n    - [Two](https://two.example/)\n- [Three](https://three.example/)"))).toEqual([
      "Space / Reading :: One -> https://one.example/",
      "Space / Reading / Deep :: Two -> https://two.example/",
      "Space :: Three -> https://three.example/",
    ]);
  });

  it("splits a OneTab export into its tab groups", () => {
    const records = recordsOf("https://a.example/ | First\nhttps://b.example/ | Second\n\nhttps://c.example/ | Third\n");
    expect(summary(records)).toEqual([
      "OneTab 1 :: First -> https://a.example/", "OneTab 1 :: Second -> https://b.example/", "OneTab 2 :: Third -> https://c.example/",
    ]);
    expect(countSections(records)).toBe(2);
  });

  it("uses a bare line above a list as its name only for files", () => {
    const text = "Recipes:\nhttps://a.example/\n\nTravel\nhttps://b.example/";
    expect(recordsOf(text).map((record) => record.folderPath)).toEqual([["Recipes"], ["Travel"]]);
    expect(countSections(parseLinkText(text))).toBe(1);
  });

  it("reads every Toby layout and prefers the name the user gave a card", () => {
    const lists = [{ title: "Research", cards: [
      { title: "Raw title", customTitle: "My title", customDescription: "Note", url: "https://a.example/" },
      { title: "Second", customTitle: "", url: "https://b.example/" },
      { title: "Bad", url: "javascript:alert(1)" }, null,
    ] }];
    const expected = ["Research :: My title -> https://a.example/", "Research :: Second -> https://b.example/"];
    expect(summary(recordsOf(JSON.stringify({ version: 3, lists })))).toEqual(expected);
    expect(summary(recordsOf(JSON.stringify(lists)))).toEqual(expected);
    expect(recordsOf(JSON.stringify({ version: 3, lists }))[0]!.description).toBe("Note");
    expect(recordsOf(JSON.stringify({ version: 4, groups: [{ name: "Team", lists }, { name: "Home", lists }] })).map((record) => record.folderPath.join("/"))).toEqual([
      "Team/Research", "Team/Research", "Home/Research", "Home/Research",
    ]);
  });

  it("reads Arc's sidebar file with spaces, folders, favorites and today tabs", () => {
    const tab = (id: string, savedURL: string, savedTitle: string, title?: string) => ({ id, childrenIds: [], ...(title ? { title } : {}), data: { tab: { savedURL, savedTitle } } });
    const items = [
      { id: "top", childrenIds: ["t0"], data: { itemContainer: {} } }, tab("t0", "https://mail.example/", "Mail"),
      { id: "pin", childrenIds: ["f1", "t1"], data: { itemContainer: {} } },
      { id: "f1", title: "Dev", childrenIds: ["t2"], data: { list: {} } },
      tab("t1", "https://one.example/", "Saved", "Renamed"), tab("t2", "https://two.example/", "Two"),
      { id: "un", childrenIds: ["t3", "pin"], data: { itemContainer: {} } }, tab("t3", "https://three.example/", "Three"),
    ];
    expect(summary(recordsOf(JSON.stringify({ sidebar: { containers: [{ global: {} }, {
      topAppsContainerIDs: [{ default: true }, "top"],
      spaces: ["s", { id: "s", title: "Work", containerIDs: ["pinned", "pin", "unpinned", "un"] }],
      items: items.flatMap((item) => [item.id, item]),
    }] } })))).toEqual([
      "Favorites :: Mail -> https://mail.example/", "Work / Dev :: Two -> https://two.example/",
      "Work :: Renamed -> https://one.example/", "Work / Today :: Three -> https://three.example/",
    ]);
  });

  it("still recognises browser exports, Asterfold backups and broken JSON", async () => {
    expect(recordsOf('<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><DT><A HREF="https://example.com/">Example</A></DL>')).toHaveLength(1);
    const database = new AsterfoldDatabase(`asterfold-format-${crypto.randomUUID()}`);
    await ensureStarterWorkspace(database);
    expect(parseImport(serializeBackup(await createBackup({}, database))).kind).toBe("backup");
    await database.delete();
    expect(() => parseImport('{"formatVersion":')).toThrow("not valid JSON");
    expect(() => parseImport('{"lists":[],"__proto__":{}}')).toThrow();
    expect(summary(recordsOf("[Docs](https://docs.example/)"))).toEqual([" :: Docs -> https://docs.example/"]);
  });
});

describe("importing the same bookmarks again", () => {
  let database: AsterfoldDatabase;
  beforeEach(async () => {
    database = new AsterfoldDatabase(`asterfold-again-${crypto.randomUUID()}`);
    await database.open();
  });
  afterEach(async () => { await database.delete(); });

  const html = (extra = ""): ImportRecord[] => parseNetscapeHtml(`<DL><p>
    <DT><H3>Work</H3><DL><p><DT><H3>Docs</H3><DL><p><DT><A HREF="https://a.example/">A</A>${extra}</DL><p></DL><p>
    <DT><H3>Home</H3><DL><p><DT><H3>Docs</H3><DL><p><DT><A HREF="https://b.example/">B</A></DL><p></DL><p></DL>`);

  it("adds only what is new, to the same Boards, even after the user renamed and rearranged them", async () => {
    await importRecords(html(), { pageTitle: "Imported" }, "skip", database);
    let data = await getWorkspaceData(database);
    const pageId = data.settings.activePageId!;
    const boards = data.boards.filter((board) => board.pageId === pageId);
    expect(boards.map((board) => board.title).sort()).toEqual(["Home / Docs", "Work / Docs"]);

    const work = boards.find((board) => board.title === "Work / Docs")!;
    const home = boards.find((board) => board.title === "Home / Docs")!;
    await updateBoard(work.id, { title: "Handbook" }, database);
    const moved = data.bookmarks.find((bookmark) => bookmark.url === "https://a.example/")!;
    await moveBookmarkToIndex(moved.id, home.id, 0, database);

    const next = html('<DT><A HREF="https://new.example/">New</A>');
    data = await getWorkspaceData(database);
    expect(findImportedPage(next, data)).toBe(pageId);
    expect(await importRecords(next, { pageTitle: "Imported", pageId }, "skip", database)).toMatchObject({ imported: 1, skippedDuplicates: 2 });

    data = await getWorkspaceData(database);
    expect(data.boards.filter((board) => board.pageId === pageId)).toHaveLength(2);
    expect(data.bookmarks.find((bookmark) => bookmark.url === "https://new.example/")!.boardId).toBe(work.id);
    expect(data.bookmarks.find((bookmark) => bookmark.url === "https://a.example/")!.boardId).toBe(home.id);
  });

  it("does not suggest a Page that shares only a few links", async () => {
    const workspace = await ensureStarterWorkspace(database);
    await createBookmark({ boardId: workspace.boards[0]!.id, url: "https://a.example/", title: "A" }, {}, database);
    const data = await getWorkspaceData(database);
    expect(findImportedPage([...html(), ...html('<DT><A HREF="https://c.example/">C</A>')], data)).toBeNull();
    expect(findImportedPage([], data)).toBeNull();
  });

  it("round-trips its own Markdown export with Pages, Boards, names and notes", async () => {
    const workspace = await ensureStarterWorkspace(database);
    await createBookmark({ boardId: workspace.boards[0]!.id, url: "https://en.wikipedia.org/wiki/Set_(mathematics)", title: "Sets [draft]", description: "Read first" }, {}, database);
    const [record] = recordsOf(toMarkdown(await createBackup({}, database)));
    expect(record).toMatchObject({
      url: "https://en.wikipedia.org/wiki/Set_(mathematics)", title: "Sets [draft]", description: "Read first",
      folderPath: [workspace.pages[0]!.title, workspace.boards[0]!.title],
    });
  });

  it("gives different paths different ids that fit the backup schema", () => {
    const ids = [["a", "b"], ["a/b"], ["b", "a"], ["a"], []].map(folderPathId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^path:[0-9a-f]{16}$/u);
  });
});
