import { statuses, type Task } from "./model";
import { relatedTasks } from "./memo-match";
import "./memo-related.css";

export function RelatedTasks({ text, rows, number, en, link, edit, saved, disabled }: {
  text: string; rows: Task[]; number: (id: number) => number; en?: boolean;
  link: (task: Task) => void; edit?: (task: Task) => void; saved?: boolean; disabled?: boolean;
}) {
  const matches = relatedTasks(text, rows, number);
  if (!matches.length) return !saved && /#-?\d/.test(text.normalize("NFKC"))
    ? <small role="status">{en ? "No matching task number. Check the ID." : "해당 업무 번호를 찾지 못했습니다. 번호를 확인하세요."}</small> : null;
  const t = (ko: string, english: string) => en ? english : ko;
  const heading = t("관련 업무", "Related tasks");
  function item(task: Task) {
    const name = "#" + number(task.id) + " · " + task.title;
    const protectedTask = ["Review", "Done"].includes(task.status) || rows.some(row => row.parent === task.id);
    return <div className="relatedTask" key={task.id} role="group" aria-label={name}>
      <span>{name}<small>{task.owner || t("미배정","Unassigned")} · {en ? task.status : statuses[task.status] || task.status}</small></span>
      <div>
        <button type="button" disabled={disabled} onClick={() => link(task)}>{t("메모만 연결","Link only")}</button>
        {edit && !protectedTask && <button type="button" disabled={disabled} onClick={() => edit(task)}>{t("수정안 작성","Propose edit")}</button>}
      </div>
    </div>;
  }
  if (saved) return <details className="memoRelated">
    <summary>{heading} · #{number(matches[0].id)} {matches[0].title}
      {matches.length > 1 && t(" 외 " + (matches.length - 1) + "건", " +" + (matches.length - 1))}</summary>
    {matches.map(item)}
  </details>;
  return <div className="memoRelated" role="region" aria-label={heading}>
    <strong>{heading}</strong>
    {item(matches[0])}
    {matches.length > 1 && <details>
      <summary>{t("다른 후보 ", "More matches · ") + (matches.length - 1)}</summary>
      {matches.slice(1).map(item)}
    </details>}
  </div>;
}
