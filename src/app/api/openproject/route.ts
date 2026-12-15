import { example } from "./example";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

export async function POST(request: Request) {
  if (!process.env.FOLIO_OP_MODULE || process.env.NODE_ENV !== "development")
    return Response.json(example());
  const host = request.headers.get("host");
  if (
    !host ||
    !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
    request.headers.get("origin") !== "http://" + host ||
    request.headers.get("x-folio") !== "projects"
  ) {
    return new Response(null, { status: 403 });
  }
  try {
    const { stdout } = await promisify(execFile)(
      "python3",
      [join(process.cwd(), "scripts/openproject-read.py")],
      {
        timeout: 60000,
        maxBuffer: 5_000_000,
      },
    );
    return Response.json(JSON.parse(stdout), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
