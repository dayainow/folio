import { expect, it } from "vitest";
import { relatedTasks } from "./memo-match";
import type { Task } from "./model";

const tasks = ["모바일 로그인 화면", "모바일 로그인 검수", "API 명세 확정", "검토", "출시 준비 10", "로그인", "모바일 로그인 검수"].map(
  (title,i) => ({ id:i+1, title, status:i===1?"Done":"Backlog" } as Task));
const ids = (text:string) => relatedTasks(text,tasks,id=>id).map(t=>t.id);

it("ranks stronger title matches first, handles Korean particles and preserves both same-title choices",()=>{
  expect(ids("모바일 로그인 검수를 다음 주로 변경")).toEqual([7,2,1]);
  expect(ids("고객 요청으로 모바일로그인검수에 두 시간 추가")).toEqual([7,2]);
  expect(ids("api 명세는 금요일에 다시 확정")).toEqual([3]);
  expect(ids("API 명세 일정 변경")).toEqual([3]);
  expect(ids("API 명세 확정")).toEqual([3]);
});
it("uses only explicit displayed numbers even for a stale or negative reference",()=>{
  expect(ids("＃３에서 #1로 담당 이동")).toEqual([1,3]);
  expect(ids("#55 모바일 로그인 검수")).toEqual([]);
  expect(ids("#10")).toEqual([]);
  expect(relatedTasks("#105 확인",tasks,id=>id+100).map(t=>t.id)).toEqual([5]);
  expect(relatedTasks("#-3",tasks,id=>-id).map(t=>t.id)).toEqual([3]);
});
it("avoids guessing from generic terms, substrings and different task numbers",()=>{
  for (const text of ["", "회의 후 일정 검토", "출시 준비 1", "재로그인 오류", "전체 확인", "API 연동"])
    expect(ids(text)).toEqual([]);
  expect(ids("출시 준비 10 일정 조정")).toEqual([5]);
  expect(ids("로그인은 내일")).toEqual([6]);
});
