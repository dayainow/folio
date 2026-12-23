import type { Task } from "./model";
import { dateOffset } from "./schedule-baseline";
import { compareSchedule } from "./schedule-comparison";
import type { ScheduleImpact } from "./schedule-impact";
import { useProjectLanguage } from "./project-language";

export function ScheduleSummary({ rows, plan, ownerLabel, title }: {
  rows: Task[];
  plan: ScheduleImpact;
  ownerLabel: (name: string) => string;
  title: (task: Task) => string;
}) {
  const { en } = useProjectLanguage();
  const { current, single, full, people } = compareSchedule(rows, plan.after, plan.moves);
  const both = plan.moves.length > 0;
  const options = both ? [current, single, full] : [current, single];
  const count = (days: number) => en ? days + (days === 1 ? " day" : " days") : days + "일";
  const only = both ? (en ? "This task only" : "선행만") : (en ? "Proposed" : "변경 후");
  const together = en ? "Apply all" : "모두 적용";
  const delta = dateOffset(current.finish, full.finish);
  const heading = en ? "Project impact" : "프로젝트 영향";
  return (
    <section className="wpScheduleSummary" aria-label={heading}>
      <h3>{heading}
        {delta !== null && <span data-late={delta > 0}>
          {delta === 0 ? (en ? "Same finish" : "종료일 유지") : delta > 0
            ? (en ? count(delta) + " later" : count(delta) + " 늦어짐")
            : (en ? count(-delta) + " earlier" : count(-delta) + " 앞당김")}
          {both && (en ? " if all applied" : " · 모두 적용 시")}
        </span>}
      </h3>
      <table aria-label={heading}>
        <thead><tr>
          <th scope="col">{en ? "Project" : "전체 업무"}</th>
          <th scope="col">{en ? "Current" : "현재"}</th>
          <th scope="col">{only}</th>
          {both && <th scope="col">{together}</th>}
        </tr></thead>
        <tbody>
          <tr>
            <th scope="row">{en ? "Last end" : "최종 종료일"}</th>
            {options.map(({finish}, i) => <td key={i}>{finish
              ? <time dateTime={finish}>{finish.slice(0, 5)}<wbr />{finish.slice(5)}</time> : "—"}</td>)}
          </tr>
          {options.some(s => s.missing) && <tr>
            <th scope="row">{en ? "No end date" : "종료일 미정"}</th>
            {options.map(({missing}, i) => <td key={i}>{missing}</td>)}
          </tr>}
          {!!people.length && <tr><th colSpan={options.length + 1}>{en ? "Overlap days by assignee" : "담당자별 일정 겹침"}</th></tr>}
          {people.map(person => <tr key={person.owner}>
            <th scope="row">{ownerLabel(person.owner)}</th>
            {options.map((_, i) => <td key={i} data-increase={i === 1 ? !!person.single?.increased : i === 2 && !!person.full?.increased}>
              {count(person.days[i])}
            </td>)}
          </tr>)}
        </tbody>
      </table>
      {!!full.last.length && <div className="wpLastTasks">
        {both ? (en ? "Last to finish if all applied" : "모두 적용 시 마지막 업무") : (en ? "Last to finish" : "변경 후 마지막 업무")}
        {" · "}<strong>{title(full.last[0])}</strong>
        {full.last.length > 1 && (en ? " and " + (full.last.length - 1) + " more" : " 외 " + (full.last.length - 1) + "건")}
      </div>}
      {people.map(person => {
        const example = person.full ?? person.single;
        if (!example) return null;
        const sample = (label: string, item: typeof example) => (
          <div key={label}><strong>{label} · {item.day}</strong>
            <div>{item.tasks.map(t => title(t)).join(" · ")}</div>
          </div>
        );
        return <details key={person.owner}>
          <summary>{ownerLabel(person.owner)} · {person.full?.increased || person.single?.increased
            ? (en ? "New or increased overlap" : "새로 겹치는 업무 확인") : (en ? "Overlap details" : "겹치는 업무 보기")}</summary>
          {person.single && sample(only, person.single)}
          {both && person.full && sample(together, person.full)}
        </details>;
      })}
      <small>{en
        ? "Latest entered end date across all tasks. Overlaps count days with two or more open tasks per person, excluding phases and unassigned work. Expand for one example per option."
        : "필터와 관계없이 입력된 마지막 종료일을 비교합니다. 단계·완료·미배정은 겹침 계산에서 제외합니다. 담당자 이름을 펼치면 각 선택에서 업무가 겹치는 날짜 한 건을 볼 수 있습니다."}</small>
    </section>
  );
}
