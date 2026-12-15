import { useState } from "react";
import { interval, iso, type Task } from "./model";

type Props = {
  days: string[];
  rows: Task[];
  unscheduled: Task[];
  gantt: boolean;
  open: (task: Task) => void;
  create: (date: string) => void;
};

export function CompactSchedule({
  days,
  rows,
  unscheduled,
  gantt,
  open,
  create,
}: Props) {
  const today = iso(new Date());
  const [selected, pick] = useState(days.includes(today) ? today : days[0]);
  const forDay = (d: string) =>
    rows.filter((t) => interval(t)[0] <= d && interval(t)[1] >= d);
  const active = forDay(selected);
  if (gantt)
    return (
      <div className="wpCompact wpTimeline">
        <div className="wpLine">
          {[1, 8, 15, 22, days.length].map((d) => (
            <small key={d}>{d}일</small>
          ))}
        </div>
        {rows
          .slice()
          .sort((a, b) => interval(a)[0].localeCompare(interval(b)[0]))
          .map((t) => {
            const [start, end] = interval(t);
            const left = Math.max(0, days.indexOf(start));
            const right = days.includes(end)
              ? days.indexOf(end)
              : days.length - 1;
            return (
              <button key={t.id} onClick={() => open(t)}>
                {t.title}
                <small>
                  {start.slice(5)}
                  {end !== start ? " – " + end.slice(5) : ""} · {t.progress}%
                </small>
                <span>
                  <b
                    className={t.kind === "Milestone" ? "wpDiamond" : ""}
                    style={{
                      left: (left * 100) / days.length + "%",
                      width: ((right - left + 1) * 100) / days.length + "%",
                    }}
                  />
                </span>
              </button>
            );
          })}
      </div>
    );
  return (
    <div className="wpCompact">
      <div className="wpDates">
        {"일월화수목금토".split("").map((d) => (
          <small key={d}>{d}</small>
        ))}
        {days.map((d, i) => {
          const count = forDay(d).length;
          return (
            <button
              key={d}
              style={{
                gridColumn: i ? undefined : new Date(d + "T12:00").getDay() + 1,
              }}
              aria-label={d + " 일정 " + count + "건"}
              aria-pressed={selected === d}
              aria-current={today === d ? "date" : undefined}
              onClick={() => pick(d)}
            >
              {i + 1}
              {count > 0 && <i />}
            </button>
          );
        })}
      </div>
      <div className="wpLine">
        <strong>
          {Number(selected.slice(-2))}일 · {active.length}건
        </strong>
        <button className="wpPrimary" onClick={() => create(selected)}>
          + 업무 추가
        </button>
      </div>
      {active.map((t) => (
        <button key={t.id} className="wpRow" onClick={() => open(t)}>
          {t.title}
        </button>
      ))}
      {!!unscheduled.length && (
        <select
          className="w-full mt-3"
          aria-label="미정 업무 배치"
          value=""
          onChange={(e) => {
            const t = unscheduled.find((t) => t.id === Number(e.target.value));
            if (t) open({ ...t, start: selected, end: selected });
          }}
        >
          <option disabled value="">
            이 날짜에 미정 업무 배치
          </option>
          {unscheduled.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
