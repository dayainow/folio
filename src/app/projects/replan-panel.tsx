import {PlanOptions} from "./plan-options-view";
import {PlanEffects} from "./plan-effects-view";
import {TodayChecks} from "./today-checks";
import {BatchNotes} from "./batch-notes";
import {captureTargets, compareTargets, draftKey, readPlanDraft, taskIndex, writePlanDraft, type PlanDraft} from "./plan-draft";
import {RelatedTasks} from "./memo-related";
import {MemoList,type Memo,type MemoAction} from "./change-memos";
import {PlanTutorial} from "./plan-tutorial";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { iso, hours, statuses, type Task } from "./model";
import { blank, impact, parseLines, review, type Plan, type Revision, type Line, type Change, type Link } from "./replan";
import "./replan.css";

type Props = {
  draftScope:string; rows:Task[]; links:Link[]; today:string; en?:boolean; token:string; owners?:string[];
  sharedIds?:Record<number,number>; team?:boolean; admin?:boolean; blocked?:string; revisions?:Revision[];
  memos?:Memo[]; changeMemo:(action:MemoAction)=>Promise<void>; openTask:(task:Task)=>void; preview?:boolean;
  save:(plan:Plan,changes:Change[],token:string,decision?:{id:number;reject:boolean;reply:string})=>Promise<void>;
  importSheet?:(file:File)=>Promise<string>;
};
type LocalModel = {availability:()=>Promise<string>;create:()=>Promise<{prompt:(text:string)=>Promise<string>;destroy:()=>void}>};
const model=()=> (globalThis as typeof globalThis & {LanguageModel?:LocalModel}).LanguageModel;

function Optional({fold,title,children}:{fold:boolean;title:string;children:import("react").ReactNode}){
  return fold?<details className="rpOptional"><summary>{title}</summary>{children}</details>:<>{children}</>;
}

function memoLine(text:string,target="+"):Line{
  return {...blank(),target,title:target==="+"?text:""};
}

type View={bulk:boolean; startMemo?:Memo; memoTarget?:string; record?:Revision; reset?:boolean};

// A project may stay open overnight. Refresh on focus and at most a minute
// after the day changes, including when the project itself has no edits.
function watchDay(refresh:()=>void){
  const timer=window.setInterval(refresh,60000);
  window.addEventListener("focus",refresh);
  return ()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);};
}
export function ReplanButton(props:Props) {
  const today=useSyncExternalStore(watchDay,()=>iso(new Date()),()=>props.today);
  const [daily,setDaily]=useState(false);
  const [view,switchTo]=useState<View>();
  function begin(){
    const one=readPlanDraft(draftKey(props.draftScope,false));
    const table=readPlanDraft(draftKey(props.draftScope,true));
    switchTo({bulk:!!table && (!one || table.at>one.at)});
    setMessage("");
  }
  const [message,setMessage]=useState("");
  const count=props.revisions?.filter(r=>r.status==="pending").length;
  const openNotes=props.memos?.filter(m=>m.status==="open").length;
  return <>
    <button type="button" className="rpTrigger" onClick={begin}>
      {props.en?"Revise plan":"기획 변경"}{count?" · 승인 "+count:""}{openNotes?" · "+(props.en?"Notes ":"메모 ")+openNotes:""}
    </button>
    <button type="button" className="rpTodayButton" onClick={()=>{setMessage("");setDaily(true);}}>{props.en?"Today’s checks":"오늘 확인할 일"}</button>
    {daily && <TodayChecks {...props} today={today} close={()=>setDaily(false)}
      request={record=>{setDaily(false);switchTo({bulk:false,record});}}
      reviewMemo={(startMemo,memoTarget)=>{
        const draft=readPlanDraft(draftKey(props.draftScope,false));
        if(draft && (draft.lines.length || draft.target!=="+"))return false;
        setDaily(false);switchTo({bulk:false,startMemo,memoTarget});return true;
      }}/>}
    {message && <span role="status" className="rpNotice">{message}</span>}
    {view && <Panel {...props} today={today} key={JSON.stringify([props.draftScope,view.bulk,view.record?.id,view.reset])}
      view={view} switchTo={switchTo} close={msg=>{setMessage(msg);switchTo(undefined);}}/>}
  </>;
}

function Panel({draftScope,view,switchTo,rows,sharedIds,links,today,en,owners,token,team,admin,blocked,revisions=[],memos=[],changeMemo,openTask,preview,save,importSheet,close}:Props & {view:View;switchTo:(next:View)=>void;close:(msg:string)=>void}) {
  const t=(ko:string,english:string)=>en?english:ko;
  const input=useRef<HTMLInputElement>(null);
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current!;el.showModal();if(window.innerWidth>620)input.current?.focus();return ()=>el.close();},[]);
  const {bulk,record,startMemo}=view;
  const storageKey=draftKey(draftScope,bulk);
  const [restored]=useState(()=>record?undefined:readPlanDraft(storageKey));
  const [base,setBase]=useState(record?.token??restored?.base??token);
  const [lines,setLines]=useState<Line[]>(startMemo?[memoLine(startMemo.text,view.memoTarget)]:record?.lines??restored?.lines??[]);
  const [target,targetTask]=useState(view.memoTarget??restored?.target??"+");
  const [note,setNote]=useState(restored?.note??"");
  const [fromMemo,setFromMemo]=useState<PlanDraft["memo"]>(startMemo?{id:startMemo.id,version:startMemo.version}:restored?.memo);
  const [batch,paste]=useState<string>();
  const [feedback,notice]=useState("");
  const direct=t("직접 입력","Manual entry");
  const [source,setSource]=useState(startMemo?t("변경 메모","Change note")+" #"+startMemo.id:record?.source??restored?.source??"");
  const [reason,setReason]=useState(startMemo?.text??record?.reason??restored?.reason??"");
  const [text,write]=useState(restored?.text??"");
  const [error,report]=useState("");
  const [busy,wait]=useState(false);
  const [confirm,ask]=useState(false);
  const [discard,setDiscard]=useState(false);
  const [temporary,setTemporary]=useState(false);
  const [reply,comment]=useState("");
  const [defaults]=useState(()=>({
    people:Math.max(1,owners?.length ?? new Set(rows.map(r=>r.owner).filter(Boolean)).size),
    deadline:rows.reduce((end,r)=>end>r.end?end:r.end,today)
  }));
  const [people,staff]=useState(record?.people??restored?.people??defaults.people);
  const [deadline,due]=useState(record?.deadline??restored?.deadline??defaults.deadline);
  const current=useMemo(()=>taskIndex(rows,sharedIds),[rows,sharedIds]);
  const [baseline,setBaseline]=useState(()=>{
    const start=new Map(current);
    for(const [key,value] of restored?.before??[])start.set(key,value);
    return start;
  });
  const beforeTargets=useMemo(()=>captureTargets([target,...lines.map(l=>l.target)],baseline),[target,lines,baseline]);
  const differences=compareTargets(beforeTargets,current);
  const missingTarget=differences.some(({old,now})=>!now || old.id!==now.id);
  const hasDraft=!record && !!(lines.length || note.trim() || target!=="+" ||
    (bulk && (source.trim() || reason.trim() || text.trim() || people!==defaults.people || deadline!==defaults.deadline)));
  const outdatedMemo=!!fromMemo && (!memos.some(m=>m.id===fromMemo.id && m.version===fromMemo.version && m.status==="open") ||
    revisions.some(r=>r.memo?.id===fromMemo.id && r.status==="pending"));
  // Review decisions and final confirmation never become part of a personal draft.
  useLayoutEffect(()=>{
    if(record)return;
    const stored=writePlanDraft(storageKey,hasDraft?{
      base,lines,target,note,memo:fromMemo,source,reason,text,people,deadline,before:beforeTargets
    }:null);
    if(temporary===stored)queueMicrotask(()=>setTemporary(!stored));
  },[record,storageKey,hasDraft,base,lines,target,note,fromMemo,source,reason,text,people,deadline,beforeTargets,temporary]);
  function reset(){
    writePlanDraft(storageKey,null);
    switchTo({bulk,reset:!view.reset});
  }
  const reviewed=review(rows,lines,!!en,owners,sharedIds);
  const picked=reviewed.filter((r,i)=>lines[i].selected && !r.same && !r.error);
  const invalid=reviewed.some((r,i)=>lines[i].selected && !!r.error);
  // Unrelated updates are already included in the live impact preview.
  // Once the user reviews, pin that version until the last click.
  const stale=((!!record || confirm) && base!==token) || differences.length>0;
  const pending=record?.status==="pending" && revisions.some(r=>r.id===record.id && r.status==="pending");
  const canApply=(!record || (pending && admin)) && !stale && !outdatedMemo && !blocked && picked.length>0 && !invalid &&
    !!reason.trim() && !!source.trim() && !!deadline && deadline>=today && Number.isInteger(people) && people>0 && people<=999;
  const before=impact(rows,[],links,today,deadline,people);
  const after=impact(rows,picked,links,today,deadline,people);
  const duration=(n:number)=>Number(n.toFixed(1))+"h";
  const number=(id:number)=>sharedIds?.[id]??id;
  const members=owners??Array.from(new Set(rows.map(r=>r.owner).filter(Boolean)));
  const deferred=lines.filter(line=>line.deferred && !line.selected);
  const canCompare=!record && !confirm && !busy && !invalid && !blocked && !stale && !outdatedMemo &&
    !!deadline && deadline>=today && Number.isInteger(people) && people>=1 && people<=999;
  const names=(ids:number[])=>ids.map(id=>"#"+number(id)+" "+(rows.find(r=>r.id===id)?.title??"")).join(", ");
  function patch(i:number,values:Partial<Line>) {
    setLines(lines.map((r,k)=>{
      if(i!==k)return r;
      const next={...r,...values};
      if(next.selected)delete next.deferred;
      return next;
    }));ask(false);report("");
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
      const plan={...(fromMemo && {memo:{id:fromMemo.id,version:fromMemo.version}}),deadline,people,source:source.trim(),reason:reason.trim(),lines:lines.filter((r,i)=>r.selected && !reviewed[i].same)};
      await save(plan,picked,base,record?{id:record.id,reject,reply:reply.trim()}:undefined);
      if(!record){
        // Processing a saved memo must not discard a separate line still in the input.
        const unsent=bulk?text.trim():fromMemo && note.trim();
        writePlanDraft(storageKey,unsent || deferred.length?{
          base:token,target:"+",lines:deferred,before:captureTargets(deferred.map(line=>line.target),current),people,deadline,
          source:bulk?source:"",reason:bulk?reason:"",text, note
        }:null);
      }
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
  function addNote(saved?:Memo,memoTarget?:string){
    const memo=saved?.text??note.trim();
    if(!memo || busy || !quick)return;
    if(saved && target!=="+" && note.trim()){
      report(t("작성 중인 변경 이유를 먼저 마무리해 주세요.","Finish the current change reason first."));return;
    }
    const dest=memoTarget??(saved?"+":target);
    setFromMemo(saved?{id:saved.id,version:saved.version}:undefined);
    setSource(saved?t("변경 메모","Change note")+" #"+saved.id:direct);
    setReason(memo);targetTask(dest);
    setLines([memoLine(memo,dest)]);
    if(!saved)setNote("");
    notice("");report("");
    ref.current?.querySelector(".rpBody")?.scrollTo(0,0);
  }
  async function updateMemo(action:MemoAction){
    if(busy || blocked)return false;
    wait(true);report("");notice("");
    try {
      await changeMemo(action);
      if(action.action==="add" || action.action==="add-linked"){
        setNote("");
        requestAnimationFrame(()=>input.current?.focus());
      }
      if(action.action==="batch"){
        paste(undefined);
        notice(t("미결 메모 "+action.texts.length+"건을 저장했습니다.",action.texts.length+" open notes saved."));
        return true;
      }
      if(action.action==="followup"){
        notice(action.on?t(action.on+"에 다시 확인합니다.","Follow up on "+action.on+"."):t("확인일을 해제했습니다.","Follow-up cleared."));
        return true;
      }
      notice({
        "add-linked":t("메모만 연결했습니다. 처리한 메모에서 확인하세요.","Linked without changing the task. See Handled notes."),
        add:t("미결 메모로 저장했습니다.","Saved as an open note."),
        link:t("기존 업무에 연결했습니다. 업무 내용은 그대로입니다.","Linked. The task is unchanged."),
        close:t("처리한 메모로 옮겼습니다.","Moved to handled notes."),
        reopen:t("미결 메모로 되돌렸습니다.","Reopened.")
      }[action.action]);
      return true;
    }catch(e){report((e as Error).message);return false;}
    finally{wait(false);}
  }
  const briefing=t("사유와 요청 출처를 남기고 반영할 업무만 선택하세요. 생략한 업무와 빈 필드는 유지합니다.","Record the source and reason, then choose changes. Omitted tasks and blank fields stay intact.");
  const summary=(c:Task)=>[c.title,c.owner||t("미배정","Unassigned"),[c.start,c.end].filter(Boolean).join(" – ")||t("일정 미정","No dates"),c.effort?duration(hours(c.effort)):t("공수 미정","Hours unknown")].join(" · ");
  return <dialog ref={ref} className="rp" aria-labelledby="rpTitle" onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(!busy)close("");}}>
    <header className="rpHead"><strong id="rpTitle">{t("기획 변경","Revise plan")}</strong><button type="button" disabled={busy} onClick={()=>close("")}>{t("닫기","Close")}</button></header>
    <div className="rpBody">
      {batch===undefined && revisions.length>0 && <label className="memoSelect">변경 요청과 이력<select disabled={busy} value={record?.id??""} onChange={e=>{
        const r=revisions.find(item=>item.id===Number(e.target.value));
        switchTo({bulk,record:r});
      }}><option value="">새 변경안</option>{[...revisions].reverse().map(r=><option key={r.id} value={r.id}>#{r.id} · {{pending:"승인 대기",approved:"반영",rejected:"반려"}[r.status]} · {r.author} · {r.source}</option>)}</select></label>}
      {record && <p>{record.author} · {record.at.slice(0,10)} {record.reviewer && " · 처리 "+record.reviewer+" "+(record.reply||"")}</p>}
      {record && !pending ? <section><b>{source} · {reason} · 목표 {deadline} · {people}명</b>{record.lines.map((r,i)=><p key={i}>{[r.target,r.title,r.owner,r.start,r.end,r.estimate,r.output,r.hold?"보류":""].filter(Boolean).join(" · ")}</p>)}</section> : <>
      {batch===undefined && !record && !confirm && <>
        <div className="rpActions rpTabs">
          <button type="button" aria-pressed={!bulk} disabled={busy} onClick={()=>bulk && switchTo({bulk:false})}>{t("한 건","One change")}</button>
          <button type="button" aria-pressed={bulk} disabled={busy} onClick={()=>!bulk && switchTo({bulk:true})}>{t("여러 건 · 표와 파일","Table and files")}</button>
          <PlanTutorial en={en} team={team} admin={admin}/>
        </div>
      </>}
      {batch===undefined && hasDraft && <div className="rpDraft">
        {discard?<><span>{t("작성 중인 변경안을 지울까요?","Discard this draft?")}</span>
          <button type="button" onClick={()=>setDiscard(false)}>{t("취소","Cancel")}</button>
          <button type="button" disabled={busy} onClick={reset}>{t("지우기","Discard")}</button></>:
          <><span role="status">{temporary?t("저장 공간을 사용할 수 없어 새로고침하면 사라집니다.","Storage unavailable. Reloading will lose this draft."):
            restored?t("작성하던 변경안을 불러왔습니다.","Draft restored."):preview?t("이 화면에서만 임시 저장","Saved on this page only"):t("이 탭에 임시 저장됨","Saved in this tab")}</span>
          <button type="button" disabled={busy} onClick={()=>setDiscard(true)}>{t("초안 지우기","Clear draft")}</button></>}
      </div>}
      {!record && !quick && (!deadline || deadline<today) && <p role="alert">{t("목표 납기를 오늘 이후로 다시 선택하세요.","Select today or later as the target date.")}</p>}
      {outdatedMemo && <p role="alert">{t("다른 사람이 이 메모를 처리했습니다. 다시 입력을 눌러 메모를 확인하세요.","This note has changed. Return to entry to check its status.")}</p>}
      {stale && <section className="rpRecheck" role="alert">
        <strong>{t("업무가 바뀌었습니다. 최신 내용을 확인하세요.","The plan changed. Review the latest values.")}</strong>
        {differences.map(({key,old,now,fields:changed})=><div key={key}>
          <b>#{number(old.id)} · {old.title}</b>
          {!now || now.id!==old.id?<p>{t("원래 업무를 찾을 수 없습니다. 대상을 다시 선택하세요.","Original task unavailable. Check the target.")}</p>:
            changed.length?changed.map(field=>{
              const labels={title:t("업무명","Title"),owner:t("담당자","Owner"),start:t("시작일","Start"),end:t("종료일","End"),
                effort:t("시간","Hours"),progress:t("진행률","Progress"),status:t("상태","Status")};
              const value=(v:string|number)=>field==="effort" && v?hours(String(v))+"h":field==="progress"?v+"%":field==="status" && !en?statuses[String(v)]??v:v||"—";
              const line=lines.find(l=>l.target.trim()===key);
              const mine=!line?"":field==="effort"?line.estimate && line.estimate+"h":
                field==="progress" || field==="status"?"":line[field];
              return <p key={field}>{labels[field]} · {value(old[field])} → {value(now[field])}
                {mine && <b> · {t("내 입력","My edit")} {mine}</b>}</p>;
            }):<p>{t("업무 상세가 수정됐습니다.","Task details changed.")}</p>}
        </div>)}
        {!record && !missingTarget && <button disabled={busy} onClick={()=>{ask(false);setBase(token);setBaseline(current);report("");}}>
          {t("입력 유지하고 다시 검토","Keep my edits and review")}</button>}
      </section>}
      {quick ? <fieldset className="rpQuick" disabled={busy}>
        {batch!==undefined?<BatchNotes initial={batch} memos={memos} team={team} en={en} blocked={blocked}
          save={texts=>updateMemo({action:"batch",texts})} cancel={()=>{paste(undefined);report("");}}/>:<>
        <label className="memoSelect">{t("무엇을 바꾸나요?","What is changing?")}
          <select value={target} onChange={e=>{targetTask(e.target.value);notice("");report("");}}>
            {missingTarget && <option disabled value={target}>{t("업무를 다시 선택하세요.","Select a task again.")}</option>}
            <option value="+">{t("새 업무 추가","Add a task")}</option>
            {rows.filter(r=>!missingTarget || target!=="#"+number(r.id)).map(r=><option key={r.id} value={"#"+number(r.id)}>{r.title} · #{number(r.id)}</option>)}
          </select>
        </label>
        <label>{target==="+"?t("새 업무 이름 또는 변경 메모","New task title or note"):t("변경 이유","Reason for change")}
          <input ref={input} onPaste={e=>{
            const raw=e.clipboardData.getData("text/plain");
            if(target==="+" && /[\r\n]/.test(raw.trim())){
              e.preventDefault();paste(raw);notice("");report("");
            }
          }} value={note} maxLength={120} placeholder={target==="+"?t("예) 모바일 로그인 검수","e.g. Test mobile sign-in"):t("예) 고객 요청으로 검수 기간 연장","e.g. Client requested more testing time")}
            onChange={e=>{setNote(e.target.value);notice("");report("");}} onKeyDown={e=>{if(e.key==="Enter" && !e.nativeEvent.isComposing){e.preventDefault();addNote();}}}/>
        </label>
        {target==="+" && !!note.trim() && <RelatedTasks text={note} rows={rows} number={number} en={en} disabled={busy || !!blocked}
          link={task=>void updateMemo({action:"add-linked",text:note.trim(),taskId:task.id,taskVersion:task.version})}
          edit={task=>addNote(undefined,"#"+number(task.id))}/>}
        <small>{target==="+"?t("새 업무를 만들 때는 다음을 누르세요.","Choose Next to create a new task."):t("다음 화면에서 바뀐 날짜·시간·담당자만 고치세요.","Edit only the fields that changed on the next screen.")}</small>
        <div className="rpActions memoEntry">
          {target==="+" && <>
            <small>{team?"팀 메모":preview?t("이 탭에서만","This tab only"):t("이 브라우저에만","This browser only")}</small>
            <button type="button" onClick={()=>{paste("");notice("");report("");}}>{t("여러 줄 붙여넣기","Paste multiple lines")}</button>
            <button type="button" disabled={!note.trim() || !!blocked} onClick={()=>void updateMemo({action:"add",text:note.trim()})}>{t("메모로 저장","Save as note")}</button>
          </>}
          <button type="button" className="wpPrimary" disabled={!note.trim() || missingTarget} onClick={()=>addNote()}>{t("다음","Next")}</button>
        </div>
        </>}
        {feedback && <p className="memoNotice" role="status">{feedback}</p>}
        {error && <p role="alert">{error}</p>}
        {batch===undefined && !!memos.length && <MemoList key={memos.length} owners={members} {...{memos,rows,revisions,en,number,today,team}} change={updateMemo} reviewMemo={addNote}
          open={task=>{close("");openTask(task);}}/>}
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
      {!!picked.length && !stale && (!record || pending) && <PlanEffects {...{rows,picked,links,en,number,deadline}} downstream={after.downstream} delta={after.remaining-before.remaining}/>}
      {canCompare && (!!picked.length || !!deferred.length) && <PlanOptions
        {...{rows,lines,reviewed,links,members,today,deadline,people,en}}
        change={next=>{setLines(next);report("");}}/>}
      {!!deferred.length && <small>{t("연기한 변경 "+deferred.length+"건은 이번 반영에서 제외하고 이 탭에 남깁니다.",
        deferred.length+" deferred changes stay in this tab and will not be submitted.")}</small>}
      {lines.map((line,i)=>{
        const {prior,next,same,error:issue}=reviewed[i];
        if(confirm && (!line.selected || same))return null;
        return <fieldset className="rpRow" disabled={busy || confirm || !!record} key={i} data-active={line.selected}>
          <div className="rpActions">{(!single || !line.selected) && <label><input type="checkbox" checked={line.selected} onChange={e=>patch(i,{selected:e.target.checked})}/>{i+1} · {same?t("유지","Keep"):line.hold?t("보류","Hold"):prior?t("수정","Edit"):t("신규","New")}</label>}
          {bulk && !record && !confirm && <label>{t("대상","Target")}<input list="rpTasks" value={line.target} onChange={e=>patch(i,{target:e.target.value})}/></label>}
          {(bulk || !!prior) && !record && !confirm && <label><input type="checkbox" checked={line.hold} onChange={e=>patch(i,{hold:e.target.checked})}/>{t("보류로 전환","Put on hold")}</label>}
          {!record && !confirm && <button onClick={()=>{if(!bulk){if(!fromMemo)setNote(line.target==="+"?line.title:reason);setFromMemo(undefined);targetTask(fromMemo?"+":line.target);}setLines(lines.filter((_,k)=>i!==k));report("");}}>{bulk?t("행 빼기","Remove row"):t("다시 입력","Back to entry")}</button>}</div>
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
        <div className="rpActions">
          <span>{t("인력 유지","Keep team")} · {after.workdays??"—"}{t(" 근무일"," workdays")}</span>
          <span>{t("납기 유지","Keep date")} · {after.needed??"—"}{t("명 이상"," people min.")}</span>
          {bulk && !record && !confirm && picked.some(c=>!c.prior) &&
            <button type="button" disabled={busy} onClick={()=>setLines(lines.map(l=>l.target.trim()==="+"?{...l,selected:false}:l))}>{t("신규 선택 해제","Deselect new")}</button>}
        </div>
        <small>{t("평일 8시간, 균등 분담 시의 최소치입니다. 상위·완료·차단 업무는 제외하며 공수 미정은 합산하지 않습니다. 실제 일정과 인력은 자동 변경되지 않습니다.","Lower bounds at 8h per weekday with evenly split work. Excludes parents, completed and blocked tasks and unknown hours. Dates and assignments are not moved automatically.")}</small>
        </Optional>
        <p>{t("공수 또는 종료일 미정","Missing effort or end")} {after.pending.length} · {t("미배정","Unassigned")} {after.unassigned} · {t("납기 초과","Beyond target")} {after.beyond} · {t("보류·차단","Held or blocked")} {after.held}</p>
        {!!after.overload.length && <p className="rpIssue">{t("가용 시간 초과","Over capacity")} · {after.overload.map(([name,h])=>name+" "+duration(h)).join(", ")}</p>}
        {!!after.downstream.length && <details className="rpConnections">
          <summary>{t("연결된 후속 업무 전체","All linked successors")} · {after.downstream.length}</summary>
          <p>{names(after.downstream)}</p>
        </details>}
        {after.conflicts.map(({from,to},i)=><p key={i} className="rpIssue">{t("선행 일정 확인","Check dependency")} · #{number(from)} → #{number(to)}</p>)}
      </>}
      {!bulk && !record && !confirm && lines.length>0 && reviewed[0]?.same && <p role="status">{t("아직 달라진 값이 없습니다. 위의 업무에서 바뀐 값만 입력하세요.","No fields changed yet. Update a field above to continue.")}</p>}
      {single && !quick && (!source.trim() || !reason.trim()) && <p role="alert">{t("출처와 사유를 펼쳐 빈 항목을 채우세요.","Expand Source and reason and complete both fields.")}</p>}
      {blocked && <p role="alert">{blocked}</p>}
      {record && admin && <label>검토 의견<input disabled={busy} value={reply} maxLength={200} onChange={e=>comment(e.target.value)}/></label>}
      </>}
      {batch===undefined && !record && !confirm && !lines.length &&
        <details className="rpGuide">
          <summary>{t("어떻게 쓰나요?","Quick guide")}</summary>
          <ol>
            <li>{t("대화를 여러 줄 붙여넣고 필요한 줄만 선택하세요. 저장한 메모는 WBS의 오늘 확인할 일에서 처리할 수 있습니다.","Paste several lines and select what to save. Follow up in Today’s checks on the WBS.")}</li>
            <li>{t("납기가 빠듯하면 일정 대안 비교에서 담당자와 종료일을 확인하세요. 변경안에 적용한 뒤 최종 검토하세요. 연기한 항목은 이 탭에서 다시 선택할 수 있습니다.","Use Compare schedule options to check owners and dates. Apply to the draft, then review. Reselect deferred edits in this tab.")}</li>
            <li>{t("답을 기다릴 때는 메모의 다시 확인에서 날짜를 고르세요. 그날 오늘 확인할 일에 돌아옵니다.","Waiting for an answer? Use Follow up to return a note to Today’s checks on the chosen date.")}</li>
            <li>{t("기존 업무 선택에서 메모만 연결하거나 수정안을 작성하세요. 메모가 변경 이유로 채워집니다.","Choose task lets you link a note or propose an edit. The note becomes the reason.")}</li>
            <li>{t("새 일이 생기면 업무명을 한 줄로 적으세요. 메신저나 전화로 받은 요청도 됩니다.","For new work, enter a short task title. A message or call is enough.")}</li>
            <li>{t("기존 일을 바꾸려면 대상을 선택하고 이유를 적은 뒤 달라진 값만 입력하세요. 빈칸은 그대로 유지됩니다.","For existing work, choose a task and enter the reason. Edit only changed fields. Blanks retain their values.")}</li>
            <li>{t("진행률만 바뀌면 WBS에서 바로 수정하세요. 결정 전에는 보류로 바꾸지 마세요. 보류하면 공수 합계에서 빠집니다.","Update progress directly in WBS. Hold excludes work from totals. Wait for a decision before using it.")}</li>
            <li>{team?(admin?"최종 검토 후 승인하면 팀에 반영됩니다.":"승인 요청 후 관리자가 승인하면 팀에 반영됩니다."):t("최종 검토 후 내 초안에 반영합니다. 팀 공유는 별도입니다.","Apply to your draft after review. Sharing is separate.")}</li>
          </ol>
          <small>{t("기획 변경 창을 닫아도 이 탭에서 이어 쓸 수 있습니다. 바뀐 일이 없으면 작성할 필요가 없습니다.","Close and reopen in this tab to resume. No changes? No entry needed.")}</small>
        </details>}
      {!quick && error && <p role="alert">{error}</p>}
    </div>
    {!quick && (!record || (pending && admin)) && <footer className="rpActions">
      <strong>{picked.length}{t("건 선택"," selected")}</strong>
      {record && <button disabled={busy || !reply.trim()} onClick={()=>void submit(true)}>반려</button>}
      {confirm && <button disabled={busy} onClick={()=>ask(false)}>{t("수정으로 돌아가기","Back")}</button>}
      <button className="wpPrimary" disabled={busy || !canApply} onClick={()=>{if(confirm)void submit();else{setBase(token);ask(true);ref.current?.querySelector(".rpBody")?.scrollTo(0,0);}}}>
        {confirm ? team ? admin?"승인하고 팀에 반영":"승인 요청" : t("선택한 변경을 초안에 반영","Apply to local draft") : t("최종 검토","Review changes")}
      </button>
    </footer>}
  </dialog>;
}
