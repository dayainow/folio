import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { scheduleText, type Task } from "./model";
import { useProjectLanguage } from "./project-language";
import { ScheduleSummary } from "./schedule-summary";
import type { ScheduleImpact } from "./schedule-impact";

type Props = {
  plan: ScheduleImpact;
  rows: Task[];
  ownerLabel: (owner: string) => string;
  numbers: ReadonlyMap<number, string>;
  title: (task: Task) => string;
  note: string;
  setNote: (note: string) => void;
  restoring: boolean;
  error: string;
  cancel: () => void;
  apply: (includeSuccessors: boolean) => void;
};

export function SchedulePreview({ plan, rows, ownerLabel, numbers, title, note, setNote, restoring, error, cancel, apply }: Props) {
  const { en, tr } = useProjectLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  const { before, after, moves, skipped } = plan;
  const linked = !!(moves.length || skipped.length);
  const assignee = (task: Task) => ownerLabel(task.owner) || tr("미배정");
  const name = (task: Task) => (numbers.get(task.id) ?? "#" + task.id) + " · " + title(task);
  const reason = {
    done: tr("완료"),
    unscheduled: tr("일정 미정"),
    range: en ? "Outside date range" : "날짜 범위 초과",
    links: en ? "Check dependencies" : "선행 연결 확인 필요",
  };
  const dates = (from: Task, to: Task) => (
    <div className="wpImpactDates" role="group" aria-label={en ? "Current and proposed dates" : "현재 일정과 변경 예정 일정"}>
      <span>{scheduleText(from, en)}</span>
      <span aria-hidden="true">→</span>
      <strong>{scheduleText(to, en)}</strong>
    </div>
  );
  return (
    <dialog
      ref={dialog}
      className="wpImpact"
      aria-labelledby="impact-title"
      aria-describedby={linked ? "impact-rule" : undefined}
      onCancel={event => { event.preventDefault(); cancel(); }}
    >
      <div className="wpImpactTop">
        <h2 id="impact-title">{linked ? (en ? "Preview schedule changes" : "후속 일정 미리보기") : (en ? "Preview project impact" : "프로젝트 영향 보기")}</h2>
        <button type="button" aria-label={tr("닫기")} onClick={cancel}><X size={18} /></button>
      </div>
      <div className="wpImpactBody" tabIndex={0} role="region" aria-labelledby="impact-title">
        <div className="wpImpactOrigin">
          <small>{restoring ? (en ? "Restore original" : "원본 복원") : linked ? tr("선행 업무") : tr("업무명")} · {assignee(after)}</small>
          <strong>{name(after)}</strong>
          {dates(before, after)}
        </div>
        <ScheduleSummary rows={rows} plan={plan} title={title} ownerLabel={ownerLabel} />
        {!restoring && <label className="wpDecisionNote">
          {en ? "Reason for affected tasks (optional)" : "변경 업무에 남길 사유 (선택)"}
          <input value={note} maxLength={300} onChange={e => setNote(e.target.value)} />
        </label>}
        {linked && <div id="impact-rule">
          {en
            ? "Move overlapping tasks to the day after their last predecessor finishes. Keep durations in calendar days, including weekends. Hidden tasks are included."
            : "겹치는 후속 업무는 모든 선행 업무가 끝난 다음 날로 미룹니다. 주말을 포함한 기간은 그대로 유지합니다. 필터로 숨긴 업무도 포함됩니다."}
        </div>}
        {!!moves.length && (
          <>
            <h3>{en ? "Successors to move" : "이동할 후속 업무"} · {moves.length}</h3>
            <ol>
              {moves.map(move => (
                <li key={move.after.id}>
                  <div>
                    <strong>{name(move.after)}</strong>
                    <b>{en ? "+" + move.days + (move.days === 1 ? " day" : " days") : "+" + move.days + "일"}</b>
                  </div>
                  {dates(move.before, move.after)}
                  <small>{assignee(move.after)} · {en ? "After " : "선행 · "}{name(move.predecessor)}</small>
                </li>
              ))}
            </ol>
          </>
        )}
        {!!skipped.length && (
          <>
            <h3>{en ? "Staying in place" : "이동 제외"} · {skipped.length}</h3>
            <ul>
              {skipped.map(({ task, reason: why }) => (
                <li key={task.id}>
                  <div><strong>{name(task)}</strong><span>{reason[why]}</span></div>
                  <small>{assignee(task)} · {scheduleText(task, en)}</small>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <footer>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" onClick={cancel}>{en ? "Cancel" : "취소"}</button>
          <button type="button" className={!moves.length ? "wpPrimary" : undefined} onClick={() => apply(false)}>
            {!linked ? tr("변경사항 저장") : restoring ? (en ? "Restore predecessor only" : "선행 업무만 복원") : (en ? "Save predecessor only" : "선행 업무만 저장")}
          </button>
          {!!moves.length && (
            <button type="button" className="wpPrimary" onClick={() => apply(true)}>
              {en ? `Apply all (${moves.length + 1})` : `모두 적용 (${moves.length + 1}건)`}
            </button>
          )}
        </div>
      </footer>
    </dialog>
  );
}
