import { useState } from "react";
import type { Task } from "./model";

export function ProgressCell({ task, number, automatic, en, change }: {
  task: Task; number?: string; automatic: boolean; en: boolean; change: (value: number) => void;
}) {
  const [value, setValue] = useState<string>();
  const label = task.title + (en ? " progress" : " 진행률");
  return <span className="wpPercent">
    {automatic ? <span title={en ? "From subtasks" : "하위 업무에서 자동 계산"}>{task.progress}%</span>
      : value === undefined ?
        <button type="button" className="wpEditPercent" aria-label={number + (en ? " Edit progress " : " 진행률 수정 ") + task.progress + "%"}
          onClick={() => setValue(String(task.progress))}>{task.progress}%</button>
      : <input autoFocus type="number" required min={0} max={100} aria-label={label}
          value={value} onFocus={e => e.target.select()} onChange={e => setValue(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Escape") { e.preventDefault(); setValue(undefined); }
            if (e.key === "Enter" && e.currentTarget.reportValidity()) e.currentTarget.blur();
          }}
          onBlur={e => {
            setValue(undefined);
            if (e.target.validity.valid && Number(value) !== task.progress) change(Number(value));
          }} />}
    <progress max={100} value={task.progress} aria-label={label} />
  </span>;
}
