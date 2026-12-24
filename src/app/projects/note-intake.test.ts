import {it,expect} from "vitest";
import {noteCandidates} from "./note-intake";

it("keeps messages in order and identifies duplicates without dropping the original line",()=>{
  const raw="  [민지] [오후 2:07] 태블릿 확인\r\n\n- 디자인 변경\n2. 디자인  변경\n2027.01.03 데모\n"+"x".repeat(121);
  const items=noteCandidates(raw,[{id:1,version:1,text:"태블릿 확인",at:"",status:"open"}]);
  expect(items.map(i=>i.issue)).toEqual(["open",undefined,"repeat",undefined,"long"]);
  expect(items[3].text).toBe("2027.01.03 데모");
  expect(items[4].text.length).toBe(121);
});
