import { useRef } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { shift } from "./insights";
import { iso, scheduleText, statuses, type Task } from "./model";
import { useTaskPage } from "./task-pages";
import { useProjectLanguage } from "./project-language";
import type { Workload, WorkloadFilter, WorkloadState } from "./weekly-workload";

type Props = {
  scope: string;
  state: WorkloadState;
  data: Workload;
  change: (state: WorkloadState) => void;
  doneOnly: boolean;
  numbers: ReadonlyMap<number, string>;
  ownerLabel: (name: string) => string;
  display: (task: Task) => Task;
  open: (task: Task) => void;
  locate: (task: Task) => void;
};

const shortDate = (day: string) => day.slice(5).replace("-", "/");

export function WeeklyPanel({ scope, state, data, change, doneOnly, numbers, ownerLabel, display, open, locate }: Props) {
  const { en, tr } = useProjectLanguage();
  const { days, tasks, assignments, overlaps, unscheduled, firstDate, firstOverlap, results } = data;
  const { filter, date } = state;
  const week = JSON.stringify([scope, days[0], state.includeDone]);
  const owners = useTaskPage(assignments, week, en ? "Weekly assignees" : "주간 담당자");
  const resultPage = useTaskPage(results, week + JSON.stringify(filter), tr("선택한 업무"));
  const heading = useRef<HTMLHeadingElement>(null);
  const today = iso(new Date());
  const names = en ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : [..."월화수목금토일"];
  const ownerName = (owner: string) => ownerLabel(owner) || tr("미배정");
  const count = (n: number) => en ? n + (n === 1 ? " task" : " tasks") : n + "건";
  const filters = {
    week: en ? "Week" : "주간 업무",
    overlaps: en ? "Overlapping tasks" : "겹친 업무",
    unscheduled: tr("일정 미정"),
  };
  const resultTitle = typeof filter === "string" ? filters[filter] :
    ownerName(filter.owner) + (filter.day ? " · " + filter.day : "");
  function move(next: string, filter: WorkloadFilter = "week") {
    if (/^\d{4}-\d\d-\d\d$/.test(next) && next >= "0001-01-01") {
      change({ ...state, date: next, filter });
    }
  }
  function inspect(filter: WorkloadFilter) {
    change({ ...state, filter });
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    });
  }
  return (
    <article className="wpWeekly">
      <div className="wpWeekTools">
        <div className="wpWeekNav">
          <button aria-label={en ? "Previous week" : "이전 주"} disabled={days[0] <= "0001-01-01"}
            onClick={() => move(shift(days[0], -7))}><ChevronLeft size={18} /></button>
          <h2 aria-live="polite">
            {days[0]} – {days[0].slice(0, 4) === days.at(-1)!.slice(0, 4) ? shortDate(days.at(-1)!) : days.at(-1)}
          </h2>
          <button aria-label={en ? "Next week" : "다음 주"} disabled={days.at(-1) === "9999-12-31"}
            onClick={() => move(shift(days[0], 7))}><ChevronRight size={18} /></button>
        </div>
        <button onClick={() => move(today)}>{tr("이번 주")}</button>
        <input type="date" aria-label={en ? "Jump to date" : "날짜로 이동"}
          value={date} min="0001-01-01" max="9999-12-31" onChange={e => move(e.target.value)} />
        <label className="wpCheck">
          <input type="checkbox" checked={doneOnly || state.includeDone} disabled={doneOnly}
            onChange={e => change({ ...state, includeDone: e.target.checked, filter: "week" })} />
          {en ? "Include completed" : "완료 포함"}
        </label>
      </div>
      <div className="wpWeekFilters" role="group" aria-label={en ? "Task lists" : "업무 목록 선택"}>
        {(["week", "overlaps", "unscheduled"] as const).map(key => (
          <button key={key} aria-pressed={key === filter} onClick={() => inspect(key)}>
            {filters[key]} · {key === "week" ? tasks.length : key === "overlaps" ? overlaps.size : unscheduled.length}
          </button>
        ))}
        {firstOverlap && !days.includes(firstOverlap) && (
          <button onClick={() => move(firstOverlap, "overlaps")}>
            {en ? "First overlap" : "첫 겹침"} · {firstOverlap} →
          </button>
        )}
      </div>
      <small className="wpWeekHint">
        {en ? "Select a name or count to see tasks. The ! symbol marks two or more tasks for one person on the same day. Filters apply across all weeks. Phases are excluded."
          : "담당자나 숫자를 누르면 업무가 열립니다. 같은 날 한 사람에게 업무가 2건 이상이면 !로 표시합니다. 현재 필터를 적용하고 단계는 제외합니다."}
      </small>
      {assignments.length ? (
        <>
          {owners.top}
          <div className="wpWeekGrid" key={week + ":" + owners.start}>
            <div className="wpWeekRow wpWeekDates" aria-hidden="true">
              <span>{tr("담당자")}</span>
              {days.map((day, i) => (
                <div key={day} data-today={day === today}>
                  {names[i]}<b>{Number(day.slice(-2))}</b>
                </div>
              ))}
            </div>
            {owners.items.map(({ owner, tasks, daily, overlapDays }) => {
              const selected = typeof filter === "object" && filter.owner === owner;
              return (
                <div className="wpWeekRow" key={owner}>
                  <button className="wpWeekOwner" aria-pressed={selected && !filter.day}
                    onClick={() => inspect({ owner })}>
                    <strong>{ownerName(owner)}</strong>
                    <small>{count(tasks.length)}{!!overlapDays.length && (en
                      ? " · Overlap " + overlapDays.map(shortDate).join(", ")
                      : " · 겹침 " + overlapDays.map(shortDate).join(", "))}</small>
                  </button>
                  {daily.map((list, i) => {
                    const day = days[i];
                    const overlap = !!owner && list.length > 1;
                    const label = ownerName(owner) + " · " + day + " · " + count(list.length)
                      + (overlap ? en ? " · Overlap" : " · 겹침" : "");
                    return (
                      <button key={day} disabled={!list.length} aria-label={label} title={label}
                        aria-pressed={selected && filter.day === day} data-overlap={overlap}
                        onClick={() => inspect({ owner, day })}>
                        {list.length || "–"}{overlap && "!"}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {owners.bottom}
        </>
      ) : (
        <p>{tr("이 기간에 예정된 업무 없음")}{" "}
          {firstDate && <button onClick={() => move(firstDate)}>
            {en ? "First scheduled task" : "첫 일정"} · {firstDate} →
          </button>}
        </p>
      )}
      <section className="wpWeekResults" aria-label={tr("선택한 업무")}>
        <h2 ref={heading} tabIndex={-1} aria-live="polite">{resultTitle} · {count(results.length)}</h2>
        {!results.length && <p>{tr("해당하는 업무가 없습니다.")}</p>}
        {resultPage.top}
        {resultPage.items.map(task => {
          const shown = display(task);
          const number = numbers.get(task.id);
          const conflict = overlaps.get(task.id);
          return (
            <div className="wpWeekTask" key={task.id}>
              <button onClick={() => open(shown)} title={tr("업무 상세 열기")}>
                <strong><span className="wpNumber">{number}</span> {shown.title}</strong>
                <small>{ownerName(task.owner)} · {en ? task.status : statuses[task.status] || task.status} · {scheduleText(task, en)}</small>
                {conflict && <small className="wpWeekConflict">
                  {en ? "Overlap" : "겹침"} · {conflict.map(shortDate).join(", ")}
                </small>}
              </button>
              <button aria-label={(en ? "Show in WBS" : "WBS에서 보기") + " · " + number + " " + shown.title}
                onClick={() => locate(task)}>WBS <ArrowUpRight size={15} /></button>
            </div>
          );
        })}
        {resultPage.bottom}
      </section>
    </article>
  );
}
