import { unzipSync } from "fflate";

export type Sheet = { use1904?: boolean; name: string; read: () => string[][] };
const maxBytes = 3 * 1024 * 1024;
export const maxTasks = 1000;
const maxRows = maxTasks + 1;
const maxColumns = 100;

export function csvRows(text: string) {
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = input.split("\n", 1)[0].replace(/"(?:[^"]|"")*"/g, "");
  const sep = [",", ";", "\t"].sort(
    (a, b) => first.split(b).length - first.split(a).length,
  )[0];
  return delimitedRows(input, sep);
}

// Excel's plain-text clipboard uses tabs even when the heading spans just
// one cell. Guessing a separator here can split names or predecessor lists.
export function pastedRows(text: string) {
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)
    throw Error("limit");
  if (!text.trim()) throw Error("empty");
  return delimitedRows(text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), "\t", true);
}

function delimitedRows(input: string, sep: string, clipboard = false) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= input.length; i++) {
    const c = input[i] ?? "\n";
    if (quoted) {
      if (c !== '"') field += c;
      else if (input[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === sep || c === "\n") {
      row.push(field);
      field = "";
      closed = false;
      if (row.length > maxColumns) throw Error("limit");
      if (c === "\n") {
        if (i < input.length || row.length > 1 || row[0]) rows.push(row);
        if (rows.length > maxRows) throw Error("limit");
        row = [];
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || (!clipboard && c === '"')) throw Error("csv");
    else field += c;
  }
  if (quoted) throw Error("csv");
  return rows;
}

function xml(bytes: Uint8Array) {
  if (!bytes) throw Error("xlsx");
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw Error("xlsx");
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.querySelector("parsererror")) throw Error("xlsx");
  return doc;
}
function texts(node: Element) {
  return Array.from(
    node.getElementsByTagNameNS("*", "t"),
    (t) => t.textContent ?? "",
  ).join("");
}

export function workbook(bytes: Uint8Array): Sheet[] {
  let remaining = 12 * 1024 * 1024;
  const files = unzipSync(bytes, {
    filter: (entry) => {
      if (
        !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/sheet\d+\.xml)$/.test(
          entry.name,
        )
      )
        return false;
      remaining -= entry.originalSize;
      if (remaining < 0) throw Error("limit");
      return true;
    },
  });
  const book = xml(files["xl/workbook.xml"]);
  const rels = xml(files["xl/_rels/workbook.xml.rels"]);
  const use1904 = /^(1|true)$/.test(
    book.querySelector("workbookPr")?.getAttribute("date1904") ?? "",
  );
  const percentStyles = new Set<number>();
  if (files["xl/styles.xml"]) {
    const style = xml(files["xl/styles.xml"]);
    const formats = new Set(["9", "10"]);
    for (const fmt of style.querySelectorAll("numFmt")) {
      if (fmt.getAttribute("formatCode")?.includes("%"))
        formats.add(fmt.getAttribute("numFmtId") ?? "");
    }
    style.querySelectorAll("cellXfs > xf").forEach((xf, i) => {
      if (formats.has(xf.getAttribute("numFmtId") ?? "")) percentStyles.add(i);
    });
  }
  const shared = files["xl/sharedStrings.xml"]
    ? Array.from(
        xml(files["xl/sharedStrings.xml"]).getElementsByTagNameNS("*", "si"),
        texts,
      )
    : [];
  const targets = new Map(
    Array.from(rels.getElementsByTagNameNS("*", "Relationship"), (r) => [
      r.getAttribute("Id"),
      r.getAttribute("Target"),
    ]),
  );
  const sheets: Sheet[] = [];
  for (const sheet of book.getElementsByTagNameNS("*", "sheet")) {
    if (["hidden", "veryHidden"].includes(sheet.getAttribute("state") || ""))
      continue;
    const target = targets.get(sheet.getAttribute("r:id"));
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
    if (!files[path]) continue;
    sheets.push({
      name: sheet.getAttribute("name") || path,
      read() {
        const rows: string[][] = [];
        const doc = xml(files[path]);
        for (const cell of doc.getElementsByTagNameNS("*", "c")) {
          const value = cell.querySelector("v")?.textContent;
          const type = cell.getAttribute("t");
          if (cell.querySelector("f") && !value) throw Error("formula");
          if (type === "e") throw Error("formula");
          if (value == null && type !== "inlineStr") continue;
          const ref = /^([A-Z]+)(\d+)$/.exec(cell.getAttribute("r") || "");
          if (!ref) throw Error("xlsx");
          const col =
            [...ref[1]].reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0) - 1;
          const row = Number(ref[2]) - 1;
          if (row < 0 || row >= maxRows || col >= maxColumns)
            throw Error("limit");
          const content =
            type === "s"
              ? shared[Number(value)]
              : type === "inlineStr"
                ? texts(cell)
                : value;
          if (content == null) throw Error("xlsx");
          const percent =
            (!type || type === "n") &&
            percentStyles.has(Number(cell.getAttribute("s") || 0));
          (rows[row] ??= [])[col] = percent
            ? Math.round(Number(content) * 100) + "%"
            : content;
        }
        return Array.from(rows, (r) => r ?? []);
      },
      use1904,
    });
  }
  if (!sheets.length) throw Error("xlsx");
  return sheets;
}

export async function readFile(file: File): Promise<Sheet[]> {
  if (file.size > maxBytes) throw Error("limit");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) return workbook(bytes);
  if (!/\.(csv|tsv)$/i.test(file.name)) throw Error("format");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("euc-kr", { fatal: true }).decode(bytes);
  }
  return [{ name: file.name, read: () => csvRows(text) }];
}
