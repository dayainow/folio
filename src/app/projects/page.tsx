"use client";
import { LinkedMemos } from "./change-memos";
import { MyWork } from "./my-work";
import { PublicHistory } from "./public-history";
import { freezePlan, point } from "./plan-history";
import { ClosureButton } from "./closure";
import { PlanTutorial } from "./plan-tutorial";
import { editMemos } from "./memo-store";
import { ReplanButton } from "./replan-panel";
import { readFile as readChangeFile } from "./import-file";
import { Circle, CircleCheck } from "lucide-react";
import { ProgressCell } from "./progress-cell";
import { percent, recordProgress, setPercent, setStatus as moveStatus, summarize } from "./task-progress";
import { useProjectLanguage } from "./project-language";
import { useState, useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  UsersRound,
  UserRoundCheck,
  Download,
  Columns3,
  Network,
  ChartGantt,
  CalendarDays,
  Map as MapIcon,
  Plus,
  Search,
  RefreshCw,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  X,
  Layers,
  CircleDot,
  Diamond,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SpriteIcon } from "@/components/icon-sprite";
import {
  childIndex,
  tree,
  wbsNumbers,
  scheduleText,
  iso,
  hours,
  interval,
  monthDays,
  kinds,
  statuses,
  type Task,
  type Snapshot,
} from "./model";
import {
  activeProject, addProject, cachedSource, firstScheduledDate, projectName, readWorkspace, rememberProject, withBaseline, withDrafts, withMemos, writeChange,
  type Change, type Workspace,
} from "./project-workspace";
import { csrfFetch } from "@/lib/csrf";
import { withAncestors } from "./model";
import { selectRow, type Selection } from "./wbs-bulk";
import { useWbsKeyboard } from "./wbs-keyboard";
import { WbsBulkBar } from "./wbs-bulk-bar";
import { pageSize, Unscheduled, useTaskPage } from "./task-pages";
import { adjustDates } from "./gantt-dates";
import { Gantt } from "./gantt";
import { CompactSchedule } from "./compact-schedule";
import { GithubLinks } from "./github-links";
import "./projects.css";
import { Insights } from "./insights-panel";
import { WeeklyPanel } from "./weekly-panel";
import { risks, usePeerChanges } from "./work-attention";
import { sharedCopy } from "./team-history";
import { DecisionLog } from "./decision-log";
import { TeamDialog } from "./team-dialog";
import { BackupButton } from "./backup-dialog";
import { QuickSearch } from "./quick-search";
import { weeklyWorkload, type WorkloadState } from "./weekly-workload";
import { sampleText } from "./sample-text";
import { TemplatePicker } from "./template-picker";
import { ImportButton } from "./task-import";
import { asDrafts, nextDraftId, dateValue } from "./import-tasks";
import { downloadTasks } from "./project-csv";
import { palette } from "./insights";
import { PredecessorField, TaskPicker } from "./predecessor-field";
import { linkMessage, predecessorIssue, type LinkIssue } from "./predecessors";
import { scheduleImpact, type ScheduleImpact, type ScheduleMove } from "./schedule-impact";
import { SchedulePreview } from "./schedule-preview";
import { captureBaseline, compareBaseline, dateOffset } from "./schedule-baseline";
import { BaselineDifference, BaselinePanel } from "./baseline-panel";

type TaskChange = { task: Task; advance?: boolean; discard?: boolean; ganttMonth?: Change["ganttMonth"] };
type Preview = { change: TaskChange; plan: ScheduleImpact; workspace: Workspace; data: Snapshot };

const preview = process.env.NEXT_PUBLIC_FOLIO_PREVIEW === "1";
const koreanViews = ["대시보드", "칸반 보드", "WBS", "간트차트", "캘린더", "로드맵", "주간 배정", "내 업무"];
const viewOrder = [0, 7, 1, 2, 3, 4, 5, 6];
const icons = [
  LayoutDashboard,
  Columns3,
  Network,
  ChartGantt,
  CalendarDays,
  MapIcon,
  UsersRound,
  UserRoundCheck,
];
const statusLabels:Record<string,string>={...statuses,Blocked:"보류"};
const colors = Object.keys(statuses).map(key => palette[key]);
const key =
  "folio:" + (process.env.NEXT_PUBLIC_FOLIO_WORKSPACE || "projects") + ":";
function initialWeek(start?: Date): WorkloadState {
  return { date: iso(start ?? new Date()).padStart(10, "0"), includeDone: false, filter: "week" };
}
const emptySelection: Selection = { ids: new Set() };
const empty: Snapshot = { rows: [], scopes: [], at: "" };
let pending: Promise<Snapshot> | undefined;
function load() {
  return (pending ??= csrfFetch("/api/openproject", {
    method: "POST",
    headers: { "x-folio": "projects" },
  })
    .then(async (r) => {
      if (!r.ok) throw Error();
      return { ...(await r.json()), at: new Date().toISOString() };
    })
    .finally(() => {
      pending = undefined;
    }));
}
export default function Projects() {
  const { en, tr, setLocale } = useProjectLanguage();
  const views = en ? ["Dashboard", "Kanban", "WBS", "Gantt", "Calendar", "Roadmap", "Weekly workload", "My work"] : koreanViews;
  const [source, setSource] = useState<Snapshot>(empty);
  const [workspace, setWorkspace] = useState<Workspace>({ drafts: {}, projects: [], activeId: 0 });
  const project = activeProject(workspace);
  const data = project ? empty : source;
  const memos = (project ? project.memos : workspace.memos) ?? [];
  const drafts = project?.drafts ?? workspace.drafts;
  const baseline = project ? project.baseline : workspace.baseline;
  const sourceName = source.example && en ? "Product launch (sample)" : source.name || tr("프로젝트");
  const sample = (value: string) => en && data.example ? sampleText(value) : value;
  const [busy, setBusy] = useState(false);
  const [failure, setError] = useState<Parameters<typeof tr>[0] | LinkIssue | "">("");
  const error = !failure ? "" : typeof failure === "string" ? tr(failure) : linkMessage(failure.kind, en);
  const [view, show] = useState(0),
    [scope, select] = useState(-1),
    [query, search] = useState(""),
    [owner, assign] = useState<string | null>(null);
  const [status, filterStatus] = useState("*");
  const [selection, setSelection] = useState(emptySelection);
  const heading = useRef<HTMLHeadingElement>(null);
  const viewName = views[view];
  useEffect(() => {
    const previous = document.title;
    const title = viewName + (preview ? (en ? " · Folio demo" : " · Folio 체험판") : " · Folio");
    document.title = title;
    // Next can replace the title node with the root layout title after hydration.
    // Only correct that fallback while this view is mounted.
    const metadata = preview ? null : new MutationObserver(() => {
      if (document.title === "Folio") document.title = title;
    });
    metadata?.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      metadata?.disconnect();
      if (document.title === title) document.title = previous;
    };
  }, [viewName, en]);
  const undoButton = useRef<HTMLButtonElement>(null);
  const saveAlert = useRef<HTMLParagraphElement>(null);
  const [collapsed, fold] = useState<number[]>([]),
    [edit, setEdit] = useState<Task | null>(null);
  const [weekly, setWeekly] = useState<WorkloadState>(() => initialWeek());
  const locateId = useRef<number | null>(null);
  function resetOwnerDrill() {
    if (typeof weekly.filter === "object") setWeekly({ ...weekly, filter: "week" });
  }
  function locateTask(task: Task) {
    locateId.current = task.id;
    const path = new Set(withAncestors([task], all).map(t => t.id));
    const next = collapsed.filter(id => !path.has(id) || id === task.id);
    fold(next);
    const shown = tree(withAncestors(visible, all), next);
    wbsPage.jump(shown.findIndex(row => row.task.id === task.id));
    setFocus("전체");
    setSelection(emptySelection);
    show(2);
  }
  useEffect(() => {
    if (view !== 2 || locateId.current === null) return;
    const button = document.getElementById("wp-task-" + locateId.current);
    locateId.current = null;
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "center" });
  }, [view]);
  const [month, move] = useState(() => new Date());
  const [movedBar, setMovedBar] = useState<{ month: Date; id: number } | null>(null);
  function followBar(month: Date, id: number) {
    move(month);
    setMovedBar({ month, id });
  }
  const [past, setPast] = useState<Change[]>([]);
  const [future, setFuture] = useState<Change[]>([]);
  const [proposal, setProposal] = useState<Preview | null>(null);
  function activate(next: Workspace) {
    setSelection(emptySelection);
    setWorkspace(next);
    if (next.activeId === workspace.activeId) return;
    switchScope(-1);
    const selected = activeProject(next);
    const start = (selected && firstScheduledDate(Object.values(selected.drafts))) || new Date();
    move(start);
    setWeekly(initialWeek(start));
    rememberProject(key, next.activeId);
  }
  function persist(next: Workspace, baselineEdit = false, restored = false) {
    try {
      if (!writeChange(key, workspace, next)) {
        setError(restored
          ? "다른 탭에서 프로젝트가 변경됐습니다. 새로고침한 후 백업을 다시 선택하세요."
          : baselineEdit ? "다른 탭에서 프로젝트가 변경됐습니다. 새로고침한 후 기준 일정을 다시 확인하세요."
          : "다른 탭에서 초안이 변경됐습니다. 편집 내용을 복사한 후 새로고침하세요.");
        return false;
      }
    } catch {
      setError(restored
        ? "프로젝트를 저장할 수 없습니다. 브라우저 저장 공간을 확인한 후 다시 시도하세요."
        : baselineEdit ? "기준 일정을 저장할 수 없습니다. 브라우저 저장 공간과 설정을 확인하세요."
        : "초안을 저장할 수 없습니다. 브라우저 저장 공간과 설정을 확인하세요.");
      return false;
    }
    activate(next);
    if (baselineEdit && focus === "일정 변경") setFocus("전체");
    setError("");
    return true;
  }
  function commitEdit(next: Workspace, info: Pick<Change, "ganttMonth" | "bulkCount" | "baselineEdit" | "restored"> = {}) {
    if (!persist(next, info.baselineEdit, info.restored)) return false;
    setPast([...past.slice(-29), { before: workspace, after: next, ...info }]);
    setFuture([]);
    return true;
  }
  function travel(redo: boolean) {
    const change = (redo ? future : past).at(-1);
    if (!change || !persist(redo ? change.after : change.before, change.baselineEdit, change.restored)) return;
    if (view === 3 && change.ganttMonth) {
      followBar(redo ? change.ganttMonth.after : change.ganttMonth.before, change.ganttMonth.id);
    }
    if (redo) {
      setPast([...past, change]);
      setFuture(future.slice(0, -1));
    } else {
      setFuture([...future, change]);
      setPast(past.slice(0, -1));
    }
  }
  function historyTarget(changes: Change[]) {
    const change = changes.at(-1);
    if (!change) return "";
    const target = change.after;
    const count = change.bulkCount;
    const action = change.restored ? (en ? " · Restore project" : " · 프로젝트 복원") :
      change.baselineEdit ? (en ? " · Baseline" : " · 기준 일정") :
      count ? (en ? ` · Bulk edit (${count})` : ` · 일괄 편집 ${count}건`) : "";
    return action + (target.activeId === workspace.activeId ? "" : " · " + (activeProject(target)?.name ?? sourceName));
  }
  function switchScope(n: number) {
    wbsPage.jump(0);
    resetOwnerDrill();
    setFocus("전체");
    setSelection(emptySelection);
    select(n);
    search("");
    assign(null);
    filterStatus("*");
    fold([]);
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const taskName = useRef<HTMLInputElement>(null);
  const editorOrigin = useRef<HTMLElement | null>(null);
  const navigation = useRef<HTMLElement>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  useEffect(() => {
    const nav = navigation.current;
    const active = nav?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const delta = active.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    if (delta < 0 || delta + active.offsetWidth > nav.clientWidth) {
      nav.scrollLeft += delta - (nav.clientWidth - active.offsetWidth) / 2;
    }
  }, [view, en]);
  const scopeLabel = useRef<HTMLElement>(null);
  // Freeze the visible order at open time, but never cache the task values.
  const [remaining, setRemaining] = useState<number[]>([]);
  const [decision, setDecision] = useState("");
  const initialTask = useRef<Task | null>(null);
  const backdrop = useRef(false);
  function dismiss() {
    if ((decision.trim() || JSON.stringify(initialTask.current) !== JSON.stringify(edit)) &&
        !window.confirm(tr("저장하지 않은 변경 사항을 버릴까요?"))) return;
    setDecision("");
    setEdit(null);
  }
  function outside(panel: HTMLDialogElement, x: number, y: number) {
    const r = panel.getBoundingClientRect();
    return x < r.left || x >= r.right || y < r.top || y >= r.bottom;
  }
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const snapshot = await load();
      setSelection(emptySelection);
      setSource(snapshot);
      try {
        sessionStorage.setItem(key + "data", JSON.stringify(snapshot));
      } catch {
        // A session cache failure does not invalidate the fetched source.
      }
    } catch {
      setError("OpenProject 조회 실패 · 네트워크와 연동 설정을 확인하세요.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const cached = cachedSource(key);
    const local = readWorkspace(key);
    rememberProject(key, local.activeId, true);
    queueMicrotask(() => {
      setWorkspace(local);
      const selected = activeProject(local);
      if (selected) {
        const start = firstScheduledDate(Object.values(selected.drafts)) ?? new Date();
        move(start);
        setWeekly(initialWeek(start));
      }
      if (cached) setSource(cached);
      else void refresh();
    });
  }, []);
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (edit && panel.open && initialTask.current?.id !== edit.id) {
      initialTask.current = edit;
      editorOrigin.current = document.querySelector<HTMLElement>(`[data-task-origin="${edit.id}"]`);
      panel.scrollTo(0, 0);
      taskName.current?.focus();
    } else if (edit && !panel.open) {
      initialTask.current = edit;
      const active = document.activeElement;
      editorOrigin.current = active instanceof HTMLElement && active !== document.body ? active : null;
      panel.showModal();
      panel.scrollTo(0, 0);
      taskName.current?.focus();
    } else if (!edit && panel.open) {
      panel.close();
      const origin = editorOrigin.current;
      editorOrigin.current = null;
      if (origin?.isConnected && !origin.matches(":disabled")) origin.focus();
      else navigation.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    }
  }, [edit]);
  function openFollowing(values: typeof drafts) {
    const [id, ...rest] = remaining;
    const stored = summarize(rawRows.map(row => values[row.id] ?? row)).tasks.find(row => row.id === id);
    if (!stored) return false;
    setRemaining(rest);
    setEdit({ ...displayTask(stored), owner: stored.owner });
    return true;
  }
  function applyChange({ task, discard, ganttMonth, advance }: TaskChange, moves: ScheduleMove[] = []) {
    const next = { ...drafts };
    const note = decision.trim();
    const at = new Date().toISOString();
    function annotated(after: Task, before?: Task): Task {
      if (!note) return after;
      return { ...after, decisions: [...(after.decisions ?? []), {
        at, note, before: { start: before?.start ?? "", end: before?.end ?? "" },
        after: { start: after.start, end: after.end },
      }] };
    }
    if (discard) delete next[task.id];
    else next[task.id] = annotated(parents.has(task.id) ? task : recordProgress(task, byId.get(task.id), at), byId.get(task.id));
    for (const move of moves) next[move.after.id] = annotated(move.after, move.before);
    if (!commitEdit(withDrafts(workspace, next), { ganttMonth })) return;
    setProposal(null);
    setDecision("");
    if (ganttMonth) {
      followBar(ganttMonth.after, ganttMonth.id);
      return;
    }
    if (!discard && task.id < 0 && !drafts[task.id]) {
      switchScope(project ? -1 : -2);
      show(2);
    }
    // A quick search can open tasks that were already outside the status filter.
    const previous = drafts[task.id] ?? originals.get(task.id);
    if (!discard && previous?.status === status && task.status !== status) filterStatus("*");
    if (advance && openFollowing(next)) return;
    setEdit(null);
  }
  function requestChange(change: TaskChange, inspect = false) {
    const after = change.discard ? originals.get(change.task.id) : change.task;
    const plan = after && scheduleImpact(storedRows, after);
    if (plan) {
      setProposal({ change, plan, workspace, data });
      return;
    }
    if (inspect) {
      const before = storedRows.find(row => row.id === change.task.id);
      if (before && after) setProposal({ change, plan: { before, after, moves: [], skipped: [] }, workspace, data });
      return;
    }
    applyChange(change);
  }
  function approve(includeSuccessors: boolean) {
    if (!proposal) return;
    if (proposal.workspace !== workspace || proposal.data !== data) {
      setError("프로젝트가 변경되었습니다. 취소 후 일정을 다시 확인하세요.");
      return;
    }
    applyChange(proposal.change, includeSuccessors ? proposal.plan.moves : []);
  }
  function save(task: Task, discard = false, advance = false, inspect = false) {
    if (discard) {
      // Removing a local task removes the ID itself. Discarding a sample
      // edit only restores the original task, which keeps its ID.
      if (task.id < 0 && (descendants.size || successors.length)) return;
      requestChange({ task, discard });
    } else {
      const issue = predecessorIssue(all, task);
      if (issue) {
        if (!edit) setError(issue);
        return;
      }
      const original = data.example && en && (drafts[task.id] ?? originals.get(task.id));
      const display = original && displayTask(original);
      const raw = original && display ? {
        ...task,
        title: task.title === display.title ? original.title : task.title,
        description: task.description === display.description ? original.description : task.description,
        owner: edit ? task.owner : original.owner,
      } : task;
      requestChange({ task: raw, advance }, inspect);
    }
  }
  // Plan on original values. Display translations must never enter a batch of drafts.
  const originals = new Map(data.rows.map(t => [t.id, t]));
  const rawRows = [
    ...data.rows.map(original => drafts[original.id] ?? original),
    ...Object.values(drafts).filter((t) => t.id < 0),
  ].sort((a, b) => a.id - b.id);
  const { tasks: storedRows, parents, project: rollup } = summarize(rawRows);
  const byId = new Map(storedRows.map(t => [t.id, t]));
  const automatic = edit ? parents.get(edit.id) : undefined;
  const sampleOwners = new Set(data.example ? data.rows.map(t => t.owner) : []);
  const owners = new Set(storedRows.map(t => t.owner));
  function ownerLabel(name: string) {
    const translated = sampleOwners.has(name) ? sample(name) : name;
    return translated !== name && owners.has(translated) ? translated + " (" + name + ")" : translated;
  }
  // The task editor needs the stored owner even when sample labels are translated.
  function open(task: Task) {
    setDecision("");
    const ids = view === 2 ? selectable : view === 3 ? tree(inMonth).map(row => row.task.id)
      : view === 1 ? visible.filter(row => row.status === task.status).map(row => row.id) : [];
    const index = ids.indexOf(task.id);
    setRemaining(index < 0 ? [] : ids.slice(index + 1));
    const stored = drafts[task.id] ?? originals.get(task.id);
    setEdit(stored ? { ...task, owner: stored.owner } : task);
  }
  // A bulk edit can remove the last match. Keep the active filter legible.
  if (owner !== null) owners.add(owner);
  function displayTask(t: Task) {
    const original = originals.get(t.id);
    if (!data.example || !en) return t;
    if (!original) return { ...t, owner: ownerLabel(t.owner) };
    return { ...t, title: t.title === original.title ? sample(t.title) : t.title,
      owner: ownerLabel(t.owner), description: t.description === original.description ? sample(t.description) : t.description };
  }
  const all = storedRows.map(displayTask);
  const scopeIds = scope >= 0 ? new Set(data.scopes[scope]?.ids) : null;
  const needle = query.trim().toLowerCase();
  const visible = all.filter(
    (t, index) =>
      (scope === -1 ||
        (scope === -2 && drafts[t.id]) ||
        scopeIds?.has(t.id)) &&
      (owner === null || storedRows[index].owner === owner) &&
      (status === "*" || status === t.status) &&
      (!needle || ("#" + t.id + " " + t.title).toLowerCase().includes(needle)),
  );
  const groups = Array.from(
    new Set([...Object.keys(statuses), ...rawRows.map((t) => t.status)]),
  );
  if (status !== "*" && !groups.includes(status)) groups.push(status);
  const [focus, setFocus] = useState("전체");
  const wbs = wbsNumbers(edit || proposal || view === 2 || view === 6 || (project && view === 0) ? all : []);
  const workload = view === 6 ? weeklyWorkload(
    visible.map(t => byId.get(t.id)!),
    { ...weekly, includeDone: weekly.includeDone || status === "Done" },
  ) : null;
  const linkIssue = edit ? predecessorIssue(all, edit) : undefined;
  const successors = edit ? all.filter((t) => t.predecessorIds?.includes(edit.id)) : [];
  const scheduled = visible.filter((t) => t.start || t.end);
  const scheduledSample = data.example && all.find(task => {
    const original = originals.get(task.id);
    return original && !original.start && !original.end && (task.start || task.end);
  });
  const unscheduled = visible.filter((t) => !t.start && !t.end);
  const unassigned = visible.filter((t) => !t.owner);
  const comparison = baseline && (view === 2 || view === 3) && (project || data.at)
    ? { baseline, result: compareBaseline(baseline, storedRows) } : undefined;
  const changedDates = comparison ? visible.filter(t => comparison.result.changed.has(t.id)) : [];
  const todayKey = iso(new Date());
  const { late, waiting } = risks(storedRows, todayKey);
  const peer = usePeerChanges(key, project?.teamView, project?.teamIds, edit?.id);
  const attention = {
    "기한 초과": visible.filter(t => late.has(t.id)),
    "선행 대기": visible.filter(t => waiting.has(t.id)),
    "동료 변경": visible.filter(t => peer(t.id)),
  };
  const wbsRows = Object.hasOwn(attention, focus) ? attention[focus as keyof typeof attention] :
    focus === "미배정" ? unassigned :
    focus === "일정 변경" && comparison ? changedDates :
    focus === "일정 미정" ? unscheduled : visible;
  const exportRows = workload ? workload.results.map(displayTask) : view === 2 ? wbsRows : visible;
  const matches = new Set(view === 2 ? wbsRows : []);
  const branch = view === 2 ? withAncestors(wbsRows, all) : [];
  const entries = tree(branch, collapsed);
  const filterKey = JSON.stringify([workspace.activeId, scope, owner, status, needle]);
  const wbsPage = useTaskPage(entries, filterKey + focus, "WBS");
  const parentId = wbsPage.start > 0 ? wbsPage.items[0]?.task.parent : null;
  const pageParent = parentId ? entries.find(row => row.task.id === parentId)?.task : null;
  const selectable = entries.filter(({ task }) => matches.has(task)).map(({ task }) => task.id);
  const selected = new Set(selectable.filter(id => selection.ids.has(id)));
  const navigateRow = useWbsKeyboard(entries, matches, wbsPage, id =>
    setSelection(selectRow(selection, selectable, id, !selected.has(id), true)));
  function foldRows(next: number[]) {
    fold(next);
    if (!selection.ids.size) return;
    const shown = tree(branch, next).filter(({ task }) => matches.has(task));
    setSelection({ ids: new Set(shown.map(({ task }) => task.id).filter(id => selection.ids.has(id))) });
  }
  function applyBulk(changes: Task[]) {
    if (!changes.length) return;
    const next = { ...drafts };
    const at = new Date().toISOString();
    for (const task of changes) {
      const before = byId.get(task.id)!;
      next[task.id] = task.status === before.status ? task :
        recordProgress(moveStatus({ ...before, owner: task.owner }, task.status), before, at);
    }
    const saved = commitEdit(withDrafts(workspace, next), { bulkCount: changes.length });
    requestAnimationFrame(() => (saved ? undoButton : saveAlert).current?.focus());
  }

  const done = visible.filter((t) => t.status === "Done").length;
  const review = visible.filter((t) => t.status === "Review");
  const days = monthDays(month);
  const inMonth = scheduled.filter(
    (t) => interval(t)[0] <= days.at(-1)! && interval(t)[1] >= days[0],
  );
  function reschedule(task: Task) {
    // Only write dates, keeping the original sample language and all other fields.
    const original = drafts[task.id] ?? originals.get(task.id);
    if (!original || (original.start === task.start && original.end === task.end)) return;
    const [start, end] = interval(task);
    const target = end < days[0] ? end : start > days.at(-1)! ? start : "";
    const after = target ? new Date(target + "T12:00") : month;
    requestChange({
      task: { ...original, start: task.start, end: task.end },
      ganttMonth: { before: month, after, id: task.id },
    });
  }
  const phases = all.filter((t) => t.kind === "Phase");
  function phase(t: Task) {
    let p = t;
    const visited = new Set<number>();
    while (p.parent && !visited.has(p.id)) {
      visited.add(p.id);
      const parent = all.find((a) => a.id === p.parent);
      if (!parent) break;
      p = parent;
    }
    return p.id;
  }
  function label(t: Task) {
    if (project) return t.title;
    return (
      <>
        <small>
          {t.id < 0 ? tr("신규") : "#" + t.id}
          {drafts[t.id] ? " " + tr("• 초안") : ""}
        </small>{" "}
        {t.title}
      </>
    );
  }
  function badge(t: Task) {
    return (
      <span className="wpBadge">
        <i
          style={{ background: colors[groups.indexOf(t.status)] || colors[0] }}
        />
        {en ? t.status : statusLabels[t.status] || t.status}
      </span>
    );
  }
  function row(t: Task) {
    return (
      <button className="wpRow" key={t.id} onClick={() => open(t)}>
        <span>{label(t)}</span>
        {badge(t)}
      </button>
    );
  }
  function baselineIds() {
    const reserved = baseline ? Object.keys(baseline.dates).map(Number).filter(Number.isSafeInteger) : [];
    if (baseline?.origin) reserved.push(...Object.keys(baseline.origin.rows).map(Number));
    if (project?.teamIds) reserved.push(...Object.keys(project.teamIds).map(Number), ...Object.values(project.teamIds));
    for(const m of memos) if(m.taskId) reserved.push(m.taskId);
    return reserved;
  }
  function blankTask(date = ""): Task {
    return {
      id: nextDraftId(all, baselineIds()),
      title: "",
      owner: "",
      kind: "Task",
      status: "Backlog",
      progress: 0,
      description: "",
      start: date,
      end: date,
      parent: null,
      version: 0,
      effort: "",
    };
  }
  function create(date = "") {
    open(blankTask(date));
  }
  const Icon = icons[view];
  const descendants = new Set<number>();
  if (edit && edit.id < 0) {
    const children = childIndex(all);
    const queue = [edit.id];
    while (queue.length) {
      const id = queue.pop()!;
      for (const row of children.get(id) ?? []) {
        if (descendants.has(row.id)) continue;
        descendants.add(row.id);
        queue.push(row.id);
      }
    }
  }
  function createProject(tasks: Task[], name: string) {
    if (!commitEdit(addProject(workspace, name, tasks))) return false;
    show(2);
    return true;
  }
  function addBatch(tasks: Task[]) {
    const next = { ...drafts };
    for (const task of asDrafts(tasks, all, baselineIds())) next[task.id] = task;
    if (!commitEdit(withDrafts(workspace, next))) return false;
    switchScope(project ? -1 : -2);
    show(2);
    const start = firstScheduledDate(tasks);
    if (start) {
      move(start);
      setWeekly(initialWeek(start));
    }
    return true;
  }
  const draftCount = Object.keys(drafts).length;
  const names = [sourceName, ...workspace.projects.map(p => p.name)];
  // A restored copy keeps its name when the sample switches language.
  if (source.example) names.push("Product launch (sample)", source.name || "제품 출시 예시");
  const damagedBaseline = !!workspace.damagedBaselines?.includes(workspace.activeId);
  const incomplete = !project && (!source.at || busy || workspace.damagedDrafts ||
    Object.values(drafts).some(task => task.id > 0 && !originals.has(task.id)));
  const scopes = project ? [] : [
    { title: tr("전체 업무"), index: -1 },
    ...data.scopes.map((s, index) => ({ title: sample(s.name), index })),
    { title: tr("내 초안"), index: -2 },
  ];
  const savedEdit = edit && byId.get(edit.id);
  const nextTask = remaining.length && edit ? drafts[remaining[0]] ?? originals.get(remaining[0]) : undefined;
  function selectView(index: number) {
    setSelection(emptySelection);
    setFocus("전체");
    show(index);
  }
  return (
    <main className="wp" lang={en ? "en" : "ko"}>
      <button className="wpSkip" type="button" onClick={() => heading.current?.focus()}>
        {en ? "Skip to current view" : "현재 보기로 바로가기"}
      </button>
      <header>
        <Link
          href="/" aria-label="Folio"
          className="flex items-center gap-2 text-xl font-semibold tracking-tight"
        >
          <span className="folio-brand-mark">
            <SpriteIcon name="folio-mark" className="size-5" />
          </span>
          <span className="wpWordmark">Folio</span>
        </Link>
        <span className="text-muted-foreground">/</span>
        {workspace.projects.length ? (
          <label className="wpProject">
            {tr("프로젝트")}
            <select
              value={workspace.activeId}
              onChange={(e) => activate({ ...workspace, activeId: Number(e.target.value) })}
            >
              <option value={0}>{sourceName}</option>
              {workspace.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        ) : <strong>{sourceName}</strong>}
        <div className="ml-auto flex items-center gap-3">
          <button type="button" className="wpLanguage" onClick={() => {
            if (query.trim()) setSelection(emptySelection);
            setLocale(en ? "ko" : "en");
          }}
            aria-label={en ? "한국어로 전환" : "Switch to English"} lang={en ? "ko" : "en"}>
            {en ? "한국어" : "EN"}
          </button>
          <ThemeToggle />
          <button className="wpPrimary" onClick={() => create()}>
            <Plus size={16} />
            {tr("업무 추가")}
          </button>
        </div>
      </header>
      <div className="wpShell">
        <aside>
          <h4>{tr("워크패키지")}</h4>
          <nav ref={navigation} aria-label={en ? "Project views" : "프로젝트 보기"}>
            {viewOrder.map(i => {
              const v = views[i];
              const I = icons[i];
              return (
                <button
                  key={v}
                  aria-pressed={view === i}
                  onClick={() => selectView(i)}
                >
                  <I size={17} />
                  {v}
                </button>
              );
            })}
          </nav>
          {!project && view !== 7 && (
            <>
              <h4>{tr("저장된 보기")}</h4>
              <select
                aria-label={tr("저장된 보기")}
                className="wpScope"
                value={scope}
                onChange={(e) => switchScope(Number(e.target.value))}
              >
                <option value={-1}>{tr("전체 업무 ·")} {all.length}</option>
                {data.scopes.map((s, i) => (
                  <option key={i} value={i}>
                    {sample(s.name)} · {s.ids.length}
                  </option>
                ))}
                <option value={-2}>{tr("내 초안 ·")} {draftCount}</option>
              </select>
              {scopes.map(
                ({ title: s, index: n }) => {
                  return (
                    <button
                      key={n}
                      aria-pressed={scope === n}
                      onClick={() => switchScope(n)}
                    >
                      <CircleDot size={13} />
                      {s}
                      <small className="ml-auto">
                        {n === -2
                          ? draftCount
                          : n === -1
                            ? all.length
                            : data.scopes[n].ids.length}
                      </small>
                    </button>
                  );
                },
              )}
              {data.source && (
                <a href={data.source} target="_blank" rel="noreferrer">
                  {tr("OpenProject 열기")} <ArrowUpRight size={15} />
                </a>
              )}
            </>
          )}
        </aside>
        <section className="wpContent" data-tools={toolsOpen}>
          <div className="wpLine wpViewTitle">
            <h1 ref={heading} tabIndex={-1} aria-live="polite" aria-atomic="true">
              <Icon size={24} />
              {views[view]}
            </h1>
            <QuickSearch tasks={all} menu={[
              ...viewOrder.map(index => ({ title: views[index], destination: { kind: "view" as const, index } })),
              { title: tr("업무 추가"), destination: { kind: "create" } },
              ...scopes.map(({ title, index }) => ({ title, destination: { kind: "scope" as const, index } })),
            ]} choose={target => {
              switch (target.kind) {
                case "view":
                  selectView(target.index);
                  navigation.current?.querySelectorAll("button")[viewOrder.indexOf(target.index)]?.focus();
                  break;
                case "scope":
                  if (view === 7) selectView(2);
                  switchScope(target.index);
                  scopeLabel.current?.focus();
                  break;
                case "create": create(); break;
                case "task": open(target.task); break;
              }
            }} />
            <PlanTutorial en={en}/>
            {!preview && process.env.NEXT_PUBLIC_FOLIO_TEAM === "1" && <TeamDialog
              current={incomplete || damagedBaseline || workspace.damagedProjects ? null :
                sharedCopy({ name: project?.name ?? sourceName, tasks: storedRows, baseline: baseline ?? null }, project?.teamIds)}
              base={project?.teamBase}
              accept={(copy, id, published, teamView) => {
                const next = published && project ? workspace :
                  addProject(workspace, projectName(copy.name, names), copy.tasks, copy.baseline, id);
                const linked = { ...next, projects: next.projects.map(item =>
                  item.id === next.activeId ? { ...item, teamBase: id, teamView } : item) };
                if (!persist(linked)) return false;
                // A local undo cannot roll back a published server revision.
                setPast([]);
                setFuture([]);
                if (!published) show(2);
                return true;
              }}
            />}
            <BackupButton
              current={incomplete ? null : { name: project?.name ?? sourceName, tasks: all, baseline: baseline ?? null }}
              taken={names} error={error} preview={preview} blocked={!!workspace.damagedProjects}
              damagedBaseline={damagedBaseline}
              restore={copy => {
                if (!commitEdit(addProject(workspace, copy.name, copy.tasks, copy.baseline), { restored: true })) return false;
                show(2);
                return true;
              }}
            />
            {!project && <button onClick={refresh} disabled={busy} title={tr("새로고침")}>
              <span className="wpVisuallyHidden">{!busy && data.at && tr("새로고침") + " "}</span>
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
              {busy
                ? tr("불러오는 중")
                : data.at
                  ? new Date(data.at).toLocaleTimeString(en ? "en-US" : "ko-KR") + (en ? "" : " 기준")
                  : tr("새로고침")}
            </button>}
          </div>
          {view !== 7 && <>
          <div className="wpLine wpTools">
            <strong ref={scopeLabel} tabIndex={-1} aria-live="polite" aria-atomic="true">
              {scope === -2
                ? tr("내 초안")
                : sample(data.scopes[scope]?.name || "") || tr("전체 업무")}{" "}
              · {visible.length}
            </strong>
            <button type="button" className="wpToolsToggle" aria-expanded={toolsOpen}
              onClick={() => setToolsOpen(value => !value)}>
              <SlidersHorizontal size={16} aria-hidden />
              {en ? "Filters & tools" : "필터 및 도구"}
              <ChevronDown size={14} aria-hidden />
            </button>
            <TemplatePicker
              preview={preview}
              error={error}
              apply={createProject}
              taken={names}
            />
            <ImportButton wbs={view === 2} preview={preview} error={error} apply={addBatch} projectName={project?.name} />
            <button
              className="wpExport"
              disabled={!exportRows.length}
              onClick={() => downloadTasks(exportRows, en)}
              title={tr("조회 조건에 맞는 업무 목록을 CSV로 저장합니다. 설명은 제외됩니다.")}
            >
              <Download size={15} /> {tr("CSV 다운로드")}
            </button>
            <label className="ml-auto">
              <Search size={15} />
              <input
                aria-label={tr("업무 검색")}
                placeholder={tr("제목 또는 번호 검색")}
                value={query}
                onChange={(e) => {
                  setSelection(emptySelection);
                  resetOwnerDrill();
                  search(e.target.value);
                  fold([]);
                }}
              />
            </label>
            <select
              aria-label={tr("상태 필터")}
              value={status}
              onChange={(e) => {
                setSelection(emptySelection);
                resetOwnerDrill();
                filterStatus(e.target.value);
                fold([]);
              }}
            >
              <option value="*">{tr("모든 상태")}</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {en ? g : statusLabels[g] || g}
                </option>
              ))}
            </select>
            <select
              aria-label={tr("담당자")}
              value={owner === null ? "*" : "owner:" + owner}
              onChange={(e) => {
                setSelection(emptySelection);
                resetOwnerDrill();
                assign(e.target.value === "*" ? null : e.target.value.slice("owner:".length));
                fold([]);
              }}
            >
              <option value="*">{tr("모든 담당자")}</option>
              {Array.from(owners).map((o) => (
                <option key={o} value={"owner:" + o}>
                  {ownerLabel(o) || tr("미배정")}
                </option>
              ))}
            </select>
          </div>
          {(needle || status !== "*" || owner !== null) && (
            <button type="button" className="wpActiveFilters" onClick={() => {
              switchScope(scope);
              scopeLabel.current?.focus();
            }}>
              <span>{[query.trim(), status !== "*" && (en ? status : statusLabels[status] || status),
                owner !== null && (ownerLabel(owner) || tr("미배정"))].filter(Boolean).join(" · ")}</span>
              {en ? "Clear filters" : "필터 해제"} <X size={15} aria-hidden />
            </button>
          )}
          </>}
          {damagedBaseline && <p role="alert">{en
            ? "The saved baseline is damaged. Tasks are available. Saving a new baseline will replace the damaged one."
            : "저장된 기준 일정이 손상됐습니다. 업무는 열 수 있습니다. 새 기준을 저장하면 손상된 기준을 교체합니다."}</p>}
          {workspace.damagedProjects && <p role="alert">{en
            ? "Some local projects could not be read. The list is read-only. Back up readable projects and restore them in another browser."
            : "일부 로컬 프로젝트를 읽을 수 없어 목록을 읽기 전용으로 열었습니다. 열리는 프로젝트를 백업해 다른 브라우저에서 복원하세요."}</p>}
          {!project && workspace.damagedDrafts && <p role="alert">{en
            ? "Drafts could not be read. The original data is protected. You can restore a backup as a separate project."
            : "초안을 읽을 수 없어 원본을 보호하고 있습니다. 별도 프로젝트로 백업을 복원할 수 있습니다."}</p>}
          {past.length > 0 && (
            <button ref={undoButton} className="wpUndo" onClick={() => travel(false)}>
              {tr("↶ 초안 변경 취소 (")}{past.length}){historyTarget(past)}
            </button>
          )}
          {future.length > 0 && (
            <button className="wpRedo" onClick={() => travel(true)}>
              {tr("↷ 다시 실행 (")}{future.length}){historyTarget(future)}
            </button>
          )}
          {(data.example || preview) && (
            <p>
              {preview ? (
                <>{tr("체험판 · 새로고침하거나 탭을 닫으면 예시가 초기화됩니다.")}{" "}</>
              ) : tr("예시 데이터입니다.") + " "}
              {data.example && view === 0 && all.some(task => !task.start && !task.end) && (
                <button className="wpTry" onClick={() => {
                  switchScope(-1);
                  setFocus("일정 미정");
                  show(2);
                  heading.current?.focus();
                }}>{tr("WBS에서 일정 미정 업무 찾기 →")}</button>
              )}
            </p>
          )}
          {!edit && !proposal && error && <p ref={saveAlert} tabIndex={-1} role="alert">{error}</p>}
          {busy && !project && !data.at && (
            <p role="status">
              {tr("OpenProject에서 업무와 저장된 보기를 불러오고 있습니다.")}
            </p>
          )}
          {draftCount > 0 && (
            <p>
              {tr("초안")} {draftCount}{tr("건을 포함합니다.")} {preview ? tr("계속 작업하려면 백업 및 복원에서 JSON을 다운로드하세요.") : tr("이 브라우저에만 저장됩니다.")}
            </p>
          )}
          {(view === 0 || view === 2 || view === 3) && rollup.count > 0 &&
            <div className="wpRollup">
              <strong>{en ? "Project progress" : "프로젝트 진행률"} {percent(rollup)}%</strong>
              <progress max={100} value={percent(rollup)} aria-label={en ? "Project progress" : "프로젝트 진행률"} />
              <span>{en ? "Completed" : "완료"} {rollup.done} / {rollup.count}</span>
              <small>{rollup.missing ? (en ? "Leaf tasks · equal weight" : "하위 업무 기준 · 동일 비중") :
                (en ? "Leaf tasks · weighted by hours" : "하위 업무 기준 · 예상 시간 비중")}</small>
            </div>}
          {(view === 2 || view === 3) && <DecisionLog key={workspace.activeId} tasks={all} en={en} open={open} />}
          {(view === 2 || view === 3) && (project || (data.at && !busy)) && (!!all.length || baseline) && (
            <BaselinePanel comparison={comparison} count={storedRows.length} preview={preview}
              change={clear => commitEdit(withBaseline(workspace, clear ? null : {...captureBaseline(storedRows),origin:baseline?.origin??freezePlan(storedRows,new Date().toISOString())}), { baselineEdit: true })} />
          )}
          {view === 7 ? (
            <MyWork key={workspace.activeId} scopeKey={key + "mine:" + workspace.activeId}
              en={en} today={todayKey} rows={all} byId={byId} parents={parents} late={late} waiting={waiting}
              label={ownerLabel} status={statusLabels} peer={peer} open={open} memos={memos}
              readOnly={!!(incomplete || workspace.damagedProjects)}
              add={(title, owner) => {
                const task = { ...blankTask(), title, owner };
                return commitEdit(withDrafts(workspace, { ...drafts, [task.id]: task }));
              }}
              finish={(task, outcome) => {
                const updated = recordProgress(moveStatus({ ...task, outcome }, "Done"), task);
                return commitEdit(withDrafts(workspace, { ...drafts, [task.id]: updated }));
              }}
              start={task => {
                const updated = recordProgress(moveStatus(task, "In Progress"), task, new Date().toISOString());
                commitEdit(withDrafts(workspace, { ...drafts, [task.id]: updated }));
              }} />
          ) : !visible.length ? (
            busy ? null : (
              <>
                <p role="status">{tr("표시할 업무가 없습니다.")}</p>
                {(scope !== -1 || needle || owner !== null || status !== "*") && (
                  <button type="button" className="wpTry" onClick={() => {
                    switchScope(-1);
                    scopeLabel.current?.focus();
                  }}>{en ? "Clear filters and show all tasks" : "필터 해제하고 전체 업무 보기"}</button>
                )}
              </>
            )
          ) : (
            <>
              {view === 0 && (
                <>
                  <div className="wpMetrics">
                    {[
                      [tr("전체 업무"), visible.length],
                      [tr("검토 대기"), review.length],
                      [tr("일정 미정"), unscheduled.length],
                      [tr("완료"), done],
                    ].map(([name, count], i) => (
                      <button
                        key={name}
                        onClick={() => {
                          if (i === 1 || i === 3)
                            filterStatus(i === 1 ? "Review" : "Done");
                          show([2, 2, 3, 2][i]);
                          heading.current?.focus();
                        }}
                      >
                        <span>
                          <i style={{ background: colors[[1, 2, 0, 3][i]] }} />
                          {name}
                        </span>
                        <b>{count}</b>
                      </button>
                    ))}
                  </div>
                  <Insights
                    key={workspace.activeId}
                    rows={visible}
                    open={open}
                    numbers={project ? wbs : undefined}
                    initialDate={project ? firstScheduledDate(all) : undefined}
                  />
                  <div className="wpGrid">
                    <article>
                      <h2>
                        <Layers size={17} />
                        {tr("단계별 업무 분포")}
                      </h2>
                      {phases.map((p) => {
                        const list = visible.filter((t) => phase(t) === p.id);
                        return (
                          <button
                            key={p.id}
                            className="wpBar"
                            onClick={() => open(p)}
                          >
                            <span>{p.title}</span>
                            <div>
                              <div
                                style={{
                                  width:
                                    (list.length * 100) /
                                      Math.max(1, visible.length) +
                                    "%",
                                }}
                              />
                            </div>
                            <strong>{list.length}</strong>
                          </button>
                        );
                      })}
                    </article>
                    <article>
                      <h2>
                        <CalendarDays size={17} />
                        {tr("등록된 일정")}
                      </h2>
                      {scheduled
                        .sort((a, b) =>
                          interval(a)[0].localeCompare(interval(b)[0]),
                        )
                        .map((t) => (
                          <button
                            key={t.id}
                            className="wpRow"
                            onClick={() => open(t)}
                          >
                            <span>{label(t)}</span>
                            <small>{interval(t).join(" – ")}</small>
                          </button>
                        ))}
                      {!scheduled.length && <p>{tr("등록된 일정이 없습니다.")}</p>}
                    </article>
                  </div>
                </>
              )}
              {workload && (
                <WeeklyPanel scope={filterKey} state={weekly} data={workload} doneOnly={status === "Done"}
                  change={setWeekly} numbers={wbs} ownerLabel={ownerLabel} display={displayTask}
                  open={open} locate={locateTask} />
              )}
              {view === 1 && (
                <div className="wpBoard">
                  {groups.map((g, i) => {
                    const tasks = visible.filter((t) => t.status === g);
                    return (
                      <div
                        key={g}
                        className={tasks.length ? "" : "wpEmptyLane"}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          const t = visible.find(
                            (t) =>
                              t.id ===
                              Number(e.dataTransfer.getData("text/plain")),
                          );
                          if (t && !parents.has(t.id) && g !== t.status) save(moveStatus(t, g));
                        }}
                      >
                        <h2>
                          <i style={{ background: colors[i] || colors[0] }} />
                          {en ? g : statusLabels[g] || g} <small>{tasks.length}</small>
                        </h2>
                        {tasks.map((t) => (
                          <button
                            draggable={!parents.has(t.id)} data-task-origin={t.id}
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text/plain", String(t.id))
                            }
                            key={t.id}
                            onClick={() => open(t)}
                          >
                            <small>
                              {en ? t.kind : kinds[t.kind] || t.kind} · {t.owner || tr("미배정")}
                            </small>
                            <div>{label(t)}</div>
                            {t.end && <small>{t.end}</small>}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
              {view === 2 && (
                <article className="wpWbs" onKeyDown={e => {
                  if (e.key === "Escape" && !e.defaultPrevented && !e.nativeEvent.isComposing && e.keyCode !== 229 && selection.ids.size) {
                    setSelection(emptySelection);
                    e.currentTarget.querySelector<HTMLInputElement>(".wpBulk input")?.focus();
                  }
                }}>
                  <div className="wpLine wpWbsBar mb-3">
                    <div className="wpLine wpWbsTools">
                      {Object.entries({
                        전체: visible.length,
                        "일정 미정": unscheduled.length,
                        미배정: unassigned.length,
                        "기한 초과": attention["기한 초과"].length,
                        "선행 대기": attention["선행 대기"].length,
                        ...(project?.teamView && { "동료 변경": attention["동료 변경"].length }),
                        ...(comparison && { "일정 변경": changedDates.length }),
                      }).map(([name, count]) => (
                        <button key={name} aria-pressed={focus === name}
                          onClick={() => { setSelection(emptySelection); setFocus(name); fold([]); }}>
                          {tr(name as "전체" | "일정 미정" | "미배정" | "일정 변경")} · {count}
                        </button>
                      ))}
                      <PublicHistory tasks={storedRows} project={project?.name??sourceName} en={en} ids={project?.teamIds}
                        open={open} baseline={baseline} sample={data.example?data.rows:undefined}/>
                      <ClosureButton rows={storedRows} sharedIds={project?.teamIds} today={todayKey} en={en}
                        project={project?.name??sourceName} open={open} evidence={t=>t.outcome??""}/>
                      <button onClick={() => foldRows(all.map((t) => t.id))}>
                        {tr("모두 접기")}
                      </button>
                      <button onClick={() => fold([])}>{tr("모두 펼치기")}</button>
                    </div>
                    <ReplanButton key={workspace.activeId} draftScope={key+workspace.activeId+":"} memos={memos} openTask={open} preview={preview}
                      changeMemo={async action=>{
                        if((action.action==="link" || action.action==="add-linked") && !storedRows.some(r=>
                          r.id===action.taskId && (action.taskVersion===undefined || r.version===action.taskVersion)))
                          throw Error(en?"Task no longer available.":"연결할 업무를 확인하세요.");
                        if(!commitEdit(withMemos(workspace,editMemos(memos,action,en))))
                          throw Error(en?"Could not save. Check storage and other tabs.":"저장하지 못했습니다. 저장 공간과 다른 탭을 확인하세요.");
                      }}
                      sharedIds={project?.teamIds} rows={storedRows} en={en} today={todayKey} token={String(workspace.activeId)}
                      links={storedRows.flatMap(t=>t.predecessorIds?.map(from=>({from,to:t.id}))??[])}
                      blocked={incomplete || workspace.damagedProjects ? (en?"Reload and verify your drafts.":"초안과 프로젝트를 확인하세요."):undefined}
                      importSheet={async file=>{
                        const sheets=await readChangeFile(file);
                        if(sheets.length!==1)throw Error();
                        const table=sheets[0].read();
                        const header=table.find(row=>row.some(value=>value.trim()))??[];
                        const named=header.some(value=>/^(대상|번호|업무번호|target|id|task id)$/i.test(value.trim()));
                        return table.map(row=>row.map((value,index)=>{
                          if (/[\t\r\n|]/.test(value)) throw Error();
                          if(named ? !/^(시작일|종료일|start|end|start date|end date)$/i.test(header[index]?.trim()??"") : index!==3 && index!==4) return value;
                          return dateValue(value,/\.xlsx$/i.test(file.name),!!sheets[0].use1904)??value;
                        }).join("\t")).join("\n");
                      }}
                      save={async (plan,changes)=>{
                        const next={...drafts};
                        let newId=nextDraftId(rawRows,baselineIds());
                        const memoTask=changes[0]?.prior?.id??newId;
                        const at=new Date().toISOString();
                        for(const {prior,next:task,output,hold} of changes){
                          const id=prior?.id??newId--;
                          const before={start:prior?.start??"",end:prior?.end??""};
                          const after={start:task.start,end:task.end};
                          const note=[plan.source,plan.reason,plan.deadline,plan.people+(en?" people":"명"),hold?(en?"Hold":"보류"):prior?(en?"Edit":"수정"):(en?"New":"신규")].join(" · ");
                          const description=output?[task.description,(en?"[Deliverable] ":"[산출물] ")+output].filter(Boolean).join("\n"):task.description;
                          next[id]={...task,id,description,decisions:[...task.decisions??[],{at,note,before,after,revision:{expected:changes.length,source:plan.source,reason:plan.reason,before:prior?point(prior):null,after:point(task)}}]};
                        }
                        let updated=withDrafts(workspace,next);
                        if(plan.memo){
                          const taskId=memoTask;
                          updated=withMemos(updated,editMemos(memos,{action:"link",...plan.memo,taskId},en));
                        }
                        if(!commitEdit(updated,{bulkCount:changes.length}))
                          throw Error(en?"Save failed. Check for changes in another tab.":"저장하지 못했습니다. 다른 탭의 변경을 확인하세요.");
                        switchScope(-1);
                      }}/>
                  </div>
                  {focus === "동료 변경" && <p className="wpPredecessors">{en
                    ? "Changes published by teammates since you last opened each task in this browser. Open a task to mark it as seen."
                    : "이 브라우저에서 업무를 마지막으로 연 뒤 동료가 공유한 변경입니다. 업무를 열면 확인 표시가 사라집니다."}</p>}
                  <details className="wpKeyHelp">
                    <summary>{en ? "WBS keyboard shortcuts" : "WBS 키보드 단축키"}</summary>
                    <p>{en
                      ? "On a task name or checkbox, use ↑ ↓ to move between rows and Home or End to jump to the first or last row. Enter opens a task from its name."
                      : "업무명이나 체크박스에서 ↑ ↓로 행을 이동하고 Home과 End로 처음과 끝으로 갑니다. 업무명에서 Enter를 누르면 상세가 열립니다."}</p>
                    <p>{en
                      ? "On a checkbox, press Space to toggle one task. Move to another checkbox and press Shift+Space to select or clear the range, including other pages. Esc clears the selection."
                      : "체크박스에서 Space로 업무를 선택합니다. 다른 체크박스로 이동해 Shift+Space를 누르면 페이지를 넘어 범위를 선택하거나 해제합니다. Esc로 선택을 모두 해제합니다."}</p>
                  </details>
                  {wbsPage.top}
                  <WbsBulkBar rows={storedRows} groups={groups} ownerLabel={ownerLabel}
                    paged={entries.length > pageSize}
                    selected={selected} count={selectable.length}
                    selectAll={checked => setSelection({ ids: new Set(checked ? selectable : []) })}
                    apply={applyBulk} />
                  {pageParent && (
                    <small className="wpPageParent">{tr("상위 업무")} · {wbs.get(pageParent.id)} {pageParent.title}</small>
                  )}
                  <div className="wpTable">
                    <div>
                      <strong>{tr("업무명")}</strong>
                      <span>{tr("상태")}</span>
                      <span>{tr("담당자")}</span>
                      <span>{tr("시작일 ~ 종료일")}</span>
                      <span>{tr("예상 시간")}</span>
                      <span>{tr("진행률")}</span>
                    </div>
                    {wbsPage.items.map(
                      ({ task: t, depth, expandable }, offset) => (
                        <div
                          key={t.id}
                          className={matches.has(t) ? "" : "text-muted-foreground bg-muted/30"}
                          data-selected={selected.has(t.id)}
                        >
                          <div>
                            {matches.has(t) ? (
                              <label className="wpCheck">
                                <input type="checkbox" checked={selected.has(t.id)}
                                  aria-label={en ? `Select ${wbs.get(t.id)} ${t.title}` : `${wbs.get(t.id)} ${t.title} 선택`}
                                  aria-keyshortcuts="ArrowUp ArrowDown Home End Shift+Space"
                                  onKeyDown={e => navigateRow(e, wbsPage.start + offset)}
                                  onChange={e => setSelection(selectRow(selection, selectable, t.id,
                                    e.target.checked, "shiftKey" in e.nativeEvent && !!e.nativeEvent.shiftKey))} />
                              </label>
                            ) : <span className="wpCheck" />}
                            <div className="wpWbsTitle" style={{ "--indent": Math.min(depth, 4) * 14 + "px" } as CSSProperties}>
                              {expandable ? (
                                <button
                                  aria-label={t.title + " " + tr("하위 업무")}
                                  aria-expanded={!collapsed.includes(t.id)}
                                  onClick={() =>
                                    foldRows(
                                      collapsed.includes(t.id)
                                        ? collapsed.filter((id) => id !== t.id)
                                        : [...collapsed, t.id],
                                    )
                                  }
                                >
                                  {collapsed.includes(t.id) ? (
                                    <ChevronRight size={16} />
                                  ) : (
                                    <ChevronDown size={16} />
                                  )}
                                </button>
                              ) : (
                                <span className="w-4 shrink-0" />
                              )}
                              <button data-task-origin={t.id} id={"wp-task-" + t.id}
                                aria-labelledby={"wp-title-" + t.id} aria-describedby={"wp-flags-" + t.id} onClick={() => open(t)}
                                aria-keyshortcuts="ArrowUp ArrowDown Home End"
                                onKeyDown={e => navigateRow(e, wbsPage.start + offset)}>
                                <span id={"wp-title-" + t.id}>
                                  <small className="wpNumber">{wbs.get(t.id)}</small>{" "}
                                  {!matches.has(t) && tr("상위 ·") + " "}
                                  {label(t)}
                                  {!!t.predecessorIds?.length && (
                                    <small className="wpPredecessors">
                                      {tr("선행 업무")} · {t.predecessorIds.map((id) => wbs.get(id) ?? tr("업무 없음")).join(", ")}
                                    </small>
                                  )}
                                </span>
                                <span id={"wp-flags-" + t.id}>
                                  {peer(t.id) && <small className="wpPredecessors">{tr("동료 변경")} · {peer(t.id)}</small>}
                                  {late.has(t.id) && <small className="wpPredecessors">{tr("기한 초과")} · {late.get(t.id)}{en ? "d" : "일"}</small>}
                                  {waiting.has(t.id) && <small className="wpPredecessors">{tr("선행 대기")} · {waiting.get(t.id)?.map(id => wbs.get(id)).join(", ")}</small>}
                                </span>
                              </button>
                            </div>
                          </div>
                          {parents.has(t.id) || !matches.has(t) ? badge(t) :
                            <button type="button" className="wpComplete" aria-pressed={t.status === "Done"}
                              aria-label={wbs.get(t.id) + " " + (t.status === "Done" ? (en ? "Reopen" : "완료 취소") : (en ? "Mark complete" : "완료 처리"))}
                              title={t.status === "Done" ? (en ? "Reopen" : "완료 취소") : (en ? "Mark complete" : "완료 처리")}
                              onClick={() => save(t.status === "Done" ?
                                { ...t, ...(t.actual?.previous ?? { status: "Backlog", progress: 0 }) } : moveStatus(t, "Done"))}>
                              {t.status === "Done" ? <CircleCheck size={17} /> : <Circle size={17} />}
                              {en ? t.status : statusLabels[t.status] || t.status}
                            </button>}
                          <span>{t.owner || tr("미배정")}</span>
                          <span className="wpPeriod">
                            {scheduleText(t, en)}
                            {t.end && t.status !== "Done" && t.end < todayKey && !parents.has(t.id) &&
                              <small className="wpLate">{dateOffset(t.end, todayKey)}{en ? "d overdue" : "일 초과"}</small>}
                            {comparison && <BaselineDifference baseline={comparison.baseline} task={t} />}
                          </span>
                          <span>{t.effort ? hours(t.effort) + "h" : "—"}</span>
                          <ProgressCell task={t} number={wbs.get(t.id)} en={en} automatic={parents.has(t.id) || !matches.has(t)}
                            change={value => save(setPercent(t, value))} />
                        </div>
                      ),
                    )}
                  </div>
                  {wbsPage.bottom}
                  {!wbsRows.length && (
                    <div className="wpEmptyFocus">
                      <p role="status">{focus === "일정 미정"
                        ? (en ? "No unscheduled tasks left in this view." : "이 보기의 모든 업무에 일정이 있습니다.")
                        : tr("조건에 맞는 업무가 없습니다.")}</p>
                      {focus === "일정 미정" && scheduledSample && visible.includes(scheduledSample) && (
                        <button className="wpTry" onClick={() => {
                          move(new Date((scheduledSample.start || scheduledSample.end) + "T12:00"));
                          selectView(3);
                          heading.current?.focus();
                        }}>{en ? "See the new dates in Gantt" : "간트차트에서 새 일정 보기"}</button>
                      )}
                      <button className="wpTry" onClick={() => {
                        setFocus("전체");
                        fold([]);
                        heading.current?.focus();
                      }}>{en ? "Back to WBS list" : "WBS 목록으로 돌아가기"}</button>
                    </div>
                  )}
                </article>
              )}
              {(view === 3 || view === 4) && (
                <>
                  <article>
                    <div className="wpLine mb-5">
                      <h2>
                        {month.toLocaleDateString(en ? "en-US" : "ko-KR", {year:"numeric", month:"long"})}
                      </h2>
                      <div className="flex items-center gap-3">
                        <button
                          aria-label={tr("이전 달")}
                          onClick={() =>
                            move(
                              new Date(
                                month.getFullYear(),
                                month.getMonth() - 1,
                                1,
                              ),
                            )
                          }
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button onClick={() => move(new Date())}>{tr("오늘")}</button>
                        <button
                          aria-label={tr("다음 달")}
                          onClick={() =>
                            move(
                              new Date(
                                month.getFullYear(),
                                month.getMonth() + 1,
                                1,
                              ),
                            )
                          }
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                    {view === 3 ? (
                      <Gantt
                        key={filterKey}
                        movedId={movedBar?.month === month ? movedBar.id : undefined}
                        baseline={comparison?.baseline}
                        rows={inMonth}
                        tasks={new Map(all.map(t => [t.id, t]))}
                        days={days}
                        label={label}
                        open={open}
                        reschedule={reschedule}
                      />
                    ) : (
                      <>
                        <CompactSchedule
                          key={workspace.activeId + ":" + days[0]}
                          days={days}
                          rows={inMonth}
                          unscheduled={unscheduled}
                          open={open}
                          create={create}
                        />
                        <div className="wpWide overflow-auto">
                          <div className="wpCalendar">
                            {(en ? ["Su","Mo","Tu","We","Th","Fr","Sa"] : "일월화수목금토".split("")).map((d) => (
                              <strong key={d}>{d}</strong>
                            ))}
                            {days.map((d, i) => (
                              <div
                                key={d}
                                style={{
                                  gridColumn: i
                                    ? undefined
                                    : new Date(
                                        month.getFullYear(),
                                        month.getMonth(),
                                        1,
                                      ).getDay() + 1,
                                }}
                              >
                                <button
                                  className={
                                    iso(new Date()) === d ? "wpToday" : ""
                                  }
                                  aria-label={d + " " + tr("업무 추가")}
                                  onClick={() => create(d)}
                                >
                                  {i + 1}
                                </button>
                                {inMonth
                                  .filter(
                                    (t) =>
                                      interval(t)[0] <= d && interval(t)[1] >= d,
                                  )
                                  .map((t) => (
                                    <button
                                      key={t.id}
                                      title={t.title}
                                      onClick={() => open(t)}
                                    >
                                      {t.title}
                                    </button>
                                  ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                    {!inMonth.length && <p>{tr("이달에 예정된 업무가 없습니다.")}</p>}
                  </article>
                  <article>
                    <h2>{tr("일정 미정 ·")} {unscheduled.length}</h2>
                    <Unscheduled scope={filterKey} rows={unscheduled} render={row} />
                  </article>
                </>
              )}
              {view === 5 && (
                <article>
                  <h2>
                    <Diamond size={16} />
                    {tr("단계별 마일스톤")}
                  </h2>
                  {phases.map((p) => {
                    const tasks = visible.filter(
                      (t) => phase(t) === p.id && t.id !== p.id,
                    );
                    if (!tasks.length && !visible.includes(p)) return null;
                    return (
                      <div className="wpPhase" key={p.id}>
                        <strong>{p.title}</strong>
                        <small>
                          {" "}
                          · {
                            tasks.filter((t) => t.status === "Done").length
                          } / {tasks.length} {tr("완료")}
                        </small>
                        {tasks
                          .filter((t) => t.kind === "Milestone")
                          .map((t) => (
                            <button
                              key={t.id}
                              className="wpRow"
                              onClick={() => open(t)}
                            >
                              <Diamond size={14} />
                              <span className="mr-auto">{label(t)}</span>
                              <small>{t.end || t.start || tr("일정 미정")}</small>
                              {badge(t)}
                            </button>
                          ))}
                        <details>
                          <summary>{tr("단계 업무 보기")}</summary>
                          {tasks.filter((t) => t.kind !== "Milestone").map(row)}
                        </details>
                      </div>
                    );
                  })}
                  {visible
                    .filter((t) => !phases.some((p) => phase(t) === p.id))
                    .map(row)}
                </article>
              )}
            </>
          )}
        </section>
      </div>
      <dialog
        ref={dialog}
        className="wpEditor"
        aria-label={tr("업무 상세")}
        onCancel={(e) => { e.preventDefault(); dismiss(); }}
        onPointerDown={(e) => {
          backdrop.current = e.isPrimary && e.button === 0 &&
            e.target === e.currentTarget && outside(e.currentTarget, e.clientX, e.clientY);
        }}
        onPointerCancel={() => { backdrop.current = false; }}
        onClick={(e) => {
          const fromOutside = backdrop.current;
          backdrop.current = false;
          if (fromOutside && e.target === e.currentTarget &&
              outside(e.currentTarget, e.clientX, e.clientY)) dismiss();
        }}
      >
        {edit && (
          <form key={edit.id}
            onKeyDown={event => {
              if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) ||
                  event.nativeEvent.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
              event.preventDefault();
              if (event.repeat) return;
              const submit = event.currentTarget.querySelector<HTMLButtonElement>(
                event.shiftKey ? ".wpAdvance" : ".wpSaveTask");
              if (submit && !submit.disabled) event.currentTarget.requestSubmit(submit);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const advance = !!nextTask && (e.nativeEvent as SubmitEvent).submitter?.classList.contains("wpAdvance");
              if (advance && !decision.trim() && JSON.stringify(initialTask.current) === JSON.stringify(edit) && openFollowing(drafts)) return;
              if (edit.title.trim())
                save({ ...edit, title: edit.title.trim(), owner: edit.owner.trim() }, false, advance);
            }}
          >
            <div className="wpLine">
              <h2>
                {edit.id > 0 ? "#" + edit.id : drafts[edit.id] ? tr("업무 상세") : tr("새 업무")} ·{" "}
                {en ? edit.kind : kinds[edit.kind] || edit.kind}
              </h2>
              <button
                type="button"
                aria-label={tr("닫기")}
                onClick={dismiss}
              >
                <X size={18} />
              </button>
            </div>
            {!proposal && error && <p role="alert">{error}</p>}
            {edit.id > 0 && data.source && (
              <a
                href={
                  (data.source ? new URL(data.source).origin : "") +
                  "/work_packages/" +
                  edit.id
                }
                target="_blank"
                rel="noreferrer"
              >
                {tr("원본 열기 ↗")}
              </a>
            )}
            {edit.id > 0 &&
              data.rows.find((t) => t.id === edit.id)?.version !==
                edit.version && (
                <p>
                  {tr("원본이 변경되었습니다. 초안을 지우면 최신 내용이 보입니다.")}
                </p>
              )}
            {(edit.id > 0 || drafts[edit.id]) && (
              <GithubLinks key={edit.id} storageKey={key + (project ? project.id + ":" : "") + edit.id} />
            )}
            <label>
              {tr("업무명")}
              <input
                ref={taskName}
                required
                pattern=".*\S.*"
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <LinkedMemos memos={memos} taskId={edit.id} en={en} />
            {automatic && <small>{en ? "Calculated from subtasks" : "하위 업무에서 자동 계산"} · {automatic.done}/{automatic.count} · {automatic.missing ? (en ? "Equal weight" : "동일 비중") : (en ? "Weighted by hours" : "예상 시간 비중")}</small>}
            <div className="grid grid-cols-2 gap-3">
              <label>
                {tr("상태")}
                <select
                  value={edit.status} disabled={!!automatic}
                  onChange={(e) => setEdit(moveStatus(edit, e.target.value))}
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {en ? g : statusLabels[g] || g}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("진행률 (%)")}
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={edit.progress} disabled={!!automatic}
                  onChange={(e) =>
                    setEdit(setPercent(edit, Number(e.target.value)))
                  }
                />
              </label>
              <label>
                {tr("시작일")}
                <input
                  type="date"
                  value={edit.start}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      start: e.target.value,
                      ...(edit.kind === "Milestone"
                        ? { end: e.target.value }
                        : {}),
                    })
                  }
                />
              </label>
              <label>
                {tr("종료일")}
                <input
                  type="date"
                  min={edit.start}
                  value={edit.end}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      end: e.target.value,
                      ...(edit.kind === "Milestone"
                        ? { start: e.target.value }
                        : {}),
                    })
                  }
                />
              </label>
            </div>
            <div className="wpShiftDates" role="group" aria-label={en ? "Shift dates" : "일정 이동"}>
              {preview && data.example && edit.id === 7 && !edit.start && !edit.end && (
                <button type="button" onClick={() => {
                  const month = todayKey.slice(0, 8);
                  setEdit({ ...edit, start: month + "17", end: month + "19" });
                }}>{en ? "Try the 17th–19th" : "이번 달 17~19일로 체험"}</button>
              )}
              {edit.start || edit.end ? <>
                <span>{en ? "Shift dates" : "일정 이동"}</span>
                {[-7, -1, 1, 7].map(offset => {
                  const shifted = adjustDates(edit, "move", offset);
                  return <button type="button" key={offset} disabled={shifted === edit}
                    onClick={() => setEdit(shifted)}>
                    {offset > 0 ? "+" : "−"}{Math.abs(offset)}{en ? "d" : "일"}
                  </button>;
                })}
              </> : <button type="button" onClick={() => {
                const today = iso(new Date());
                setEdit({ ...edit, start: today, end: today });
              }}>{en ? "Schedule for today" : "오늘로 일정 지정"}</button>}
            </div>
            <TaskOwner owner={edit.owner} owners={owners} label={ownerLabel}
              change={owner => setEdit({ ...edit, owner })} />
            <label>
              {en ? "Decision or reason (optional)" : "변경 사유·결정 사항 (선택)"}
              <input maxLength={300} value={decision} onChange={e => setDecision(e.target.value)}
                placeholder={en ? "e.g. Customer review moved to Friday" : "예) 고객 검수가 금요일로 연기됨"} />
            </label>
            {!!edit.decisions?.length && <details className="wpDecisions">
              <summary>{en ? "Decision history" : "결정 이력"} · {edit.decisions.length}</summary>
              {[...edit.decisions].reverse().map((item, i) => <div key={i}>
                <time dateTime={item.at}>{new Date(item.at).toLocaleString(en ? "en-US" : "ko-KR")}</time>
                <strong>{item.note}</strong>
                {(item.before.start !== item.after.start || item.before.end !== item.after.end) &&
                  <span>{scheduleText(item.before, en)} → {scheduleText(item.after, en)}</span>}
              </div>)}
            </details>}
            {savedEdit && (savedEdit.start !== edit.start || savedEdit.end !== edit.end ||
              savedEdit.owner !== edit.owner || savedEdit.status !== edit.status || savedEdit.kind !== edit.kind) &&
              <button type="button" className="wpTry wpInspect" disabled={!!linkIssue} onClick={event => {
                if (event.currentTarget.form?.reportValidity() && edit.title.trim())
                  save({ ...edit, title: edit.title.trim(), owner: edit.owner.trim() }, false, false, true);
              }}>{en ? "Preview project impact" : "프로젝트 영향 보기"}</button>}
            {baseline && <BaselineDifference baseline={baseline} task={edit} detail />}
            {edit.id < 0 && (
              <>
                <label>
                  {tr("유형")}
                  <select
                    value={edit.kind}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        kind: e.target.value,
                        ...(e.target.value === "Milestone"
                          ? { end: edit.start }
                          : {}),
                      })
                    }
                  >
                    {["Phase", "Task", "Feature", "Milestone"].map((k) => (
                      <option key={k} value={k}>
                        {en ? k : kinds[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <TaskPicker rows={all.filter(t => t.id !== edit.id && !descendants.has(t.id))}
                  parent={edit.parent} numbers={wbs} showSearch={all.length > pageSize}
                  choose={parent => setEdit({ ...edit, parent })} />
              </>
            )}
            <PredecessorField
              task={edit}
              rows={all}
              numbers={wbs}
              issue={linkIssue}
              successors={successors}
              onChange={(predecessorIds) => setEdit({ ...edit, predecessorIds })}
            />
            <label>
              {tr("설명")}
              <textarea
                rows={7}
                value={edit.description}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              />
            </label>
            {!automatic && edit.status === "Done" && <label>
              {en ? "Completed by (self-reported, optional)" : "완료 처리자 (직접 입력·선택)"}
              <input maxLength={80} value={edit.actual?.by ?? ""} onChange={e =>
                setEdit({ ...edit, actual: { ...edit.actual, by: e.target.value } })} />
            </label>}
            {!automatic && <label>
              {en ? "Outcome or deliverable link (optional)" : "완료 메모·결과물 링크 (선택)"}
              <input maxLength={1000} value={edit.outcome ?? ""} onChange={e => setEdit({ ...edit, outcome: e.target.value })} />
            </label>}
            {!automatic && !!savedEdit?.actual?.reopened?.length && <details className="wpDecisions">
              <summary>{en ? "Reopened" : "완료 취소 이력"} · {savedEdit.actual.reopened.length}</summary>
              {[...savedEdit.actual.reopened].reverse().map((item,i) => <div key={i}>
                <span>{en ? "Completed" : "완료"} · {new Date(item.finished).toLocaleString(en ? "en-US":"ko-KR")} {item.by}</span>
                <span>{en ? "Reopened" : "취소"} · {new Date(item.at).toLocaleString(en ? "en-US":"ko-KR")}</span>
              </div>)}
            </details>}
            {!automatic && (savedEdit?.actual?.finished || savedEdit?.actual?.started) && <small>
              {savedEdit.actual.started && <span>{en ? "Started" : "착수 기록"} · {new Date(savedEdit.actual.started).toLocaleString(en ? "en-US" : "ko-KR")} </span>}
              {savedEdit.actual.finished && <span>{en ? "Completed" : "완료 기록"} · {new Date(savedEdit.actual.finished).toLocaleString(en ? "en-US" : "ko-KR")}</span>}
            </small>}
            <div className="wpLine">
              <small className="wpSaveHint">{preview ? (en ? "This tab only · lost on reload" : "이 탭에서만 유지 · 새로고침 시 삭제") : (en ? "Saved in this browser only · not shared" : "이 브라우저에만 저장 · 팀에 자동 공유되지 않아요")}</small>
              {drafts[edit.id] && (
                <button type="button"
                  disabled={descendants.size > 0 || (edit.id < 0 && successors.length > 0)}
                  title={descendants.size ? (en ? "Move child tasks first" : "하위 업무를 먼저 이동하세요") : undefined}
                  onClick={() => save(edit, true)}>
                  {tr("초안 삭제")}
                </button>
              )}
              <button type="button" onClick={dismiss}>{tr("닫기")}</button>
              <button className="wpPrimary wpSaveTask ml-auto" title={en ? "Save changes (Ctrl/⌘ + Enter)" : "변경사항 저장 (Ctrl/⌘ + Enter)"} aria-keyshortcuts="Control+Enter Meta+Enter"
                disabled={!!linkIssue}>{tr("변경사항 저장")}</button>
              {nextTask && <button type="submit" className="wpAdvance" disabled={!!linkIssue}
                aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter"
                aria-label={en ? "Save and next" : "저장 후 다음"}
                title={en ? "Save and next (Ctrl/⌘ + Shift + Enter)" : "저장 후 다음 (Ctrl/⌘ + Shift + Enter)"}>
                <strong>{en ? "Save and next" : "저장 후 다음"}</strong>
                <span>{displayTask(nextTask).title}</span><ChevronRight size={16} />
              </button>}
            </div>
          </form>
        )}
      </dialog>
      {proposal && (
        <SchedulePreview
          plan={proposal.plan}
          rows={storedRows}
          ownerLabel={ownerLabel}
          numbers={wbs}
          title={task => displayTask(task).title}
          note={decision}
          setNote={setDecision}
          restoring={!!proposal.change.discard}
          error={error}
          cancel={() => { if (!edit) setDecision(""); setProposal(null); }}
          apply={approve}
        />
      )}
    </main>
  );
}

function TaskOwner({ owner, owners, label, change }: {
  owner: string;
  owners: Set<string>;
  label: (name: string) => string;
  change: (name: string) => void;
}) {
  const { en, tr } = useProjectLanguage();
  const [typing, setTyping] = useState(false);
  return (
    <>
      <label>
        {en ? "Task assignee" : "업무 담당자"}
        <select value={typing ? "new" : "owner:" + owner} onChange={event => {
          const value = event.target.value;
          setTyping(value === "new");
          change(value === "new" ? "" : value.slice("owner:".length));
        }}>
          <option value="owner:">{tr("미배정")}</option>
          {Array.from(owners).filter(Boolean).map(name => (
            <option key={name} value={"owner:" + name}>{label(name)}</option>
          ))}
          <option value="new">{en ? "Enter a name…" : "직접 입력…"}</option>
        </select>
      </label>
      {typing && <label>
        {en ? "New assignee" : "새 담당자"}
        <input required pattern=".*\S.*" value={owner} onChange={event => change(event.target.value)} />
      </label>}
    </>
  );
}
