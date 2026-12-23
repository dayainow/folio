import { checksumString } from "../../lib/checksum-string";
import type { Task } from "./model";
import { predecessorIssue } from "./predecessors";
import { record, timestamp, validBaseline, validHierarchy, validTask } from "./project-integrity";
import type { Baseline } from "./schedule-baseline";

export type ProjectCopy = { name: string; tasks: Task[]; baseline: Baseline | null };
export type Backup = { exportedAt: string; project: ProjectCopy };
export const maxBackupBytes = 5 * 1024 * 1024;
const format = "folio-project";
const version = 1;
const fields = new Set(["id", "parent", "title", "kind", "owner", "description", "status",
  "effort", "progress", "start", "end", "version", "predecessorIds", "decisions", "actual", "outcome"]);

const failures = {
  format: ["Folio 프로젝트 백업 JSON을 선택하세요.", "Choose a Folio project backup JSON file."],
  dataset: ["전체 데이터 백업은 전체 앱의 데이터 가져오기에서 여세요.", "Use the full app’s data import for a Folio dataset."],
  version: ["이 백업 버전은 지원하지 않습니다.", "This backup version is not supported."],
  size: ["최대 5 MiB, 업무와 기준 일정은 각각 5,000건까지 가능합니다.", "Limit: 5 MiB and 5,000 entries each for tasks and baseline dates."],
  task: ["업무 정보나 날짜가 올바르지 않습니다.", "Invalid task details or dates."],
  links: ["업무 번호, 상위 업무 또는 선행 업무 연결을 확인하세요.", "Check task IDs, parents and predecessors."],
  baseline: ["기준 일정 데이터가 손상되었습니다.", "Invalid schedule baseline."],
  checksum: ["파일이 변경되었거나 손상되었습니다. 원본 백업을 선택하세요.", "File changed or damaged. Choose the original backup."],
  read: ["파일을 읽을 수 없습니다. 다시 선택하세요.", "Could not read the file. Choose it again."],
  download: ["백업을 만들 수 없습니다. 다운로드 설정을 확인하세요.", "Could not create the backup. Check download settings."],
};

export class BackupError extends Error {
  constructor(readonly code: keyof typeof failures) {
    super(code);
  }
}

export function backupMessage(error: unknown, en: boolean, fallback: "read" | "download") {
  return failures[error instanceof BackupError ? error.code : fallback][en ? 1 : 0];
}

function checkProject(project: unknown): asserts project is ProjectCopy {
  if (!record(project) || Object.keys(project).length !== 3 ||
      typeof project.name !== "string" || !project.name.trim() || !Array.isArray(project.tasks)) {
    throw new BackupError("format");
  }
  const { tasks, baseline } = project;
  if (tasks.length > 5000) throw new BackupError("size");
  if (baseline !== null) {
    if (!validBaseline(baseline)) throw new BackupError("baseline");
    if (Object.keys(baseline.dates).length > 5000) throw new BackupError("size");
  }
  for (const task of tasks) {
    if (!validTask(task) || Object.keys(task).some(field => !fields.has(field)) ||
        (task.kind === "Milestone" && task.start && task.end && task.start !== task.end)) {
      throw new BackupError("task");
    }
  }
  if (!validHierarchy(tasks) || predecessorIssue(tasks)) throw new BackupError("links");
}

// Check the same invariants on both sides. A download must be restorable.
// FNV-1a detects accidental changes, it does not authenticate the author.
export function encodeBackup(project: ProjectCopy) {
  checkProject(project);
  const payload = { format, version, exportedAt: new Date().toISOString(), project };
  const checksum = checksumString(JSON.stringify(payload));
  const text = JSON.stringify({ ...payload, checksum });
  if (new TextEncoder().encode(text).length > maxBackupBytes) throw new BackupError("size");
  return text;
}

export function decodeBackup(text: string): Backup {
  if (text.length > maxBackupBytes || new TextEncoder().encode(text).length > maxBackupBytes) throw new BackupError("size");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("format");
  }
  if (record(data) && data.format === "folio-dataset") throw new BackupError("dataset");
  if (!record(data) || data.format !== format) throw new BackupError("format");
  if (data.version !== version) throw new BackupError("version");
  const { exportedAt, project, checksum } = data;
  if (!timestamp(exportedAt) || Object.keys(data).length !== 5) throw new BackupError("format");
  checkProject(project);
  // Only accept the compact encoding we wrote. JSON.parse alone silently
  // accepts duplicate keys and rounds non-representable numbers.
  if (checksum !== checksumString(JSON.stringify({ format, version, exportedAt, project })) ||
      JSON.stringify(data) !== text.trim()) throw new BackupError("checksum");
  return { exportedAt, project };
}

export async function readBackup(file: File) {
  if (file.size > maxBackupBytes) throw new BackupError("size");
  const bytes = await file.arrayBuffer();
  return decodeBackup(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export function downloadBackup(project: ProjectCopy) {
  const text = encodeBackup(project);
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([text], { type: "application/json;charset=utf-8" }));
  try {
    link.download = "Folio-project-" + new Date().toISOString().replaceAll(":", "-") + ".json";
    link.href = url;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
