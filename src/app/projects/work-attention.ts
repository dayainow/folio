import { useEffect, useState } from "react";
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
function loadSeen(key: string): Seen | undefined {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "null");
    if (parsed && Number.isSafeInteger(parsed.start)) return parsed;
  } catch { /* A blocked store still allows this tab to work. */ }
}

export function usePeerChanges(prefix: string, team?: TeamView, ids?: Record<number, number>, opened?: number) {
  const key = team ? prefix + "seen:" + JSON.stringify([team.stream, team.member]) : "";
  const [state, setState] = useState<{ key: string; seen: Seen }>();
  const version = team?.version;
  const shared = opened === undefined ? undefined : ids?.[opened] ?? opened;
  useEffect(() => {
    if (!key || !version) return;
    function refresh() {
      const seen = loadSeen(key);
      if (seen) setState({ key, seen });
    }
    const seen = loadSeen(key) ?? { start: version };
    try { localStorage.setItem(key, JSON.stringify(seen)); } catch { /* tab only */ }
    setState({ key, seen });
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [key, version]);
  useEffect(() => {
    if (!version || shared === undefined || state?.key !== key ||
        (state.seen[shared] ?? state.seen.start) >= version) return;
    const seen = { ...state.seen, ...loadSeen(key) };
    seen[shared] = Math.max(seen[shared] ?? seen.start, version);
    try { localStorage.setItem(key, JSON.stringify(seen)); } catch { /* tab only */ }
    setState({ key, seen });
  }, [key, shared, version, state]);
  return (id: number) => {
    if (!team || state?.key !== key) return;
    const task = ids?.[id] ?? id;
    const stamp = team.updates?.[task];
    if (stamp && stamp.version > (state.seen[task] ?? state.seen.start)) return stamp.author;
  };
}
