import { useEffect, useRef } from "react";
import { Modal } from "../../components/Modal";
import type { WorkspaceData } from "../../domain/models";
import { useI18n } from "../../i18n";
import { ImportPreview } from "./ImportPreview";
import { useImportFlow } from "./useImportFlow";
import "./import.css";

export type ImportRequest = { file: File } | { text: string };

interface ImportDialogProps {
  request: ImportRequest;
  workspace: WorkspaceData;
  privacy: boolean;
  onClose: () => void;
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
}

/** Opens when a file is dropped on the New Tab or a long list of links is pasted. */
export function ImportDialog({ request, workspace, privacy, onClose, onUpdated, onError }: ImportDialogProps) {
  const { t } = useI18n();
  const flow = useImportFlow({ workspace, onUpdated, onError, onImported: onClose, onRestored: onClose });
  const started = useRef<ImportRequest | null>(null);
  useEffect(() => {
    if (started.current === request) return;
    started.current = request;
    void ("file" in request ? flow.readFile(request.file) : flow.readText(t("paste.title"), request.text)).then((ready) => { if (!ready) onClose(); });
  }, [flow, onClose, request, t]);
  const close = (): void => { flow.cancel(); onClose(); };
  return (
    <Modal open size="small" title={t("import.title")} description={t("import.dropHint")} className="import-dialog" onClose={close}>
      <ImportPreview flow={flow} privacy={privacy} onCancel={onClose} />
    </Modal>
  );
}
