type Issue = {
  number: number;
  title: string;
  state: string;
  pull_request?: unknown;
};
type Commit = { sha: string; commit: { message: string } };
export async function GET() {
  const repo = process.env.NEXT_PUBLIC_FOLIO_REPO;
  if (!repo || !/^[-\w.]+\/[-\w.]+$/.test(repo)) return Response.json([]);

  // 공개 저장소의 메타데이터만 요청한다. 업무나 검색어를 전송하지 않는다.
  async function read(path: string) {
    const response = await fetch(
      "https://api.github.com/repos/" + repo + "/" + path,
      { next: { revalidate: 120 } },
    );
    if (!response.ok) throw Error();
    return response.json();
  }
  try {
    const [issues, commits]: [Issue[], Commit[]] = await Promise.all([
      read("issues?state=all&per_page=50"),
      read("commits?per_page=30"),
    ]);
    return Response.json([
      ...issues.map((i) => ({
        path: (i.pull_request ? "pull/" : "issues/") + i.number,
        ref: (i.pull_request ? "PR" : "이슈") + " #" + i.number,
        title: i.title,
        state: i.state,
      })),
      ...commits.map((c) => ({
        path: "commit/" + c.sha,
        ref: c.sha.slice(0, 7),
        title: c.commit.message.split("\n")[0],
        state: "commit",
      })),
    ]);
  } catch {
    return Response.json({ error: "GitHub 조회 실패" }, { status: 502 });
  }
}
