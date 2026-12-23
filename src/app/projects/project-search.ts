import { wbsNumbers, type Task } from "./model";

export type MenuItem = {
  title: string;
  destination: { kind: "view"; index: number } | { kind: "scope"; index: number } | { kind: "create" };
};
export type Destination = MenuItem["destination"] | { kind: "task"; task: Task };

const normalize = (text: string) => text.normalize("NFKC").toLowerCase().trim();

// Calculate WBS numbers for the entire project once, before filtering.
export function searchIndex(menu: MenuItem[], tasks: Task[], unassigned: string) {
  const numbers = wbsNumbers(tasks);
  function entry(title: string, destination: Destination) {
    const task = destination.kind === "task" ? destination.task : null;
    const number = task ? numbers.get(task.id) ?? "" : "";
    const id = task ? "#" + task.id : "";
    const owner = task ? task.owner || unassigned : "";
    const label = normalize(title);
    const text = [label, normalize(owner), number, id].join(" ");
    return { title, destination, label, text, number, id, owner };
  }
  return [
    ...menu.map(item => entry(item.title, item.destination)),
    ...tasks.map(task => entry(task.title, { kind: "task", task })),
  ];
}

export function searchProject(entries: ReturnType<typeof searchIndex>, query: string) {
  const phrase = normalize(query);
  if (!phrase) return entries;
  const terms = phrase.split(/\s+/);
  const exact = [], prefix = [], partial = [];
  for (const entry of entries) {
    if (!terms.every(term => {
      if (/^#-?\d+$/.test(term)) return entry.id === term;
      if (term === "wbs" && terms.length > 1 && entry.number) return true;
      return entry.text.includes(term);
    })) continue;
    if (phrase === entry.id || phrase === entry.number || phrase === entry.label ||
        (entry.number && phrase === "wbs " + entry.number)) exact.push(entry);
    else if (entry.label.startsWith(phrase)) prefix.push(entry);
    else partial.push(entry);
  }
  return [...exact, ...prefix, ...partial];
}
