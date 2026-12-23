import { useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useProjectLanguage } from "./project-language";

// Keep variable-height rows intact. Page only the rendering, after sorting,
// hierarchy, filters and selection have been computed for the entire result.
export const pageSize = 50;

export function useTaskPage<T>(rows: T[], scope: string, label: string, startAt = 0) {
  const { en } = useProjectLanguage();
  const [cursor, setCursor] = useState({ scope, page: 0 });
  const pages = Math.ceil(rows.length / pageSize);
  const requested = cursor.scope === scope ? cursor.page : Math.floor(startAt / pageSize);
  const page = Math.max(0, Math.min(requested, pages - 1));
  if (cursor.scope !== scope || cursor.page !== page) setCursor({ scope, page });
  const start = page * pageSize;
  const top = useRef<HTMLSelectElement>(null);

  function change(next: number, bottom: boolean) {
    if (next === page) return;
    // Preserve repeated keyboard navigation unless the arrow will be disabled.
    if (bottom || next === 0 || next === pages - 1) {
      top.current?.focus({ preventScroll: true });
      top.current?.scrollIntoView({ block: "center" });
    }
    setCursor({ scope, page: next });
  }

  function jump(index: number) {
    setCursor({ scope, page: Math.floor(index / pageSize) });
  }

  function controls(bottom: boolean) {
    if (pages <= 1) return null;
    return (
      <div className="wpPages" role="group" aria-label={label}>
        {!bottom && <span className="wpVisuallyHidden" role="status" aria-atomic="true">
          {en ? `${label} · Rows ${start + 1} to ${Math.min(start + pageSize, rows.length)} of ${rows.length}`
            : `${label} · 전체 ${rows.length}행 중 ${start + 1}행부터 ${Math.min(start + pageSize, rows.length)}행까지`}
        </span>}
        <button type="button" disabled={!page} aria-label={en ? "Previous page" : "이전 페이지"}
          onClick={() => change(page - 1, bottom)}><ChevronLeft size={18} aria-hidden /></button>
        <select ref={bottom ? undefined : top} value={page}
          aria-label={label + (en ? " · Row range" : " · 행 범위")}
          onChange={event => change(Number(event.target.value), bottom)}>
          {Array.from({ length: pages }, (_, i) =>
            <option key={i} value={i}>
              {i * pageSize + 1}–{Math.min((i + 1) * pageSize, rows.length)} / {rows.length}
            </option>
          )}
        </select>
        <button type="button" disabled={page + 1 === pages} aria-label={en ? "Next page" : "다음 페이지"}
          onClick={() => change(page + 1, bottom)}><ChevronRight size={18} aria-hidden /></button>
      </div>
    );
  }

  return { start, items: rows.slice(start, start + pageSize), jump, top: controls(false), bottom: controls(true) };
}

export function Unscheduled<T>({ rows, scope, render }: { rows: T[]; scope: string; render: (item: T) => ReactNode }) {
  const { tr } = useProjectLanguage();
  const page = useTaskPage(rows, scope, tr("일정 미정"));
  return <>{page.top}{page.items.map(render)}{page.bottom}</>;
}
