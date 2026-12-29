import { useRef, useState } from "react";
import type { Task } from "./model";
import type { Memo } from "./change-memos";

type Props = {
  scopeKey: string;
  en: boolean;
  today: string;
  rows: Task[];
  byId: Map<number, Task>;
  parents: ReadonlyMap<number, unknown>;
  late: Map<number, number>;
  waiting: Map<number, number[]>;
  peer: (id: number) => string | undefined;
  label: (owner: string) => string;
  status: Record<string, string>;
  memos: Memo[];
  add: (title: string, owner: string) => boolean;
  start: (task: Task) => void;
  open: (task: Task) => void;
  readOnly: boolean;
};

function recall(key: string) {
  try { return sessionStorage.getItem(key) ?? ""; }
  catch { return ""; }
}
function remember(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch { /* The current page still works without browser storage. */ }
}

export function MyWork(props: Props) {
  const { byId, en, label, scopeKey } = props;
  const [selected, select] = useState(() => recall(scopeKey));
  const owners = new Set(Array.from(byId.values(), task => task.owner));
  for (const memo of props.memos) if (memo.status === "open" && memo.followup?.owner)
    owners.add(memo.followup.owner);
  const owner = owners.has(selected) ? selected : "";
  return <div className="wpMyWork">
    <label className="myOwner">{en ? "Assignee" : "담당자"}
      <select value={owner} onChange={event => {
        select(event.target.value);
        remember(scopeKey, event.target.value);
      }}>
        <option value="">{en ? "Choose your name" : "내 이름 선택"}</option>
        {[...owners].filter(Boolean).map(name => <option key={name} value={name}>{label(name)}</option>)}
      </select>
    </label>
    {owner ? <PersonalQueue {...props} owner={owner} key={owner}/> :
      <p>{[...owners].some(Boolean)
        ? en ? "Choose your name to see your tasks in this project. This tab remembers your choice."
          : "이름을 선택하면 이 프로젝트에서 맡은 업무가 보입니다. 이 탭에서 선택을 기억합니다."
        : en ? "Assign a task in the WBS to get started." : "먼저 WBS에서 업무에 담당자를 지정하세요."}</p>}
  </div>;
}

function PersonalQueue({ rows, byId, label, owner, scopeKey, late, waiting, today, en, parents, open,
  start, add, readOnly, status, peer, memos }: Props & { owner: string }) {
  const t = (ko: string, english: string) => en ? english : ko;
  const draftKey = scopeKey + ":title:" + owner;
  const [title, setTitle] = useState(() => recall(draftKey));
  const [query, search] = useState("");
  const [added, announce] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(needle);
  const tasks = new Map(rows.map(row => [row.id, row]));
  const notes = memos.filter(m => m.status === "open" && m.followup?.owner === owner &&
    m.followup.on && m.followup.on <= today && matches(m.text));
  const queue = rows.flatMap(task => {
    const raw = byId.get(task.id);
    if (raw?.owner !== owner || task.status === "Done" || parents.has(task.id)) return [];
    const dependencies = task.predecessorIds ?? [];
    const pending = waiting.get(task.id) ?? [];
    const blockers = pending.map(id => tasks.get(id)?.title ?? "#" + id);
    const days = late.get(task.id);
    const due = task.end === today;
    const changed = peer(task.id);
    const ready = task.status === "Backlog" && dependencies.length > 0 &&
      dependencies.every(id => byId.get(id)?.status === "Done") && (!task.start || task.start <= today);
    const state = en ? task.status : status[task.status] || task.status;
    const detail = [
      days ? t(days + "일 지연", days + (days === 1 ? " day late" : " days late")) :
        due ? t("오늘 마감", "Due today") : task.end,
      state,
      changed && t("동료 변경 · ", "Updated by ") + changed,
      ready && t("선행 완료", "Predecessors done"),
      pending.length ? t("선행 대기 · ", "Waiting for ") + blockers.join(", ") : "",
    ].filter(Boolean).join(" · ");
    const prefix = task.id > 0 ? "#" + task.id + " · " : "";
    if (!matches(prefix + task.title + " " + detail)) return [];
    const rank = days ? 0 : due ? 1 : pending.length || changed || task.status === "Blocked" ? 2 : ready ? 3 : 4;
    return [{ task, raw, rank, detail: prefix + detail, ready }];
  }).sort((a,b) => a.rank - b.rank || (a.task.end || "z").localeCompare(b.task.end || "z"));

  return <>
    <form className="myCapture" onSubmit={event => {
      event.preventDefault();
      if (!readOnly && title.trim() && add(title.trim(), owner)) {
        announce(title.trim());
        search("");
        setTitle("");
        remember(draftKey, "");
        input.current?.focus();
      }
    }}>
      <input ref={input} aria-label={t("새 업무명", "New task title")} maxLength={200} value={title}
        disabled={readOnly} placeholder={t("맡은 업무 한 줄 추가", "Add a task for yourself")}
        onChange={event => {
          setTitle(event.target.value);
          remember(draftKey, event.target.value);
          announce("");
        }}/>
      <button className="wpPrimary" disabled={readOnly || !title.trim()}>{t("추가", "Add")}</button>
    </form>
    {added && rows.some(task => task.owner === label(owner) && task.title === added) && <small role="status">{t("추가됨 · ", "Added · ")}{added}</small>}
    <div className="mySearch">
      <h2 aria-live="polite">{t("남은 업무", "Open tasks")} · {queue.length}</h2>
      <input type="search" value={query} onChange={event => search(event.target.value)}
        aria-label={t("내 업무 검색", "Search my work")} placeholder={t("업무명, #번호, 상태", "Title, #ID, status")}/>
    </div>
    {notes.length > 0 && <details className="myNotes">
      <summary>{t("확인할 메모", "Follow-ups")} · {notes.length}</summary>
      {notes.map(note => <p key={note.id}>{note.followup?.on} · {note.text}</p>)}
    </details>}
    {queue.length === 0 && <p>{needle ? t("일치하는 업무가 없습니다.", "No matching tasks.") :
      t("남은 담당 업무가 없습니다.", "No open tasks assigned to you.")}</p>}
    <ul>{queue.map(({ task, raw, detail, ready, rank }) => <li key={task.id}>
      <button className="myTask" onClick={() => open(task)}>
        <strong>{task.title}</strong>
        <span data-urgent={rank < 2}>{detail}</span>
      </button>
      {ready && !readOnly && <button className="myStart" onClick={() => start(raw)}>
        {t("시작", "Start")}
      </button>}
    </li>)}</ul>
  </>;
}
