import { useRef, useState } from "react";
import { statuses, type Task } from "./model";
import { useProjectLanguage } from "./project-language";
import { bulkChanges } from "./wbs-bulk";

type Props = {
  rows: Task[];
  selected: ReadonlySet<number>;
  count: number;
  paged?: boolean;
  groups: string[];
  ownerLabel: (owner: string) => string;
  selectAll: (checked: boolean) => void;
  apply: (changes: Task[]) => void;
};

export function WbsBulkBar(props: Props) {
  const { selected, count, selectAll } = props;
  const { en } = useProjectLanguage();
  const master = useRef<HTMLInputElement>(null);
  const partial = selected.size > 0 && selected.size < count;
  return (
    <div className="wpBulk" role="group" aria-label={en ? "Bulk edit" : "일괄 편집"}>
      <label className="wpCheck">
        <input type="checkbox" checked={count > 0 && selected.size === count}
          ref={node => {
            master.current = node;
            if (node) node.indeterminate = partial;
          }}
          disabled={!count} onChange={e => selectAll(e.target.checked)} />
        {props.paged ? (en ? "Select tasks on all pages" : "모든 페이지의 업무 선택")
          : en ? "Select visible tasks" : "보이는 업무 전체 선택"} ({count})
      </label>
      <span role="status">
        {selected.size
          ? en ? `${selected.size} selected` : `${selected.size}건 선택`
          : en ? "Click a status circle to complete or reopen. Click a percentage to edit." : "상태의 원을 누르면 완료·취소, 진행률 숫자를 누르면 수정할 수 있어요."}
      </span>
      {selected.size > 0 && (
        <>
          <button className="wpBulkClear" onClick={() => {
            selectAll(false);
            master.current?.focus();
          }}>
            {en ? "Clear selection" : "선택 해제"}
          </button>
          <BulkFields {...props} />
        </>
      )}
    </div>
  );
}

function BulkFields({ rows, selected, groups, ownerLabel, apply }: Props) {
  const { en } = useProjectLanguage();
  const [choice, choose] = useState("");
  const [name, rename] = useState("");
  const [status, setStatus] = useState("");
  const owners = Array.from(new Set(rows.map(t => t.owner).filter(Boolean)));
  let owner: string | undefined;
  if (choice === "new") owner = name.trim();
  else if (choice === "clear") owner = "";
  else if (choice.startsWith("owner:")) owner = choice.slice("owner:".length);
  const invalid = choice === "new" && !owner;
  const hasParent = !!status && rows.some(t => t.parent !== null && selected.has(t.parent));
  const changes = invalid ? [] : bulkChanges(rows, selected, { owner, status: status || undefined });
  const keep = en ? "Keep current" : "변경 안 함";
  return (
    <>
      <div className="wpBulkFields">
        <label>
          {en ? "Change assignee" : "담당자 변경"}
          <select value={choice} onChange={e => choose(e.target.value)}>
            <option value="">{keep}</option>
            <option value="new">{en ? "Enter a name…" : "직접 입력…"}</option>
            <option value="clear">{en ? "Unassign" : "배정 해제"}</option>
            {owners.map(o => <option key={o} value={"owner:" + o}>{ownerLabel(o)}</option>)}
          </select>
        </label>
        {choice === "new" && <label>
          {en ? "New assignee" : "새 담당자"}
          <input value={name} onChange={e => rename(e.target.value)} />
        </label>}
        <label>
          {en ? "Change status" : "상태 변경"}
          <select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">{keep}</option>
            {groups.map(g => <option key={g} value={g}>{en ? g : statuses[g] || g}</option>)}
          </select>
        </label>
        <button className="wpPrimary" disabled={!changes.length} onClick={() => apply(changes)}>
          {en ? `Apply (${changes.length})` : `${changes.length}건 적용`}
        </button>
      </div>
      {invalid && <small role="status">{en ? "Enter an assignee name." : "담당자 이름을 입력하세요."}</small>}
      {hasParent && <small>{en ? "Parent status follows subtasks. Select subtasks to change their status." : "상위 업무 상태는 자동 계산됩니다. 상태를 변경할 하위 업무를 선택하세요."}</small>}
      {!hasParent && !invalid && !changes.length && (choice || status) && (
        <small role="status">{en ? "All selected tasks already match." : "선택한 업무가 모두 같은 값입니다."}</small>
      )}
    </>
  );
}
