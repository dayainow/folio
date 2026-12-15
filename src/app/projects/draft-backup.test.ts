import { expect, it, vi } from "vitest";
import {
  decodeDrafts,
  encodeDrafts,
  writeDrafts,
  readLocalDrafts,
  maxBytes,
} from "./draft-backup";
const row = {
  id: 1,
  title: "준비",
  parent: null,
  kind: "Task",
  status: "Backlog",
  description: "",
  owner: "",
  start: "",
  end: "",
  progress: 0,
  effort: "",
  version: 2,
};
const data = {
  source: "https://user:pass@example.org/projects/demo?token=secret",
  rows: [row],
  scopes: [],
  at: "",
};
const child = { ...row, id: -1, parent: 1 };
const text = encodeDrafts(data, "demo", { "-1": child });
const parse = (tasks: unknown[]) =>
  decodeDrafts(JSON.stringify({ ...JSON.parse(text), tasks }), data, "demo");
it("round trips only saved rows and strips URL credentials", () => {
  expect(text).not.toMatch(/pass|secret/);
  expect(decodeDrafts(text, data, "demo").drafts).toEqual({ "-1": child });
  expect(() => decodeDrafts(text, data, "other")).toThrow();
  expect(() =>
    decodeDrafts(text, { ...data, example: true }, "demo"),
  ).toThrow();
});
it.each(
  [
    [child, child],
    [{ ...row, version: 1 }],
    [{ ...child, status: "constructor" }],
    [{ ...row, id: 2 }],
    [{ ...child, parent: 9 }],
    [child, { ...row, parent: -1 }],
    [{ ...child, start: "2026-02-30" }],
    [{ ...child, progress: 101 }],
    [{ ...child, start: "2026-12-15", end: "2026-12-14" }],
    [],
    Array(2001).fill(child),
  ].map((tasks) => ({ tasks })),
)("rejects invalid archive %#", ({ tasks }) => {
  expect(() => parse(tasks)).toThrow();
});
it("blocks malformed, oversized and unsupported files", () => {
  for (const file of [
    "{",
    "x".repeat(maxBytes + 1),
    JSON.stringify({ ...JSON.parse(text), schema: 2 }),
  ])
    expect(() => decodeDrafts(file, data, "demo")).toThrow();
  expect(() => readLocalDrafts('{"1":null}')).toThrow();
});
it("never writes over an unexpected state or reports success after quota failure", () => {
  const setItem = vi.fn(() => {
    throw Error("quota");
  });
  expect(() =>
    writeDrafts(
      { getItem: () => JSON.stringify({ 1: row }), setItem },
      "key",
      {},
      { 1: row },
    ),
  ).toThrow(/다른 탭/);
  expect(setItem).not.toHaveBeenCalled();
  expect(() =>
    writeDrafts({ getItem: () => null, setItem }, "key", {}, { 1: row }),
  ).toThrow(/quota/);
});
