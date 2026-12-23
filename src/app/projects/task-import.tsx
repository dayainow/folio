import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ClipboardPaste, Upload, X } from "lucide-react";
import { maxTasks, pastedRows, readFile, type Sheet } from "./import-file";
import { autoMap, columns, fields, review } from "./import-tasks";
import { scheduleText, statuses, type Task } from "./model";
import { downloadTasks } from "./project-csv";
import { useProjectLanguage } from "./project-language";

type ImportProps = {
  apply: (tasks: Task[]) => boolean;
  error: string;
  preview: boolean;
  projectName?: string;
};

export function ImportButton({ wbs, ...props }: ImportProps & { wbs: boolean }) {
  const [open, setOpen] = useState<{ text?: string } | null>(null);
  const { en } = useProjectLanguage();
  const trigger = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  function start(control: Element | null, text?: string) {
    origin.current = control instanceof HTMLElement && control !== document.body ? control : trigger.current;
    setOpen({ text });
  }
  useEffect(() => {
    if (!wbs || open) return;
    // Clicking a non-focusable part of the WBS sends paste to the document.
    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      const target = event.target;
      if (target !== document.body && target !== document) {
        if (!(target instanceof Element) || !trigger.current?.closest(".wp")?.contains(target)) return;
        if (target.closest('input:not([type=checkbox]), textarea, select, [contenteditable], [role=textbox], [role=dialog]')) return;
      }
      const text = event.clipboardData?.getData("text/plain");
      if (!text?.trim() || !/[\t\r\n]/.test(text.trimEnd())) return;
      event.preventDefault();
      start(document.activeElement, text);
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [wbs, open]);
  return (
    <>
      <button ref={trigger} className="wpImportButton" aria-haspopup="dialog" onClick={event => start(event.currentTarget)}>
        <Upload size={15} />
        {en ? "Import" : "가져오기"}
      </button>
      {wbs && (
        <button className="wpPasteButton" aria-haspopup="dialog" onClick={event => start(event.currentTarget, "")}
          title={en ? "Paste from Excel (Ctrl+V / ⌘V)" : "엑셀에서 붙여넣기 (Ctrl+V / ⌘V)"}>
          <ClipboardPaste size={15} />
          {en ? "Paste table" : "표 붙여넣기"}
        </button>
      )}
      {open && <ImportPanel {...props} initialText={open.text} close={applied => {
        setOpen(null);
        const control = origin.current;
        if (!applied && control?.isConnected && !control.matches(":disabled")) control.focus();
        else trigger.current?.focus();
      }} />}
    </>
  );
}

function readTable(sheet?: Sheet, text?: string) {
  let rows: string[][] = [];
  let failure = "";
  try {
    if (text) rows = pastedRows(text);
    else if (sheet) rows = sheet.read();
    if ((text || sheet) && !rows.length) failure = "empty";
  } catch (e) {
    failure = e instanceof Error ? e.message : "file";
    if (failure === "limit" && text) text = "";
  }
  const header = Math.max(0, rows.slice(0, 30).findIndex((row) => autoMap(row).title >= 0));
  return { rows, text, failure, header, map: autoMap(rows[header] ?? []) };
}

function ImportPanel({
  apply,
  close,
  error,
  preview,
  projectName,
  initialText,
}: ImportProps & { close: (applied: boolean) => void; initialText?: string }) {
  const { en } = useProjectLanguage();
  const t = (ko: string, eng: string) => (en ? eng : ko);
  const ref = useRef<HTMLDialogElement>(null);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [index, setIndex] = useState(0);
  const [table, setTable] = useState(() => readTable(undefined, initialText));
  const { rows, text, failure, header, map } = table;
  const paste = text !== undefined;
  const input = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [attempted, attempt] = useState(false);
  const sheet = sheets[index];
  const result = useMemo(
    () => review(rows, map, en, sheet?.use1904 !== undefined, sheet?.use1904, header),
    [rows, map, en, sheet, header],
  );
  const overLimit = header < 0 && rows.length > maxTasks;
  const headings = rows[Math.max(0, header)] ?? [];
  const width = paste ? Math.max(0, ...rows.map(row => row.length)) : headings.length;
  const unmapped = width - new Set(Object.values(map).filter(col => col >= 0)).size;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("button")?.focus();
    return () => dialog.close();
  }, []);
  function finish(applied = false) {
    ref.current?.close();
    close(applied);
  }
  useEffect(() => {
    if (paste && !input.current?.value) input.current?.focus();
  }, [paste]);
  function showSheet(list: Sheet[], i: number) {
    setIndex(i);
    setTable(readTable(list[i]));
    attempt(false);
  }
  function changeText(value?: string, editing = false) {
    setSheets([]);
    attempt(false);
    const next = readTable(undefined, value);
    // Preserve manual mappings while correcting values under the same headings.
    const sameHeader = header < 0 || (rows[header]?.length === next.rows[header]?.length &&
      rows[header]?.every((v, i) => v === next.rows[header][i]));
    if (editing && sameHeader && rows.length && next.rows.length) {
      next.header = header;
      const width = Math.max(...next.rows.map(row => row.length));
      next.map = { ...map };
      for (const k of fields) if (map[k] >= width) next.map[k] = -1;
    }
    setTable(next);
  }
  const title = t("업무 가져오기", "Import tasks");
  const messages: Record<string, string> = {
    limit: t(
      "3MB, 업무 1,000행, 100열 이하로 나눠 주세요.",
      "Use up to 3 MB, 1,000 tasks and 100 columns.",
    ),
    formula: t(
      "수식 오류나 계산값이 없는 셀이 있습니다. 값으로 붙여넣어 다시 저장하세요.",
      "Fix formula errors or paste the calculated values before importing.",
    ),
    csv: paste ? t(
      "붙여넣은 셀의 큰따옴표와 줄바꿈을 확인하세요.",
      "Check quotes and line breaks in the pasted cells.",
    ) : t(
      "CSV 따옴표와 구분 기호를 확인하세요.",
      "Check CSV quotes and delimiters.",
    ),
    empty: paste ? t("복사한 셀이 비어 있습니다.", "The copied cells are empty.") : t("빈 시트입니다.", "This sheet is empty."),
  };
  return (
    <dialog
      ref={ref}
      className="taskImport"
      aria-label={title}
      onCancel={event => { event.preventDefault(); finish(); }}
      onPaste={(e) => {
        if (busy || e.defaultPrevented) return;
        const value = e.clipboardData.getData("text/plain");
        if (!value || (e.target === input.current && text && !/[\t\r\n]/.test(value))) return;
        e.preventDefault();
        changeText(value);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const b = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            finish();
        }
      }}
    >
      <div className="importBody">
        <div>
          <h2>{title}</h2>
          <button onClick={() => finish()} aria-label={t("닫기", "Close")}>
            <X size={18} />
          </button>
        </div>
        <p>
          {projectName && <strong>{projectName} · </strong>}
          {t(
            "이 브라우저에서만 처리합니다. 확인 후 새 초안으로 추가하며 기존 업무는 그대로 유지합니다.",
            "Data stays in this browser. Confirm to add new drafts and keep existing tasks unchanged.",
          )}
        </p>
        <div className="importSources">
          <button aria-pressed={!paste} disabled={busy} onClick={() => paste && changeText()}>
            <Upload size={15} />{t("파일 선택", "File")}
          </button>
          <button aria-pressed={paste} disabled={busy} onClick={() => !paste && changeText("")}>
            <ClipboardPaste size={15} />{t("표 붙여넣기", "Paste table")}
          </button>
        </div>
        {paste ? (
          <div className="importPaste">
            <label htmlFor="task-paste">{t("엑셀에서 복사한 표", "Table copied from Excel")}</label>
            <small id="paste-help">
              {t("열 이름까지 복사해 붙여넣으세요. 업무명만 있어도 됩니다. 날짜는 YYYY-MM-DD로 표시하세요.",
                "Paste cells including the header row. Only task names are required. Use YYYY-MM-DD dates.")}
            </small>
            <textarea id="task-paste" ref={input} rows={4} wrap="off" spellCheck={false}
              aria-describedby="paste-help" value={text}
              placeholder={t("업무명\t담당자\t진행률\n화면 검토\t소라\t50%", "Task name\tAssignee\tProgress\nReview layout\tSora\t50%")}
              onChange={(e) => changeText(e.target.value, true)} />
            <div>
              <small>{t("탭으로 구분 · 최대 3MB, 1,000건, 100열", "Tab-separated · Up to 3 MB, 1,000 tasks, 100 columns")}</small>
              {text && <button className="wpTry" onClick={() => {
                changeText("");
                input.current?.focus();
              }}>{t("지우기", "Clear")}</button>}
            </div>
          </div>
        ) : (
          <>
            <input
              type="file"
              accept=".xlsx,.csv,.tsv"
              disabled={busy}
              aria-label={t("업무 파일", "Task file")}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setBusy(true);
                setSheets([]);
                setTable(readTable());
                attempt(false);
                try {
                  const list = await readFile(file);
                  setSheets(list);
                  showSheet(list, 0);
                } catch (err) {
                  setTable({ ...readTable(), failure: err instanceof Error ? err.message : "file" });
                } finally {
                  setBusy(false);
                }
              }}
            />

            <small>
              {t(
                "XLSX, CSV, TSV · 최대 3MB · 첫 행에 열 이름을 넣으세요.",
                "XLSX, CSV, TSV · Up to 3 MB · Include a header row.",
              )}
            </small>
            <button className="wpTry" onClick={() => downloadTasks([], en)}>
              {t("빈 CSV 양식 다운로드", "Download CSV template")}
            </button>
          </>
        )}
        {busy && <p role="status">{t("파일 읽는 중…", "Reading file…")}</p>}
        {sheets.length > 1 && (
          <label>
            {t("시트", "Sheet")}
            <select
              aria-label={t("시트", "Sheet")}
              value={index}
              onChange={(e) => showSheet(sheets, Number(e.target.value))}
            >
              {sheets.map((s, i) => (
                <option key={i} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {overLimit && <p role="alert">{messages.limit}</p>}
        {failure && (
          <p role="alert">
            {messages[failure] ??
              t(
                "파일을 읽을 수 없습니다. XLSX 또는 CSV로 다시 저장하세요.",
                "Cannot read file. Save it as XLSX or CSV and try again.",
              )}
          </p>
        )}
        {!!rows.length && (
          <>
            <label>
              {t("열 이름이 있는 행", "Header row")}
              <select
                aria-label={t("열 이름이 있는 행", "Header row")}
                value={header}
                onChange={(e) => {
                  const header = Number(e.target.value);
                  setTable({ ...table, header, map: autoMap(rows[header] ?? []) });
                }}
              >
                {paste && <option value={-1}>{t("열 이름 없음 · 첫 행부터 가져오기", "No header · Include first row")}</option>}
                {rows.map(
                  (r, i) =>
                    r.length > 0 && (
                      <option key={i} value={i}>
                        {i + 1} · {r.filter(Boolean).join(" / ").slice(0, 55)}
                      </option>
                    ),
                )}
              </select>
            </label>
            <details
              key={index + "-" + header}
              open={map.title < 0 || undefined}
            >
              <summary>
                {t("열 연결", "Map columns")} ·{" "}
                {paste
                  ? t(`${width}열 중 ${unmapped}열 제외`, `${unmapped} of ${width} columns skipped`)
                  : fields.filter((k) => map[k] >= 0).length + "/" + fields.length}
              </summary>
              <div className="importMap">
                {fields.map((k) => (
                  <label key={k}>
                    {columns[k][en ? 1 : 0]}
                    {k === "title" ? " *" : ""}
                    <select
                      aria-label={columns[k][en ? 1 : 0]}
                      value={map[k]}
                      onChange={(e) =>
                        setTable({ ...table, map: { ...map, [k]: Number(e.target.value) } })
                      }
                    >
                      <option value={-1}>{t("연결 안 함", "Skip")}</option>
                      {Array.from({ length: width }, (_, i) => (
                        <option key={i} value={i}>
                          {i + 1} · {headings[i]?.slice(0, 80) || "—"}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </details>
            {paste && map.title < 0 && header >= 0 && (
              <small>
                {t("첫 행이 업무라면 위에서 ‘열 이름 없음’을 선택한 뒤 업무명 열을 연결하세요.",
                  "If the first row is a task, select “No header” above, then map the task name column.")}
              </small>
            )}
            {map.predecessors >= 0 && (
              <small>
                {t("선행 업무 번호는 같은 시트의 번호를 쉼표로 구분해 입력하세요.",
                  "Separate predecessor IDs with commas and include those tasks in this sheet.")}
              </small>
            )}
            {!!result.errors.length && (
              <section role="alert">
                <strong>
                  {t("확인 필요", "Check these rows")} · {result.errors.length}
                </strong>
                {result.errors.slice(0, 15).map((v, i) => (
                  <p key={i}>{v}</p>
                ))}
              </section>
            )}
            {!!result.items.length && (
              <section>
                <h3 aria-live="polite">
                  {t("미리보기", "Preview")} · {result.items.length}
                </h3>
                <ol>
                  {result.items.map(({ row, key, parent, predecessors, task }) => (
                    <li key={row}>
                      <b>
                        {key || row} · {task.title}
                      </b>
                      <small>
                        {parent && t("상위 ", "Parent ") + parent + " · "}
                        {predecessors && t("선행 ", "Predecessors ") + predecessors + " · "}
                        {task.owner && task.owner + " · "}
                        {map.status >= 0 && (en || !Object.hasOwn(statuses, task.status)
                          ? task.status : statuses[task.status]) + " · "}
                        {scheduleText(task, en)} · {task.progress}%
                      </small>
                      {task.description && <small>{task.description}</small>}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
        {preview && (
          <small>
            {t(
              "체험판은 새로고침하면 초안이 사라집니다.",
              "Reloading this demo clears your drafts.",
            )}
          </small>
        )}
        {attempted && error && <p role="alert">{error}</p>}
        <footer>
          <button onClick={() => finish()}>{t("취소", "Cancel")}</button>
          <button
            className="wpPrimary"
            disabled={busy || overLimit || !result.items.length || !!result.errors.length}
            onClick={() => {
              attempt(true);
              if (apply(result.items.map((i) => i.task))) finish(true);
            }}
          >
            {en
              ? result.items.length === 1 ? "Import 1 draft" : "Import " + result.items.length + " drafts"
              : result.items.length + "건 가져오기"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
