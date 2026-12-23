import { useProjectLanguage } from "./project-language";
import { useState } from "react";
type Item = { path: string; ref: string; title: string; state: string };
const repo = process.env.NEXT_PUBLIC_FOLIO_REPO;
export function GithubLinks({ storageKey }: { storageKey: string }) {
  const { tr } = useProjectLanguage();
  const key = storageKey + ":github:" + repo;
  const [links, setLinks] = useState<Item[]>(() =>
    repo ? JSON.parse(localStorage.getItem(key) || "[]") : [],
  );
  const [items, setItems] = useState<Item[]>([]);
  const [lookup, setLookup] = useState("");
  const [message, setMessage] = useState("");
  if (!repo) return null;
  async function load() {
    setMessage(tr("가져오는 중…"));
    try {
      const res = await fetch("/api/projects/github");
      if (!res.ok) throw Error();
      const rows: Item[] = await res.json();
      setItems(rows);
      setMessage(rows.length ? "" : tr("표시할 항목이 없습니다."));
    } catch {
      setMessage(tr("GitHub 조회 실패. 잠시 후 다시 시도하세요."));
    }
  }
  function change(next: Item[]) {
    localStorage.setItem(key, JSON.stringify(next));
    setLinks(next);
  }
  const results = items.filter(
    (i) =>
      !links.some((l) => l.path === i.path) &&
      (i.ref + " " + i.title)
        .toLowerCase()
        .includes(lookup.trim().toLowerCase()),
  );
  return (
    <section className="wpGithub">
      <div className="wpLine">
        <a href={"https://github.com/" + repo} target="_blank" rel="noreferrer">
          GitHub · {repo} ↗
        </a>
        <button type="button" onClick={load}>
          {tr("목록 조회")}
        </button>
      </div>
      {links.map((l) => (
        <div className="wpLine" key={l.path}>
          <a
            target="_blank"
            rel="noreferrer"
            href={"https://github.com/" + repo + "/" + l.path}
          >
            {l.ref} · {l.title}
          </a>
          <button
            type="button"
            onClick={() => change(links.filter((a) => a.path !== l.path))}
          >
            {tr("해제")}
          </button>
        </div>
      ))}
      <small>{tr("연결은 이 브라우저에 즉시 저장됩니다.")}</small>
      {message && <p role="status">{message}</p>}
      {!!items.length && (
        <>
          <input
            className="w-full"
            aria-label={tr("GitHub 검색")}
            placeholder={tr("이슈 · PR · 커밋 검색")}
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
          />
          <div className="max-h-48 overflow-auto">
            {results.map((item) => (
              <button
                type="button"
                key={item.path}
                className="wpRow"
                onClick={() => change([...links, item])}
              >
                <span>
                  {item.ref} · {item.title}
                </span>
                <small>{tr("연결")}</small>
              </button>
            ))}
            {!results.length && <p>{tr("검색 결과가 없습니다.")}</p>}
          </div>
        </>
      )}
    </section>
  );
}
