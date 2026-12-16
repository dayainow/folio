<h1 align="center">Folio</h1>

<p align="center">
  <strong>업무는 한 번만 입력하고, 여섯 가지 보기로 관리하세요.</strong><br>
  WBS에서 잡은 일정은 간트차트에, 칸반에서 바꾼 상태는 대시보드에 바로 반영됩니다.
</p>

<p align="center">
  <a href="https://github.com/dayainow/folio/raw/30e1ff193dfc4d43bed6308770e13f1f177b0de4/demo/Folio.zip"><strong>설치 없이 체험하기 ↓</strong></a>
  &nbsp; · &nbsp; <a href="#빠른-시작">내 PC에서 계속 쓰기</a>
  &nbsp; · &nbsp; <a href="#출시-전-점검">예시 따라 하기</a>
  &nbsp; · &nbsp; <a href="README.en.md">English</a>
</p>

<p align="center">ZIP을 풀고 <code>Folio.html</code>을 열어보세요. 계정도 서버도 필요 없습니다.<br>
제품 출시 업무 10건이 들어 있습니다. 체험판은 새로고침하면 초기화됩니다.</p>

![Folio 대시보드. 출시 업무 10건 중 검토 대기 1건, 일정 미정 1건, 완료 3건과 일별 일정, 마감 히트맵, 업무 계층이 보입니다.](screenshots/projects-dashboard.png)

**이번 주에 마감이 몰린 날은 언제일까요?** 히트맵에서 날짜를 누르면 그날 마감하는 업무가 열립니다. 검토를 기다리는 일이 궁금하면 도넛 차트에서 **검토**를 선택하세요. 목록에서 바로 업무를 열어 일정과 진행률을 바꿀 수 있습니다.

**첫 번째로 해볼 일**은 일정이 비어 있는 업무를 찾는 겁니다. 대시보드에서 **WBS에서 일정 미정 업무 찾기**를 누르면 해당 업무와 상위 단계가 함께 열립니다. **CSV 다운로드**를 누르면 필터에 맞는 업무만 파일로 남길 수 있습니다. [체험판 소스와 검증 방법](demo/README.md)

## 빠른 시작

체험판에서 바꾼 내용은 탭을 닫거나 새로고침하면 사라집니다. 프로젝트 초안을 계속 보관하거나 일지와 문서를 쓰려면 아래 방법으로 전체 앱을 실행하세요. 체험판의 CSV는 목록 확인용이며 전체 앱에 초안을 자동으로 옮겨주지는 않습니다.

1. [Node.js 22](https://nodejs.org/en/download)와 npm을 준비하고 [예시 화면과 같은 버전의 ZIP](https://github.com/dayainow/folio/archive/30e1ff193dfc4d43bed6308770e13f1f177b0de4.zip)을 내려받아 압축을 풉니다.
2. `package.json`이 있는 폴더에서 터미널을 열고 아래 두 줄을 실행합니다.

```bash
npm ci
npm run dev:projects
```

3. 터미널을 켜 둔 채 **[제품 출시 프로젝트 열기 →](http://127.0.0.1:3457/projects)** 를 누르세요. 이번 달 일정으로 채워진 대시보드가 열립니다.

다음부터는 같은 폴더에서 `npm run dev:projects`만 실행하세요. 종료할 때는 터미널에서 `Ctrl+C`를 누릅니다.

> **전체 앱에서 바꾼 내용은 어디에 저장되나요?**<br>
> 프로젝트에서 **초안 저장**을 누르면 지금 쓰는 브라우저의 **내 초안**에 남습니다. 같은 브라우저와 주소로 다시 열어 보세요. 다른 기기나 팀원에게 자동으로 공유되지 않으며, 사이트 데이터를 지우면 초안도 삭제됩니다.

## 출시 전 점검

출시 승인은 26일입니다. 그런데 개발 업무 하나에 날짜가 빠져 있습니다. 예시 프로젝트에서 이 일을 찾아 일정에 넣어 보세요.

### 1. WBS에서 빠진 일정 찾기

**WBS → 일정 미정**을 누르면 **2.3 키보드 탐색 점검**과 상위 단계인 **제품 개발**이 함께 보입니다. 업무를 열어 시작일을 이번 달 17일, 종료일을 19일로 정하세요. 상태를 **진행 중**으로 바꾸고 **초안 저장**을 누릅니다.

![WBS에서 제품 개발 아래 2.3 키보드 탐색 점검의 담당자와 일정이 비어 있는 모습](screenshots/projects-wbs.png)

### 2. 간트차트에서 겹치는 작업 확인하기

**간트차트**를 열면 방금 저장한 **#7 키보드 탐색 점검**이 17일부터 19일까지 표시됩니다. 바로 위의 **모바일 레이아웃 조정**과 이틀이 겹칩니다. 두 일을 같은 사람이 맡아도 될지 판단할 수 있습니다.

![간트차트에서 17일과 18일에 모바일 레이아웃 조정과 키보드 탐색 점검이 겹치고 26일에 출시 승인 마일스톤이 있는 모습](screenshots/projects-gantt.png)

### 3. 칸반에서 다음 검토 준비하기

**칸반 보드**의 **진행 중** 열에서 같은 업무를 찾아보세요. 점검을 마쳤다면 카드를 **검토**로 옮기고, 대시보드로 돌아가면 **검토 대기**가 1건에서 2건으로 늘어납니다.

![칸반 보드의 진행 중 열에 추가된 키보드 탐색 점검과 검토 중인 검색 화면 구현](screenshots/projects-board.png)

날짜를 먼저 정하고 싶다면 **캘린더**, 출시 단계와 마일스톤을 함께 보고 싶다면 **로드맵**을 열어보세요. [여섯 가지 보기 사용법](docs/projects.md)

## 일정이 바뀐 이유도 남겨두세요

[일지와 문서 열기](http://127.0.0.1:3457/)에서 오늘의 결정과 다음에 확인할 일을 기록하세요. 반복해서 쓰는 검수 기준은 Markdown 문서로 만들고, 일지에서 `[[출시 체크리스트]]`처럼 연결할 수 있습니다. 나중에 `Cmd/Ctrl + K`로 다시 찾으세요.

<details>
<summary>일지 화면과 연동 옵션 보기</summary>

![날짜별 기록과 태그를 볼 수 있는 Folio 일지](screenshots/dashboard.png)

- **GitHub**에서 공개 저장소의 이슈, PR, 커밋을 찾아 업무에 연결할 수 있습니다. 연결 정보는 브라우저에 저장됩니다.
- **OpenProject**는 별도 Python 클라이언트가 있는 로컬 개발 환경에서 조회할 수 있습니다. Folio의 초안은 원본을 변경하지 않습니다.

[연동 설정과 제한 사항](docs/projects.md) · [저장 방식](docs/GETTING-STARTED.md) · [문제 해결](docs/TROUBLESHOOTING.md)

</details>

## 더 알아보기

[기능 안내](docs/FEATURES.md) · [기여 방법](docs/CONTRIBUTING.md) · [아키텍처](docs/ARCHITECTURE.md) · [배포](docs/DEPLOY.md) · [보안](docs/SECURITY.md) · [MCP](docs/MCP-GUIDE.md) · [버전 이력](VERSION.md) · [이전 기능별 안내와 릴리스 기록](https://github.com/dayainow/folio/blob/cc7120d92374bd4e53255589e84b1b3df615196a/README.md)

## 라이선스

Copyright (c) dayainow. All rights reserved.

사전 허가 없이 복제·재배포·상업적 이용을 할 수 없습니다.
기여 시 [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)를 따라 주세요.
