import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Diamond } from "lucide-react";
import { adjustDates, visibleSpan, type Adjustment } from "./gantt-dates";
import { interval, iso, scheduleText, tree, type Task } from "./model";
import { useTaskPage } from "./task-pages";
import { conflict } from "./schedule-impact";
import { useProjectLanguage } from "./project-language";
import { BaselineDifference } from "./baseline-panel";
import { datesChanged, type Baseline } from "./schedule-baseline";

type Props = {
  rows: Task[];
  movedId?: number;
  baseline?: Baseline;
  tasks?: ReadonlyMap<number, Task>;
  days: string[];
  label: (task: Task) => ReactNode;
  open: (task: Task) => void;
  reschedule: (task: Task) => void;
};

export function Gantt({ rows, movedId, baseline, tasks, days, label, open, reschedule }: Props) {
  const { en, tr } = useProjectLanguage();
  const today = iso(new Date());
  const [expanded, expand] = useState<number | null>(null);
  const entries = tree(rows);
  const moved = movedId === undefined ? 0 : entries.findIndex(row => row.task.id === movedId);
  const page = useTaskPage(entries, days[0], tr("간트차트"), moved);
  const timeline = useRef<HTMLDivElement>(null);
  const pendingBar = useRef<number | null>(null);

  function focusBar(index: number) {
    if (index < 0 || index >= entries.length) return;
    const local = index - page.start;
    if (local >= 0 && local < page.items.length) {
      timeline.current?.children[local].querySelector<HTMLButtonElement>(".wpSpan")?.focus();
    } else {
      pendingBar.current = index;
      page.jump(index);
    }
  }

  useLayoutEffect(() => {
    const index = pendingBar.current;
    if (index === null) return;
    pendingBar.current = null;
    const row = timeline.current?.children[index - page.start];
    row?.querySelector<HTMLButtonElement>(".wpSpan")?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, [page.start]);
  return (
    <div className="wpGantt">
      {!!rows.length && (
        <div className="wpGanttHelp" id="gantt-help">
          {baseline && <span>{en
            ? "The thin line below each bar shows the baseline dates in this month."
            : "막대 아래의 가는 선은 이번 달에 해당하는 기준 일정입니다."}</span>}
          <span>{en
            ? "Drag a bar to move it or its ends to resize. Esc cancels the drag. Select the dates to adjust one day at a time."
            : "막대를 끌어 이동하고 양끝을 끌어 기간을 조절하세요. 끌던 중 Esc를 누르면 취소됩니다. 날짜를 누르면 하루씩 조정할 수 있습니다."}</span>
          <span>{en
            ? "On a bar · ← → Move · Shift + ← → End · Ctrl + ← → Start · ↑ ↓ Switch tasks · Enter Details"
            : "막대에서 ← → 이동 · Shift + ← → 종료일 · Ctrl + ← → 시작일 · ↑ ↓ 업무 전환 · Enter 상세"}</span>
        </div>
      )}
      {page.top}
      <div className="wpGanttScale" aria-hidden="true">
        <strong>{tr("업무 ·")} {rows.length}</strong>
        <div style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((day, i) => (
            <small key={day} className={day === today ? "wpToday" : ""}>{i + 1}</small>
          ))}
        </div>
      </div>
      <div className="wpTimeline" ref={timeline}>
        {page.items.map(({ task, depth }, i) => (
          <GanttRow
            key={task.id}
            task={task}
            baseline={baseline}
            tasks={tasks}
            depth={depth}
            days={days}
            label={label}
            open={open}
            reschedule={reschedule}
            focusSibling={offset => focusBar(page.start + i + offset)}
            expanded={expanded === task.id}
            toggle={() => expand(expanded === task.id ? null : task.id)}
          />
        ))}
      </div>
      {page.bottom}
    </div>
  );
}

type RowProps = Omit<Props, "rows"> & {
  task: Task;
  depth: number;
  expanded: boolean;
  toggle: () => void;
  focusSibling: (offset: number) => void;
};
type Drag = { id: number; x: number; dayWidth: number; action: Adjustment };

function GanttRow({ task, baseline, tasks, depth, days, label, open, reschedule, expanded, toggle, focusSibling }: RowProps) {
  const { en, tr } = useProjectLanguage();
  const drag = useRef<Drag | null>(null);
  const skipClick = useRef(false);
  const [preview, setPreview] = useState<Task | null>(null);
  const dragging = preview !== null;
  const shown = preview ?? task;
  const span = visibleSpan(shown, days);
  const before = baseline?.dates[task.id];
  const line = before && (before.start || before.end) ? visibleSpan(before, days) : null;
  const changed = baseline && (!before || datesChanged(before, shown));
  const milestone = task.kind === "Milestone";
  const dates = scheduleText(shown, en);
  const overlap = tasks && conflict(shown, tasks);

  function cancel(pointerId?: number) {
    if (!drag.current || (pointerId !== undefined && drag.current.id !== pointerId)) return;
    drag.current = null;
    skipClick.current = true;
    setPreview(null);
  }

  useEffect(() => {
    if (!dragging) return;
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") cancel();
    }
    const blur = () => cancel();
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", blur);
    };
  }, [dragging]);

  function begin(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || event.isPrimary === false || drag.current) return;
    const bar = event.currentTarget;
    const dayWidth = bar.parentElement!.getBoundingClientRect().width / days.length;
    if (!dayWidth) return;
    const edge = (event.target as HTMLElement).dataset.edge;
    const action = edge === "start" || edge === "end" ? edge : "move";
    bar.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, dayWidth, action };
    skipClick.current = action !== "move";
    setPreview(task);
  }

  function update(event: PointerEvent<HTMLButtonElement>, finish = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const offset = Math.abs(dx) < 4 ? 0 : Math.sign(dx) * Math.round(Math.abs(dx) / gesture.dayWidth);
    if (Math.abs(dx) >= 4) skipClick.current = true;
    const next = adjustDates(task, gesture.action, offset);
    if (finish) {
      drag.current = null;
      setPreview(null);
      if (next !== task) reschedule(next);
    } else if (next.start !== shown.start || next.end !== shown.end) {
      setPreview(next);
    }
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.metaKey || event.nativeEvent.isComposing) return;
    if (drag.current) {
      if (event.key === "Tab") cancel();
      if (event.key.startsWith("Arrow") || event.key === "Enter" || event.key === " ") event.preventDefault();
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      if (event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      focusSibling(event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.ctrlKey && event.shiftKey) return;
    event.preventDefault();
    const action = event.shiftKey ? "end" : event.ctrlKey ? "start" : "move";
    const next = adjustDates(task, action, event.key === "ArrowRight" ? 1 : -1);
    if (next !== task) reschedule(next);
  }

  const actions: Adjustment[] = milestone ? ["move"] : ["move", "start", "end"];
  return (
    <div className="wpGanttRow" data-dragging={dragging || undefined}>
      <div className="wpGanttInfo" style={{ paddingLeft: Math.min(depth, 4) * 12 }}>
        <div className="wpGanttName">
          <button data-task-origin={task.id} className="wpGanttTitle" title={task.title} onClick={() => open(task)}>
            {label(task)}
          </button>
          {!milestone && <small>{task.progress}%</small>}
        </div>
        <button
          className="wpGanttDate"
          aria-expanded={expanded}
          aria-label={`${en ? "Adjust dates" : "일정 조정"} · ${task.title} · ${dates}`}
          onClick={toggle}
        >
          <span aria-live="polite" aria-atomic="true">{dates}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        {changed && <BaselineDifference baseline={baseline} task={shown} id={`baseline-${task.id}`} />}
        {overlap && (
          <small className="wpConflict" id={`overlap-${task.id}`}>
            {en ? "Overlap · " : "일정 충돌 · "}{overlap.title}
            {en ? " ends " : " 종료 "}{interval(overlap)[1]}
          </small>
        )}
      </div>
      <div className="wpGanttTrack" style={{ backgroundSize: 100 / days.length + "% 100%" }}>
        {line && !line.outside && (
          <span className="wpBaselineLine" aria-hidden="true"
            style={{ left: line.left * 100 / days.length + "%", width: line.width * 100 / days.length + "%" }} />
        )}
        <button
          className="wpSpan"
          aria-describedby={[overlap && `overlap-${task.id}`, changed && `baseline-${task.id}`, "gantt-help"].filter(Boolean).join(" ")}
          aria-keyshortcuts={milestone
            ? "ArrowLeft ArrowRight ArrowUp ArrowDown Enter"
            : "ArrowLeft ArrowRight ArrowUp ArrowDown Enter Control+ArrowLeft Control+ArrowRight Shift+ArrowLeft Shift+ArrowRight"}
          aria-label={`${task.title} · ${milestone ? tr("마일스톤") : task.progress + "%"} · ${dates}`}
          title={task.title + " · " + dates}
          style={{ left: span.left * 100 / days.length + "%", width: span.width * 100 / days.length + "%" }}
          data-outside={span.outside || undefined}
          onKeyDown={keyDown}
          onPointerDown={begin}
          onPointerMove={(event) => update(event)}
          onPointerUp={(event) => update(event, true)}
          onPointerCancel={(event) => cancel(event.pointerId)}
          onLostPointerCapture={(event) => cancel(event.pointerId)}
          onClick={(event) => {
            // A captured pointer also sends a click after a drag. Keep native
            // Enter, Space and assistive-technology activation available.
            if (!skipClick.current || event.detail === 0) open(task);
          }}
        >
          {milestone ? (
            <Diamond size={18} fill="currentColor" aria-hidden="true" />
          ) : (
            <>
              <span className="wpGanttFill" style={{ width: task.progress + "%" }} />
              {span.showStart && <span data-edge="start" title={tr("시작일")} />}
              {span.showEnd && <span data-edge="end" title={tr("종료일")} />}
            </>
          )}
        </button>
      </div>
      {expanded && (
        <div className="wpGanttSteps" role="group" aria-label={task.title}>
          {actions.map((action) => {
            const name = action === "move" ? (en ? "Move" : "이동") : action === "start" ? tr("시작일") : tr("종료일");
            const step = (offset: number) => {
              const next = adjustDates(task, action, offset);
              const direction = en ? (offset < 0 ? "one day earlier" : "one day later") : (offset < 0 ? "하루 앞당기기" : "하루 늦추기");
              return (
                <button aria-label={name + " " + direction} disabled={next === task} onClick={() => reschedule(next)}>
                  {offset < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                </button>
              );
            };
            return <div key={action}>{step(-1)}{name}{step(1)}</div>;
          })}
        </div>
      )}
    </div>
  );
}
