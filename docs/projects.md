# Folio 프로젝트

`npm run dev:projects`로 실행한 후 [프로젝트 화면](http://127.0.0.1:3457/projects)을 연다. 연동 설정이 없거나 운영 빌드를 쓰면 예시 업무가 표시된다.

## 처음 사용하기

1. **WBS**에서 **일정 미정**을 누르면 ‘키보드 탐색 점검’과 상위 단계가 표시된다. 계층 번호는 전체 트리 순서로 계산한다. 필터를 바꿔도 같은 업무의 번호는 유지된다.
2. **미배정**을 누르면 담당자가 비어 있는 두 업무가 나온다. **전체**로 돌아와 업무를 열고 일정과 진행률을 수정한 뒤 **초안 저장**을 누른다.
3. **내 초안**에서 수정한 업무를 확인하고 간트차트나 캘린더로 이동한다. 예시 날짜는 처음 조회한 달에 맞춰 생성된다.

## 개인 PC 연동

로컬 개발 서버는 루프백으로만 실행한다. .env.local에 다음 설정을 추가하고 서버를 다시 시작한다. 각 프로젝트마다 서로 다른 NEXT_PUBLIC_FOLIO_WORKSPACE 값을 사용한다. NEXT_PUBLIC 접두사가 있는 값은 브라우저에 전달되므로 비밀을 넣지 않는다.

```dotenv
FOLIO_OP_MODULE=/absolute/path/to/openproject-client
OPENPROJECT_MCP_URL=https://pm.example.org/mcp
FOLIO_OP_PROJECT=example
FOLIO_OP_QUERIES=10,11
NEXT_PUBLIC_FOLIO_WORKSPACE=example
NEXT_PUBLIC_FOLIO_REPO=dayainow/folio
```

- Python 3과 기존 OpenProject 클라이언트가 필요하다. FOLIO_OP_MODULE은 Client, Request, open_endpoint를 제공하는 신뢰할 수 있는 mcp.py가 위치한 디렉터리다. 서버는 OPENPROJECT_TOKEN 환경변수 또는 해당 디렉터리의 개인 토큰 파일을 읽는다. 이 클라이언트와 토큰은 공개 저장소에 포함하지 않는다.
- 공식 MCP에서 프로젝트와 업무를 읽고, 지정한 저장 조회의 구성원만 REST API v3로 읽는다. 저장된 보기가 필요 없으면 FOLIO_OP_QUERIES를 생략한다. 상단 새로고침으로 최신 내용을 확인한다.
- GitHub 목록 조회는 지정한 공개 저장소에서 최근 이슈·PR 최대 50건과 커밋 최대 30건을 가져온다. 검색과 업무별 연결·해제는 브라우저에서 처리한다. GitHub에 업무 내용을 전송하지 않는다.
- 원본은 탭 세션에, 초안과 GitHub 연결은 로컬 저장소에 남는다. 공유 PC에서는 사용하지 않는다. 초안은 상태·진행률·일정·설명을 수정해도 원본에 기록되지 않는다. 마지막 초안 변경만 한 번 취소할 수 있다. GitHub 연결은 별도로 해제한다.
- 작은 화면에서는 달력 날짜를 선택하고 아래 목록에서 미정 업무를 고른 뒤 날짜를 확인해 초안으로 저장한다. 간트차트에서 해당 월의 배치를 확인한다. WBS 검색은 상위 경로를 함께 보여준다.

## 프로젝트 주소 선택

개발 중 별도 팀 서버를 사용하려면 서버 환경변수 `FOLIO_TEAM_PROJECT_URL`에 HTTPS 주소를 지정한다. 같은 PC에서 실행 중인 프로젝트 서버는 `FOLIO_LOCAL_PROJECT_PORT`에 포트를 지정한다. 두 값이 모두 있으면 팀 주소가 우선한다. 이 설정은 개발 모드의 주소 이동에만 사용한다. 공개 예시를 시험할 때는 두 값과 `FOLIO_OP_MODULE`을 비운다.

## 검증

OpenProject v18.0.2의 공개 프런트엔드 파일 5개를 JavaScript로 변환한 후 REA 6.7.0으로 분석했다. hierarchy-render-pass의 조상 표시와 timeline-milestone-cell-renderer의 단일 날짜 동작을 참고했다.

- Folio 4.2.0 개발 브랜치에서 `npm test -- src/app/projects/model.test.ts`로 계층, 날짜, 공수 변환을 검증했다.
- 개발 서버를 실행하고 `PLAYWRIGHT_SKIP_WEBSERVER=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3457 npm run e2e -- e2e/projects.spec.ts`로 합성 업무 기반 회귀 시험을 실행한다. Chromium 320, 390, 768, 820, 1024, 1280, 1440px에서 여섯 보기의 가로 넘침과 모바일 일정 배치·취소를 확인했다. 재현 코드는 e2e/projects.spec.ts에 있다.

## 대시보드에서 업무 찾기

현재 필터에 맞는 업무와 이 브라우저에 저장한 초안을 함께 표시한다. 일별 예정 업무는 시작일과 마감일을 모두 포함해 3주간 집계한다. 막대와 면적을 전환하거나 날짜를 눌러 업무를 연다. 마감 집중도는 6주 동안의 마감 건수를 보여주며 시작일이 없어도 마감일이 있으면 포함한다.

도넛의 범례를 누르면 해당 상태의 업무를 확인할 수 있다. 업무 계층에서는 상위·하위 업무명을 눌러 기준을 바꾸고 오른쪽 화살표로 상세를 연다. 계층은 WBS의 상하위 관계를 표시하며 작업 순서를 뜻하지 않는다.
