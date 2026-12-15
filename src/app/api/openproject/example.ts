import { iso, type Task } from "../../projects/model";

// Keep the demo in the current month so first-time visitors can explore the calendar.
export function example() {
  const now = new Date();
  const day = (d: number) => d ? iso(new Date(now.getFullYear(), now.getMonth(), d)) : "";
  const demo: [string, number | null, string, string, string, number, number, number, number][] = [
    ["제품 설계", null, "Phase", "Done", "소라", 1, 6, 100, 0],
    ["인터뷰 결과 정리", 1, "Task", "Done", "준", 1, 3, 100, 6],
    ["첫 화면 흐름 검토", 1, "Task", "Done", "소라", 4, 6, 100, 4],
    ["제품 개발", null, "Phase", "In Progress", "준", 7, 19, 60, 0],
    ["검색 화면 구현", 4, "Feature", "Review", "준", 7, 12, 90, 14],
    ["모바일 레이아웃 조정", 4, "Task", "In Progress", "소라", 11, 18, 40, 8],
    ["키보드 탐색 점검", 4, "Task", "Backlog", "", 0, 0, 0, 3],
    ["출시 준비", null, "Phase", "Backlog", "소라", 20, 26, 0, 0],
    ["사용 안내서 작성", 8, "Task", "Backlog", "", 20, 24, 0, 5],
    ["출시 승인", 8, "Milestone", "Backlog", "준", 26, 26, 0, 0],
  ];
  const rows: Task[] = demo.map(([title,parent,kind,status,owner,start,end,progress,hours], i) => ({
    id: i + 1, title, parent, kind, status, owner, start: day(start), end: day(end),
    progress, effort: hours ? "PT" + hours + "H" : "", version: 0,
    description: "예시 업무입니다. 변경 사항은 이 브라우저의 초안으로 저장됩니다.",
  }));
  return { name: "제품 출시 예시", example: true, rows, scopes: [
    {name: "출시 점검", ids: [7, 9, 10]}, {name: "진행 및 검토", ids: [4, 5, 6]},
  ] };
}
