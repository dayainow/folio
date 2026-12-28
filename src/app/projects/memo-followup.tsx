import {useState} from "react";
import type {Memo,MemoAction} from "./change-memos";

type Props={
  memo:Memo;today:string;owners:string[];team?:boolean;en?:boolean;
  change:(action:MemoAction)=>Promise<boolean>;
};
export function MemoFollowup({memo,today,owners,team,en,change}:Props){
  const t=(ko:string,english:string)=>en?english:ko;
  const [expanded,toggle]=useState(false);
  const [owner,assign]=useState(memo.followup?.owner??"");
  const [date,pick]=useState(memo.followup?.on??"");
  const due=memo.followup?.on;
  const later=(n:number)=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
  const when=!due?t("다시 확인","Follow up"):due===today?t("오늘 확인","Due today"):
    due<today?t("확인일 지남 · ","Past due · ")+due:due+t(" 확인"," follow-up");
  function reset(){
    assign(memo.followup?.owner??"");pick(due??"");toggle(false);
  }
  async function save(on:string){
    if(await change({action:"followup",id:memo.id,version:memo.version,on,owner:on?owner:""}))toggle(false);
  }
  return <div className="memoWhen">
    <button type="button" className="memoDate" aria-expanded={expanded}
      data-due={!!due && due<=today} onClick={event=>{
        if(expanded)return reset();
        toggle(true);
        const item=event.currentTarget.closest(".memoItem");
        requestAnimationFrame(()=>item?.scrollIntoView({block:"start"}));
      }}>
      {[when,memo.followup?.owner].filter(Boolean).join(" · ")}</button>
    {expanded && <div className="memoSchedule">
      <small>{team?"팀 모두에게 같은 날 다시 표시됩니다.":
        t("오늘 목록에 다시 표시할 날을 고르세요.","Choose when this note returns to Today’s checks.")}</small>
      {!!owners.length && <label>{t("확인 담당 (선택)","Follow-up owner (optional)")}
        <select value={owner} onChange={e=>assign(e.target.value)}>
          <option value="">{t("지정 안 함","Unassigned")}</option>
          {owner && !owners.includes(owner) && <option disabled value={owner}>{owner}</option>}
          {owners.map(o=><option key={o} value={o}>{o}</option>)}
        </select>
      </label>}
      <div className="rpActions">
        <button type="button" onClick={()=>void save(later(1))}>{t("내일","Tomorrow")}</button>
        <button type="button" onClick={()=>void save(later(7))}>{t("일주일 뒤","In a week")}</button>
      </div>
      <label>{t("직접 날짜 선택","Choose date")}
        <input type="date" min={today} max="9999-12-31" value={date} onChange={e=>pick(e.target.value)}/>
      </label>
      <div className="rpActions">
        <button type="button" disabled={!date || date<today || date>"9999-12-31" || (date===due && owner===memo.followup?.owner)}
          onClick={()=>void save(date)}>{t("날짜 저장","Save date")}</button>
        {due && <button type="button" onClick={()=>void save("")}>{t("확인일 해제","Clear follow-up")}</button>}
        <button type="button" onClick={reset}>{t("취소","Cancel")}</button>
      </div>
    </div>}
  </div>;
}
