import { useProjectLanguage } from "./project-language";
import { useState, useId, useMemo } from "react";
import {
  ChevronDown,
  ArrowUpRight,
  Undo2,
  ChevronLeft,
  ChevronRight,
  Network,
  ChartArea,
  ChartColumn,
  ChartPie,
  CalendarDays,
} from "lucide-react";
import { statuses, iso, type Task } from "./model";
import {
  points,
  period,
  peers,
  shift,
  monday,
  slices,
  type Point,
} from "./insights";

import "./insights.css";

const md = (day: string) => day.slice(5).replace("-", "/");
type Props = {
  rows: Task[];
  open: (t: Task) => void;
  numbers?: ReadonlyMap<number, string>;
  initialDate?: Date;
};
type Selection = {
  kind: "active" | "due" | "status" | "missing";
  value: string;
};
export function Insights({ rows, open, numbers, initialDate }: Props) {
  const { en, tr } = useProjectLanguage();
  const [bars, setBars] = useState(true);
  const today = iso(new Date());
  const [first, move] = useState(() => monday(initialDate ? iso(initialDate) : today));
  const displayNumber = (t: Point) => numbers?.get(t.task.id) ?? t.key;
  const [selection, select] = useState<Selection | null>(null);
  const [node, pick] = useState("");
  const [dependencies, setDependencies] = useState(false);
  const [trail, setTrail] = useState<string[]>([]);
  const [expanded, expand] = useState(false);
  const [limit, more] = useState(6);
  const [hover, point] = useState<number | null>(null);
  const id = useId().replaceAll(":", "");
  const items = useMemo(() => points(rows, dependencies ? "dependencies" : "hierarchy"), [rows, dependencies]);
  const days = useMemo(() => period(items, first, 42), [items, first]);
  const daily = days.slice(0, 21);
  const high = Math.max(1, ...daily.map((d) => d.active.length));
  const peaks = daily.filter((d) => d.active.length === high);
  const highlighted = (i: number) =>
    hover === null ? daily[i].active.length === high : i === hover;
  const peakLabel =
    peaks.length <= 2
      ? peaks.map((d) => md(d.day)).join(", ")
      : md(peaks[0].day) + " " + tr("외") + " " + (peaks.length - 1) + (en ? " more days" : "일");
  const highest = Math.max(0, ...days.map((d) => d.due.length));
  const missing = items.filter((t) => !t.start || !t.end);
  const slice = slices(items).map((s) => ({
    ...s,
    label: en ? s.key : statuses[s.key] || s.key,
  }));
  const predecessors = new Set(items.flatMap((t) => t.before));
  const candidates = items.filter(
    (t) => t.before.length || predecessors.has(t.key),
  );
  const center =
    candidates.find((t) => t.key === node) ||
    candidates.find(
      (t) => t.before.length && predecessors.has(t.key) && !t.done,
    ) ||
    candidates[0];
  const graph = peers(items, center?.key || "");
  const selectedDay = days.find((d) => d.day === selection?.value);
  const selected =
    selection?.kind === "status"
      ? items.filter((t) => t.status === selection.value)
      : selection?.kind === "missing"
        ? missing
        : selection?.kind === "due"
          ? selectedDay?.due
          : selectedDay?.active;
  const drill = (s: Selection) => {
    select(s);
    more(6);
    requestAnimationFrame(() =>
      document
        .getElementById(id + "-results")
        ?.scrollIntoView({ block: "nearest" }),
    );
  };
  function visit(t: Point) {
    open(t.task);
  }
  const axis = (i: number) => ((i + 0.5) * 600) / daily.length;
  const tick = Math.max(1, Math.ceil(high / 4));
  const ceiling = Math.ceil(high / tick) * tick;
  const ticks = Array.from({ length: ceiling / tick + 1 }, (_, i) => i * tick);
  const height = (n: number) => 144 - (128 * n) / ceiling;
  const line = (fn: (p: (typeof daily)[number]) => number) =>
    daily
      .map((p, i) => (i ? "L" : "M") + axis(i) + "," + height(fn(p)))
      .join(" ");
  const outline = line((d) => d.active.length);
  const remaining = line((d) => d.active.filter((t) => !t.done).length);
  const source = tr("조회 업무");
  const result = selection && selected && (
    <div
      id={id + "-results"}
      className="vizResult"
      role="region"
      aria-label={tr("선택한 업무")}
    >
      <div>
        <strong>
          {selection.kind === "status"
            ? source + " · " + (en ? selection.value : statuses[selection.value] || selection.value)
            : source +
              " · " +
              (selection.kind === "missing"
                ? tr("기간 미정")
                : selection.value +
                  (selection.kind === "due" ? " " + tr("마감") : " " + tr("일정")))}{" "}
          · {selected.length}{tr("건")}
        </strong>
        <button onClick={() => select(null)}>{tr("닫기")}</button>
      </div>
      {!selected.length && <small>{tr("해당하는 업무가 없습니다.")}</small>}
      {selected.slice(0, limit).map((t) => (
        <button className="vizItem" key={t.key} onClick={() => visit(t)}>
          <b>{displayNumber(t)}</b>
          <span>{t.title}</span>
          <small>
            {t.owner || tr("미배정")} · {t.done ? tr("완료") : t.end || tr("마감 미정")}
          </small>
          <ChevronRight size={14} />
        </button>
      ))}
      {selected.length > limit && (
        <button onClick={() => more(limit + 10)}>
          {tr("더 보기 ·")} {selected.length - limit}{tr("건 남음")}
        </button>
      )}
    </div>
  );
  function follow(key: string, back = false) {
    if (!center || key === center.key) return;
    setTrail(back ? trail.slice(0, -1) : [...trail.slice(-19), center.key]);
    pick(key);
    expand(false);
    requestAnimationFrame(() =>
      document.getElementById(id + "-current")?.focus({ preventScroll: true }),
    );
  }
  const stage = (label: string, rows: Point[], current = false) => (
    <div className={current ? "vizStage mainStage" : "vizStage"}>
      <span className="flowLabel">{label}</span>
      <div>
        {!rows.length && <small>{tr("없음")}</small>}
        {rows.slice(0, expanded ? rows.length : 3).map((t) => (
          <div className="flowRow" key={t.key}>
            <button
              className="flowTask"
              id={current ? id + "-current" : undefined}
              title={current ? tr("업무 상세 열기") : tr("이 업무를 기준으로 보기")}
              aria-label={
                displayNumber(t) +
                " " +
                t.title +
                (current ? " " + tr("상세 열기") : " " + tr("기준으로 보기"))
              }
              onClick={() => (current ? visit(t) : follow(t.key))}
            >
              <span className="flowName">
                <span>{displayNumber(t)}</span> {t.title}
              </span>
              <small>{t.owner || tr("미배정")}</small>
              <small data-done={t.done || undefined} title={t.end}>
                {t.done ? tr("완료") : t.end ? md(t.end) : tr("미정")}
              </small>
            </button>
            <button
              className="flowOpen"
              aria-label={displayNumber(t) + " " + tr("업무 상세 열기")}
              title={tr("업무 상세 열기")}
              onClick={() => visit(t)}
            >
              <ArrowUpRight size={16} />
            </button>
          </div>
        ))}
        {!expanded && rows.length > 3 && (
          <button className="flowMore" onClick={() => expand(true)}>
            {label} {tr("업무")} {rows.length - 3}{tr("건 더 보기")}
          </button>
        )}
      </div>
    </div>
  );
  return (
    <section className="insights" aria-label={tr("프로젝트 차트")}>
      <div className="vizHead">
        <h2>{tr("프로젝트 한눈에 보기")}</h2>
        <small>{tr("현재 필터와 브라우저 초안 포함")}</small>
      </div>
      <div className="vizGrid">
        <section className="vizPanel vizArea">
          <h3>
            {bars ? <ChartColumn size={18} /> : <ChartArea size={18} />}
            {tr("일별 예정 업무")}
            <span className="plotMode" role="group" aria-label={tr("차트 형태")}>
              <button aria-pressed={bars} onClick={() => setBars(true)}>
                {tr("막대")}
              </button>
              <button aria-pressed={!bars} onClick={() => setBars(false)}>
                {tr("면적")}
              </button>
            </span>
          </h3>
          <div className="vizPeriod">
            <button
              aria-label={tr("이전 3주")}
              onClick={() => {
                move(shift(first, -21));
                select(null);
                point(null);
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <strong>
              {first.slice(0, 4)}. {md(first)} – {md(daily[20].day)}
            </strong>
            <button
              aria-label={tr("다음 3주")}
              onClick={() => {
                move(shift(first, 21));
                select(null);
                point(null);
              }}
            >
              <ChevronRight size={16} />
            </button>
            <button
              onClick={() => {
                move(monday(today));
                select(null);
                point(null);
              }}
            >
              {tr("이번 주")}
            </button>
          </div>
          <div className="vizPlot" onMouseLeave={() => point(null)}>
            {ticks.map((n) => (
              <small
                key={n}
                className="axisTick"
                style={{ top: (height(n) / 156) * 100 + "%" }}
              >
                {n}
              </small>
            ))}
            <svg
              viewBox="0 0 600 156"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={id + "area"} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="#54c5fc" stopOpacity=".55" />
                  <stop offset="1" stopColor="#72e7df" stopOpacity=".09" />
                </linearGradient>
              </defs>
              {ticks.map(height).map((y) => (
                <path
                  key={y}
                  d={"M0," + y + "H600"}
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                />
              ))}
              {bars ? (
                daily.map((d, i) => (
                  <rect
                    key={d.day}
                    x={axis(i) - 10}
                    y={height(d.active.length)}
                    width="20"
                    height={144 - height(d.active.length)}
                    rx="5"
                    fill={highlighted(i) ? "var(--sea)" : "var(--bar-sky)"}
                  />
                ))
              ) : (
                <>
                  <path
                    d={outline + "L" + axis(20) + ",144L" + axis(0) + ",144Z"}
                    fill={"url(#" + id + "area)"}
                  />
                  <path
                    d={outline}
                    stroke="var(--sea)"
                    strokeWidth="3"
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
              {daily.some((d) => d.active.some((t) => t.done)) && (
                <path
                  d={remaining}
                  fill="none"
                  stroke="#7849b5"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
              )}
            </svg>
            {daily.map((d, i) => (
              <button
                key={d.day}
                style={{ left: axis(i) / 6 + "%" }}
                aria-label={d.day + " " + tr("일정") + " " + d.active.length + tr("건")}
                onMouseEnter={() => point(i)}
                onFocus={() => point(i)}
                onBlur={() => point(null)}
                onClick={() => {
                  point(i);
                  drill({ kind: "active", value: d.day });
                }}
              >
                {!bars && (
                  <i
                    style={{ top: (height(d.active.length) / 156) * 100 + "%" }}
                    className={highlighted(i) ? "isPeak" : ""}
                  />
                )}
              </button>
            ))}
          </div>
          <div className="vizAxis">
            {[0, 5, 10, 15, 20].map((i) => (
              <span key={i} style={{ left: axis(i) / 6 + "%" }}>
                {md(daily[i].day)}
              </span>
            ))}
          </div>
          <div className="vizFoot">
            <span>
              {source} ·{" "}
              {hover !== null
                ? md(daily[hover].day) +
                  " · " +
                  daily[hover].active.length +
                  tr("건")
                : peaks.length
                  ? tr("최다") + " " + peakLabel + " · " + high + tr("건")
                  : tr("이 기간에 예정된 업무 없음")}
            </span>
            {daily.some((d) => d.active.some((t) => t.done)) && (
              <span>{tr("점선 · 현재 미완료")}</span>
            )}
            <button onClick={() => drill({ kind: "missing", value: "" })}>
              {tr("기간 미정")} {missing.length}{tr("건")}
            </button>
          </div>
        </section>
        <section className="vizPanel vizPie">
          <h3>
            <ChartPie size={18} />
            {tr("업무 상태")} <small>{source}</small>
          </h3>
          <div className="pieInner">
            <div className="piePlot">
              <svg
                viewBox="0 0 120 120"
                aria-label={tr("업무 상태별 비중")}
                role="img"
              >
                <circle
                  cx="60"
                  cy="60"
                  r="47"
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth="18"
                />
                {slice.map((s, i) => {
                  const total = items.length || 1;
                  const start =
                    (slice.slice(0, i).reduce((n, a) => n + a.rows.length, 0) /
                      total) *
                    100;
                  return s.rows.length ? (
                    <circle
                      key={s.key}
                      cx="60"
                      cy="60"
                      r="47"
                      pathLength="100"
                      fill="none"
                      stroke={s.color}
                      strokeWidth="18"
                      strokeDasharray={(s.rows.length / total) * 100 + " 100"}
                      strokeDashoffset={-start}
                      transform="rotate(-90 60 60)"
                      onClick={() => drill({ kind: "status", value: s.key })}
                    >
                      <title>
                        {s.label} {s.rows.length}{tr("건")}
                      </title>
                    </circle>
                  ) : null;
                })}
              </svg>
              <div>
                <strong>{items.length}</strong>
                {Math.round(
                  (100 * items.filter((t) => t.done).length) /
                    Math.max(items.length, 1),
                )}
                {tr("% 완료")}
              </div>
            </div>
            <div className="pieKey">
              {slice.map((s) => (
                <button
                  key={s.key}
                  onClick={() => drill({ kind: "status", value: s.key })}
                >
                  <i style={{ background: s.color }} />
                  {s.label}
                  <b>{s.rows.length}</b>
                </button>
              ))}
            </div>
          </div>
        </section>
        {selection && selection.kind !== "due" && result}
        <section className="vizPanel vizHeat">
          <h3>
            <CalendarDays size={18} />
            {tr("마감 집중도")} <small>{source} {tr("· 6주")}</small>
          </h3>
          <div className="vizPeriod">
            <button
              aria-label={tr("마감 이전 6주")}
              onClick={() => {
                move(shift(first, -42));
                select(null);
                point(null);
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <strong>
              {md(first)} – {md(days[41].day)}
            </strong>
            <button
              aria-label={tr("마감 다음 6주")}
              onClick={() => {
                move(shift(first, 42));
                select(null);
                point(null);
              }}
            >
              <ChevronRight size={16} />
            </button>
            <button
              onClick={() => {
                move(monday(today));
                select(null);
                point(null);
              }}
            >
              {tr("이번 주")}
            </button>
          </div>
          <div className="heatCells">
            {(en ? ["Mo","Tu","We","Th","Fr","Sa","Su"] : "월화수목금토일".split("")).map((d) => (
              <small key={d}>{d}</small>
            ))}
            {days.map((d) => (
              <button
                key={d.day}
                aria-label={d.day + " " + tr("마감") + " " + d.due.length + tr("건")}
                title={d.day + " · " + d.due.length + tr("건")}
                data-level={
                  d.due.length ? Math.ceil((4 * d.due.length) / highest) : 0
                }
                aria-current={d.day === today ? "date" : undefined}
                onClick={() => drill({ kind: "due", value: d.day })}
              >
                {d.day.endsWith("01") || d.day === first
                  ? md(d.day)
                  : Number(d.day.slice(-2))}
              </button>
            ))}
          </div>
          <div className="vizFoot">
            <small>{tr("마감일 미정")} {items.filter((t) => !t.end).length}{tr("건")}</small>
            <span>
              {tr("0건")}{" "}
              {[0, 1, 2, 3, 4].map((n) => (
                <i key={n} data-level={n} />
              ))}{" "}
              {tr("최대")} {highest}{tr("건")}
            </span>
          </div>
        </section>
        <section className="vizPanel vizFlow">
          <div className="flowHeader">
            <h3>
              <Network size={18} />
              {dependencies ? tr("업무 순서") : tr("업무 계층")} <small>{source}</small>
            </h3>
            {!!trail.length && (
              <button
                className="flowBack"
                title={tr("이전 기준 업무")}
                aria-label={tr("이전 기준 업무")}
                onClick={() => follow(trail[trail.length - 1], true)}
              >
                <Undo2 size={16} />
              </button>
            )}
            {center && (
              <label className="flowChoose">
                {tr("기준 변경")} <ChevronDown size={15} />
                <select
                  aria-label={dependencies ? tr("순서 기준 업무") : tr("계층 기준 업무")}
                  value={center.key}
                  onChange={(e) => follow(e.target.value)}
                >
                  {candidates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {displayNumber(t)} {t.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="plotMode flowMode" role="group" aria-label={tr("업무 관계")}>
            {[false, true].map((order) => (
              <button key={String(order)} aria-pressed={dependencies === order}
                onClick={() => {
                  if (dependencies === order) return;
                  setDependencies(order);
                  pick(center?.key ?? "");
                  setTrail([]);
                  expand(false);
                }}>
                {order ? tr("선행·후속") : tr("상위·하위")}
              </button>
            ))}
          </div>
          {center ? (
            <div className="vizGraph" data-dependencies={dependencies || undefined}>
              <div className="flowColumns">
                <span>{tr("업무명")}</span>
                <span>{tr("담당자")}</span>
                <span>{tr("마감일")}</span>
              </div>
              {stage(dependencies ? tr("선행") : tr("상위"), graph.before)}
              {stage(tr("기준"), [center], true)}
              {stage(dependencies ? tr("후속") : tr("하위"), graph.after)}
              {expanded && (
                <button className="flowMore" onClick={() => expand(false)}>
                  {tr("접기")}
                </button>
              )}
            </div>
          ) : (
            <p>{dependencies ? tr("현재 조회 범위에 연결된 업무가 없습니다. 업무 상세에서 선행 업무를 추가하세요.") : tr("조회 범위에 상위·하위 업무가 없습니다.")}</p>
          )}
        </section>
        {selection?.kind === "due" && result}
      </div>
    </section>
  );
}
