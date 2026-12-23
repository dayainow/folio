import { useProjectLanguage } from "./project-language";
import { useState } from "react";
import { interval, iso, type Task } from "./model";

type Props = {
  days: string[];
  rows: Task[];
  unscheduled: Task[];
  open: (task: Task) => void;
  create: (date: string) => void;
};

export function CompactSchedule({
  days,
  rows,
  unscheduled,
  open,
  create,
}: Props) {
  const { en, tr } = useProjectLanguage();
  const today = iso(new Date());
  const [selected, pick] = useState(days.includes(today) ? today : days[0]);
  const forDay = (d: string) =>
    rows.filter((t) => interval(t)[0] <= d && interval(t)[1] >= d);
  const active = forDay(selected);
  return (
    <div className="wpCompact">
      <div className="wpDates">
        {(en ? ["Su","Mo","Tu","We","Th","Fr","Sa"] : "일월화수목금토".split("")).map((d) => (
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
              aria-label={d + " " + tr("일정") + " " + count + tr("건")}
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
          {Number(selected.slice(-2))}{tr("일 ·")} {active.length}{tr("건")}
        </strong>
        <button className="wpPrimary" onClick={() => create(selected)}>
          {tr("+ 업무 추가")}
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
          aria-label={tr("미정 업무 배치")}
          value=""
          onChange={(e) => {
            const t = unscheduled.find((t) => t.id === Number(e.target.value));
            if (t) open({ ...t, start: selected, end: selected });
          }}
        >
          <option disabled value="">
            {tr("이 날짜에 미정 업무 배치")}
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
