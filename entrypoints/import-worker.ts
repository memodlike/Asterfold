import { parseImport } from "../src/services/linkImport";

export default defineUnlistedScript(() => {
  self.addEventListener("message", (event: MessageEvent<{ id: string; text: string }>) => {
    const request = event.data;
    try {
      self.postMessage({ id: request.id, ok: true, result: parseImport(request.text) });
    } catch (error) {
      self.postMessage({
        id: request.id,
        ok: false,
        message: error instanceof Error ? error.message.slice(0, 500) : "Import parsing failed",
      });
    }
  });
});
