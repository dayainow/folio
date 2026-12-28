import {useEffect,useRef,useState} from "react";
import {memoCalendar} from "./memo-calendar";
import {MemoList,type Memo,type MemoAction} from "./change-memos";
import type {Task} from "./model";
import type {Revision} from "./replan";

type Props={
  memos?:Memo[]; rows:Task[]; revisions?:Revision[]; en?:boolean; today:string;
  team?:boolean;owners?:string[];sharedIds?:Record<number,number>; blocked?:string;
  changeMemo:(action:MemoAction)=>Promise<void>; openTask:(task:Task)=>void;
  close:()=>void; request:(revision:Revision)=>void; reviewMemo:(memo:Memo,target?:string)=>boolean;
};

export function TodayChecks({team,owners,memos=[],rows,revisions=[],en,today,sharedIds,blocked,changeMemo,openTask,close,request,reviewMemo}:Props){
  const t=(ko:string,english:string)=>en?english:ko;
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close();},[]);
  const [busy,wait]=useState(false);
  const [error,report]=useState("");
  const [feedback,notice]=useState("");
  const [limit,more]=useState(4);
  const [requests,expand]=useState(4);
  const number=(id:number)=>sharedIds?.[id]??id;
  const pending=revisions.filter(r=>r.status==="pending");
  const submitted=new Set(pending.map(r=>r.memo?.id));
  const {current:notes,future}=memoCalendar(memos,submitted,today);
  const members=owners??Array.from(new Set(rows.map(t=>t.owner).filter(Boolean)));
  const [later,showLater]=useState(false);
  function list(items:Memo[]){
    return <MemoList inline memos={items} owners={members} {...{rows,revisions,en,number,change,open,today,team}} reviewMemo={(m,target)=>{
      if(!reviewMemo(m,target))report(t("한 건 초안이 있습니다. 기획 변경에서 먼저 마무리해 주세요.","Finish your single change draft in Revise plan first."));
    }}/>;
  }
  const late=(task:Task)=>!!task.end && task.end<today;
  const tasks=rows.filter(r=>r.status!=="Done" && (late(r) || r.status==="Review"))
    .sort((a,b)=>(a.end||"9999").localeCompare(b.end||"9999") || a.id-b.id);
  const overdue=tasks.filter(late).length;
  const open=(task:Task)=>{close();openTask(task);};
  async function change(action:MemoAction){
    if(busy || blocked)return false;
    wait(true);report("");notice("");
    try{
      await changeMemo(action);
      if(action.action==="followup"){
        notice(action.on?t(action.on+"에 다시 확인합니다.","Follow up on "+action.on+"."):t("확인일을 해제했습니다.","Follow-up cleared."));
        if(future.length===1 && future[0].id===action.id && (!action.on || action.on<=today))showLater(false);
      }else notice(action.action==="link"?t("업무에 메모를 연결했습니다.","Note linked."):t("처리한 메모로 옮겼습니다.","Note marked reviewed."));
      return true;
    }catch(e){report((e as Error).message);return false;}
    finally{wait(false);}
  }
  const title=t("오늘 확인할 일","Today’s checks");
  return <dialog className="rp rpToday" ref={dialog} aria-label={title} onKeyDown={e=>e.stopPropagation()}
    onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header className="rpHead"><strong>{title}</strong><button disabled={busy} onClick={close}>{t("닫기","Close")}</button></header>
    <div className="rpBody">
      {!notes.length && !pending.length && !tasks.length?<p>{t("지금 확인할 항목이 없습니다.","You’re all caught up.")}</p>:<>
        <p className="rpCounts">{[t("지연 ","Overdue ")+overdue,t("검토 ","In review ")+tasks.filter(r=>r.status==="Review").length,
          revisions.length?t("승인 대기 ","Pending approval ")+pending.length:"",t("미결 메모 ","Open notes ")+notes.length].filter(Boolean).join(" · ")}</p>
        {!!pending.length && <fieldset disabled={busy}>
          <strong>{t("승인 대기","Pending approval")}</strong>
          {pending.slice(0,requests).map(r=><button className="rpCheck" key={r.id} onClick={()=>request(r)}>
            <small>#{r.id} · {r.author}</small>{r.reason}</button>)}
          {pending.length>requests && <button onClick={()=>expand(requests+6)}>{t("요청 더 보기","More requests")}</button>}
        </fieldset>}
        {!!tasks.length && <fieldset disabled={busy}>
          <strong>{t("지연 및 검토 업무","Overdue and in review")}</strong>
          {tasks.slice(0,limit).map(r=><button className="rpCheck" key={r.id} onClick={()=>open(r)}>
            <small>{late(r) && <b className="rpIssue">{t("지연 ","Overdue ")}{Math.round((Date.parse(today)-Date.parse(r.end))/86400000)}{t("일","d")} · </b>}
            {[r.status==="Review" && t("검토 대기","In review"),r.end,r.owner].filter(Boolean).join(" · ")}</small>
            #{number(r.id)} · {r.title}</button>)}
          {tasks.length>limit && <button onClick={()=>more(limit+6)}>{t("업무 더 보기","More tasks")}</button>}
        </fieldset>}
        {!!notes.length && <fieldset disabled={busy || !!blocked}>
          <strong>{t("미결 메모","Open notes")}</strong>
          {list(notes)}
        </fieldset>}
      </>}
      {!!future.length && <fieldset disabled={busy || !!blocked}>
        <button type="button" className="rpFuture" aria-expanded={later} onClick={()=>showLater(!later)}>
          {t("확인 예정 ","Scheduled ")}{future.length} · {later?t("접기","Hide"):t("보기","Show")}</button>
        {later && list(future)}
      </fieldset>}
    </div>
    {(blocked || error || feedback) && <footer role={blocked || error?"alert":"status"}>{blocked || error || feedback}</footer>}
  </dialog>;
}
