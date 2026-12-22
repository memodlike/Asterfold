import { browser } from "wxt/browser";
import { ImportError } from "../domain/errors";
import { parseImport, type ParsedImport } from "./linkImport";

async function parseOffThread<T>(text: string, fallback: () => T, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new DOMException("Import cancelled", "AbortError");
  if (typeof Worker === "undefined" || !browser.runtime?.getURL) return fallback();
  const worker = new Worker(browser.runtime.getURL("/import-worker.js"));
  const id = crypto.randomUUID();
  return new Promise<T>((resolve, reject) => {
    let timeout = 0;
    const abort = (): void => {
      cleanup();
      reject(new DOMException("Import cancelled", "AbortError"));
    };
    const cleanup = (): void => {
      window.clearTimeout(timeout);
      worker.terminate();
      signal?.removeEventListener("abort", abort);
    };
    timeout = window.setTimeout(() => {
      cleanup();
      reject(new ImportError("Import worker timed out"));
    }, 30_000);
    signal?.addEventListener("abort", abort, { once: true });
    worker.addEventListener("error", () => {
      cleanup();
      reject(new ImportError("Import worker failed"));
    }, { once: true });
    worker.addEventListener("message", (event: MessageEvent<{ id: string; ok: boolean; result?: T; message?: string }>) => {
      if (event.data.id !== id) return;
      cleanup();
      if (event.data.ok && event.data.result) resolve(event.data.result);
      else reject(new ImportError(event.data.message ?? "Import validation failed"));
    });
    worker.postMessage({ id, text });
  });
}

/** Reads a dropped, chosen or pasted import without blocking the page; the format is recognised from the content. */
export const parseImportOffThread = (text: string, signal?: AbortSignal): Promise<ParsedImport> =>
  parseOffThread(text, () => parseImport(text), signal);
