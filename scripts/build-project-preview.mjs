import { build } from "esbuild";
import JSZip from "jszip";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const adapter = resolve("demo/browser.tsx");
const bundle = await build({
  entryPoints: ["demo/preview.tsx"],
  bundle: true,
  write: false,
  minify: true,
  target: "es2022",
  jsx: "automatic",
  outfile: "preview.js",
  legalComments: "inline",
  alias: Object.fromEntries(
    [
      "next/link",
      "@/lib/csrf",
      "@/components/i18n-provider",
      "@/components/theme-toggle",
      "@/components/icon-sprite",
    ].map((name) => [name, adapter]),
  ),
  inject: [adapter],
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_FOLIO_WORKSPACE": '"preview"',
    "process.env.NEXT_PUBLIC_FOLIO_REPO": "undefined",
    "process.env.NEXT_PUBLIC_FOLIO_TEAM": "undefined",
    "process.env.NEXT_PUBLIC_FOLIO_PREVIEW": '"1"',
    localStorage: "previewStorage",
    sessionStorage: "previewStorage",
  },
});
const asset = (ext) =>
  bundle.outputFiles.find((file) => file.path.endsWith(ext)).text;
const notices = await Promise.all(
  ["react", "react-dom", "scheduler", "lucide-react", "fflate"].map(
    async (name) =>
      name +
      "\n" +
      (await readFile("node_modules/" + name + "/LICENSE", "utf8")),
  ),
);
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Folio · Project demo</title><style>${asset(".css")}</style></head>
<body><div id="app"></div><noscript><p>JavaScript를 켜고 파일을 다시 열어주세요.</p><p lang="en">Enable JavaScript and reopen this file.</p></noscript>
<script>${asset(".js")}</script>
<!-- Third-party notices
${notices.join("\n\n").replaceAll("-->", "-- >")}
--></body></html>`;
const zip = new JSZip();
zip.file("Folio.html", html, { date: new Date("2000-01-01T00:00:00Z") });
const bytes = await zip.generateAsync({
  type: "nodebuffer",
  compression: "DEFLATE",
  compressionOptions: { level: 9 },
});
const output = "demo/Folio.zip";
if (process.argv.includes("--check")) {
  if (!bytes.equals(await readFile(output)))
    throw Error("Run npm run preview:build to refresh the project preview.");
} else await writeFile(output, bytes);
console.log(output, bytes.length, "bytes");
