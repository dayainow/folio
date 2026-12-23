import { useRef, useState } from "react";
import { Users, X } from "lucide-react";
import { csrfFetch } from "@/lib/csrf";
import { decodeBackup, encodeBackup, type ProjectCopy } from "./project-backup";
import { useProjectLanguage } from "./project-language";

import { teamView, type TeamView, type Revision } from "./team-history";
import { RevisionPanel, historyData } from "./revision-panel";
type Team = { author: string; latest: Revision | null };
type Props = {
  current: ProjectCopy | null;
  base?: string;
  accept: (copy: ProjectCopy, id: string, published: boolean, view?: TeamView) => boolean;
};

export function TeamDialog({ current, base, accept }: Props) {
  const { en } = useProjectLanguage();
  const t = (ko: string, english: string) => en ? english : ko;
  const panel = useRef<HTMLDialogElement>(null);
  const secret = useRef<HTMLInputElement>(null);
  const [team, setTeam] = useState<Team>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [history, setHistory] = useState<ReturnType<typeof historyData>>();
  const [message, setMessage] = useState("");
  const title = t("팀 공유", "Team sharing");
  const latest = team?.latest;
  const linked = !!latest && base === latest.id;
  const [remote, setRemote] = useState<ProjectCopy>();
  function apply(copy: ProjectCopy, id: string, published: boolean, source: Team) {
    if (accept(copy, id, published, source.latest && teamView(source.latest, source.author) || undefined)) {
      if (!published) panel.current?.close();
      else setMessage(t("팀에 공유했습니다.", "Published to the team."));
    } else {
      setMessage(t("내 브라우저에 저장하지 못했습니다. 팀 최신본은 서버에 남아 있습니다.",
        "Local save failed. The latest team copy is still on the server."));
    }
  }
  async function loadHistory(version: number, first = false) {
    if (busy || !secret.current) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await csrfFetch("/api/project-team", {
        method: "POST", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer " + secret.current.value.trim(), "x-folio-action": "history",
          "x-folio-version": String(version), "x-folio-compare": first ? "first" : "previous" },
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      setHistory(historyData(data.selected, data.previous));
    } catch {
      setMessage(t("이 버전의 이력을 읽을 수 없습니다.", "Could not read this revision."));
    } finally { setBusy(false); }
  }
  async function connect(publish: boolean) {
    if (busy || !secret.current || (publish && !current)) return;
    setBusy(true);
    setMessage("");
    setHistory(undefined);
    const headers = { Authorization: "Bearer " + secret.current.value.trim(), "x-folio-base": base ?? "new" };
    try {
      const send = (write: boolean) => csrfFetch("/api/project-team", {
        method: "POST", headers: { ...headers, "x-folio-action": write ? "publish" : "read", "x-folio-note": write ? encodeURIComponent(note.trim()) : "" }, cache: "no-store", redirect: "error",
        body: write && current ? encodeBackup({ ...current, name: remote?.name ?? current.name }) : undefined,
      });
      let result = await send(publish);
      const conflict = result.status === 409;
      if (conflict) result = await send(false);
      if (!result.ok) {
        setTeam(undefined);
        setMessage(result.status === 401 ? t("개인 키를 확인하세요.", "Check your personal key.") :
          t("팀 서버 설정과 프로젝트 데이터를 확인하세요.", "Check the team server and project data."));
        return;
      }
      const data: Team = await result.json();
      const copy = data.latest ? decodeBackup(data.latest.backup).project : undefined;
      setTeam(data);
      setRemote(copy);
      if (publish && !conflict && copy && data.latest) { setNote(""); apply(copy, data.latest.id, true, data); }
    } catch {
      setTeam(undefined);
      setMessage(t("연결 또는 데이터 확인에 실패했습니다. 최신본을 다시 확인하세요.",
        "Connection or validation failed. Check the latest copy again."));
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="wpBackup" title={title} aria-label={title} aria-haspopup="dialog" onClick={() => panel.current?.showModal()}>
      <Users size={16} />{title}
    </button>
    <dialog ref={panel} className="taskImport backupDialog teamDialog" aria-label={title}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => {
        if (secret.current) secret.current.value = "";
        setTeam(undefined); setRemote(undefined); setMessage(""); setHistory(undefined); setNote("");
      }}>
      <div className="importBody">
        <div><h2>{title}</h2><button type="button" disabled={busy} aria-label={t("닫기", "Close")}
          onClick={() => panel.current?.close()}><X size={18} /></button></div>
        <small>{t("초안은 내 브라우저에만 저장됩니다. 공유하면 설명, 결정 이력, 기준 일정을 포함한 전체 업무를 팀원이 볼 수 있습니다.",
          "Drafts stay local. Publishing shares all tasks, descriptions, decision notes and the baseline with your team.")}</small>
        <form onSubmit={event => { event.preventDefault(); void connect(false); }}>
          <label>{t("개인 키", "Personal key")}
            <input ref={secret} type="password" autoComplete="off" required maxLength={128} disabled={busy}
              onChange={() => { setTeam(undefined); setMessage(""); setRemote(undefined); setHistory(undefined); setNote(""); }} />
          </label>
          <button type="submit" disabled={busy}>{t("최신본 확인", "Check latest")}</button>
        </form>
        {team && <>
          <small>{t("접속자", "Signed in as")} · {team.author}</small>
          {current && <p>{t("내 작업", "Local")} · {current.name} ({current.tasks.length})</p>}
          {latest && remote && <section className="wpRestorePreview">
            <strong>{remote.name} · v{latest.version} ({remote.tasks.length})</strong>
            <small>{latest.author} · {new Date(latest.at).toLocaleString(en ? "en-US" : "ko-KR")}</small>
            {!linked && <p role="status">{base
              ? t("다른 팀원이 먼저 공유했습니다. 내 초안은 유지됩니다. 최신본을 별도로 열어 변경 사항을 확인하세요.",
                "A newer version exists. Your draft is safe. Open the latest copy separately to compare.")
              : t("최신본을 새 프로젝트로 열어 편집하세요. 현재 프로젝트는 유지됩니다.",
                "Open the latest copy to edit. Your current project will be kept.")}</p>}
          </section>}
          {latest && <button type="button" className="wpHistoryToggle" disabled={busy} aria-expanded={!!history}
            onClick={() => history ? setHistory(undefined) : void loadHistory(latest.version)}>
            {history ? t("공유 이력 닫기", "Hide history") : t("공유 이력 보기", "View history")}
          </button>}
          {history && latest && <RevisionPanel key={history.selected.version + "-" + history.previous?.version}
            data={history} en={en} latest={latest.version} busy={busy} load={loadHistory} />}
          {(linked || (!latest && !base) || note) && <label>{t("공유 메모 (선택)", "Publication note (optional)")}
            <input type="text" value={note} disabled={busy} maxLength={300}
              placeholder={t("예) 검수 일정 합의로 납품일 변경", "Why is this version changing?")}
              onChange={event => setNote(event.target.value)} />
          </label>}
          <footer>
            {latest && remote && !linked && <button type="button" className="wpPrimary" disabled={busy}
              onClick={() => apply(remote, latest.id, false, team)}>{t("최신본을 사본으로 열기", "Open latest as a copy")}</button>}
            {!history && (linked || (!latest && !base)) && <button type="button" className="wpPrimary" disabled={busy || !current}
              onClick={() => void connect(true)}>{t("전체 업무 공유", "Publish all tasks")}</button>}
            {!latest && base && <small>{t("연결된 팀 버전을 찾을 수 없습니다.", "Linked team version unavailable.")}</small>}
          </footer>
        </>}
        {message && <p role="status">{message}</p>}
      </div>
    </dialog>
  </>;
}
