import { useState } from "react";
import { scheduleText, statuses, type Task } from "./model";
import { datesChanged, dateOffset } from "./schedule-baseline";
import { decodeBackup } from "./project-backup";
import { revisionChanges, type Revision } from "./team-history";

export function historyData(selected: Revision, previous: Revision | null) {
  const after = decodeBackup(selected.backup).project;
  const before = previous && decodeBackup(previous.backup).project;
  return { ...revisionChanges(before?.tasks ?? [], after.tasks), selected, previous };
}

type Props = {
  data: ReturnType<typeof historyData>;
  latest: number;
  en: boolean;
  busy: boolean;
  load: (version: number, first: boolean) => void;
};

export function RevisionPanel({data, latest, en, busy, load}: Props) {
  const { selected, previous, beforeEnd, afterEnd, changed } = data;
  const [limit, setLimit] = useState(20);
  const [datesOnly, setDatesOnly] = useState(false);
  const t = (ko: string, english: string) => en ? english : ko;
  const first = previous?.version === 1 && selected.version > 2;
  const rows = datesOnly ? changed.filter(row => row.before && row.after && datesChanged(row.before, row.after)) : changed;
  const shift = dateOffset(beforeEnd, afterEnd);
  const display = (task: Task) => (task.owner || t("미배정", "Unassigned")) + " · " +
    (en ? task.status : statuses[task.status] || task.status) + " · " + task.progress + "%";
  return <section className="wpHistory" aria-label={t("공유 이력", "Version history")}>
    <div className="wpHistoryNav">
      <button disabled={busy || selected.version <= 1} onClick={() => load(selected.version - 1, first)}>
        {t("이전 버전", "Previous")}
      </button>
      <strong>v{selected.version} / v{latest}</strong>
      <button disabled={busy || selected.version === latest} onClick={() => load(selected.version + 1, first)}>
        {t("다음 버전", "Next")}
      </button>
    </div>
    <p>{t("공유자", "Published by")} · {selected.author} · <time dateTime={selected.at}>
      {new Date(selected.at).toLocaleString(en ? "en-US" : "ko-KR")}
    </time></p>
    <strong>{selected.note || t("공유 메모 없음", "No publication note")}</strong>
    {selected.version > 2 && <label>{t("비교 기준", "Compare with")}
      <select disabled={busy} value={first ? "first" : "previous"}
        onChange={event => load(selected.version, event.target.value === "first")}>
        <option value="previous">{t("직전 공유본", "Previous version")} · v{selected.version - 1}</option>
        <option value="first">{t("최초 공유본", "First version")} · v1</option>
      </select>
    </label>}
    <div className="wpHistoryDates">
      {previous ? "v" + previous.version + " → v" + selected.version : t("최초 공유본", "First version")}
      <strong>{t("최종 종료일", "Last end")} · {previous && (beforeEnd || "—") + " → "}{afterEnd || "—"}
        {shift !== null && " (" + (shift > 0 ? "+" : "") + shift + t("일)", "d)")}
      </strong>
    </div>
    <div className="wpHistoryNav">
      <b>{previous ? t("변경 업무", "Changed tasks") : t("전체 업무", "All tasks")} · {rows.length}</b>
      {previous && <button aria-pressed={datesOnly} onClick={() => { setDatesOnly(!datesOnly); setLimit(20); }}>
        {t("날짜 변경만", "Dates only")}
      </button>}
    </div>
    {rows.slice(0, limit).map(({before, after}) => {
      const task = (after ?? before)!;
      const note = after?.decisions?.at(-1);
      return <div className="wpHistoryItem" key={task.id}>
        <strong>{!before && previous ? t("추가 · ", "Added · ") : !after ? t("삭제 · ", "Removed · ") : ""}
          {before && before.title !== task.title && before.title + " → "}{task.title}</strong>
        <span>{before && after && datesChanged(before, after) && scheduleText(before, en) + " → "}{scheduleText(task, en)}</span>
        <small>{before && after && display(before) !== display(after) && display(before) + " → "}{display(task)}</small>
        {before && after && before.description !== after.description && <small>{t("설명 변경", "Description changed")}</small>}
        {before && after && (before.parent !== after.parent ||
          JSON.stringify(before.predecessorIds ?? []) !== JSON.stringify(after.predecessorIds ?? [])) &&
          <small>{t("업무 연결 변경", "Links changed")}</small>}
        {before && after && (before.kind !== after.kind || before.effort !== after.effort) &&
          <small>{t("유형 또는 예상 시간 변경", "Type or estimate changed")}</small>}
        {before && after && before.outcome !== after.outcome && <small>{t("결과 기록 변경", "Outcome changed")}</small>}
        {after?.actual?.by && after.actual.by !== before?.actual?.by &&
          <small>{t("완료 처리자 (직접 입력)", "Completed by (self-reported)")} · {after.actual.by}</small>}
        {after?.actual?.finished && after.actual.finished !== before?.actual?.finished &&
          <small>{t("완료 처리", "Completed")} · {new Date(after.actual.finished).toLocaleString(en ? "en-US" : "ko-KR")}</small>}
        {note && note.at !== before?.decisions?.at(-1)?.at && <span>{t("결정", "Decision")} · {note.note}</span>}
      </div>;
    })}
    {rows.length > limit && <button onClick={() => setLimit(limit + 20)}>{t("더 보기", "Show more")}</button>}
  </section>;
}
