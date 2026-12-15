"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Columns3,
  Network,
  ChartGantt,
  CalendarDays,
  Map,
  Plus,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  X,
  Layers,
  CircleDot,
  Diamond,
  FolderKanban,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SpriteIcon } from "@/components/icon-sprite";
import {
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
  type Drafts,
} from "./model";
import { csrfFetch } from "@/lib/csrf";
import { withAncestors } from "./model";
import { CompactSchedule } from "./compact-schedule";
import { GithubLinks } from "./github-links";
import "./projects.css";
import { DraftTools } from "./draft-tools";
import { readLocalDrafts, writeDrafts } from "./draft-backup";

const views = ["대시보드", "칸반 보드", "WBS", "간트차트", "캘린더", "로드맵"];
const icons = [
  LayoutDashboard,
  Columns3,
  Network,
  ChartGantt,
  CalendarDays,
  Map,
];
const colors = ["#8794a7", "#3582d9", "#d5922b", "#16976f"];
const key =
  "folio:" + (process.env.NEXT_PUBLIC_FOLIO_WORKSPACE || "projects") + ":";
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
  const [data, setData] = useState<Snapshot>({ rows: [], scopes: [], at: "" });
  const [drafts, setDrafts] = useState<Drafts>({});
  const [storageError, warn] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [view, show] = useState(0),
    [scope, select] = useState(-1),
    [query, search] = useState(""),
    [owner, assign] = useState("*");
  const [status, filterStatus] = useState("*");
  const [collapsed, fold] = useState<number[]>([]),
    [edit, open] = useState<Task | null>(null);
  const [month, move] = useState(() => new Date());
  const [previous, undo] = useState<Drafts | null>(null);
  function switchScope(n: number) {
    setFocus("전체");
    select(n);
    search("");
    assign("*");
    filterStatus("*");
    fold([]);
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const initialTask = useRef<Task | null>(null);
  const backdrop = useRef(false);
  function dismiss() {
    if (
      JSON.stringify(initialTask.current) !== JSON.stringify(edit) &&
      !window.confirm("저장하지 않은 변경 사항을 버릴까요?")
    )
      return;
    open(null);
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
      setData(snapshot);
      try {
        sessionStorage.setItem(key + "data", JSON.stringify(snapshot));
      } catch {
        /* Cache is optional. */
      }
    } catch {
      setError("OpenProject 조회 실패 · 네트워크와 연동 설정을 확인하세요.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const local = localStorage.getItem(key + "drafts");
        if (local) setDrafts(readLocalDrafts(local));
      } catch {
        warn(
          "초안을 읽을 수 없습니다. 브라우저 데이터를 지우지 말고 저장 권한과 백업을 확인하세요.",
        );
      }
      try {
        const cached = sessionStorage.getItem(key + "data");
        if (cached) {
          const snapshot = JSON.parse(cached);
          if (
            Array.isArray(snapshot?.rows) &&
            Array.isArray(snapshot?.scopes)
          ) {
            setData(snapshot);
            return;
          }
        }
      } catch {
        /* Fetch a fresh snapshot. */
      }
      void refresh();
    });
  }, []);
  useEffect(() => {
    if (edit && !dialog.current?.open) {
      initialTask.current = edit;
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else if (!edit) dialog.current?.close();
  }, [edit]);
  function commitDrafts(next: Drafts) {
    try {
      writeDrafts(localStorage, key + "drafts", drafts, next);
      setDrafts(next);
      warn("");
      return true;
    } catch (e) {
      warn(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "브라우저 저장 공간과 권한을 확인하세요. 초안은 변경되지 않았습니다.",
      );
      return false;
    }
  }
  function save(task: Task, discard = false) {
    const next = { ...drafts };
    if (discard) delete next[task.id];
    else next[task.id] = task;
    if (!commitDrafts(next)) return;
    undo(drafts);
    if (!discard && task.id < 0) {
      select(-2);
      search("");
      assign("*");
      filterStatus("*");
      show(2);
      fold([]);
    }
    if (!discard && task.status !== status && status !== "*") filterStatus("*");
    open(null);
  }
  const all = [
    ...data.rows.map((t) => drafts[t.id] || t),
    ...Object.values(drafts).filter((t) => t.id < 0),
  ].sort((a, b) => a.id - b.id);
  const visible = all.filter(
    (t) =>
      (scope === -1 ||
        (scope === -2 && drafts[t.id]) ||
        data.scopes[scope]?.ids.includes(t.id)) &&
      (owner === "*" || owner === t.owner) &&
      (status === "*" || status === t.status) &&
      ("#" + t.id + " " + t.title)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const groups = Array.from(
    new Set([...Object.keys(statuses), ...all.map((t) => t.status)]),
  );
  const [focus, setFocus] = useState("전체");
  const wbs = wbsNumbers(view === 2 ? all : []);
  const scheduled = visible.filter((t) => t.start || t.end);
  const unscheduled = visible.filter((t) => !t.start && !t.end);
  const unassigned = visible.filter((t) => !t.owner);
  const wbsRows =
    focus === "미배정"
      ? unassigned
      : focus === "일정 미정"
        ? unscheduled
        : visible;
  const done = visible.filter((t) => t.status === "Done").length;
  const review = visible.filter((t) => t.status === "Review");
  const days = monthDays(month);
  const inMonth = scheduled.filter(
    (t) => interval(t)[0] <= days.at(-1)! && interval(t)[1] >= days[0],
  );
  const phases = all.filter((t) => t.kind === "Phase");
  function phase(t: Task) {
    let p = t;
    while (p.parent) {
      const parent = all.find((a) => a.id === p.parent);
      if (!parent) break;
      p = parent;
    }
    return p.id;
  }
  function label(t: Task) {
    return (
      <>
        <small>
          {t.id < 0 ? "신규" : "#" + t.id}
          {drafts[t.id] ? " • 초안" : ""}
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
        {statuses[t.status] || t.status}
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
  function create(date = "") {
    open({
      id: -Date.now(),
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
    });
  }
  const Icon = icons[view];
  const draftCount = Object.keys(drafts).length;
  return (
    <main className="wp">
      <header>
        <Link
          href="/"
          className="flex items-center gap-2 text-xl font-semibold tracking-tight"
        >
          <span className="folio-brand-mark">
            <SpriteIcon name="folio-mark" className="size-5" />
          </span>
          Folio
        </Link>
        <span className="text-muted-foreground">/</span>
        <strong>{data.name || "프로젝트"}</strong>
        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          <button className="wpPrimary" onClick={() => create()}>
            <Plus size={16} />
            업무 추가
          </button>
        </div>
      </header>
      <div className="wpShell">
        <aside>
          <h4>워크패키지</h4>
          <nav>
            {views.map((v, i) => {
              const I = icons[i];
              return (
                <button
                  key={v}
                  aria-pressed={view === i}
                  onClick={() => {
                    setFocus("전체");
                    show(i);
                  }}
                >
                  <I size={17} />
                  {v}
                </button>
              );
            })}
          </nav>
          <h4>저장된 보기</h4>
          <select
            aria-label="저장된 보기"
            className="wpScope"
            value={scope}
            onChange={(e) => switchScope(Number(e.target.value))}
          >
            <option value={-1}>전체 업무 · {all.length}</option>
            {data.scopes.map((s, i) => (
              <option key={i} value={i}>
                {s.name} · {s.ids.length}
              </option>
            ))}
            <option value={-2}>내 초안 · {draftCount}</option>
          </select>
          {["전체 업무", ...data.scopes.map((s) => s.name), "내 초안"].map(
            (s, i) => {
              const n = s === "내 초안" ? -2 : i - 1;
              return (
                <button
                  key={s}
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
              OpenProject 열기 <ArrowUpRight size={15} />
            </a>
          )}
        </aside>
        <section className="wpContent">
          <div className="wpLine">
            <h1>
              <Icon size={24} />
              {views[view]}
            </h1>
            <button onClick={refresh} disabled={busy}>
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
              {busy
                ? "불러오는 중"
                : data.at
                  ? new Date(data.at).toLocaleTimeString("ko-KR") + " 기준"
                  : "새로고침"}
            </button>
          </div>
          <div className="wpLine wpTools">
            <strong>
              {scope === -2
                ? "내 초안"
                : data.scopes[scope]?.name || "전체 업무"}{" "}
              · {visible.length}
            </strong>
            <label className="ml-auto">
              <Search size={15} />
              <input
                aria-label="업무 검색"
                placeholder="제목 또는 번호 검색"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  fold([]);
                }}
              />
            </label>
            <select
              aria-label="상태 필터"
              value={status}
              onChange={(e) => {
                filterStatus(e.target.value);
                fold([]);
              }}
            >
              <option value="*">모든 상태</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {statuses[g] || g}
                </option>
              ))}
            </select>
            <select
              aria-label="담당자"
              value={owner}
              onChange={(e) => assign(e.target.value)}
            >
              <option value="*">모든 담당자</option>
              {Array.from(new Set(all.map((t) => t.owner))).map((o) => (
                <option key={o} value={o}>
                  {o || "미배정"}
                </option>
              ))}
            </select>
          </div>
          {data.at && (data.example || data.source) && (
            <DraftTools
              key={data.at}
              data={data}
              workspace={key}
              drafts={drafts}
              restore={(next) => {
                if (Object.keys(drafts).length || !commitDrafts(next))
                  throw Error(
                    "복원하지 못했습니다. 기존 초안과 저장 공간을 확인하세요.",
                  );
                undo(drafts);
                switchScope(-2);
                show(2);
              }}
            />
          )}
          {!edit && storageError && <p role="alert">{storageError}</p>}
          {previous && (
            <button
              className="wpUndo"
              onClick={() => {
                if (commitDrafts(previous)) undo(null);
              }}
            >
              ↶ 마지막 초안 변경 취소
            </button>
          )}
          {data.example && (
            <p>
              예시 데이터입니다. OpenProject 연동은 로컬 개발 환경에서 설정할 수
              있습니다.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {busy && !data.at && (
            <p role="status">
              OpenProject에서 업무와 저장된 보기를 불러오고 있습니다.
            </p>
          )}
          {draftCount > 0 && (
            <p>
              이 브라우저의 초안 {draftCount}건을 포함합니다. 서버에는 반영되지
              않습니다.
            </p>
          )}
          {!visible.length ? (
            busy ? null : (
              <p>표시할 업무가 없습니다.</p>
            )
          ) : (
            <>
              {view === 0 && (
                <>
                  <div className="wpMetrics">
                    {[
                      ["전체 업무", visible.length],
                      ["검토 대기", review.length],
                      ["일정 미정", unscheduled.length],
                      ["완료", done],
                    ].map(([name, count], i) => (
                      <button
                        key={name}
                        onClick={() => {
                          if (i === 1 || i === 3)
                            filterStatus(i === 1 ? "Review" : "Done");
                          show([2, 2, 3, 2][i]);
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
                  <div className="wpGrid">
                    <article>
                      <h2>
                        <Layers size={17} />
                        단계별 업무 분포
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
                        <FolderKanban size={17} />
                        업무 상태
                      </h2>
                      <div className="wpRingWrap">
                        <div
                          className="wpRing"
                          style={{
                            background:
                              "conic-gradient(" +
                              groups
                                .map((g, i) => {
                                  const pct = (n: number) =>
                                    (100 *
                                      visible.filter(
                                        (t) => groups.indexOf(t.status) < n,
                                      ).length) /
                                    Math.max(1, visible.length);
                                  return (
                                    (colors[i] || colors[0]) +
                                    " " +
                                    pct(i) +
                                    "% " +
                                    pct(i + 1) +
                                    "%"
                                  );
                                })
                                .join(",") +
                              ")",
                          }}
                        >
                          <b>
                            {Math.round(
                              (done * 100) / Math.max(1, visible.length),
                            )}
                            %<small>완료율</small>
                          </b>
                        </div>
                        <div>
                          {groups.map((g, i) => (
                            <div key={g} className="wpLine">
                              <i
                                style={{ background: colors[i] || colors[0] }}
                              />
                              {statuses[g] || g}
                              <strong className="ml-auto">
                                {visible.filter((t) => t.status === g).length}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    </article>
                  </div>
                  <article>
                    <h2>
                      <CalendarDays size={17} />
                      등록된 일정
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
                    {!scheduled.length && <p>등록된 일정이 없습니다.</p>}
                  </article>
                </>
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
                          if (t && g !== t.status) save({ ...t, status: g });
                        }}
                      >
                        <h2>
                          <i style={{ background: colors[i] || colors[0] }} />
                          {statuses[g] || g} <small>{tasks.length}</small>
                        </h2>
                        {tasks.map((t) => (
                          <button
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text/plain", String(t.id))
                            }
                            key={t.id}
                            onClick={() => open(t)}
                          >
                            <small>
                              {kinds[t.kind] || t.kind} · {t.owner || "미배정"}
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
                <article className="overflow-auto">
                  <div className="wpLine wpWbsTools mb-3">
                    {Object.entries({
                      전체: visible.length,
                      "일정 미정": unscheduled.length,
                      미배정: unassigned.length,
                    }).map(([name, count]) => (
                      <button
                        key={name}
                        aria-pressed={focus === name}
                        onClick={() => {
                          setFocus(name);
                          fold([]);
                        }}
                      >
                        {name} · {count}
                      </button>
                    ))}
                    <button onClick={() => fold(all.map((t) => t.id))}>
                      모두 접기
                    </button>
                    <button onClick={() => fold([])}>모두 펼치기</button>
                  </div>
                  <div className="wpTable">
                    <div>
                      <strong>업무명</strong>
                      <span>상태</span>
                      <span>담당자</span>
                      <span>시작일 ~ 종료일</span>
                      <span>예상 시간</span>
                      <span>진행률</span>
                    </div>
                    {tree(withAncestors(wbsRows, all), collapsed).map(
                      ({ task: t, depth, expandable }) => (
                        <div
                          key={t.id}
                          className={
                            wbsRows.includes(t)
                              ? ""
                              : "text-muted-foreground bg-muted/30"
                          }
                        >
                          <div style={{ paddingLeft: Math.min(depth, 4) * 14 }}>
                            {expandable ? (
                              <button
                                aria-label={t.title + " 하위 업무"}
                                aria-expanded={!collapsed.includes(t.id)}
                                onClick={() =>
                                  fold(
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
                            <button onClick={() => open(t)}>
                              <small className="wpNumber">
                                {wbs.get(t.id)}
                              </small>{" "}
                              {!wbsRows.includes(t) && "상위 · "}
                              {label(t)}
                            </button>
                          </div>
                          {badge(t)}
                          <span>{t.owner || "미배정"}</span>
                          <span className="wpPeriod">{scheduleText(t)}</span>
                          <span>{t.effort ? hours(t.effort) + "h" : "—"}</span>
                          <span className="wpPercent">
                            {t.progress}%
                            <progress
                              max={100}
                              value={t.progress}
                              aria-label={t.title + " 진행률"}
                            />
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                  {!wbsRows.length && (
                    <p role="status">조건에 맞는 업무가 없습니다.</p>
                  )}
                </article>
              )}
              {(view === 3 || view === 4) && (
                <>
                  <article>
                    <div className="wpLine mb-5">
                      <h2>
                        {month.getFullYear()}년 {month.getMonth() + 1}월
                      </h2>
                      <div className="flex items-center gap-3">
                        <button
                          aria-label="이전 달"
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
                        <button onClick={() => move(new Date())}>오늘</button>
                        <button
                          aria-label="다음 달"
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
                    <CompactSchedule
                      key={days[0]}
                      days={days}
                      rows={inMonth}
                      unscheduled={unscheduled}
                      gantt={view === 3}
                      open={open}
                      create={create}
                    />
                    <div className="wpWide overflow-auto">
                      {view === 3 ? (
                        <div
                          className="wpGantt"
                          style={{
                            gridTemplateColumns:
                              "260px repeat(" +
                              days.length +
                              ", minmax(24px, 1fr))",
                          }}
                        >
                          <strong>업무 · {inMonth.length}</strong>
                          {days.map((d, i) => (
                            <small
                              key={d}
                              className={iso(new Date()) === d ? "wpToday" : ""}
                            >
                              {i + 1}
                            </small>
                          ))}
                          {tree(inMonth).map(({ task: t, depth }, i) => {
                            const [s, e] = interval(t);
                            return (
                              <div className="contents" key={t.id}>
                                <button
                                  className="truncate text-left"
                                  style={{
                                    gridColumn: 1,
                                    gridRow: i + 2,
                                    paddingLeft: depth * 14,
                                  }}
                                  onClick={() => open(t)}
                                >
                                  {label(t)}
                                </button>
                                <button
                                  className="wpSpan"
                                  title={s + " ~ " + e + " " + t.title}
                                  style={{
                                    gridColumn:
                                      Math.max(0, days.indexOf(s)) +
                                      2 +
                                      " / " +
                                      (days.includes(e)
                                        ? days.indexOf(e) + 3
                                        : days.length + 2),
                                    gridRow: i + 2,
                                  }}
                                  onClick={() => open(t)}
                                >
                                  {t.kind === "Milestone" ? (
                                    <Diamond size={17} fill="currentColor" />
                                  ) : (
                                    <span style={{ width: t.progress + "%" }} />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="wpCalendar">
                          {"일월화수목금토".split("").map((d) => (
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
                                aria-label={d + " 업무 추가"}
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
                      )}
                    </div>
                    {!inMonth.length && <p>이달에 예정된 업무가 없습니다.</p>}
                  </article>
                  <article>
                    <h2>일정 미정 · {unscheduled.length}</h2>
                    {unscheduled.map(row)}
                  </article>
                </>
              )}
              {view === 5 && (
                <article>
                  <h2>
                    <Diamond size={16} />
                    단계별 마일스톤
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
                          } / {tasks.length} 완료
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
                              <small>{t.end || t.start || "일정 미정"}</small>
                              {badge(t)}
                            </button>
                          ))}
                        <details>
                          <summary>단계 업무 보기</summary>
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
        aria-label="업무 상세"
        onCancel={(e) => {
          e.preventDefault();
          dismiss();
        }}
        onPointerDown={(e) => {
          backdrop.current =
            e.isPrimary &&
            e.button === 0 &&
            e.target === e.currentTarget &&
            outside(e.currentTarget, e.clientX, e.clientY);
        }}
        onPointerCancel={() => {
          backdrop.current = false;
        }}
        onClick={(e) => {
          const fromOutside = backdrop.current;
          backdrop.current = false;
          if (
            fromOutside &&
            e.target === e.currentTarget &&
            outside(e.currentTarget, e.clientX, e.clientY)
          )
            dismiss();
        }}
      >
        {edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (edit.title.trim())
                save({ ...edit, title: edit.title.trim() });
            }}
          >
            <div className="wpLine">
              <h2>
                {edit.id > 0 ? "#" + edit.id : "새 업무"} ·{" "}
                {kinds[edit.kind] || edit.kind}
              </h2>
              <button type="button" aria-label="닫기" onClick={dismiss}>
                <X size={18} />
              </button>
            </div>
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
                원본 열기 ↗
              </a>
            )}
            {edit.id > 0 &&
              data.rows.find((t) => t.id === edit.id)?.version !==
                edit.version && (
                <p>
                  원본이 변경되었습니다. 초안을 지우면 최신 내용이 보입니다.
                </p>
              )}
            {(edit.id > 0 || drafts[edit.id]) && (
              <GithubLinks key={edit.id} storageKey={key + edit.id} />
            )}
            <label>
              업무명
              <input
                required
                pattern=".*\S.*"
                value={edit.title}
                onChange={(e) => open({ ...edit, title: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                상태
                <select
                  value={edit.status}
                  onChange={(e) => open({ ...edit, status: e.target.value })}
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {statuses[g] || g}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                진행률 (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={edit.progress}
                  onChange={(e) =>
                    open({ ...edit, progress: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                시작일
                <input
                  type="date"
                  value={edit.start}
                  onChange={(e) =>
                    open({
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
                종료일
                <input
                  type="date"
                  min={edit.start}
                  value={edit.end}
                  onChange={(e) =>
                    open({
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
            {edit.id < 0 && (
              <>
                <label>
                  유형
                  <select
                    value={edit.kind}
                    onChange={(e) =>
                      open({
                        ...edit,
                        kind: e.target.value,
                        ...(e.target.value === "Milestone"
                          ? { end: edit.start }
                          : {}),
                      })
                    }
                  >
                    {["Task", "Feature", "Milestone"].map((k) => (
                      <option key={k} value={k}>
                        {kinds[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  상위 업무
                  <select
                    value={edit.parent || ""}
                    onChange={(e) =>
                      open({ ...edit, parent: Number(e.target.value) || null })
                    }
                  >
                    <option value="">없음</option>
                    {data.rows.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label>
              설명
              <textarea
                rows={7}
                value={edit.description}
                onChange={(e) => open({ ...edit, description: e.target.value })}
              />
            </label>
            <small>
              이 브라우저에만 저장됩니다. OpenProject는 변경되지 않습니다.
            </small>
            <div className="wpLine">
              {storageError && <p role="alert">{storageError}</p>}
              {drafts[edit.id] && (
                <button type="button" onClick={() => save(edit, true)}>
                  초안 삭제
                </button>
              )}
              <button type="button" onClick={dismiss}>
                닫기
              </button>
              <button className="wpPrimary ml-auto">초안 저장</button>
            </div>
          </form>
        )}
      </dialog>
    </main>
  );
}
