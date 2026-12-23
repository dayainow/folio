import { useId, useRef, useState, type RefObject } from "react";
import { interval, statuses, type Task } from "./model";
import { conflict } from "./schedule-impact";
import { linkMessage, type LinkIssue } from "./predecessors";
import { pageSize, useTaskPage } from "./task-pages";
import { useProjectLanguage } from "./project-language";

export function PredecessorField({
  task, rows, numbers, issue, successors, onChange,
}: {
  task: Task;
  rows: Task[];
  numbers: ReadonlyMap<number, string>;
  issue?: LinkIssue;
  successors: Task[];
  onChange: (ids: number[]) => void;
}) {
  const { en, tr } = useProjectLanguage();
  const help = useId();
  const select = useRef<HTMLSelectElement>(null);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ids = task.predecessorIds ?? [];
  const overlap = !issue && conflict(task, byId);
  const selected = new Set(ids);
  function name(id: number) {
    const row = id === task.id ? task : byId.get(id);
    return row ? (numbers.get(id) ?? "#" + id) + " · " + row.title : "#" + id;
  }
  const candidates = rows.filter(row => row.id !== task.id && !selected.has(row.id));
  return (
    <div className="wpRelations">
      {task.id > 0 && (
        <div>{tr("상위 업무")} · {task.parent === null ? tr("없음") : name(task.parent)}</div>
      )}
      <div role="group" aria-label={tr("선행 업무")} className="wpLinks">
        <strong aria-live="polite">{tr("선행 업무")} · {ids.length}</strong>
        <small id={help}>
          {en
            ? "Choose tasks that should finish first. Links leave the WBS hierarchy and dates unchanged."
            : "먼저 끝내야 할 업무를 선택하세요. WBS의 상하 관계와 일정은 그대로 유지됩니다."}
        </small>
        <TaskPicker rows={candidates} numbers={numbers} showSearch={rows.length > 20}
          select={select} help={help} disabled={!!issue}
          choose={id => { if (id !== null) onChange([...ids, id]); }} />
        {issue && (
          <p role="alert">
            {linkMessage(issue.kind, en)}{" "}
            {en ? "Unlink " + name(issue.path[1]) + " to save." : name(issue.path[1]) + " 연결을 해제한 뒤 저장하세요."}
            {issue.kind === "cycle" && <span>{[...issue.path].reverse().map(name).join(" → ")}</span>}
          </p>
        )}
        {overlap && (
          <small className="wpConflict">
            {en ? "Overlap · " : "일정 충돌 · "}{name(overlap.id)}
            {en ? " ends " : " 종료 "}{interval(overlap)[1]}
          </small>
        )}
        {ids.map((id, index) => {
          const row = byId.get(id);
          return (
            <div className="wpLink" key={id + ":" + index}>
              <span>
                {name(id)}
                <small>{row ? (en ? row.status : statuses[row.status] || row.status) : tr("업무 없음")}</small>
              </span>
              <button
                type="button"
                aria-label={tr("해제") + " · " + name(id)}
                onClick={() => {
                  onChange(ids.filter((_, i) => i !== index));
                  requestAnimationFrame(() => select.current?.focus());
                }}
              >{tr("해제")}</button>
            </div>
          );
        })}
        {!!successors.length && (
          <div>
            <strong>{tr("후속 업무")} · {successors.length}</strong>
            <small>{en
              ? "If you delay this task, you can review overlapping dates before saving."
              : "종료일을 늦추면 저장 전에 겹치는 후속 일정을 확인할 수 있습니다."}</small>
            {successors.map((row) => <div key={row.id}>{name(row.id)}</div>)}
            {task.id < 0 && <small>{tr("삭제하려면 후속 업무에서 이 연결을 먼저 해제하세요.")}</small>}
          </div>
        )}
      </div>
    </div>
  );
}

// A restored project may have thousands of possible parents and predecessors.
// Keep the current parent selectable even when it is outside the search page.
export function TaskPicker({ rows, numbers, parent, choose, select, help, disabled, showSearch }: {
  rows: Task[];
  numbers: ReadonlyMap<number, string>;
  parent?: number | null;
  choose: (id: number | null) => void;
  select?: RefObject<HTMLSelectElement | null>;
  help?: string;
  disabled?: boolean;
  showSearch: boolean;
}) {
  const { en, tr } = useProjectLanguage();
  const id = useId();
  const local = useRef<HTMLSelectElement>(null);
  const field = select ?? local;
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const isParent = parent !== undefined;
  const label = isParent ? tr("상위 업무") : tr("선행 업무 추가");
  const searchLabel = isParent ? (en ? "Find a parent task" : "상위 업무 검색") : tr("선행 업무 검색");
  const name = (task: Task) => (numbers.get(task.id) ?? "#" + task.id) + " · " + task.title;
  const options = !query ? rows : rows.filter(row => name(row).toLowerCase().includes(query) || "#" + row.id === query);
  const page = useTaskPage(options, query, label);
  const pinned = parent != null && !page.items.some(t => t.id === parent) ? rows.find(t => t.id === parent) : null;
  const empty = query ? tr("검색 결과가 없습니다.") : tr("추가할 업무가 없습니다.");
  return (
    <div className="wpTaskPicker">
      {isParent && <label htmlFor={id}>{label}</label>}
      {showSearch && (
        <input type="search" aria-label={searchLabel} placeholder={tr("업무명 또는 WBS 번호 검색")}
          value={search} disabled={disabled} onChange={event => setSearch(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              field.current?.focus();
            }
          }} />
      )}
      {page.top}
      {isParent && query && !options.length && <small role="status">{empty}</small>}
      <select id={id} ref={field} aria-label={label} aria-describedby={help}
        value={parent ?? ""} disabled={disabled || (!isParent && !options.length)}
        onChange={event => {
          choose(event.target.value ? Number(event.target.value) : null);
          setSearch("");
        }}>
        <option value="">{isParent ? tr("없음") : options.length ? label : empty}</option>
        {pinned && <option value={pinned.id}>{name(pinned)}</option>}
        {page.items.map(row => (
          <option key={row.id} value={row.id}>{isParent && rows.length <= pageSize ? row.title : name(row)}</option>
        ))}
      </select>
    </div>
  );
}
