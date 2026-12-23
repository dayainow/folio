import type { Task } from "./model";

export type LinkIssue = {
  kind: "self" | "duplicate" | "missing" | "cycle";
  path: number[];
};

// Follow only explicit predecessors. A shared prerequisite in two branches
// is valid. Only revisiting a task on the current path closes a loop.
export function predecessorIssue(rows: Task[], edit?: Task): LinkIssue | undefined {
  const tasks = new Map(rows.map((t) => [t.id, t]));
  if (edit) tasks.set(edit.id, edit);
  const checked = new Set<number>();
  const active = new Set<number>();
  const stack: { id: number; next: number; seen: Set<number> }[] = [];
  function enter(id: number) {
    active.add(id);
    stack.push({ id, next: 0, seen: new Set() });
  }
  // A dialog edit checks its reachable tasks, a file import checks every row.
  for (const root of edit ? [edit] : rows) {
    if (checked.has(root.id)) continue;
    enter(root.id);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const ids = tasks.get(frame.id)!.predecessorIds ?? [];
      if (frame.next === ids.length) {
        stack.pop();
        active.delete(frame.id);
        checked.add(frame.id);
        continue;
      }
      const id = ids[frame.next++];
      const kind = id === frame.id ? "self"
        : frame.seen.has(id) ? "duplicate"
        : !tasks.has(id) ? "missing"
        : active.has(id) ? "cycle" : undefined;
      if (kind) return { kind, path: [...active, id] };
      frame.seen.add(id);
      if (!checked.has(id)) enter(id);
    }
  }
}

export function linkMessage(kind: LinkIssue["kind"], en: boolean) {
  switch (kind) {
    case "self":
      return en ? "A task cannot be its own predecessor." : "자기 자신을 선행 업무로 지정할 수 없습니다.";
    case "duplicate":
      return en ? "This predecessor is listed twice." : "같은 선행 업무가 중복되었습니다.";
    case "missing":
      return en ? "Predecessor not found." : "선행 업무를 찾을 수 없습니다.";
    case "cycle":
      return en ? "These dependencies form a cycle." : "선행 업무가 순환합니다.";
  }
}
