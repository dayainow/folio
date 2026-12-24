import { CalendarCheck2 } from "lucide-react";
import { scheduleText, type Task } from "./model";
import { useProjectLanguage } from "./project-language";
import {
  compareBaseline, dateOffset, datesChanged, type Baseline, type Dates,
} from "./schedule-baseline";

function difference(before: Dates, after: Dates, en: boolean) {
  function describe(field: keyof Dates, label: string) {
    if (before[field] === after[field]) return "";
    const days = dateOffset(before[field], after[field]);
    if (days !== null) return label + " " + (days > 0 ? "+" : "") + days + (en ? "d" : "일");
    if (!after[field]) return label + (en ? " cleared" : " 미정");
    if (!before[field]) return label + (en ? " set" : " 지정");
    return label + (en ? " changed" : " 변경");
  }
  return [
    describe("start", en ? "Start" : "시작"),
    describe("end", en ? "End" : "종료"),
  ].filter(Boolean).join(" · ") || (en ? "No change" : "변경 없음");
}

export function BaselineDifference({ baseline, task, detail, id }: {
  baseline: Baseline;
  task: Task;
  detail?: boolean;
  id?: string;
}) {
  const { en } = useProjectLanguage();
  const before = baseline.dates[task.id];
  if (!before) return <small className="wpDifference" id={id}>{en ? "Added since baseline" : "기준 저장 후 추가"}</small>;
  if (!detail && !datesChanged(before, task)) return null;
  return (
    <small className="wpDifference" id={id}>
      {en ? "Baseline " : "기준 "}{scheduleText(before, en)}
      <strong>{difference(before, task, en)}</strong>
    </small>
  );
}

export function BaselinePanel({ comparison, count, preview, change }: {
  comparison?: { baseline: Baseline; result: ReturnType<typeof compareBaseline> };
  count: number;
  preview: boolean;
  change: (clear: boolean) => void;
}) {
  const { en } = useProjectLanguage();
  const title = en ? "Schedule baseline" : "기준 일정";
  const location = preview ? (en ? "Until reload" : "새로고침 전까지") : (en ? "This browser only" : "이 브라우저에만 저장");
  const result = comparison?.result;
  const saved = comparison?.baseline.savedAt;
  const scope = en ? `All tasks in this project (${count})` : `이 프로젝트 전체 ${count}건`;
  return (
    <section className="wpBaseline" aria-label={title}>
      <div>
        <div className="wpBaselineTitle">
          <CalendarCheck2 size={16} aria-hidden="true" />
          <strong>{title}</strong>
          {saved && <time dateTime={saved}>{new Date(saved).toLocaleString(en ? "en-US" : "ko-KR", {
            dateStyle: "medium", timeStyle: "short",
          })}</time>}
          <small>{scope} · {location}</small>
        </div>
        {result ? (
          <div role="status">
            <div className="wpBounds">
              <span>{en ? "Baseline " : "기준 "}{scheduleText(result.before, en)}</span>
              <span>{en ? "Current " : "현재 "}{scheduleText(result.current, en)}</span>
              <strong>{datesChanged(result.before, result.current)
                ? difference(result.before, result.current, en)
                : en ? "Project dates unchanged" : "전체 기간 동일"}</strong>
            </div>
            <small>
              {en
                ? `Dates changed: ${result.changed.size} · Later finish: ${result.later} · Earlier finish: ${result.earlier}`
                : `일정 변경 ${result.changed.size}건 · 종료 지연 ${result.later}건 · 종료 앞당김 ${result.earlier}건`}
              {!!result.added && (en ? ` · Added: ${result.added}` : ` · 추가 ${result.added}건`)}
              {!!result.removed && (en ? ` · Removed: ${result.removed}` : ` · 제외 ${result.removed}건`)}
            </small>
          </div>
        ) : (
          <small>{en ? "Save the current dates to see how far tasks move." : "지금 일정을 저장하면 업무별로 시작일과 종료일이 며칠 바뀌었는지 볼 수 있습니다."}</small>
        )}
      </div>
      <div className="wpBaselineActions">
        {result && (
          <button onClick={() => {
            if (window.confirm(en ? "Delete the schedule baseline and initial comparison? Tasks and request records stay intact." : "기준 일정과 최초 비교 기준을 삭제할까요? 업무와 요청 이력은 유지됩니다.")) change(true);
          }}>{en ? "Remove baseline" : "기준 삭제"}</button>
        )}
        <button disabled={!count} onClick={() => {
          if (!result || window.confirm(en
            ? `Replace this baseline with the current dates of all ${count} tasks, including hidden tasks?`
            : `숨겨진 업무를 포함한 전체 ${count}건의 현재 일정으로 기준을 교체할까요?`)) change(false);
        }}>
          {result ? (en ? "Replace baseline" : "기준 교체") : (en ? "Save baseline" : "기준 일정 저장")}
        </button>
      </div>
    </section>
  );
}
