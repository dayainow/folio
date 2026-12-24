import { useRef, useState } from "react";
import { hours, type Task } from "./model";
import "./replan.css";

export type Point = Pick<Task,"title"|"owner"|"start"|"end"|"effort"> & {held:boolean};
export type Origin = {at:string; rows:Record<number,Point>};
export type Delta = {before:Point|null; after:Point};
export type Event = {at:string; source:string; reason:string; author?:string; expected?:number; changes:(Delta & {id:number})[]};
export function point(t:Task):Point {
  return {title:t.title,owner:t.owner,start:t.start,end:t.end,effort:t.effort,held:t.status==="Blocked"};
}
export function freezePlan(tasks:Task[],at:string):Origin {
  const parents=new Set(tasks.map(t=>t.parent));
  return {at,rows:Object.fromEntries(tasks.filter(t=>!parents.has(t.id)).map(t=>[t.id,point(t)]))};
}
const active=(p?:Point|null)=>p && !p.held;
function estimate(p?:Point|null){
  if(!active(p))return 0;
  return p?.effort && hours(p.effort)>0 ? hours(p.effort) : null;
}
export function effortChange(a?:Point|null,b?:Point|null) {
  const x=estimate(a),y=estimate(b);
  if(a && b && a.held===b.held && a.effort===b.effort)return 0;
  return x===null || y===null ? null : y-x;
}
function totals(rows:Record<number,Point>){
  const items=Object.values(rows).filter(active);
  return {count:items.length,held:Object.keys(rows).length-items.length,
    hours:items.reduce((sum,t)=>sum+(estimate(t)??0),0),
    unknown:items.filter(t=>estimate(t)===null).length,
    undated:items.filter(t=>!t.end).length,
    end:items.reduce((last,t)=>t.end>last?t.end:last,"")};
}
export function compareScope(base:Origin,current:Origin){
  const before=totals(base.rows),after=totals(current.rows);
  const changes=Array.from(new Set([...Object.keys(base.rows),...Object.keys(current.rows)])).map(Number)
    .map(id=>({id,a:base.rows[id],b:current.rows[id]}))
    .filter(({a,b})=>!a || !b || a.title!==b.title || a.owner!==b.owner || a.held!==b.held ||
      a.start!==b.start || a.end!==b.end || a.effort!==b.effort);
  const shift=before.end && after.end ? (Date.parse(after.end)-Date.parse(before.end))/86400000:null;
  return {before,after,changes,shift};
}
type Props={tasks:Task[]; project:string; en?:boolean; ids?:Record<number,number>;
  origin?:Origin; basis:string; events:Event[]; legacy?:string[]; open:(t:Task)=>void};
const num=(n:number)=>String(Number(n.toFixed(2)));
const signed=(n:number)=> (n>0?"+":"")+num(n);
function requestAmount(e:Event,en?:boolean){
  const deltas=e.changes.map(c=>effortChange(c.before,c.after));
  const unknown=deltas.filter(d=>d===null).length;
  if(e.expected!==undefined && e.expected!==e.changes.length)return en?"Partial history":"일부 업무 기록 없음";
  const subtotal=signed(deltas.reduce<number>((n,d)=>n+(d??0),0))+"h";
  if(!unknown)return subtotal;
  return (unknown<deltas.length?(en?"Known ":"확인분 ")+subtotal+" · ":"")+(en?unknown+" unknown":"공수 미정 "+unknown+"건");
}

export function impactReport({project,en,origin,basis,events,ids,legacy=[]}:Omit<Props,"tasks"|"open">,
  result:ReturnType<typeof compareScope>|undefined, day:string, customer=false, filtered=false){
  const t=(ko:string,english:string)=>en?english:ko;
  const temp=new Map<number,number>();
  function number(id:number){
    const key=ids?.[id]??id;
    if(key>=0)return "#"+key;
    if(!temp.has(key))temp.set(key,temp.size+1);
    return t("임시 ","Local ")+temp.get(key);
  }
  const lines=[(customer?t("고객 협의용 요약","Client summary"):project+" · "+t("내부 검토용","Internal review"))+" · "+t("변경 영향 보고서","Change impact report"),day,
    filtered?t("검색한 요청만 포함합니다. 전체 계획 비교는 제외했습니다.","Matching requests only. Overall comparison excluded."):t("전체 프로젝트","Entire project"),
    basis+" "+(origin?.at?new Date(origin.at).toLocaleDateString(en?"en-US":"ko-KR"):""),""];
  function row(id:number,a?:Point|null,b?:Point){
    const diff=effortChange(a,b);
    const summary=(p?:Point|null)=>!p?"—":[p.title,(p.start||"…")+" – "+(p.end||"…"),
      p.effort?num(hours(p.effort))+"h":t("공수 미정","Unknown hours"),p.held?t("보류","Held"):""].filter(Boolean).join(" · ");
    const assignment=a && b && a.owner!==b.owner?t("담당자 변경 · ","Owner changed · "):"";
    return "  "+number(id)+"  "+assignment+summary(a)+" → "+summary(b)+"  ("+(diff===null?t("차이 미정","Unknown"):signed(diff)+"h")+")";
  }
  function counts(items:{a?:Point|null;b?:Point}[]){
    return [[t("추가","Added"),items.filter(c=>!c.a).length],
      [t("제외","Removed"),items.filter(c=>!c.b).length],
      [t("보류","Held"),items.filter(c=>c.a && !c.a.held && c.b?.held).length],
      [t("재개","Resumed"),items.filter(c=>c.a?.held && c.b && !c.b.held).length],
      [t("담당자 변경","Owner changed"),items.filter(c=>c.a && c.b && c.a.owner!==c.b.owner).length],
      [t("일정 변경","Dates changed"),items.filter(c=>c.a && c.b && (c.a.start!==c.b.start || c.a.end!==c.b.end)).length],
      [t("공수 변경","Effort changed"),items.filter(c=>c.a && c.b && c.a.effort!==c.b.effort).length]
    ].filter(pair=>pair[1]).map(pair=>pair.join(" ")).join(" · ");
  }
  if(result && !filtered){
    const {before:a,after:b,shift,changes}=result;
    lines.push(t("전체 계획 비교","Overall plan"),
      t("업무 범위","In scope")+"  "+a.count+" → "+b.count+"  ("+signed(b.count-a.count)+")",
      t("보류·차단","Held")+"  "+a.held+" → "+b.held,
      t("마지막 예정일","Planned finish")+"  "+(a.end||"—")+" → "+(b.end||"—")+"  ("+(shift===null?t("비교 불가","Unknown"):signed(shift)+t("일","d"))+")",
      t("계획 공수","Planned effort")+"  "+num(a.hours)+"h → "+num(b.hours)+"h  ("+signed(b.hours-a.hours)+"h)",
      t("종료일 미정","Missing dates")+" "+a.undated+" → "+b.undated+" · "+t("공수 미정","Missing hours")+" "+a.unknown+" → "+b.unknown,
      t("상위·보류·차단 업무를 제외하고 완료 업무를 포함합니다. 일정과 공수는 입력분만 비교합니다.","Excludes parents and holds. Includes completed tasks. Dates and hours use recorded values only."),
      "",t("업무별 차이","Task differences")+" ("+changes.length+")");
    if(customer)lines.push(counts(changes));
    else for(const {id,a:old,b:next} of changes) lines.push(row(id,old,next));
  }else if(!filtered)lines.push(t("비교할 기준 계획이 없습니다.","No comparison baseline."));
  lines.push("",t("요청별 반영 이력","Applied requests")+" ("+events.length+")",
    t("각 요청의 반영 당시 값입니다. 직접 편집이나 이후 변경으로 전체 계획 차이와 다를 수 있습니다.","Values at application time. Direct edits and later changes may affect the overall difference."));
  for(const [i,e] of events.entries()){
    lines.push("",new Date(e.at).toLocaleDateString(en?"en-US":"ko-KR")+" · "+(customer?t("요청 ","Request ")+(i+1):e.source+" · "+e.reason)+" · "+requestAmount(e,en));
    if(customer)lines.push(counts(e.changes.map(c=>({a:c.before,b:c.after}))));
    else for(const c of e.changes)lines.push(row(c.id,c.before,c.after));
  }
  if(!filtered && legacy.length)lines.push("",t("공수 비교 기록이 없는 이전 이력","Earlier records without effort history")+" · "+legacy.length);
  return lines.join("\n");
}

function printPreview(text:string,en?:boolean){
  const tab=window.open("","_blank");
  if(!tab)return false;
  tab.opener=null;
  const doc=tab.document;
  doc.documentElement.lang=en?"en":"ko";
  doc.title=en?"Folio · Change impact":"Folio · 변경 영향";
  const viewport=doc.createElement("meta");
  viewport.name="viewport";
  viewport.content="width=device-width,initial-scale=1";
  const style=doc.createElement("style");
  style.textContent=`
    *{box-sizing:border-box} body{margin:auto;padding:24px;max-width:840px;font:15px/1.65 system-ui,sans-serif;color:#182639}
    button{background:#065c7c;color:white;padding:12px 16px;border:0;border-radius:8px;cursor:pointer}
    article{white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal}
    p{margin:0 0 6pt;orphans:2;widows:2} h1,h2{break-after:avoid;line-height:1.35;color:#075878}
    h1{font-size:20pt;border-bottom:2px solid;padding-bottom:12px} h2{font-size:13pt;margin:18pt 0 8pt}
    @page{size:A4;margin:16mm} @media print{button{display:none}body{padding:0;max-width:none;font-size:10.5pt}}
  `;
  doc.head.append(viewport,style);
  const button=doc.createElement("button");
  button.textContent=en?"Print / Save as PDF":"인쇄 / PDF 저장";
  button.onclick=()=>tab.print();
  const article=doc.createElement("article");
  let heading=false;
  for(const [index,line] of text.split("\n").entries()){
    if(!line){heading=true;continue;}
    const node=doc.createElement(!index?"h1":heading?"h2":"p");
    node.textContent=line;
    article.append(node);
    heading=false;
  }
  doc.body.append(button,article);
  return true;
}

function Report({render,day,en,query,count}:{render:(customer:boolean,filtered:boolean)=>string;day:string;en?:boolean;query:string;count:number}){
  const [customer,choose]=useState(true);
  const [only,setOnly]=useState(false);
  const filtered=only && !!query.trim();
  const text=render(customer,filtered);
  const [message,setMessage]=useState("");
  const t=(ko:string,english:string)=>en?english:ko;
  const title=t("변경 영향 보고서","Change impact report");
  function save(){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob(["\uFEFF",text],{type:"text/plain;charset=utf-8"}));
    a.download="Folio-impact-"+(customer?"summary-":"internal-")+day+".txt";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  return <details>
    <summary>{title}</summary>
    <div className="rpPair">
      <label>{t("보고 대상","Audience")}<select value={customer?"summary":"internal"} onChange={e=>{choose(e.target.value==="summary");setMessage("");}}>
        <option value="summary">{t("고객 협의용 요약","Client summary")}</option>
        <option value="internal">{t("내부 검토용 상세","Internal details")}</option>
      </select></label>
      <label>{t("보고 범위","Coverage")}<select value={filtered?"matching":"all"} onChange={e=>{setOnly(e.target.value==="matching");setMessage("");}}>
        <option value="all">{t("전체 프로젝트","Entire project")}</option>
        <option disabled={!query.trim()} value="matching">{t("검색한 요청만","Matching requests only")} ({count})</option>
      </select></label>
    </div>
    <small>{customer?t("프로젝트명, 업무명, 이름, 출처와 사유는 제외합니다.","Excludes project and task names, people, sources and reasons."):t("내부용입니다. 업무명과 요청 내용을 포함합니다.","Internal only. Includes titles and request text.")}</small>
    <textarea readOnly aria-label={title} rows={10} value={text} onFocus={e=>e.target.select()}/>
    <div className="rpActions">
      <button type="button" onClick={async()=>{
        try{await navigator.clipboard.writeText(text);setMessage(t("복사했습니다.","Copied."));}
        catch{setMessage(t("본문을 선택해 직접 복사하세요.","Select and copy the text manually."));}
      }}>{t("보고서 복사","Copy report")}</button>
      <button type="button" onClick={save}>{t("TXT 저장","Save TXT")}</button>
      <button type="button" onClick={()=>setMessage(printPreview(text,en)?"":t("팝업을 허용한 후 다시 시도하세요.","Allow pop-ups and retry."))}>{t("인쇄 / PDF 미리보기","Print / PDF preview")}</button>
      <span role="status">{message}</span>
    </div>
  </details>;
}

export function PlanHistory(props:Props){
  const ref=useRef<HTMLDialogElement>(null);
  const [visible,show]=useState(false);
  const t=(ko:string,en:string)=>props.en?en:ko;
  const title=t("변경 이력","Plan history");
  return <>
    <button type="button" className="closureTrigger" onClick={()=>{show(true);ref.current?.showModal();}}>{title}</button>
    <dialog ref={ref} className="rp historyPlan" aria-label={title} onClose={()=>show(false)}>
      {visible && <><header className="rpHead"><strong>{title}</strong><button onClick={()=>ref.current?.close()}>{t("닫기","Close")}</button></header>
        <HistoryBody {...props} open={task=>{ref.current?.close();props.open(task);}}/></>}
    </dialog>
  </>;
}
function HistoryBody({tasks,project,en,ids,origin,basis,events,legacy=[],open}:Props){
  const [search,setSearch]=useState("");
  const t=(ko:string,english:string)=>en?english:ko;
  const current=freezePlan(tasks,"");
  const result=origin && compareScope(origin,current);
  const byId=new Map(tasks.map(r=>[r.id,r]));
  const match=(s:string)=>s.toLowerCase().includes(search.trim().toLowerCase());
  const day=new Date().toLocaleDateString("sv-SE");
  const ordered=[...events].sort((a,b)=>b.at.localeCompare(a.at));
  const entries=ordered.filter(e=>match([e.source,e.reason,e.author,...e.changes.flatMap(c=>[c.before?.title,c.after.title,"#"+(ids?.[c.id]??c.id)])].join(" ")));
  function describe(p?:Point|null){
    if(!p)return "—";
    return [p.title,p.owner||t("미배정","Unassigned"),(p.start||"…")+" – "+(p.end||"…"),
      p.effort?num(hours(p.effort))+"h":t("공수 미정","Hours unknown"),p.held?t("보류","Held"):""].filter(Boolean).join(" · ");
  }
  function line(id:number,a?:Point|null,b?:Point){
    const task=byId.get(id);
    const delta=effortChange(a,b);
    const label="#"+(ids?.[id]??id)+" "+(!a?t("추가","Added"):!b?t("범위 제외","Removed"):a.held!==b.held?b.held?t("보류","Held"):t("재개","Resumed"):t("수정","Edited"));
    return <section className="rpRow" key={id}>
      <div className="rpActions">{task?<button onClick={()=>open(task)}>{label}</button>:<b>{label}</b>}
        <strong>{delta===null?t("공수 차이 미정","Unknown effort change"):signed(delta)+"h"}</strong></div>
      <small>{describe(a)}</small><span>→ {describe(b)}</span>
    </section>;
  }
  return <div className="rpBody">
    <strong>{project}</strong>
    <p>{basis} {origin?.at && new Date(origin.at).toLocaleDateString(en?"en-US":"ko-KR")}</p>
    {result && <>
      <div className="rpCompare">
        <div>{t("업무 범위","In scope")}<strong>{result.before.count} → {result.after.count}</strong>
          {t("보류·차단","Held")} {result.before.held} → {result.after.held}</div>
        <div>{t("마지막 예정일","Planned finish")}<strong>{result.shift===null?"—":signed(result.shift)+t("일","d")}{result.shift!==null && (result.before.undated>0 || result.after.undated>0) && <small> {t("입력분","recorded")}</small>}</strong>
          {result.before.end||"—"} → {result.after.end||"—"}</div>
        <div>{t("계획 공수","Planned effort")}<strong>{signed(result.after.hours-result.before.hours)}h{(result.before.unknown>0 || result.after.unknown>0) && <small> {t("입력분","recorded")}</small>}</strong>
          {num(result.before.hours)}h → {num(result.after.hours)}h</div>
      </div>
      <small>{t("하위 업무가 없는 행에서 보류·차단을 제외합니다. 완료 업무도 포함합니다. 공수·종료일은 입력된 값만 집계합니다.","Leaf tasks including completed work, excluding holds. Totals use recorded hours and dates only.")}</small>
      <p>{t("공수 미정","Missing hours")} {result.before.unknown} → {result.after.unknown} · {t("종료일 미정","Missing dates")} {result.before.undated} → {result.after.undated}</p>
      <details><summary>{t("업무별 차이","Task differences")} · {result.changes.length}</summary>
        {result.changes.map(({id,a,b})=>line(id,a,b))}</details>
    </>}

    <strong>{t("요청별 반영 이력","Applied requests")}</strong>
    <small>{t("반영 당시의 변화입니다. 직접 편집과 이후 변경이 있어 현재 차이와 다를 수 있습니다.","Changes at the time of each request. Direct edits and later changes can affect the current totals.")}</small>
    <label>{t("출처·사유·업무 검색","Search requests")}<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <Report day={day} en={en} query={search} count={entries.length}
      render={(customer,filtered)=>impactReport({project,en,origin,basis,events:filtered?entries:ordered,ids,legacy},result,day,customer,filtered)}/>
    {entries.map((e,i)=>{
      const amount=requestAmount(e,en);
      return <details key={e.at+i}>
        <summary>{e.source} · {e.reason} · {amount}</summary>
        <p>{new Date(e.at).toLocaleString(en?"en-US":"ko-KR")} {e.author}</p>
        {e.changes.map(c=>line(c.id,c.before,c.after))}
      </details>;
    })}
    {!entries.length && <p>{t("해당하는 요청이 없습니다.","No matching requests.")}</p>}
    {!!legacy.length && <details><summary>{t("공수 비교 기록이 없는 이전 이력","Earlier records without effort history")}</summary>
      {legacy.filter(match).map((s,i)=><p key={i}>{s}</p>)}</details>}
  </div>;
}
