import { monday, shift } from "./insights";
import { iso, type Task } from "./model";
import type { Memo } from "./change-memos";

const localDay = (stamp?: string) =>
  stamp && Number.isFinite(Date.parse(stamp)) ? iso(new Date(stamp)) : "";

export function lastWeek(today: string) {
  const boundary = monday(today), from = shift(boundary, -7);
  const previous = (day: string) => day >= from && day < boundary;
  return {
    task(task: Task) {
      if (task.status === "Done" || task.start >= boundary) return false;
      const reopened = localDay(task.actual?.reopened?.at(-1)?.at);
      if (reopened >= boundary) return false;
      const started = reopened || localDay(task.actual?.started) || task.start;
      return previous(task.end) || (task.status !== "Backlog" && previous(started));
    },
    note(note: Memo) {
      const at = localDay(note.at), on = note.followup?.on;
      return note.status === "open" && !!on && on <= today && !!at && at < boundary &&
        (previous(at) || previous(on));
    },
  };
}
