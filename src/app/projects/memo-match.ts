import type { Task } from "./model";

const words = (value: string) => value.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const suffix = /^(은|는|이|가|을|를|와|과|도|에|에서|으로|로|만|까지|부터|관련|건)$/;
const general = new Set(["요청","업무","일정","변경","확인","추가","수정","검토","완료","회의","task","the","and","update","change"]);

export function relatedTasks(text: string, rows: Task[], number: (id: number) => number) {
  const refs = new Set(Array.from(text.normalize("NFKC").matchAll(/#(-?\d+)(?![\da-zA-Z_])/g), m => Number(m[1])));
  // Never silently substitute a title match for an unknown explicit ID.
  if (refs.size) return rows.filter(task => refs.has(number(task.id))).slice(0, 3);
  const tokens = words(text);
  if (!tokens.length) return [];
  const compact = tokens.join("");
  const matches = (word: string) => tokens.some(token =>
    token === word || (token.startsWith(word) && suffix.test(token.slice(word.length))));
  const ranked: {task: Task; score: number}[] = [];
  for (const task of rows) {
    const title = words(task.title);
    if (!title.length) continue;
    const key = title.join("");
    const same = key === compact;
    const distinct = [...new Set(title)];
    const hits = distinct.filter(matches);
    const specific = hits.some(word => word.length >= 2 && !general.has(word) && !/^\d+$/.test(word));
    // A single generic word, a number or an unrelated substring is not a suggestion.
    const phrase = key.length >= 4 && title.length > 1 && tokens.some(token =>
      token === key || (token.startsWith(key) && suffix.test(token.slice(key.length))));
    if (!same && !phrase && (!specific || (hits.length < 2 && title.length > 1) ||
      hits.length * 3 < distinct.length * 2 || title.some(w => /^\d+$/.test(w) && !matches(w)))) continue;
    // A short task such as "로그인" should not crowd out a more specific two-word match.
    const score = same ? 100 : phrase ? 90 : hits.length === 1 ? 30 :
      60 * hits.length / distinct.length + Math.min(hits.length, 10);
    ranked.push({task, score});
  }
  return ranked.sort((a,b) => b.score - a.score ||
    Number(a.task.status === "Done") - Number(b.task.status === "Done")).slice(0,3).map(x => x.task);
}
