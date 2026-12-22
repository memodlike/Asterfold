import { useState } from "react";
import { ImageDown } from "lucide-react";
import { Button } from "../../components/Button";
import type { ThemeConfig } from "../../domain/models";
import { useI18n } from "../../i18n";
import { downloadBlob } from "../../services/exportImport";
import { drawTabPicture } from "./tabPicture";

interface TabPictureOptionProps {
  theme: ThemeConfig;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}

export function TabPictureOption({ theme, onSaved, onError }: TabPictureOptionProps) {
  const { t } = useI18n();
  const [names, setNames] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      downloadBlob("asterfold-tab.png", await drawTabPicture(theme, names));
      onSaved(t("settings.exported", { format: "PNG" }));
    } catch {
      onError(t("picture.failed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="settings-option settings-picture">
      <div><strong>{t("picture.title")}</strong><p className="settings-note">{t("picture.hint")}</p></div>
      <div className="settings-picture__actions">
        <label><input type="checkbox" checked={names} onChange={(event) => setNames(event.target.checked)} />{t("picture.names")}</label>
        <Button icon={<ImageDown size={15} />} disabled={busy} onClick={() => void save()}>{t("picture.save")}</Button>
      </div>
    </div>
  );
}
