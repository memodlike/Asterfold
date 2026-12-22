import { useMemo } from "react";
import { Button } from "../../components/Button";
import { SelectField, type SelectOption } from "../../components/SelectField";
import { useI18n } from "../../i18n";
import { countSections } from "../../services/linkImport";
import { NEW_PAGE, type ImportFlow } from "./useImportFlow";

/** What was found in the file and where it will go. Nothing is written before the primary button. */
export function ImportPreview({ flow, privacy = false, onCancel }: { flow: ImportFlow; privacy?: boolean; onCancel?: () => void }) {
  const { t } = useI18n();
  const boards = useMemo(() => countSections(flow.records), [flow.records]);
  const cancel = (): void => { flow.cancel(); onCancel?.(); };
  const duplicateOptions: ReadonlyArray<SelectOption> = [
    { value: "skip", label: t("settings.skip") },
    { value: "allow", label: t("settings.allow") },
  ];

  if (flow.parsing) return <div className="import-preview" role="status"><p>{t("settings.importParsing")}</p><Button onClick={cancel}>{t("generic.cancel")}</Button></div>;
  if (flow.records.length > 0) {
    const targets: ReadonlyArray<SelectOption> = flow.knownPage ? [
      { value: flow.knownPage.id, label: t("import.addTo", { page: privacy ? t("generic.page") : flow.knownPage.title }) },
      { value: NEW_PAGE, label: t("import.newPage") },
    ] : [];
    return (
      <div className="import-preview">
        <h3>{flow.source}</h3>
        <p><span>{t("settings.importPreview", { count: flow.records.length })}</span> <span>{t("import.boards", { count: boards })}</span></p>
        {targets.length > 0 ? <label className="import-preview__target">{t("import.destination")}<SelectField value={flow.target} options={targets} label={t("import.destination")} onChange={flow.setTarget} disabled={flow.busy} /></label> : null}
        {flow.target === NEW_PAGE ? <div className="form-row">
          <label>{t("settings.defaultPage")}<input value={flow.pageTitle} maxLength={240} onChange={(event) => flow.setPageTitle(event.target.value)} /></label>
          <label>{t("settings.duplicates")}<SelectField value={flow.duplicates} options={duplicateOptions} label={t("settings.duplicates")} onChange={(value) => flow.setDuplicates(value as "skip" | "allow")} /></label>
        </div> : null}
        <div className="button-row">
          <Button onClick={cancel}>{t("generic.cancel")}</Button>
          <Button variant="primary" disabled={flow.busy} onClick={() => void flow.commitRecords()}>{t(flow.target === NEW_PAGE ? "generic.create" : "settings.merge")}</Button>
        </div>
      </div>
    );
  }
  if (flow.backup) {
    const { exportVersion, entities, scope } = flow.backup;
    return (
      <div className="import-preview">
        <h3>{flow.source}</h3>
        <p>{t("settings.backupSummary", { version: exportVersion, pages: entities.pages.length, boards: entities.boards.length, bookmarks: entities.bookmarks.length })}</p>
        <div className="button-row">
          <Button onClick={cancel}>{t("generic.cancel")}</Button>
          <Button disabled={flow.busy} onClick={() => void flow.commitBackup("merge")}>{t("settings.merge")}</Button>
          {scope === "full" ? <Button variant="danger" disabled={flow.busy} onClick={() => void flow.commitBackup("replace")}>{t("settings.replace")}</Button> : null}
        </div>
      </div>
    );
  }
  return null;
}
