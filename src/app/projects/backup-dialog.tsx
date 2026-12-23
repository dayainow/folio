import { useLayoutEffect, useRef, useState } from "react";
import { Archive, Download, X } from "lucide-react";
import { backupMessage, downloadBackup, readBackup, type Backup, type ProjectCopy } from "./project-backup";
import { useProjectLanguage } from "./project-language";
import { projectName } from "./project-workspace";
import { compareBaseline } from "./schedule-baseline";

type Props = {
  current: ProjectCopy | null;
  taken: string[];
  preview: boolean;
  blocked: boolean;
  damagedBaseline: boolean;
  error: string;
  restore: (copy: ProjectCopy) => boolean;
};

export function BackupButton(props: Props) {
  const { en } = useProjectLanguage();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = en ? "Backup and restore" : "백업 및 복원";
  return (
    <>
      <button ref={trigger} type="button" className="wpBackup" title={title} aria-label={title} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Archive size={16} aria-hidden />{title}
      </button>
      {open && <BackupDialog {...props} title={title} close={() => {
        setOpen(false);
        trigger.current?.focus();
      }} />}
    </>
  );
}

function BackupDialog({ current, taken, preview, blocked, damagedBaseline, error, restore, title, close }:
  Props & { title: string; close: () => void }) {
  const { en, tr } = useProjectLanguage();
  const t = (ko: string, english: string) => en ? english : ko;
  const panel = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, fail] = useState("");
  const [attempted, attempt] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [name, rename] = useState("");
  const resolved = backup ? projectName(name.trim() || backup.project.name, taken) : "";

  useLayoutEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("button")?.focus();
    return () => { dialog.close(); };
  }, []);

  function finish() {
    request.current++;
    panel.current?.close();
    close();
  }

  async function select(file?: File) {
    const sequence = ++request.current;
    setBackup(null);
    rename("");
    fail("");
    attempt(false);
    setBusy(!!file);
    if (!file) return;
    try {
      const next = await readBackup(file);
      if (sequence === request.current) setBackup(next);
    } catch (error) {
      if (sequence === request.current) fail(backupMessage(error, en, "read"));
    } finally {
      if (sequence === request.current) setBusy(false);
    }
  }

  function save() {
    if (!current) return;
    try {
      downloadBackup(current);
      setExportMessage(t("다운로드 목록에서 JSON 파일을 확인하세요.", "Check your downloads for the JSON file."));
    } catch (error) {
      setExportMessage(backupMessage(error, en, "download"));
    }
  }

  return (
    <dialog ref={panel} className="taskImport backupDialog" aria-label={title}
      onCancel={event => { event.preventDefault(); finish(); }}>
      <div className="importBody">
        <div>
          <h2>{title}</h2>
          <button type="button" aria-label={tr("닫기")} onClick={finish}><X size={18} /></button>
        </div>
        {!current && <small role="status">{t("현재 프로젝트를 모두 읽을 수 없어 다운로드할 수 없습니다. 원본과 초안을 확인하세요.",
          "Download unavailable until the entire project loads. Check the source and local drafts.")}</small>}
        {current && <>
          <section className="wpBackupSource">
            <div>
              <strong>{current.name}</strong>
              <small>{en ? `All ${current.tasks.length} tasks · ${current.baseline ? "With baseline" : "No baseline"}`
                : `전체 업무 ${current.tasks.length}건 · 기준 일정 ${current.baseline ? "포함" : "없음"}`}</small>
            </div>
            <button type="button" onClick={save}><Download size={15} aria-hidden />
              {t("JSON 백업 다운로드", "Download JSON backup")}</button>
          </section>
          {damagedBaseline && <p role="alert">{t("손상된 기준 일정은 백업에서 제외됩니다.",
            "This backup excludes the damaged baseline.")}</p>}
          <small>{t("필터로 숨긴 업무와 설명, 담당자, 업무 연결이 포함됩니다. 암호화되지 않은 파일이므로 안전한 곳에 보관하세요.",
            "Includes filtered-out tasks, descriptions, assignees and links. Keep this unencrypted file somewhere safe.")}</small>
          {exportMessage && <small role="status">{exportMessage}</small>}
        </>}
        <label>
          {t("복원할 프로젝트 백업 선택", "Choose a project backup")}
          <input type="file" accept=".json,application/json" aria-describedby="wp-backup-hint"
            aria-invalid={failure ? true : undefined} onChange={event => {
            void select(event.currentTarget.files?.[0]);
          }} />
        </label>
        <small id="wp-backup-hint">{t("이 기기에서만 파일을 확인합니다. 기존 프로젝트는 그대로 유지됩니다.",
          "The file stays on this device. Existing projects stay intact.")}{" "}
          {t("JSON 파일 1개 · 최대 5 MiB, 업무 5,000건.", "One JSON file · Up to 5 MiB and 5,000 tasks.")}{" "}
          {preview && t("체험판은 새로고침하면 초기화됩니다.", "Reloading clears demo changes.")}</small>
        {busy && <small role="status">{t("파일 확인 중…", "Checking file…")}</small>}
        {failure && <p role="alert">{failure}</p>}
        {backup && <>
          <RestorePreview backup={backup} en={en} />
          <label>{t("새 프로젝트명 (선택)", "New project name (optional)")}
            <input type="text" maxLength={60} placeholder={resolved} value={name}
              onChange={event => rename(event.target.value)} />
          </label>
          <strong role="status">{en ? `New project: ${resolved}` : `새 프로젝트 · ${resolved}`}</strong>
        </>}
        {blocked && <p role="alert">{t("기존 프로젝트 목록을 읽을 수 없어 복원을 막았습니다. 다른 브라우저에서 파일을 여세요.",
          "The project list could not be read. To protect it, restore this file in another browser.")}</p>}
        {attempted && error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={finish}>{t("취소", "Cancel")}</button>
          <button type="button" className="wpPrimary" disabled={!backup || blocked || busy} onClick={() => {
            if (!backup || blocked || busy) return;
            attempt(true);
            if (restore({ ...backup.project, name: resolved })) finish();
          }}>{t("새 프로젝트로 복원", "Restore as new project")}</button>
        </footer>
      </div>
    </dialog>
  );
}

function RestorePreview({ backup, en }: { backup: Backup; en: boolean }) {
  const { name, tasks, baseline } = backup.project;
  const links = tasks.reduce((sum, task) => sum + (task.predecessorIds?.length ?? 0), 0);
  const comparison = baseline && compareBaseline(baseline, tasks);
  const saved = new Date(backup.exportedAt).toLocaleString(en ? "en-US" : "ko-KR");
  return (
    <section className="wpRestorePreview" aria-live="polite" aria-atomic="true" aria-label={en ? "Restore preview" : "복원 미리보기"}>
      <h3>{en ? "Restore preview" : "복원 미리보기"} · {name}</h3>
      <small>{saved}</small>
      <span>{en ? `${tasks.length} tasks · ${links} predecessor links` : `업무 ${tasks.length}건 · 선행 연결 ${links}건`}</span>
      <span>{comparison
        ? en ? `Baseline · ${comparison.changed.size} changed · ${comparison.added} added · ${comparison.removed} removed`
          : `기준 일정 · 변경 ${comparison.changed.size}건 · 추가 ${comparison.added}건 · 제외 ${comparison.removed}건`
        : en ? "No baseline" : "기준 일정 없음"}</span>
      {tasks.length > 0 && <small>{tasks.slice(0, 3).map(task => task.title).join(" · ")}{tasks.length > 3 && " …"}</small>}
    </section>
  );
}
