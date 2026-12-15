import { z } from "zod";
import type { Snapshot, Drafts, Task } from "./model";

export const maxBytes = 5_000_000;
const day = z.union([z.literal(""), z.iso.date()]);
const id = z
  .number()
  .int()
  .refine((n) => n !== 0);
const label = z
  .string()
  .min(1)
  .refine((s) => !(s in Object.prototype));
const task = z
  .strictObject({
    id,
    title: z
      .string()
      .min(1)
      .refine((s) => !!s.trim()),
    parent: id.nullable(),
    kind: label,
    status: label,
    description: z.string(),
    owner: z.string(),
    start: day,
    end: day,
    progress: z.number().int().min(0).max(100),
    effort: z.string(),
    version: z.number().int().nonnegative(),
  })
  .refine((t) => !t.start || !t.end || t.start <= t.end);
const archive = z.strictObject({
  format: z.literal("folio-project-drafts"),
  schema: z.literal(1),
  createdAt: z.iso.datetime(),
  workspace: z.string(),
  source: z.string(),
  tasks: z.array(task).min(1).max(2000),
});

function sourceOf(data: Snapshot) {
  if (data.example) return "example";
  if (!data.source) throw Error("프로젝트 출처를 확인할 수 없습니다.");
  const url = new URL(data.source);
  return url.origin + url.pathname;
}

export function encodeDrafts(
  data: Snapshot,
  workspace: string,
  drafts: Drafts,
) {
  const text = JSON.stringify({
    format: "folio-project-drafts",
    schema: 1,
    createdAt: new Date().toISOString(),
    workspace,
    source: sourceOf(data),
    tasks: Object.values(drafts),
  });
  decodeDrafts(text, data, workspace);
  return text;
}

export function decodeDrafts(text: string, data: Snapshot, workspace: string) {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw Error("5 MB 이하의 파일만 사용할 수 있습니다.");
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw Error("JSON 파일을 읽을 수 없습니다.");
  }
  const parsed = archive.safeParse(input);
  if (!parsed.success)
    throw Error("백업 형식, 업무 값 또는 건수를 확인하세요.");
  const file = parsed.data;
  if (file.workspace !== workspace || file.source !== sourceOf(data))
    throw Error("다른 작업 공간 또는 프로젝트의 백업입니다.");
  const rows = new Map<number, Task>(data.rows.map((t) => [t.id, t]));
  const drafts: Drafts = {};
  for (const t of file.tasks) {
    if (drafts[t.id]) throw Error("업무 번호가 중복됩니다.");
    if (t.id > 0 && rows.get(t.id)?.version !== t.version)
      throw Error("원본 업무가 없거나 버전이 다릅니다. 원본을 새로고침하세요.");
    drafts[t.id] = t;
    rows.set(t.id, t);
  }
  for (const t of file.tasks) {
    const path = new Set<number>();
    let node: Task | undefined = t;
    while (node) {
      if (path.has(node.id) || path.size >= 100)
        throw Error("상위 업무가 순환하거나 깊이가 100단계를 초과합니다.");
      path.add(node.id);
      if (node.parent === null) break;
      node = rows.get(node.parent);
      if (!node) throw Error("연결할 상위 업무가 없습니다.");
    }
  }
  return { createdAt: file.createdAt, drafts, count: file.tasks.length };
}

// Compare immediately before the single storage write, including after a preview.
export function writeDrafts(
  storage: Pick<Storage, "getItem" | "setItem">,
  key: string,
  previous: Drafts,
  next: Drafts,
) {
  const current = storage.getItem(key);
  if ((current ?? "{}") !== JSON.stringify(previous))
    throw Error(
      "다른 탭에서 초안이 변경됐습니다. 입력을 따로 보관한 뒤 새로고침하세요.",
    );
  storage.setItem(key, JSON.stringify(next));
}

export function readLocalDrafts(text: string): Drafts {
  const value = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("초안 형식 오류");
  for (const [key, row] of Object.entries(value)) {
    const result = task.safeParse(row);
    if (!result.success || String(result.data.id) !== key)
      throw Error("업무 형식 오류");
  }
  return value;
}
