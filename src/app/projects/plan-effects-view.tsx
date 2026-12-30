import type { Task } from "./model";
import type { Change, Link } from "./replan";
import { planEffects } from "./plan-effects";
import "./plan-effects.css";

type Props = {
  rows: Task[]; picked: Change[]; links: Link[]; downstream: number[];
  delta: number; deadline: string; en?: boolean; number: (id: number) => number;
};

export function PlanEffects({ rows, picked, links, downstream, delta, deadline, en, number }: Props) {
  const t = (ko: string, english: string) => en ? english : ko;
  const { delays, unknown, missingHours } = planEffects(rows, picked, links, downstream, deadline);
  const diff = Number(delta.toFixed(2));
  const existing = new Set(rows.map(t=>t.id));
  const owner = (task: Task) => task.owner || t("미배정", "Unassigned");
  const name = (task: Task) => "#" + number(task.id) + " " + task.title;
  const targets = delays.filter(d => d.crossesTarget).length;
  const forecasts = delays.filter(d => d.forecast).length;
  // Put new target overruns and downstream risks in view before the edited rows.
  const ordered = [...delays].sort((a,b) => Number(b.crossesTarget) - Number(a.crossesTarget) ||
    Number(b.forecast) - Number(a.forecast));
  function row({task, from, to, days, forecast, start, sources, crossesTarget}: typeof delays[number]) {
    const late = crossesTarget ? Math.round((Date.parse(to) - Date.parse(deadline)) / 86400000) : 0;
    return <div className="rpDelay" key={task.id} data-forecast={forecast}>
      <div><b>{name(task)}</b> · {owner(task)}</div>
      <div className="rpTiming">
        <span>{forecast ? t("예상 종료","Projected finish") : t("종료일 변경","Edited finish")}</span>
        <span>{from} → {to}</span>
        <b className="rpIssue">{t(days+"일 지연", days+"d later")}</b>
        {late>0 && <b className="rpIssue">{t("납기 "+late+"일 초과",late+"d past target")}</b>}
      </div>
      {forecast && <small>{t("예상 시작 ","Projected start ")}{start} · {t("선행 ","After ")}
        {sources.map(name).join(", ")}</small>}
    </div>;
  }
  return <section className="rpEffects" aria-label={t("변경 영향","Change impact")}>
    <strong aria-live="polite">{t("잔여 공수","Remaining work")} {diff>0?"+":""}{diff}h · {t("종료일 지연 ","Later finish ")}{delays.length}{t("건","")}</strong>
    {targets > 0 && <b className="rpIssue">{t("목표 납기 ","Target ")}{deadline}
      {t(" · 새로 초과 " + targets + "건", " · Newly past target " + targets)}</b>}
    {ordered.slice(0,2).map(row)}
    {ordered.length>2 && <details><summary>{t("지연 업무 "+(ordered.length-2)+"건 더 보기","Show "+(ordered.length-2)+" more delays")}</summary>
      {ordered.slice(2).map(row)}</details>}
    {forecasts>0 && <small>{t("선행 업무 종료 다음 날부터 주말을 포함해 계산합니다. 후속 일정은 자동으로 바뀌지 않습니다.",
      "Starts the next calendar day, including weekends. Successor dates stay unchanged.")}</small>}
    {!!unknown.length && <details>
      <summary>{t("일정 비교 불가 "+unknown.length+"건",unknown.length+" dates unavailable")}</summary>
      <small>{t("날짜와 선행 업무의 보류 여부, 순환 연결을 확인하세요.","Check dates, held predecessors and circular links.")}</small>
      {unknown.map(task=><p key={task.id}>{existing.has(task.id) ? name(task) : task.title} · {owner(task)}</p>)}
    </details>}
    {!!missingHours && <small>{t("공수 미정 "+missingHours+"건은 합계에서 제외",missingHours+" missing estimates excluded")}</small>}
  </section>;
}
