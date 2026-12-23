import { useEffect, useSyncExternalStore } from "react";
import type { Task } from "./model";
import type { TeamView } from "./team-history";
import { dateOffset } from "./schedule-baseline";

export function risks(rows: Task[], today: string) {
  const unfinished = new Set(rows.filter(t => t.status !== "Done").map(t => t.id));
  const late = new Map<number, number>();
  const waiting = new Map<number, number[]>();
  for (const task of rows) {
    if (!unfinished.has(task.id)) continue;
    const days = dateOffset(task.end, today);
    if (days && days > 0) late.set(task.id, days);
    const pending = task.predecessorIds?.filter(id => unfinished.has(id));
    if (pending?.length) waiting.set(task.id, pending);
  }
  return { late, waiting };
}

type Seen = Record<string, number>;
const temporary = new Map<string, string>();
const eventName = "folio:seen";
function snapshot(key: string) {
  if (!key) return null;
  try { return temporary.get(key) ?? localStorage.getItem(key); }
  catch { return temporary.get(key) ?? null; }
}
function parse(raw: string | null): Seen | undefined {
  try {
    const value = raw && JSON.parse(raw);
    if (value && Number.isSafeInteger(value.start)) return value;
  } catch { /* Reset only invalid read markers. */ }
}
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(eventName, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(eventName, refresh);
  };
}

export function usePeerChanges(prefix: string, team?: TeamView, ids?: Record<number, number>, opened?: number) {
  const key = team ? prefix + "seen:" + JSON.stringify([team.stream, team.member]) : "";
  const raw = useSyncExternalStore(subscribe, () => snapshot(key), () => null);
  const version = team?.version;
  const shared = opened === undefined ? undefined : ids?.[opened] ?? opened;
  useEffect(() => {
    if (!key || !version) return;
    const current = parse(snapshot(key));
    if (current && (shared === undefined || (current[shared] ?? current.start) >= version)) return;
    const next: Seen = current ?? { start: version };
    if (shared !== undefined) next[shared] = version;
    const encoded = JSON.stringify(next);
    try {
      localStorage.setItem(key, encoded);
      temporary.delete(key);
    } catch { temporary.set(key, encoded); }
    window.dispatchEvent(new Event(eventName));
  }, [key, shared, version]);
  const seen = parse(raw);
  return (id: number) => {
    if (!team || !seen) return;
    const task = ids?.[id] ?? id;
    const stamp = team.updates?.[task];
    if (stamp && stamp.version > (seen[task] ?? seen.start)) return stamp.author;
  };
}
