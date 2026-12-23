import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { pageSize } from "./task-pages";
import type { Task } from "./model";
import { useProjectLanguage } from "./project-language";
import { searchIndex, searchProject, type Destination, type MenuItem } from "./project-search";

type Props = {
  menu: MenuItem[];
  tasks: Task[];
  choose: (destination: Destination) => void;
};

export function QuickSearch(props: Props) {
  const { en } = useProjectLanguage();
  const [origin, setOrigin] = useState<HTMLElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const title = en ? "Find menus and tasks" : "메뉴 및 업무 찾기";

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
          event.altKey || event.shiftKey || event.metaKey === event.ctrlKey ||
          (event.key.toLowerCase() !== "k" && event.code !== "KeyK")) return;
      const active = document.activeElement;
      const target = event.target instanceof Element ? event.target : active;
      if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox]') ||
          document.querySelector('dialog[open], [role=dialog][aria-modal=true], [role=alertdialog]')) return;
      event.preventDefault();
      setOrigin(active instanceof HTMLElement && active !== document.body ? active : button.current);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <>
      <button ref={button} type="button" className="wpFind" aria-haspopup="dialog"
        aria-keyshortcuts="Meta+k Control+k" onClick={event => setOrigin(event.currentTarget)}>
        <Search size={15} aria-hidden />{title}<kbd aria-hidden>⌘K / Ctrl+K</kbd>
      </button>
      {origin && <SearchDialog {...props} title={title} close={() => {
        setOrigin(null);
        (origin.isConnected && !origin.matches(":disabled") ? origin : button.current)?.focus();
      }} />}
    </>
  );
}

function SearchDialog({ menu, tasks, choose, title, close }: Props & { title: string; close: () => void }) {
  const { en, tr } = useProjectLanguage();
  const panel = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const unassigned = tr("미배정");
  const entries = useMemo(() => searchIndex(menu, tasks, unassigned), [menu, tasks, unassigned]);
  const results = useMemo(() => searchProject(entries, query), [entries, query]);
  const active = Math.min(index, results.length - 1);
  const start = Math.floor(Math.max(0, active) / pageSize) * pageSize;
  const end = Math.min(start + pageSize, results.length);
  const selectedId = active < 0 ? undefined : id + "-" + active;

  useLayoutEffect(() => {
    const dialog = panel.current!;
    // Mobile keyboards can shrink the visual viewport without changing dvh.
    const viewport = window.visualViewport;
    function fit() {
      if (!viewport) return;
      dialog.style.setProperty("--search-height", viewport.height + "px");
      dialog.style.setProperty("--search-offset", viewport.offsetTop + "px");
      dialog.toggleAttribute("data-short", viewport.height < 440);
    }
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    dialog.showModal();
    input.current?.focus();
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      dialog.close();
    };
  }, []);

  useLayoutEffect(() => {
    if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId, query]);

  function finish(destination?: Destination) {
    // Release native modal focus before handing off to the task editor.
    panel.current?.close();
    close();
    if (destination) choose(destination);
  }

  return (
    <dialog ref={panel} className="wpQuick" aria-label={title}
      onCancel={event => { event.preventDefault(); finish(); }}
      onClick={event => {
        if (event.target === event.currentTarget) finish();
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          finish();
        } else if (event.key === "Tab") {
          event.preventDefault();
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input, button:not([disabled])"));
          const step = event.shiftKey ? -1 : 1;
          controls[(controls.indexOf(document.activeElement as HTMLElement) + step + controls.length) % controls.length]?.focus();
        }
      }}>
      <div className="wpQuickBox">
        <div className="wpQuickBar">
          <Search size={18} aria-hidden />
          <input ref={input} role="combobox" autoComplete="off" aria-label={title}
            aria-expanded="true" aria-autocomplete="list" aria-controls={id}
            aria-activedescendant={selectedId} aria-describedby={id + "-help"}
            placeholder={en ? "Menu, task, #ID, WBS or assignee" : "메뉴, 업무명, #번호, WBS, 담당자"}
            value={query} onChange={event => { setQuery(event.target.value); setIndex(0); }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (results.length) setIndex((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
              } else if (event.key === "PageUp" || event.key === "PageDown") {
                event.preventDefault();
                if (results.length) setIndex(Math.max(0, Math.min(results.length - 1,
                  active + (event.key === "PageUp" ? -pageSize : pageSize))));
              } else if (event.key === "Enter") {
                event.preventDefault();
                if (active >= 0) finish(results[active].destination);
              }
            }} />
          <button type="button" aria-label={tr("닫기")} onClick={() => finish()}>
            <X size={18} />
          </button>
        </div>
        <div className="wpQuickMeta">
          {results.length > pageSize ? (
            <div className="wpQuickPages">
              <button type="button" disabled={!start} aria-label={en ? "Previous results" : "이전 결과"}
                onClick={() => { setIndex(start - pageSize); input.current?.focus(); }}>
                <ChevronLeft size={18} aria-hidden />
              </button>
              <span>{start + 1}–{end}</span>
              <button type="button" disabled={end === results.length} aria-label={en ? "Next results" : "다음 결과"}
                onClick={() => { setIndex(end); input.current?.focus(); }}>
                <ChevronRight size={18} aria-hidden />
              </button>
            </div>
          ) : <span>{en ? "Current project · All tasks" : "현재 프로젝트 · 전체 업무"}</span>}
          <span role="status">{results.length
            ? en ? `${results.length} result${results.length === 1 ? "" : "s"}` : `결과 ${results.length}건`
            : tr("검색 결과가 없습니다.")}</span>
        </div>
        <div id={id} role="listbox" aria-label={en ? "Search results" : "검색 결과"}>
          {results.slice(start, end).map(({ destination, title, number, owner, id: taskId }, offset) => {
            const i = start + offset;
            const task = destination.kind === "task";
            const type = task ? (en ? "Task" : "업무") :
              destination.kind === "scope" ? tr("저장된 보기") : (en ? "Menu" : "메뉴");
            return (
              <div key={task ? taskId : destination.kind + i} id={id + "-" + i}
                role="option" aria-selected={active === i} aria-posinset={i + 1} aria-setsize={results.length}
                onMouseDown={event => event.preventDefault()} onClick={() => finish(destination)}>
                <span>{type}</span>
                <div>
                  <strong>{title}</strong>
                  {task && <small>{[number && "WBS " + number, taskId, owner].filter(Boolean).join(" · ")}</small>}
                </div>
                {active === i && <span aria-hidden>↵</span>}
              </div>
            );
          })}
        </div>
        <div id={id + "-help"} className="wpQuickHelp">
          {en ? "↑ ↓ Move · Enter Open · Esc Close" : "↑ ↓ 이동 · Enter 열기 · Esc 닫기"}
          {results.length > pageSize && (en ? " · PgUp / PgDn Skip 50" : " · PgUp / PgDn 50건 이동")}
        </div>
      </div>
    </dialog>
  );
}
