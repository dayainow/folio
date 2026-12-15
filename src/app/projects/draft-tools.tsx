import { useState } from "react";
import { Download, Upload } from "lucide-react";
import type { Drafts, Snapshot } from "./model";
import { decodeDrafts, encodeDrafts, maxBytes } from "./draft-backup";

export function DraftTools({
  data,
  workspace,
  drafts,
  restore,
}: {
  data: Snapshot;
  workspace: string;
  drafts: Drafts;
  restore: (next: Drafts) => void;
}) {
  const [preview, set] = useState<ReturnType<typeof decodeDrafts> | null>(null);
  const [message, report] = useState("");
  const [reading, read] = useState(false);
  const count = Object.keys(drafts).length;
  function error(e: unknown) {
    report(e instanceof Error ? e.message : "백업 파일을 확인하세요.");
  }
  function download() {
    try {
      const blob = new Blob([encodeDrafts(data, workspace, drafts)], {
        type: "application/json",
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        "folio-drafts-" +
        new Date().toISOString().replace(/[:.]/g, "-") +
        ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      report("다운로드한 파일을 확인하세요.");
    } catch (e) {
      error(e);
    }
  }
  async function inspect(file: File) {
    set(null);
    report("");
    read(true);
    try {
      if (file.size > maxBytes)
        throw Error("5 MB 이하의 파일만 사용할 수 있습니다.");
      set(decodeDrafts(await file.text(), data, workspace));
    } catch (e) {
      error(e);
    } finally {
      read(false);
    }
  }
  return (
    <details className="draftTools">
      <summary>초안 백업 및 복원</summary>
      <p>
        저장한 업무 초안만 포함합니다. 담당자와 설명이 담긴 암호화되지 않은
        파일입니다. 승인된 위치에 보관하세요.
      </p>
      {count > 0 ? (
        <>
          <button type="button" onClick={download}>
            <Download size={16} />
            초안 {count}건 다운로드
          </button>
          <small>
            기존 초안을 보호하기 위해 복원은 초안이 없는 브라우저 프로필에서만
            가능합니다.
          </small>
        </>
      ) : (
        <>
          <label>
            <Upload size={16} />
            복원 파일 선택
            <input
              type="file"
              accept=".json,application/json"
              disabled={reading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void inspect(file);
              }}
            />
          </label>
          {preview && (
            <div>
              <strong>복원할 초안 {preview.count}건</strong> ·{" "}
              {new Date(preview.createdAt).toLocaleString("ko-KR")}
              <ul>
                {Object.values(preview.drafts)
                  .slice(0, 5)
                  .map((t) => (
                    <li key={t.id}>{t.title}</li>
                  ))}
              </ul>
              {preview.count > 5 && <small>외 {preview.count - 5}건</small>}
              <button
                type="button"
                className="wpPrimary"
                onClick={() => {
                  try {
                    restore(preview.drafts);
                    report("이 브라우저에 초안을 복원했습니다.");
                    set(null);
                  } catch (e) {
                    error(e);
                  }
                }}
              >
                이 브라우저에 복원
              </button>
              <button
                type="button"
                onClick={() => {
                  set(null);
                  report("");
                }}
              >
                취소
              </button>
            </div>
          )}
        </>
      )}
      <div role="status">{reading ? "파일을 검사하고 있습니다." : message}</div>
    </details>
  );
}
