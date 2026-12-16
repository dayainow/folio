import { iso, kinds, statuses, type Task } from "./model";

// Spreadsheet applications can evaluate a formula even inside a quoted cell.
function cell(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(value)
    ? "'" + value
    : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function projectCsv(rows: Task[]) {
  const header = [
    "번호",
    "상위 번호",
    "업무명",
    "유형",
    "상태",
    "담당자",
    "시작일",
    "종료일",
    "진행률(%)",
  ];
  const records = rows.map((t) => [
    "#" + t.id,
    t.parent === null ? "" : "#" + t.parent,
    t.title,
    kinds[t.kind] || t.kind,
    statuses[t.status] || t.status,
    t.owner,
    t.start,
    t.end,
    String(t.progress),
  ]);
  return (
    "\ufeff" +
    [header, ...records].map((row) => row.map(cell).join(",")).join("\r\n") +
    "\r\n"
  );
}

export function downloadTasks(rows: Task[]) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([projectCsv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  a.href = url;
  a.download = "Folio-" + iso(new Date()) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
