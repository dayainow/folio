import type {Task} from "./model";
import type {Change,Link} from "./replan";
import {planEffects} from "./plan-effects";

type Props={rows:Task[];picked:Change[];links:Link[];downstream:number[];delta:number;en?:boolean;number:(id:number)=>number};
export function PlanEffects({rows,picked,links,downstream,delta,en,number}:Props){
  const t=(ko:string,english:string)=>en?english:ko;
  const {delays,missingDates,missingHours}=planEffects(rows,picked,links,downstream);
  const diff=Number(delta.toFixed(2));
  const items=delays.map(({task,from,to,days,forecast})=><p key={task.id}>
    #{number(task.id)} {task.title} · {from} → {to} <b className="rpIssue">+{days}{t("일","d")}</b>
    {forecast && <small> · {t("선행 업무 기준 예상","Dependency forecast")}</small>}</p>);
  return <section className="rpEffects" aria-label={t("변경 영향","Change impact")}>
    <strong aria-live="polite">{t("잔여 공수","Remaining work")} {diff>0?"+":""}{diff}h · {t("종료일 지연 ","Later finish ")}{delays.length}{t("건","")}</strong>
    {items.slice(0,3)}
    {items.length>3 && <details><summary>{t("나머지 "+(items.length-3)+"건","Show "+(items.length-3)+" more")}</summary>{items.slice(3)}</details>}
    {!!(missingHours || missingDates) && <small>{[missingHours?t("공수 미정 "+missingHours+"건은 합계에서 제외",missingHours+" missing estimates excluded"):"",
      missingDates?t("일정 비교 불가 "+missingDates+"건",missingDates+" dates unavailable"):""].filter(Boolean).join(" · ")}</small>}
    {delays.some(d=>d.forecast) && <small>{t("선행 업무 종료 다음 날부터 같은 기간이 걸린다고 가정합니다. 후속 일정은 자동으로 바뀌지 않습니다.","Assumes the same duration starting the next calendar day. Successors are not rescheduled.")}</small>}
  </section>;
}
