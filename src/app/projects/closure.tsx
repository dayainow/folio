import { useRef, useState } from "react";
import { statuses, type Task } from "./model";
import "./replan.css";

type Props = {
  rows: Task[];
  project: string;
  today: string;
  en?: boolean;
  sharedIds?: Record<number,number>;
  open: (task: Task) => void;
  expected?: (task: Task) => string;
  evidence: (task: Task) => string;
  pending?: number;
};

export function closureRows({rows,expected,evidence,sharedIds,today}:Props) {
  const parents=new Set(rows.map(r=>r.parent));
  return rows.filter(r=>!parents.has(r.id)).map(task=>{
    const planned=[expected?.(task),...task.description.split("\n").map(line=>
      line.match(/^\[(?:산출물|Deliverable)\]\s*(.+)$/)?.[1])].filter(Boolean).join(" · ");
    const result=evidence(task).trim();
    const open=task.status!=="Done";
    return {task,planned,result,id:sharedIds?.[task.id]??task.id,open,
      late:open && !!task.end && task.end<today, missing:!result};
  }).sort((a,b)=>Number(b.open)-Number(a.open) || (a.task.end||"9999").localeCompare(b.task.end||"9999"));
}

export function ClosureButton(props:Props) {
  const ref=useRef<HTMLDialogElement>(null);
  const [visible,show]=useState(false);
  const [mode,choose]=useState("open");
  const [owner,select]=useState("*");
  const t=(ko:string,en:string)=>props.en?en:ko;
  const title=t("종료 점검","Closure check");
  const rows=visible?closureRows(props):[];
  const scoped=rows.filter(r=>owner==="*" || "="+r.task.owner===owner);
  const tabs=[
    ["open",t("미완료","Open"),scoped.filter(r=>r.open)],
    ["late",t("기한 초과","Overdue"),scoped.filter(r=>r.late)],
    ["missing",t("결과 미기록","No result"),scoped.filter(r=>r.missing)],
    ["all",t("전체","All"),scoped],
  ] as const;
  const [,label,list]=tabs.find(tab=>tab[0]===mode)??tabs[0];
  const who=(name:string)=>name||t("미배정","Unassigned");
  const status=(s:string)=>props.en?s:s==="Blocked"?"보류·차단":statuses[s]||s;
  const scope=owner==="*"?t("모든 담당자","All owners"):who(owner.slice(1));
  const warning=props.pending?t("승인 대기 중인 기획 변경 "+props.pending+"건은 아직 포함되지 않았습니다.",props.pending+" pending revisions excluded."):"";
  const basis=t("하위 업무가 있는 행은 집계에서 제외합니다. 예정 산출물과 실제 결과 기록을 따로 표시합니다.","Parent rows are excluded. Planned deliverables and recorded results are listed separately.");
  function download(){
    const report=[props.project+" · "+title+" · "+props.today,scope+" · "+label+" ("+list.length+")",basis,warning];
    const groups=new Map<string,string[]>();
    for(const {task,id,planned,result} of list){
      const lines=groups.get(task.owner)??[];
      lines.push("#"+id+" "+task.title+" · "+status(task.status)+" · "+(task.end||t("종료일 미정","No due date")),
        "  "+t("예정 산출물","Planned")+" — "+(planned||"—"),"  "+t("결과","Result")+" — "+(result||t("미기록","Not recorded")));
      groups.set(task.owner,lines);
    }
    for(const [name,lines] of groups) report.push("",who(name),...lines);
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob(["\uFEFF",report.join("\n")],{type:"text/plain;charset=utf-8"}));
    link.download="Folio-closure-"+props.today+".txt";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  return <>
    <button className="closureTrigger" type="button" onClick={()=>{choose("open");select("*");show(true);ref.current?.showModal();}}>{title}</button>
    <dialog ref={ref} aria-label={title} className="rp closure" onClose={()=>show(false)}>
      {visible && <>
        <header className="rpHead"><strong>{title}</strong><button type="button" onClick={()=>ref.current?.close()}>{t("닫기","Close")}</button></header>
        <div className="rpBody">
          <strong>{props.project} · {props.today}</strong>
          <small>{basis} {props.expected?"팀 저장본의 첨부 파일을 결과로 표시합니다.":t("완료 메모·결과물 링크를 결과로 표시합니다.","Results come from outcome notes or links.")}</small>
          {warning && <p className="rpIssue">{warning}</p>}
          <label>{t("담당자","Owner")}<select value={owner} onChange={e=>select(e.target.value)}>
            <option value="*">{t("모든 담당자","All owners")}</option>
            {[...new Set(rows.map(r=>r.task.owner))].sort().map(name=><option key={name} value={"="+name}>{who(name)}</option>)}
          </select></label>
          <div className="rpActions">{tabs.map(([id,text,items])=><button key={id} type="button" aria-pressed={id===mode} onClick={()=>choose(id)}>{text} · {items.length}</button>)}</div>
          {!list.length && <p role="status">{!scoped.length?t("점검할 업무가 없습니다.","No tasks to check."):t("이 조건에 해당하는 업무가 없습니다.","No matching tasks.")}</p>}
          {list.map(({task,id,planned,result,late})=><section key={task.id} className="rpRow">
            <button type="button" onClick={()=>{ref.current?.close();props.open(task);}}>#{id} {task.title}</button>
            <span>{who(task.owner)} · {status(task.status)} · <span className={late?"rpIssue":""}>{task.end||t("종료일 미정","No due date")}{late && t(" · 기한 초과"," · Overdue")}</span></span>
            {planned && <small>{t("예정 산출물","Planned")} · {planned}</small>}
            <p>{t("결과","Result")} · {result||t("미기록","Not recorded")}</p>
          </section>)}
        </div>
        <footer className="rpActions"><small>{label} · {list.length}</small><button type="button" disabled={!list.length} onClick={download}>{t("담당자별 목록 저장","Download by owner")}</button></footer>
      </>}
    </dialog>
  </>;
}
