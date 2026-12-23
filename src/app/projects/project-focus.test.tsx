import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { example } from "../api/openproject/example";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

it("keeps a Kanban edit in its project and restores that project after remount", async () => {
  const button = (name: string) => screen.getByRole("button", { name });
  const page = render(<Projects />);
  await screen.findByText("제품 출시 예시");
  fireEvent.click(button("템플릿"));
  fireEvent.click(button("제품 출시"));
  fireEvent.click(button("프로젝트 만들기"));
  const chooser = screen.getByRole("combobox", { name: "프로젝트" });
  expect(chooser).toHaveDisplayValue("제품 출시");
  fireEvent.click(button("칸반 보드"));
  fireEvent.click(screen.getByText("가입과 결제 흐름 점검"));
  const details = within(screen.getByRole("dialog", { name: "업무 상세" }));
  fireEvent.change(details.getByLabelText("업무명"), { target: { value: "초대 경로 점검" } });
  fireEvent.click(details.getByRole("button", { name: "변경사항 저장" }));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("칸반 보드");
  expect(screen.getByText("초대 경로 점검")).toBeInTheDocument();
  fireEvent.change(chooser, { target: { value: "0" } });
  expect(screen.queryByText("초대 경로 점검")).not.toBeInTheDocument();
  expect(screen.getByText(/키보드 탐색 점검/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /초안 변경 취소.*제품 출시/ }));
  expect(chooser).toHaveDisplayValue("제품 출시");
  expect(screen.getByText("가입과 결제 흐름 점검")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /다시 실행/ }));
  page.unmount();
  render(<Projects />);
  expect(await screen.findByRole("combobox", { name: "프로젝트" })).toHaveDisplayValue("제품 출시");
  fireEvent.click(button("WBS"));
  expect(screen.getByText(/초대 경로 점검/)).toBeInTheDocument();
  expect(screen.queryByText(/키보드 탐색 점검/)).not.toBeInTheDocument();
});
