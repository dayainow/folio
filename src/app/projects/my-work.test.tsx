import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { example } from "../api/openproject/example";
import { MyWork } from "./my-work";
import { usePeerChanges } from "./work-attention";
import type { Task } from "./model";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

it.each([true, false])("opens only the updated predecessor and leaves the task unread (en=%s)", en => {
  const sample = example().rows;
  const source = sample[1];
  const mine = { ...sample[6], owner: "Sora", predecessorIds: [source.id, source.id] };
  const rows = [mine, source];
  const open = vi.fn();
  const start = vi.fn();
  function Queue({ version }: {version: number}) {
    const [opened, setOpened] = useState<number>();
    const stamp = { version, author: "Jun" };
    const peer = usePeerChanges("test:", { stream: "demo", member: "Sora", version,
      updates: { 102: stamp, 107: stamp } }, { 2: 102, 7: 107 }, opened);
    return <MyWork en={en} scopeKey="mine" today="2026-12-30" rows={rows}
      byId={new Map(rows.map(t => [t.id, t]))} parents={new Map()} late={new Map()} waiting={new Map()}
      label={name => name} status={{ Done: "완료" }} peer={peer} memos={[]} start={start} finish={() => false} add={() => false}
      open={(task: Task) => { open(task); setOpened(task.id); }} readOnly={false}/>;
  }
  const { rerender } = render(<Queue version={1}/>);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Sora" } });
  const button = () => screen.queryByRole("button", { name: en ? /Predecessor · .*Done · Updated by Jun/ : /선행 업무 · .*완료 · 동료 변경 · Jun/ });
  expect(button()).toBeNull();
  rerender(<Queue version={2}/>);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: source.title } });
  expect(button()).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
  fireEvent.click(button()!);
  expect(open).toHaveBeenCalledWith(source);
  expect(start).not.toHaveBeenCalled();
  expect(button()).toBeNull();
  expect(screen.getByRole("button", { name: /키보드 탐색 점검.*Jun/ })).toBeInTheDocument();
});

it.each([false, true])("labels unfinished work and only due, assigned open notes without sharing them (en=%s)", en => {
  const task = { ...example().rows[2], owner: "Sora", start: "", end: "2026-12-27", status: "Review" };
  const note = { id: 1, at: "2026-12-24T12:00:00Z", text: "확인 장소", version: 1,
    status: "open" as const, followup: { owner: "Sora", on: "2026-12-30" } };
  render(<MyWork en={en} scopeKey="mine" today="2026-12-30" rows={[task]}
    byId={new Map([[task.id, task]])} parents={new Map()} late={new Map()} waiting={new Map()}
    label={name => name} status={{ Review: "검토" }} peer={() => undefined} memos={[
      note, { ...note, id: 2, text: "미래", followup: { owner: "Sora", on: "2027-01-01" } },
      { ...note, id: 3, text: "타인", followup: { owner: "Jun", on: "2026-12-27" } },
      { ...note, id: 4, text: "처리됨", status: "closed" },
    ]} start={vi.fn()} finish={() => false} add={() => false} open={vi.fn()} readOnly={false}/>);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Sora" } });
  expect(screen.getByRole("button", { name: en ? /From last week/ : /지난주부터/ })).toBeInTheDocument();
  expect(screen.getByText(en ? /From last week 1/ : /지난주 미결 1건/)).toBeInTheDocument();
  expect(screen.getByText(/확인 장소/)).toBeInTheDocument();
  expect(screen.queryByText(/미래|타인|처리됨/)).toBeNull();
});
