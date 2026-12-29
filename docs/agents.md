# Try Folio with an AI agent

[한국어](#한국어) · [Example data](../src/mcp/agent-demo.ts) · [Schedule calculation](../src/mcp/wbs-options.ts)

**Can we keep the January 14 launch?** In this fictional project, Sora has training during release QA. The agent asks Folio to compare waiting for Sora with asking a teammate to take over. You decide whether to request a change.

## Run the example

Use the [source repository](../), Node.js 22.22.2 or later in the 22.x series and npm. Run these commands in the folder containing `package.json`.

```sh
npm ci
npm run mcp:demo
```

After installation, the example runs offline. A local Model Context Protocol (MCP) client calls the same `wbs_schedule_options` tool used for team schedules. It uses four sample tasks held in memory. It never reads your connection files or calls an AI model. The separate [browser preview](../demo/README.md) has its own sample project.

| What Folio checks | What the agent can explain |
| --- | --- |
| Build ends Friday, Jan 8, 2027. One working day must pass before QA. | QA can start Tuesday, Jan 12. |
| Sora has training Jan 12–15. Launch depends on QA. | Keeping Sora moves QA to Jan 18–19. One downstream task, launch, slips. |
| Jun has no overlapping task in the project. | QA on Jan 12–13 keeps launch on track if Jun agrees. Check leave and other projects first. |

## Try it from your agent

For a terminal agent, run `npm run --silent mcp:demo -- --json` for the tool response. For an MCP client, add a **stdio** server named `folio-sample`. Set its working directory to the repository root, command to `npm`, and arguments to `["run", "--silent", "mcp:demo", "--", "--stdio"]`. Use a separate name for any live connection.

> Use only folio-sample. Compare both plans for QA #7. Then call wbs_schedule_options again with id 7 and start 2027-01-13. Can we still launch on January 14?

The extra day pushes QA through January 14, so even the handoff delays launch. Check `earliestSlot.furtherDelays` against `keepOwner.furtherDelays`. The sample exposes one read-only tool. Your AI client may use its own plan or API key when you ask it a question.

## Connect your team

A live WBS requires a Folio team server with **계정 메뉴 → AI 연결** (Account menu → AI connection). Use an approved AI client because the tasks it reads may be shared with the model.

1. Select Codex, Claude Code or Gemini CLI and start with **조회만** (read access). Download the connection file on the same PC.
2. Within ten minutes run `npm run mcp:connect -- /path/to/downloaded-file.json` from the source repository. Review and run the registration command it prints, then restart your client. Keep the file and registration details private.
3. Ask which project and account are connected. Try “Which tasks are waiting on predecessors?” or “Show what changed since I last checked.” A schedule comparison never saves assignments.
4. With proposal permission, ask for a preview first. Confirm the tasks and dates before submission. A team administrator reviews planning proposals in Folio. Team notes are shared immediately on submission. A separate permission allows direct progress updates for your own tasks.

With a compatible team server, you can continue from the live comparison. Ask “Show me just the changes if Jun takes QA.” The agent uses the selected option to preview one task. Check the dates and the effect on dependent tasks, then explicitly request submission. Other tasks stay put. If the plan or team has changed, compare again. The offline example remains read-only.

[Team WBS and Google Sheets guide in Korean](wbs-mcp.md) · [Personal journal, document and board tools](MCP.md)

## 한국어

**소라가 교육을 가도 1월 14일에 출시할 수 있을까요?** 가상 업무 네 건으로 실제 일정 비교 도구를 실행해 보세요. 브라우저 체험판과 별개의 예시입니다.

[소스 저장소](../)를 받아 Node.js 22.22.2 이상 22.x와 npm을 준비하세요. `package.json`이 있는 폴더에서 실행합니다.

```sh
npm ci
npm run mcp:demo -- --ko
```

설치 후에는 인터넷이나 AI 키가 필요 없습니다. 로컬 MCP 클라이언트가 메모리에 있는 예시만 읽습니다. 팀 연결 파일은 사용하지 않습니다.

- **검수 시작일**은 2027년 1월 12일입니다. 개발이 8일 금요일에 끝나면 평일 하루를 기다려야 합니다.
- **소라가 맡으면** 12~15일 교육과 겹쳐 검수가 18~19일로 옮겨갑니다. 검수 뒤에 시작하는 출시도 밀립니다.
- **준이 맡으면** 12~13일에 검수할 수 있습니다. 등록된 업무가 겹치지 않아도 휴가와 다른 프로젝트는 준에게 확인하세요.

### 내 에이전트로 직접 물어보기

터미널에서 `npm run --silent mcp:demo -- --json`을 실행하면 에이전트가 읽을 원본 결과가 나옵니다. MCP 클라이언트에서는 아래 설정으로 예시 서버를 추가하세요.

| 설정 | 값 |
| --- | --- |
| 이름과 연결 방식 | `folio-sample` · stdio |
| 작업 폴더 | 이 저장소의 `package.json`이 있는 폴더 |
| 명령 | `npm` |
| 인수 | `["run", "--silent", "mcp:demo", "--", "--stdio"]` |

> folio-sample만 사용해서 7번 검수 업무의 두 대안을 비교해줘. 그다음 시작일을 2027-01-13으로 바꿔 가정해 봐. 그래도 14일에 출시할 수 있을까?

하루 늦추면 준이 맡아도 14일까지 검수해야 하므로 출시가 밀립니다. 예시 서버는 조회 도구 하나만 제공합니다. 연결한 AI에 질문할 때는 해당 계정이나 API 키의 사용량이 발생할 수 있습니다.

실제 프로젝트는 팀 서버의 **계정 메뉴 → AI 연결 → 조회만**으로 시작하세요. 제안 권한이 있으면 “준이 맡는 안만 보여줘”라고 말해 변경 전후를 확인하고 별도로 제출을 요청할 수 있습니다. [일정 비교부터 승인 요청까지](wbs-mcp.md#비교한-안을-승인-요청으로-보내기) · [개인 일지·문서·보드 연결](MCP-GUIDE.md)
