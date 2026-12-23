import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import type { Task } from "./model";

type Row = { task: Task };
type Destination = { id: number; checkbox: boolean };

function focusRow({ id, checkbox }: Destination) {
  const title = document.getElementById("wp-task-" + id);
  const control = checkbox ? title?.closest("[data-selected]")?.querySelector("input") : title;
  control?.focus({ preventScroll: true });
  control?.scrollIntoView({ block: "nearest" });
}

// Keep native Tab stops. Titles follow the tree, checkboxes skip context-only ancestors.
export function useWbsKeyboard(
  entries: Row[], matches: ReadonlySet<Task>, page: { start: number; items: Row[]; jump: (index: number) => void },
  toggleRange: (id: number) => void,
) {
  const pending = useRef<Destination | null>(null);
  useLayoutEffect(() => {
    if (pending.current) focusRow(pending.current);
    pending.current = null;
  }, [page.start]);

  return (event: KeyboardEvent<HTMLElement>, index: number) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 ||
        event.altKey || event.ctrlKey || event.metaKey) return;
    const checkbox = event.currentTarget instanceof HTMLInputElement;
    if (event.shiftKey) {
      if (checkbox && event.key === " ") {
        event.preventDefault();
        if (!event.repeat) toggleRange(entries[index].task.id);
      }
      return;
    }
    const { key } = event;
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
    event.preventDefault();
    const step = key === "ArrowDown" || key === "Home" ? 1 : -1;
    let next = key === "Home" ? 0 : key === "End" ? entries.length - 1 : index + step;
    while (checkbox && entries[next] && !matches.has(entries[next].task)) next += step;
    if (!entries[next] || next === index) return;
    const target = { id: entries[next].task.id, checkbox };
    if (next >= page.start && next < page.start + page.items.length) {
      focusRow(target);
    } else {
      pending.current = target;
      page.jump(next);
    }
  };
}
