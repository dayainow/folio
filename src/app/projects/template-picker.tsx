import { useEffect, useRef, useState } from "react";
import { ListTree, X } from "lucide-react";
import { iso, type Task } from "./model";
import { makePlan, templates } from "./project-templates";
import { projectName } from "./project-workspace";
import { useProjectLanguage } from "./project-language";

export function TemplatePicker({
  apply,
  taken,
  preview,
  error,
}: {
  apply: (tasks: Task[], name: string) => boolean;
  taken: string[];
  preview: boolean;
  error: string;
}) {
  const { en } = useProjectLanguage();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);
  function finish() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus();
  }
  const [index, choose] = useState(0);
  const [name, rename] = useState("");
  const [start, pick] = useState(() => iso(new Date()));
  const [skip, toggle] = useState(true);
  const [attempted, attempt] = useState(false);
  const base = name.trim() || templates[index].name[en ? 1 : 0];
  const resolved = projectName(base, taken);
  const rows = makePlan(templates[index], start, skip, en, name.trim() ? resolved : "");
  const title = en ? "New project from template" : "템플릿으로 새 프로젝트 만들기";
  const phases = rows.filter((t) => t.kind === "Phase");
  return (
    <>
      <button
        ref={trigger}
        aria-haspopup="dialog"
        className="templateButton"
        onClick={() => {
          attempt(false);
          setOpen(true);
        }}
      >
        <ListTree size={16} />
        {en ? "Templates" : "템플릿"}
      </button>
      {open && (
        <dialog
          onCancel={event => { event.preventDefault(); finish(); }}
          ref={dialog}
          className="taskImport templateDialog"
          aria-label={title}
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const box = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < box.left ||
              event.clientX > box.right ||
              event.clientY < box.top ||
              event.clientY > box.bottom
            )
              finish();
          }}
        >
          <div className="importBody">
            <div>
              <h2>{title}</h2>
              <button
                aria-label={en ? "Close" : "닫기"}
                onClick={finish}
              >
                <X size={18} />
              </button>
            </div>
            <div className="templateChoices">
              {templates.map((item, i) => (
                <button
                  key={i}
                  aria-pressed={i === index}
                  onClick={() => choose(i)}
                >
                  {item.name[en ? 1 : 0]}
                </button>
              ))}
            </div>
            <label>
              {en ? "Project name (optional)" : "프로젝트명 (선택)"}
              <input
                value={name}
                maxLength={60}
                placeholder={resolved}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            {resolved !== base && (
              <small role="status">
                {en ? `This name is taken. Your project will be “${resolved}”.` : `같은 이름이 있어 ‘${resolved}’(으)로 만듭니다.`}
              </small>
            )}
            <div className="templateDates">
              <label>
                {en ? "Start date" : "시작일"}
                <input
                  type="date"
                  value={start}
                  onChange={(e) => pick(e.target.value)}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={skip}
                  onChange={(e) => toggle(e.target.checked)}
                />
                {en ? "Skip weekends" : "주말 제외"}
              </label>
            </div>
            {rows.length > 0 ? (
              <>
                <div className="templateSummary">
                  <strong>
                    {rows[0].start} – {rows.at(-1)!.end}
                  </strong>
                  <small>
                    {en
                      ? `${phases.length} phases · ${rows.length - 2 * phases.length} tasks · ${phases.length} milestones`
                      : `단계 ${phases.length}개 · 업무 ${rows.length - 2 * phases.length}건 · 마일스톤 ${phases.length}개`}
                  </small>
                </div>
                <section>
                  {phases.map((p, i) => (
                    <details key={index + "-" + i}>
                      <summary>
                        {p.title}
                        <small>
                          {p.start.slice(5)} – {p.end.slice(5)}
                        </small>
                      </summary>
                      {rows
                        .filter((t) => t.parent === p.id)
                        .map((t) => (
                          <div key={t.id}>
                            <span>
                              {t.kind === "Milestone" ? "◆ " : ""}
                              {t.title}
                            </span>
                            <small>
                              {t.start === t.end
                                ? t.end.slice(5)
                                : t.start.slice(5) + " – " + t.end.slice(5)}
                            </small>
                          </div>
                        ))}
                    </details>
                  ))}
                </section>
              </>
            ) : (
              <p role="alert">
                {en ? "Enter a valid start date." : "시작일을 확인하세요."}
              </p>
            )}
            <small>
              {en
                ? "Opens a separate WBS. Switch projects at the top of the page. Undo removes the new project."
                : "새 프로젝트의 WBS가 열립니다. 상단에서 프로젝트를 전환하거나 실행 취소로 생성을 되돌릴 수 있습니다."}{" "}
              {preview &&
                (en
                  ? "Reloading clears demo changes."
                  : "체험판은 새로고침하면 초기화됩니다.")}
            </small>
            {attempted && error && <p role="alert">{error}</p>}
            <footer>
              <button onClick={finish}>
                {en ? "Cancel" : "취소"}
              </button>
              <button
                className="wpPrimary"
                disabled={!rows.length}
                onClick={() => {
                  attempt(true);
                  if (apply(rows, resolved)) {
                    finish();
                    rename("");
                  }
                }}
              >
                {en ? "Create project" : "프로젝트 만들기"}
              </button>
            </footer>
          </div>
        </dialog>
      )}
    </>
  );
}
