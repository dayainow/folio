import { useState } from "react";
import { scheduleText, type Task } from "./model";
import { datesChanged } from "./schedule-baseline";

export function DecisionLog({tasks, en, open}: { tasks: Task[]; en: boolean; open: (task: Task) => void }) {
  const [query, search] = useState("");
  const [limit, setLimit] = useState(20);
  const [expanded, expand] = useState(false);
  const total = tasks.reduce((n, task) => n + (task.decisions?.length ?? 0), 0);
  if (!total) return null;
  const needle = query.trim().toLowerCase();
  const results = expanded ? tasks.flatMap(task =>
    (task.decisions ?? []).map((item, i) => ({ task, item, i }))
  ).filter(({task, item}) => !needle || [task.title, item.note].some(value => value.toLowerCase().includes(needle)))
    .sort((a, b) => b.item.at.localeCompare(a.item.at)) : [];
  return <details className="wpDecisions wpDecisionLog" onToggle={event => expand(event.currentTarget.open)}>
    <summary>{en ? "Project decisions" : "프로젝트 결정 이력"} · {total}</summary>
    {expanded && <>
      <input type="search" value={query} onChange={event => { search(event.target.value); setLimit(20); }}
        aria-label={en ? "Search decisions" : "결정 이력 검색"}
        placeholder={en ? "Task name or reason" : "업무명 또는 변경 사유"} />
      <small role="status">{en ? "All project tasks · " + results.length + " entries" : "프로젝트 전체 · " + results.length + "건"}</small>
      {results.slice(0, limit).map(({task, item, i}) => <div key={task.id + ":" + i}>
        <time dateTime={item.at}>{new Date(item.at).toLocaleString(en ? "en-US" : "ko-KR")}</time>
        <button type="button" onClick={() => open(task)}>{task.title} →</button>
        <span>{item.note}</span>
        {datesChanged(item.before, item.after) && <small>{scheduleText(item.before, en)} → {scheduleText(item.after, en)}</small>}
      </div>)}
      {results.length > limit && <button onClick={() => setLimit(limit + 20)}>{en ? "Show more" : "더 보기"}</button>}
    </>}
  </details>;
}
