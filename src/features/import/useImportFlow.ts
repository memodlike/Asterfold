import { useEffect, useRef, useState } from "react";
import type { WorkspaceData } from "../../domain/models";
import { WorkspaceLimitError } from "../../domain/errors";
import { IMPORT_LIMITS } from "../../domain/importLimits";
import { useI18n } from "../../i18n";
import { findImportedPage, importRecords, restoreBackup, type AsterfoldBackup, type ImportRecord } from "../../services/exportImport";
import { parseImportOffThread } from "../../services/importWorker";

export const NEW_PAGE = "new";

interface ImportFlowOptions {
  workspace: WorkspaceData;
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
  /** Runs after bookmarks were written, so the caller can close its dialog and show them. */
  onImported?: () => void;
  onRestored?: () => void;
}

export interface ImportFlow {
  source: string;
  records: ImportRecord[];
  backup: AsterfoldBackup | null;
  parsing: boolean;
  busy: boolean;
  /** The Page that already holds these bookmarks, when there is one. */
  knownPage: WorkspaceData["pages"][number] | null;
  target: string;
  pageTitle: string;
  duplicates: "skip" | "allow";
  setTarget: (value: string) => void;
  setPageTitle: (value: string) => void;
  setDuplicates: (value: "skip" | "allow") => void;
  readFile: (file: File) => Promise<boolean>;
  readText: (label: string, text: string) => Promise<boolean>;
  cancel: () => void;
  commitRecords: () => Promise<void>;
  commitBackup: (strategy: "merge" | "replace") => Promise<void>;
}

/** Reading, previewing and writing one import. Settings and the drop-anywhere dialog share it. */
export function useImportFlow({ workspace, onUpdated, onError, onImported, onRestored }: ImportFlowOptions): ImportFlow {
  const { t } = useI18n();
  const [source, setSource] = useState("");
  const [records, setRecords] = useState<ImportRecord[]>([]);
  const [backup, setBackup] = useState<AsterfoldBackup | null>(null);
  const [parsing, setParsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(NEW_PAGE);
  const [knownPageId, setKnownPageId] = useState<string | null>(null);
  const [pageTitle, setPageTitle] = useState(() => t("settings.importedBookmarks"));
  const [duplicates, setDuplicates] = useState<"skip" | "allow">("skip");
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const clear = (): void => {
    setSource("");
    setRecords([]);
    setBackup(null);
  };
  const cancel = (): void => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setParsing(false);
    clear();
  };
  const read = async (label: string, load: () => Promise<string>): Promise<boolean> => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setParsing(true);
    try {
      const parsed = await parseImportOffThread(await load(), controller.signal);
      if (controller.signal.aborted) return false;
      if (parsed.kind === "records" && parsed.records.length === 0) {
        clear();
        onError(t("import.empty"));
        return false;
      }
      const known = parsed.kind === "records" ? findImportedPage(parsed.records, workspace) : null;
      setSource(label);
      setRecords(parsed.kind === "records" ? parsed.records : []);
      setBackup(parsed.kind === "backup" ? parsed.backup : null);
      setKnownPageId(known);
      setTarget(known ?? NEW_PAGE);
      return true;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) onError(t("error.importPreviewFailed"));
      return false;
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setParsing(false);
      }
    }
  };
  const readFile = async (file: File): Promise<boolean> => {
    if (file.size > IMPORT_LIMITS.fileBytes) { onError(t("error.importTooLarge")); return false; }
    return read(file.name, () => file.text());
  };

  const knownPage = workspace.pages.find((page) => page.id === knownPageId) ?? null;
  const commitRecords = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const pageId = target !== NEW_PAGE && knownPage ? knownPage.id : null;
      const summary = await importRecords(records, { pageTitle, ...(pageId ? { pageId } : {}) }, pageId ? "skip" : duplicates);
      onUpdated(pageId
        ? t("import.updated", { count: summary.imported, skipped: summary.skippedDuplicates })
        : t("settings.imported", { count: summary.imported }));
      clear();
      onImported?.();
    } catch (error) {
      onError(t(error instanceof WorkspaceLimitError ? "error.workspaceLimit" : "error.importFailed"));
    } finally {
      setBusy(false);
    }
  };
  const commitBackup = async (strategy: "merge" | "replace"): Promise<void> => {
    if (!backup || busy) return;
    if (strategy === "replace" && backup.scope !== "full") { onError(t("error.restoreFailed")); return; }
    if (strategy === "replace" && !window.confirm(t("settings.restoreConfirmation"))) return;
    setBusy(true);
    try {
      await restoreBackup(backup, strategy);
      onUpdated(t("settings.backupRestored"));
      clear();
      onRestored?.();
    } catch (error) {
      onError(t(error instanceof WorkspaceLimitError ? "error.workspaceLimit" : "error.restoreFailed"));
    } finally {
      setBusy(false);
    }
  };

  return {
    source, records, backup, parsing, busy, knownPage, target, pageTitle, duplicates,
    setTarget, setPageTitle, setDuplicates,
    readFile, readText: (label, text) => read(label, () => Promise.resolve(text)), cancel, commitRecords, commitBackup,
  };
}
