import {PlanTutorial} from "./plan-tutorial";
import { useEffect, useRef, useState } from "react";
import { hours, type Task } from "./model";
import { blank, impact, parseLines, review, scheduleNew, type Plan, type Revision, type Line, type Change, type Link } from "./replan";
import "./replan.css";

type Props = {
  rows:Task[]; links:Link[]; today:string; en?:boolean; token:string; owners?:string[];
  sharedIds?:Record<number,number>; team?:boolean; admin?:boolean; blocked?:string; revisions?:Revision[];
  save:(plan:Plan,changes:Change[],token:string,decision?:{id:number;reject:boolean;reply:string})=>Promise<void>;
  importSheet?:(file:File)=>Promise<string>;
};
type LocalModel = {availability:()=>Promise<string>;create:()=>Promise<{prompt:(text:string)=>Promise<string>;destroy:()=>void}>};
const model=()=> (globalThis as typeof globalThis & {LanguageModel?:LocalModel}).LanguageModel;

function Optional({fold,title,children}:{fold:boolean;title:string;children:import("react").ReactNode}){
  return fold?<details className="rpOptional"><summary>{title}</summary>{children}</details>:<>{children}</>;
}

export function ReplanButton(props:Props) {
  const [open,setOpen]=useState(false);
  const [message,setMessage]=useState("");
  const count=props.revisions?.filter(r=>r.status==="pending").length;
  return <>
    <button type="button" className="rpTrigger" onClick={()=>{setOpen(true);setMessage("");}}>
      {props.en?"Revise plan":"기획 변경"}{count?" · "+count:""}
    </button>
    {message && <span role="status" className="rpNotice">{message}</span>}
    {open && <Panel {...props} close={msg=>{setMessage(msg);setOpen(false);}}/>}
  </>;
}

function Panel({rows,sharedIds,links,today,en,owners,token,team,admin,blocked,revisions=[],save,importSheet,close}:Props & {close:(msg:string)=>void}) {
  const t=(ko:string,english:string)=>en?english:ko;
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close();},[]);
  const [base,setBase]=useState(token);
  const [lines,setLines]=useState<Line[]>([]);
  const [bulk,setBulk]=useState(false);
  const [target,targetTask]=useState("+");
  const [note,setNote]=useState("");
  const direct=t("직접 입력","Manual entry");
  const [source,setSource]=useState("");
  const [reason,setReason]=useState("");
  const [text,write]=useState("");
  const [error,report]=useState("");
  const [busy,wait]=useState(false);
  const [confirm,ask]=useState(false);
  const [record,select]=useState<Revision>();
  const [reply,comment]=useState("");
  const [people,staff]=useState(Math.max(1,owners?.length ?? new Set(rows.map(r=>r.owner).filter(Boolean)).size));
  const [deadline,due]=useState(rows.reduce((end,r)=>end>r.end?end:r.end,today));
  const reviewed=review(rows,lines,!!en,owners,sharedIds);
  const picked=reviewed.filter((r,i)=>lines[i].selected && !r.same && !r.error);
  const invalid=reviewed.some((r,i)=>lines[i].selected && !!r.error);
  const stale=base!==token;
  const pending=record?.status==="pending" && revisions.some(r=>r.id===record.id && r.status==="pending");
  const canApply=(!record || (pending && admin)) && !stale && !blocked && picked.length>0 && !invalid &&
    !!reason.trim() && !!source.trim() && !!deadline && deadline>=today && Number.isInteger(people) && people>0 && people<=999;
  const before=impact(rows,[],links,today,deadline,people);
  const after=impact(rows,picked,links,today,deadline,people);
  const smaller=impact(rows,picked.filter(c=>c.prior),links,today,deadline,people);
  const duration=(n:number)=>Number(n.toFixed(1))+"h";
  const number=(id:number)=>sharedIds?.[id]??id;
  const members=owners??Array.from(new Set(rows.map(r=>r.owner).filter(Boolean)));
  const scheduledRows=rows.map(r=>picked.find(c=>c.prior?.id===r.id)?.next??r)
    .concat(picked.filter(c=>!c.prior && !!(c.next.start || c.next.end)).map(c=>c.next));
  const canSchedule=!record && !confirm && !busy && !invalid && picked.some(c=>!c.prior && !c.next.start && !c.next.end && !!c.next.effort);
  function suggestDates(fit:boolean){
    const next=scheduleNew(scheduledRows,lines,today,deadline,members,fit);
    const count=next.filter((r,i)=>r!==lines[i]).length;
    report(count?t(count+"건에 일정을 제안했습니다. 날짜와 담당자를 검토하세요.",count+" suggestions. Check dates and owners."):t("가능한 배정이 없습니다. 담당자와 미정 일정을 확인하세요.","No fit. Check assignees and missing dates."));
    setLines(next);
  }
  const names=(ids:number[])=>ids.map(id=>"#"+number(id)+" "+(rows.find(r=>r.id===id)?.title??"")).join(", ");
  function patch(i:number,values:Partial<Line>) {
    setLines(lines.map((r,k)=>i===k?{...r,...values}:r));ask(false);report("");
  }
  function load(s:string) {
    try {
      const items=parseLines(s);
      if (items.length+lines.length>100) throw Error();
      setLines([...lines,...items]);
      write("");report("");ask(false);
    } catch {report(t("대상과 열 순서를 확인하세요. 최대 100건입니다.","Check targets and column order. Up to 100 rows."));}
  }
  async function suggest(){
    wait(true);report("");
    try {
      const api=model();
      if(!api || await api.availability()!=="available") throw Error();
      const session=await api.create();
      try {
        const output=await session.prompt("Convert meeting notes to one plain text line per task. Output only target|title|owner|start|end|hours|deliverable|action. Use + for a new task, #ID for an existing task explicitly mentioned. Dates YYYY-MM-DD. Use hold for removal. Leave unknown fields empty. Preserve input language. Notes:\n"+text);
        const items=parseLines(output);
        if(items.length+lines.length>100) throw Error();
        setLines([...lines,...items.map(r=>({...r,selected:false}))]);
        report(t("AI 제안은 선택하지 않은 상태입니다. 원문과 대조하세요.","AI suggestions are unchecked. Compare with the source."));
      }finally{session.destroy();}
    } catch {report(t("사용 가능한 기기 내 모델이 없습니다. 직접 입력하거나 표를 붙여 넣으세요.","Local model unavailable or invalid output. Paste a table instead."));}
    finally{wait(false);}
  }
  async function submit(reject=false) {
    if (busy || (reject ? !pending || !admin || !reply.trim() : !canApply || !confirm)) return;
    wait(true);report("");
    try {
      const plan={deadline,people,source:source.trim(),reason:reason.trim(),lines:lines.filter((r,i)=>r.selected && !reviewed[i].same)};
      await save(plan,picked,base,record?{id:record.id,reject,reply:reply.trim()}:undefined);
      close(reject?"변경안을 반려했습니다.":team && !admin?"관리자에게 승인을 요청했습니다.":t(picked.length+"건 반영 완료",picked.length+" changes applied"));
    } catch(e) {report((e as Error).message);wait(false);}
  }
  const fields=[
    ["title",t("업무명","Title")],["owner",t("담당자","Owner")],["start",t("시작일","Start")],
    ["end",t("종료일","End")],["estimate",t("시간","Hours")],["output",t("산출물","Deliverable")],
  ] as const;
  const format=t("대상 | 업무명 | 담당자 | 시작일 | 종료일 | 시간 | 산출물 | 조치","Target | Title | Owner | Start | End | Hours | Deliverable | Action");
  const single=!bulk && !record;
  const quick=single && !lines.length;
  function addNote(){
    const memo=note.trim();
    if(!memo || busy || !quick)return;
    setSource(direct);
    setReason(memo);
    setLines([{...blank(),target,title:target==="+"?memo:""}]);
    setNote("");report("");
  }
  const briefing=t("사유와 요청 출처를 남기고 반영할 업무만 선택하세요. 생략한 업무와 빈 필드는 유지합니다.","Record the source and reason, then choose changes. Omitted tasks and blank fields stay intact.");
  const summary=(c:Task)=>[c.title,c.owner||t("미배정","Unassigned"),[c.start,c.end].filter(Boolean).join(" – ")||t("일정 미정","No dates"),c.effort?duration(hours(c.effort)):t("공수 미정","Hours unknown")].join(" · ");
  return <dialog ref={ref} className="rp" aria-labelledby="rpTitle" onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(!busy)close("");}}>
    <header className="rpHead"><strong id="rpTitle">{t("기획 변경","Revise plan")}</strong><button type="button" disabled={busy} onClick={()=>close("")}>{t("닫기","Close")}</button></header>
    <div className="rpBody">
      {revisions.length>0 && <label>변경 요청과 이력<select disabled={busy} value={record?.id??""} onChange={e=>{
        const r=revisions.find(item=>item.id===Number(e.target.value));
        due(r?.deadline??rows.reduce((end,v)=>end>v.end?end:v.end,today));staff(r?.people??Math.max(1,owners?.length??1));
        select(r);setLines(r?.lines??[]);setBase(r?.token??token);setSource(r?.source??"");setReason(r?.reason??"");comment("");ask(false);report("");write("");
      }}><option value="">새 변경안</option>{[...revisions].reverse().map(r=><option key={r.id} value={r.id}>#{r.id} · {{pending:"승인 대기",approved:"반영",rejected:"반려"}[r.status]} · {r.author} · {r.source}</option>)}</select></label>}
      {record && <p>{record.author} · {record.at.slice(0,10)} {record.reviewer && " · 처리 "+record.reviewer+" "+(record.reply||"")}</p>}
      {record && !pending ? <section><b>{source} · {reason} · 목표 {deadline} · {people}명</b>{record.lines.map((r,i)=><p key={i}>{[r.target,r.title,r.owner,r.start,r.end,r.estimate,r.output,r.hold?"보류":""].filter(Boolean).join(" · ")}</p>)}</section> : <>
      {!record && !confirm && !lines.length && <>
        <div className="rpActions rpTabs">
          <button type="button" aria-pressed={!bulk} disabled={busy} onClick={()=>{setBulk(false);report("");}}>{t("한 건","One change")}</button>
          <button type="button" aria-pressed={bulk} disabled={busy} onClick={()=>{setBulk(true);report("");}}>{t("여러 건 · 표와 파일","Table and files")}</button>
          <PlanTutorial en={en} team={team} admin={admin}/>
        </div>
        <details className="rpGuide">
          <summary>{t("어떻게 쓰나요?","Quick guide")}</summary>
          <ol>
            <li>{t("새 일이 생기면 업무명을 한 줄로 적으세요. 메신저나 전화로 받은 요청도 됩니다.","For new work, enter a short task title. A message or call is enough.")}</li>
            <li>{t("기존 일을 바꾸려면 대상을 선택하고 이유를 적은 뒤 달라진 값만 입력하세요. 빈칸은 그대로 유지됩니다.","For existing work, choose a task and enter the reason. Edit only changed fields. Blanks retain their values.")}</li>
            <li>{t("진행률만 바뀌면 WBS에서 바로 수정하세요. 결정 전에는 보류로 바꾸지 마세요. 보류하면 공수 합계에서 빠집니다.","Update progress directly in WBS. Hold excludes work from totals. Wait for a decision before using it.")}</li>
            <li>{team?(admin?"최종 검토 후 승인하면 팀에 반영됩니다.":"승인 요청 후 관리자가 승인하면 팀에 반영됩니다."):t("최종 검토 후 내 초안에 반영합니다. 팀 공유는 별도입니다.","Apply to your draft after review. Sharing is separate.")}</li>
          </ol>
          <small>{t("닫으면 입력 중인 내용은 사라집니다. 바뀐 일이 없으면 작성할 필요가 없습니다.","Unsaved entries are lost on close. No changes? No entry needed.")}</small>
        </details>
      </>}
      {quick ? <fieldset className="rpQuick" disabled={busy}>
        <label>{t("무엇을 바꾸나요?","What is changing?")}
          <select value={target} onChange={e=>targetTask(e.target.value)}>
            <option value="+">{t("새 업무 추가","Add a task")}</option>
            {rows.map(r=><option key={r.id} value={"#"+number(r.id)}>{r.title} · #{number(r.id)}</option>)}
          </select>
        </label>
        <label>{target==="+"?t("새 업무 이름","New task title"):t("변경 이유","Reason for change")}
          <input value={note} maxLength={120} placeholder={target==="+"?t("예) 모바일 로그인 검수","e.g. Test mobile sign-in"):t("예) 고객 요청으로 검수 기간 연장","e.g. Client requested more testing time")}
            onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if(e.key==="Enter" && !e.nativeEvent.isComposing){e.preventDefault();addNote();}}}/>
        </label>
        <small>{target==="+"?t("입력한 한 줄로 변경 사유도 채웁니다. 다음 화면에서 고칠 수 있습니다.","We’ll also use this line as the reason. You can edit it before saving."):t("다음 화면에서 바뀐 날짜·시간·담당자만 고치세요.","Edit only the fields that changed on the next screen.")}</small>
        <div className="rpActions"><button type="button" className="wpPrimary" disabled={!note.trim()} onClick={addNote}>{t("다음","Next")}</button></div>
      </fieldset> : <>
      {single ? <p>{confirm?t("반영할 내용을 마지막으로 확인하세요.","Check the changes before applying."):target==="+"?t("바로 검토하거나 필요한 정보만 추가하세요.","Review now or add optional details."):t("바뀐 값만 입력하세요. 빈칸은 기존 값을 유지합니다.","Only fill changes. Blank fields retain their values.")}</p>:<p>{briefing}</p>}
      <fieldset disabled={busy || confirm || !!record}>
        <Optional fold={single} title={t("출처와 사유","Source and reason")+" · "+source+" · "+reason}>
        <div className="rpPair">
          <label>{t("요청 출처","Source")}<input maxLength={80} value={source} onChange={e=>setSource(e.target.value)} placeholder={t("예) 고객 메일 · REQ-12","e.g. Review 2 · REQ-12")}/></label>
          <label>{t("변경 사유","Reason")}<input maxLength={120} value={reason} onChange={e=>setReason(e.target.value)} placeholder={t("예) 인증 범위 확대","e.g. Expanded sign-in requirements")}/></label>
        </div>
        </Optional>
        {!record && bulk && <>
          <label>{t("요청 메모 또는 변경표","Notes or change table")}<textarea rows={3} value={text} maxLength={60000} onChange={e=>write(e.target.value)} placeholder={format+"\n"+t("+ | 인증 연동 | | | | 16 | 시험 결과서\n보류 #12"," + | Sign-in | | | | 16 | Test report\nhold #12")}/></label>
          <small>{format}<br/>{t("대상은 +, #번호 또는 정확한 업무명입니다. Excel 표를 붙여 넣거나 |로 구분하세요. 한 줄짜리 메모는 신규 후보로만 추가됩니다.","Use +, #ID or an exact title. Paste spreadsheet rows or separate with |. Plain notes become unchecked suggestions.")}</small>
          <div className="rpActions">
            <button disabled={!text.trim()} onClick={()=>load(text)}>{t("변경표 읽기","Read table")}</button>
            <button disabled={lines.length>=100} onClick={()=>setLines([...lines,blank()])}>{t("한 건 추가","Add a row")}</button>
            <label className="rpFile">{t("파일 열기","Open file")}<input type="file" accept={importSheet?".txt,.md,.tsv,.xlsx,.csv":".txt,.md,.tsv"} onChange={async e=>{
              const f=e.target.files?.[0];e.target.value="";if(!f)return;
              wait(true);
              try {if(f.size>3000000)throw Error();const raw=importSheet && /\.(xlsx|csv)$/i.test(f.name)?await importSheet(f):await f.text();if(raw.length>60000)throw Error();write(raw);if(!source)setSource(f.name.slice(0,80));report("");}
              catch {report(t("파일을 읽지 못했습니다. 표를 직접 붙여 넣으세요.","Could not open file. Paste the table."));}
              finally{wait(false);}
            }}/></label>
            {model() && <button disabled={!text.trim()} onClick={suggest}>{t("기기 내 AI로 제안","Suggest with device AI")}</button>}
          </div>
        </>}
      </fieldset>
      </>}
      <datalist id="rpOwners">{(owners??Array.from(new Set(rows.map(r=>r.owner).filter(Boolean)))).map(name=><option key={name} value={name}/>)}</datalist>
      <datalist id="rpTasks"><option value="+">{t("신규","New")}</option>{rows.map(r=><option key={r.id} value={"#"+number(r.id)}>{r.title}</option>)}</datalist>
      {lines.map((line,i)=>{
        const {prior,next,same,error:issue}=reviewed[i];
        if(confirm && (!line.selected || same))return null;
        return <fieldset className="rpRow" disabled={busy || confirm || !!record} key={i} data-active={line.selected}>
          <div className="rpActions">{(!single || !line.selected) && <label><input type="checkbox" checked={line.selected} onChange={e=>patch(i,{selected:e.target.checked})}/>{i+1} · {same?t("유지","Keep"):line.hold?t("보류","Hold"):prior?t("수정","Edit"):t("신규","New")}</label>}
          {bulk && !record && !confirm && <label>{t("대상","Target")}<input list="rpTasks" value={line.target} onChange={e=>patch(i,{target:e.target.value})}/></label>}
          {(bulk || !!prior) && !record && !confirm && <label><input type="checkbox" checked={line.hold} onChange={e=>patch(i,{hold:e.target.checked})}/>{t("보류로 전환","Put on hold")}</label>}
          {!record && !confirm && <button onClick={()=>{if(!bulk){setNote(line.target==="+"?line.title:reason);targetTask(line.target);}setLines(lines.filter((_,k)=>i!==k));report("");}}>{bulk?t("행 빼기","Remove row"):t("다시 입력","Back to entry")}</button>}</div>
          {prior && <small>{t("기존","Before")} · #{number(prior.id)} {summary(prior)} · {prior.progress}%</small>}
          {!confirm && !record && <Optional fold={single && !prior} title={t("업무명·담당자·일정 등 편집","Edit title, owner, dates and more")}><div className="rpFields">{fields.map(([k,label])=><label key={k}>{label}<input list={k==="owner"?"rpOwners":undefined} value={line[k]} placeholder={prior && k!=="output" ? k==="estimate"?String(hours(prior.effort)):prior[k]:""} onChange={e=>patch(i,{[k]:e.target.value})}/></label>)}</div></Optional>}
          {issue ? <strong className="rpIssue">{issue}</strong> : <b>{t("반영안","After")} · {summary(next)} {line.hold && t(" · 보류"," · Hold")} {line.output && " · "+line.output}</b>}
        </fieldset>;
      })}
      {lines.length>0 && <>
        {(!deadline || deadline<today || people<1 || people>999 || !Number.isInteger(people)) && <p role="alert">{t("오늘 이후의 납기와 가용 인원 1~999명을 입력하세요.","Set a target on or after today and 1–999 people.")}</p>}
        <Optional fold={single} title={t("일정과 인력 검토","Schedule and capacity")+" · "+deadline+" · "+people+t("명"," people")}>
        <div className="rpPair"><label>{t("목표 납기","Target date")}<input type="date" min={today} disabled={confirm || !!record} value={deadline} onChange={e=>due(e.target.value)}/></label>
        <label>{t("가용 인원","People available")}<input type="number" min={1} max={999} disabled={confirm || !!record} value={people} onChange={e=>staff(Number(e.target.value))}/></label></div>
        <strong>{t("잔여 공수","Remaining work")} {duration(before.remaining)} → {duration(after.remaining)} · {t("마지막 종료일","Last end date")} {before.finish||"—"} → {after.finish||"—"}</strong>
        <div className="rpCompare">
          <div><b>{t("인력 유지","Keep team")}</b><strong>{after.workdays??"—"}{t(" 근무일"," workdays")}</strong><small>{t("납기까지","Available")} {after.available}{t("일","d")}</small></div>
          <div><b>{t("납기 유지","Keep date")}</b><strong>{after.needed??"—"}{t("명 이상"," people min.")}</strong><small>{after.needed===null?t("가용일 없음","No workdays"):t("추가","Extra")+" "+Math.max(0,after.needed-people)}</small></div>
          <div><b>{t("신규 제외","Defer new work")}</b><strong>{duration(smaller.remaining)}</strong><button disabled={!!record || confirm || busy || !picked.some(c=>!c.prior)} onClick={()=>setLines(lines.map(l=>l.target.trim()==="+"?{...l,selected:false}:l))}>{t("신규 선택 해제","Deselect new")}</button></div>
        </div>
        {canSchedule && <><div className="rpActions">
          <button onClick={()=>suggestDates(false)}>{t("담당자 유지하고 일정 제안","Plan for current owners")}</button>
          <button onClick={()=>suggestDates(true)}>{t("납기 내 가능한 담당자 제안","Find available owners")}</button>
        </div><small>{t("시작·종료일이 비어 있는 신규 업무만 대상입니다. 팀원별 마지막 예정일 다음 평일부터 순서대로 배정하며 종료일 미정인 팀원은 제외합니다.","Only undated new work is scheduled. Start after each member’s last booking. Skip members with unknown end dates.")}</small></>}
        <small>{t("평일 8시간, 균등 분담 시의 최소치입니다. 상위·완료·차단 업무는 제외하며 공수 미정은 합산하지 않습니다. 실제 일정과 인력은 자동 변경되지 않습니다.","Lower bounds at 8h per weekday with evenly split work. Excludes parents, completed and blocked tasks and unknown hours. Dates and assignments are not moved automatically.")}</small>
        </Optional>
        <p>{t("공수 또는 종료일 미정","Missing effort or end")} {after.pending.length} · {t("미배정","Unassigned")} {after.unassigned} · {t("납기 초과","Beyond target")} {after.beyond} · {t("보류·차단","Held or blocked")} {after.held}</p>
        {!!after.overload.length && <p className="rpIssue">{t("가용 시간 초과","Over capacity")} · {after.overload.map(([name,h])=>name+" "+duration(h)).join(", ")}</p>}
        {!!after.downstream.length && <p>{t("영향받는 후속 업무","Affected successors")} · {names(after.downstream)}</p>}
        {after.conflicts.map(({from,to},i)=><p key={i} className="rpIssue">{t("선행 일정 확인","Check dependency")} · #{number(from)} → #{number(to)}</p>)}
      </>}
      {!bulk && !record && !confirm && lines.length>0 && reviewed[0]?.same && <p role="status">{t("아직 달라진 값이 없습니다. 위의 업무에서 바뀐 값만 입력하세요.","No fields changed yet. Update a field above to continue.")}</p>}
      {single && !quick && (!source.trim() || !reason.trim()) && <p role="alert">{t("출처와 사유를 펼쳐 빈 항목을 채우세요.","Expand Source and reason and complete both fields.")}</p>}
      {blocked && <p role="alert">{blocked}</p>}
      {stale && <p role="alert">{t("팀 업무가 바뀌었습니다. 최신 내용에 맞춰 다시 검토하세요.","The team plan changed. Review against the latest copy.")} {!record && <button disabled={busy} onClick={()=>{ask(false);setBase(token);setLines(lines.map(line=>({...line,selected:false})));report("");}}>{t("최신본과 다시 대조","Compare again")}</button>}</p>}
      {record && admin && <label>검토 의견<input disabled={busy} value={reply} maxLength={200} onChange={e=>comment(e.target.value)}/></label>}
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
    {!quick && (!record || (pending && admin)) && <footer className="rpActions">
      <strong>{picked.length}{t("건 선택"," selected")}</strong>
      {record && <button disabled={busy || !reply.trim()} onClick={()=>void submit(true)}>반려</button>}
      {confirm && <button disabled={busy} onClick={()=>ask(false)}>{t("수정으로 돌아가기","Back")}</button>}
      <button className="wpPrimary" disabled={busy || !canApply} onClick={()=>{if(confirm)void submit();else{ask(true);ref.current?.querySelector(".rpBody")?.scrollTo(0,0);}}}>
        {confirm ? team ? admin?"승인하고 팀에 반영":"승인 요청" : t("선택한 변경을 초안에 반영","Apply to local draft") : t("최종 검토","Review changes")}
      </button>
    </footer>}
  </dialog>;
}
