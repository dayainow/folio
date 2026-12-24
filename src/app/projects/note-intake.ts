import type {Memo} from "./change-memos";

export const noteKey=(text:string)=>text.trim().replace(/\s+/g," ").toLowerCase();

export function noteCandidates(raw:string, memos:Memo[]){
  const existing=new Set(memos.filter(m=>m.status==="open").map(m=>noteKey(m.text)));
  const seen=new Set<string>();
  const lines=raw.split(/\r\n?|\n/).map(s=>s.trim()
    .replace(/^\[[^\]]{1,60}\]\s*\[(?:(?:오전|오후)\s*)?\d{1,2}:\d{2}(?:\s*[AP]M)?\]\s*/i,"")
    .replace(/^(?:[-*•·]|\d{1,3}[.)])\s+/,"").trim()).filter(Boolean);
  return lines.map(text=>{
    const key=noteKey(text);
    const issue:"long"|"open"|"repeat"|undefined=text.length>120?"long":existing.has(key)?"open":seen.has(key)?"repeat":undefined;
    seen.add(key);
    return {text,issue} as const;
  });
}
