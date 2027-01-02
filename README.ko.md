# Folio

**일정을 하나 옮기면 어떤 업무와 겹칠까요?** Folio에서는 업무 목록에서 날짜를 바꾸고, 간트차트에서 겹치는 구간을 확인하고, AI 에이전트와 담당자를 바꿨을 때의 출시일을 비교할 수 있습니다.

[**브라우저에서 체험하기 →**](https://dayainow.github.io/folio/?lang=ko) · [오프라인 ZIP](demo/Folio.zip?raw=true) · [사용 가이드](docs/walkthrough.ko.md) · [English](README.md)

[![제품 출시 프로젝트의 진행률과 마감일, 일정이 비어 있는 업무 한 건을 보여 주는 대시보드](screenshots/projects-dashboard.png)](https://dayainow.github.io/folio/?lang=ko)

## 두 업무가 겹치는 날 찾기

체험판에는 제품 출시 업무 10건이 들어 있습니다. 로그인 없이 바로 수정해 보세요.

1. 대시보드에서 **WBS에서 일정 미정 업무 찾기**를 누르고 **#7 키보드 탐색 점검**을 엽니다.
2. **이번 달 17~19일로 체험**을 누른 뒤 **변경사항 저장**을 선택합니다.
3. **간트차트에서 새 일정 보기**를 누르세요. **#6 모바일 레이아웃 조정**과 17일, 18일이 겹칩니다. 7번 업무를 19일로 옮기면 어떻게 달라질까요?

새로고침하거나 탭을 닫으면 예시가 초기화됩니다. 이어서 작업하려면 **백업 및 복원 → JSON 백업 다운로드**로 먼저 저장하세요. 오프라인에서는 ZIP을 풀고 `Folio.html`을 열면 됩니다.

## 내 PC에서 계속 쓰기

[Node.js 22.22.2 이상 권장](https://nodejs.org/en/download) · Git · npm

```sh
git clone https://github.com/dayainow/folio.git
cd folio
npm ci
npm run dev:projects
```

[프로젝트 열기](http://127.0.0.1:3457/projects)에서 바로 시작하거나 **백업 및 복원 → 새 프로젝트로 복원**으로 체험판의 작업을 가져오세요. 초안은 같은 주소와 브라우저 프로필에 남습니다. 종료는 `Ctrl+C`, 다시 시작할 때는 `npm run dev:projects`만 실행하세요.

[엑셀에서 업무 가져오기](docs/walkthrough.ko.md#엑셀에서-업무-가져오기) · [팀 공유 설정](docs/team-sharing.md) · [문제 해결](docs/TROUBLESHOOTING.md)

## 담당자가 바뀌면 출시일도 바뀔까요?

소라가 검수 기간에 교육을 받습니다. 그대로 진행하면 검수는 1월 18~19일로 밀립니다. 준이 맡을 수 있다면 12~13일에 끝내고 **14일에 출시**할 수 있습니다.

설치한 폴더에서 `npm run mcp:demo -- --ko`를 실행하면 Folio의 일정 비교 도구가 두 경우를 계산합니다. 가상 데이터를 사용하며 AI 키가 필요 없습니다. 비교만으로 담당자나 일정이 바뀌지는 않습니다.

[Codex·Claude Code·Gemini CLI 연결하기](docs/agents.md#한국어) · [팀 프로젝트 연결하기](docs/wbs-mcp.md)

## 더 알아보기

[기능 안내](docs/FEATURES.md) · [기여 방법](docs/CONTRIBUTING.md) · [아키텍처](docs/ARCHITECTURE.md) · [배포](docs/DEPLOY.md) · [보안](docs/SECURITY.md) · [MCP](docs/MCP-GUIDE.md) · [버전 이력](VERSION.md) · [이전 기능별 안내와 릴리스 기록](https://github.com/dayainow/folio/blob/cc7120d92374bd4e53255589e84b1b3df615196a/README.md)

## 라이선스

Copyright (c) dayainow. All rights reserved.

사전 허가 없이 복제·재배포·상업적 이용을 할 수 없습니다.
기여 시 [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)를 따라 주세요.
