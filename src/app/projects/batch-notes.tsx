import {useState} from "react";
import {noteCandidates} from "./note-intake";
import type {Memo} from "./change-memos";

type Props={
  initial:string; memos:Memo[]; en?:boolean; team?:boolean; blocked?:string;
  save:(texts:string[])=>Promise<boolean>; cancel:()=>void;
};

export function BatchNotes({initial,memos,en,team,blocked,save,cancel}:Props){
  const t=(ko:string,english:string)=>en?english:ko;
  // Raw chat stays in this dialog. Only the checked, visible text is submitted.
  const [raw,write]=useState(initial);
  const [selected,select]=useState<string[]>([]);
  const candidates=noteCandidates(raw,memos);
  const allowed=candidates.filter(item=>!item.issue).map(item=>item.text);
  const picked=allowed.filter(text=>selected.includes(text));
  const tooMany=candidates.length>100;
  const errors={
    long:t("120자 이내로 줄여 주세요","Shorten to 120 characters"),
    open:t("이미 미결 메모에 있음","Already open"),
    repeat:t("중복","Repeated")
  };
  return <section className="rpIntake" aria-label={t("여러 줄 메모","Multiple notes")}>
    <label>{t("회의 내용이나 대화 붙여넣기","Paste meeting notes or messages")}
      <textarea rows={4} value={raw} autoFocus={!initial} placeholder={t("한 줄에 한 가지씩 붙여넣으세요.","Paste one item per line.")}
        onChange={e=>{const value=e.target.value;
          write(value);
          const keep=new Set(noteCandidates(value,memos).filter(i=>!i.issue).map(i=>i.text));
          select(selected.filter(text=>keep.has(text)));}}/>
    </label>
    <small>{team?"선택한 줄만 팀 메모로 공유합니다. 닫으면 원문은 사라집니다.":
      t("선택한 줄만 메모로 저장합니다. 닫으면 원문은 사라집니다.","Only checked lines become notes. Closing discards the original text.")}</small>
    {tooMany?<p role="alert">{t("한 번에 100줄까지 나눠서 저장하세요.","Split the text into groups of up to 100 lines.")}</p>:
    !!candidates.length && <>
      <div className="rpActions">
        <label><input type="checkbox" checked={!!allowed.length && picked.length===allowed.length} disabled={!allowed.length}
          onChange={e=>select(e.target.checked?allowed:[])}/>{t("전체 선택","Select all")}</label>
        <small role="status">{t(picked.length+"건 선택",picked.length+" selected")}</small>
      </div>
      <div className="rpChoices">{candidates.map(({text,issue},i)=>
        <label key={i}><input type="checkbox" disabled={!!issue} checked={!issue && picked.includes(text)}
          onChange={e=>select(e.target.checked?[...picked,text]:picked.filter(s=>s!==text))}/>
          <span>{text}{issue && <small> · {errors[issue]}</small>}</span>
        </label>)}</div>
    </>}
    <div className="rpActions">
      <button type="button" onClick={cancel}>{t("취소","Cancel")}</button>
      <button type="button" className="wpPrimary" disabled={!picked.length || tooMany || !!blocked} onClick={()=>void save(picked)}>
        {t("선택한 메모 저장","Save selected notes")}</button>
    </div>
  </section>;
}
