import { lastWeek } from "./week-carry";
import { useRef, useState } from "react";
import { monday, shift } from "./insights";
import { iso, type Task } from "./model";

type Props = {
  rows: Task[];
  byId: Map<number, Task>;
  parents: ReadonlyMap<number, unknown>;
  owner: string;
  label: (owner: string) => string;
  today: string;
  en: boolean;
};

export function weeklyDraft({ rows, byId, parents, owner, label, today, en }: Props) {
  const start = monday(today);
  const next = shift(start, 7);
  const until = shift(start, 13);
  const previous = lastWeek(today);
  const continued: string[] = [];
  const finished: string[] = [], active: string[] = [], waiting: string[] = [], planned: string[] = [];
  for (const task of rows) {
    // Sample assignee labels can be translated. Always select by stored owner.
    if (byId.get(task.id)?.owner !== owner || parents.has(task.id)) continue;
    const title = "• " + task.title;
    if (task.status === "Done") {
      const at = task.actual?.finished;
      if (!at || !Number.isFinite(Date.parse(at))) continue;
      const day = iso(new Date(at));
      if (day >= start && day <= today)
        finished.push(title + (task.outcome?.trim() ? " — " + task.outcome.trim() : ""));
      continue;
    }
    const due = task.end ? (en ? " · Due " + task.end : " · " + task.end + " 마감") : "";
    if (previous.task(task)) {
      const state = task.status === "In Progress" ? task.progress + "%" : en ? task.status :
        task.status === "Review" ? "검토 대기" : task.status === "Blocked" ? "보류" : "대기";
      continued.push(title + " · " + state + due);
    } else if (task.status === "Review" || task.status === "Blocked") {
      waiting.push(title + " · " + (en ? task.status : task.status === "Review" ? "검토 대기" : "보류") + due);
    } else if (task.status === "In Progress") {
      active.push(title + " · " + task.progress + "%" + due);
    } else if ((task.start || task.end) <= until && (task.end || task.start) >= next) {
      planned.push(title + (due || (en ? " · Starts " + task.start : " · " + task.start + " 시작")));
    }
  }
  const section = (heading: string, lines: string[]) => lines.length ? [heading, ...lines].join("\n") : "";
  const parts = [
    section(en ? "Completed this week" : "이번 주 완료", finished),
    section(en ? "From last week" : "지난주부터 이어진 일", continued),
    section(en ? "In progress" : "진행 중", active),
    section(en ? "Waiting" : "기다리는 일", waiting),
    section(en ? "Next week" : "다음 주 일정", planned),
  ].filter(Boolean);
  return start + " – " + shift(start, 6) + " · " + label(owner) + "\n\n" +
    (parts.join("\n\n") || (en ? "No work to summarize this week." : "이번 주에 정리할 업무가 없습니다."));
}

export function MyWeek(props: Props) {
  const { en } = props;
  const [draft, setDraft] = useState("");
  const [message, notify] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const title = en ? "Weekly summary" : "주간 정리";
  return <>
    <button className="myStart" aria-haspopup="dialog" onClick={() => {
      setDraft(weeklyDraft(props));
      notify("");
      dialog.current?.showModal();
    }}>{title}</button>
    <dialog className="myFinish myWeek" aria-label={title} ref={dialog} onKeyDown={event => event.stopPropagation()}>
      <strong>{title}</strong>
      <small>{en ? "Edit before copying. Closing discards your edits. Nothing is shared automatically."
        : "복사 전에 고칠 수 있습니다. 닫으면 수정한 문구가 사라집니다. 팀에 자동 공유되지 않습니다."}</small>
      <textarea aria-label={en ? "Weekly draft" : "주간 정리 내용"} ref={area} value={draft}
        onChange={event => { setDraft(event.target.value); notify(""); }}/>
      <small role="status">{message}</small>
      <footer>
        <button onClick={() => dialog.current?.close()}>{en ? "Close" : "닫기"}</button>
        <button className="wpPrimary" disabled={!draft.trim()} onClick={async () => {
          try {
            await navigator.clipboard.writeText(draft);
            notify(en ? "Copied." : "복사했습니다.");
          } catch {
            area.current?.select();
            notify(en ? "Copy the selected text." : "선택한 내용을 직접 복사하세요.");
          }
        }}>{en ? "Copy" : "복사"}</button>
      </footer>
    </dialog>
  </>;
}
