# 한 프로젝트를 두 사람이 이어서 작업하기

전체 앱의 **팀 공유**는 한 서버에서 프로젝트 하나를 버전별로 주고받는 선택 기능이다. 오프라인 ZIP에서는 사용할 수 없다.

1. 소라가 WBS에서 담당자와 일정을 정하고 **팀 공유 → 개인 키 → 최신본 확인**을 누른다. 프로젝트 이름과 건수를 확인한 뒤 **전체 업무 공유**를 누르면 첫 버전이 만들어진다. 필터로 가린 업무와 설명, 기준 일정도 포함된다.
2. 준이 다른 브라우저에서 자기 키로 접속해 **최신본을 사본으로 열기**를 누른다. 이 사본에서 업무를 수정하고 **변경사항 저장**을 누르면 이 브라우저에만 저장된다.
3. 준이 팀 공유에서 최신본을 확인하고 **전체 업무 공유**를 누르면 다음 버전이 된다. 소라는 최신본을 다시 열어 변경을 받는다. 공유 후 로컬 실행 취소 기록은 초기화된다.
4. 두 사람이 같은 버전에서 출발했다면 먼저 공유한 한 명만 새 버전을 만든다. 뒤에 공유한 사람은 **최신본을 사본으로 열기**를 누른다. 상단 프로젝트 선택기로 이전 초안과 최신본을 번갈아 보고 필요한 변경을 최신본에 직접 옮긴다. 같은 프로젝트의 다른 업무를 수정한 경우에도 이 절차를 따른다.

전체 프로젝트를 수동으로 공유한다. 실시간 편집, 자동 병합, OpenProject 쓰기는 지원하지 않는다. 모든 키 소유자가 프로젝트 전체를 읽고 공유할 수 있다. 사이트 데이터를 지우면 공유 전의 로컬 초안은 사라진다.

## 최초 계획과 현재 공유본 비교하기

1. 공유할 때 **공유 메모**에 합의 내용이나 변경 이유를 300자 안으로 적는다. 이 메모는 팀 서버에 해당 버전과 함께 저장된다.
2. **팀 공유 → 최신본 확인 → 공유 이력 보기**를 연다. 서버가 개인 키로 확인한 공유자와 서버 시각, 공유 메모가 표시된다. **이전 버전**과 **다음 버전**으로 이동해도 현재 프로젝트는 바뀌지 않는다.
3. v2는 자동으로 최초 공유본과 비교한다. v3부터 **비교 기준**을 직전 공유본 또는 최초 공유본으로 바꿀 수 있다. 최종 종료일은 각 버전에 입력된 가장 늦은 종료일이다. 따로 저장한 기준 일정을 교체해도 최초 공유본은 유지된다.
4. **날짜 변경만**을 켜면 두 버전에 모두 존재하면서 시작일이나 종료일이 달라진 업무를 추린다. 추가·삭제, 이름, 담당자, 상태와 연결 변경은 전체 목록에서 확인한다. 한 번에 20건을 표시한다.
5. 업무의 **결정 이력**은 사유를 입력한 초안에서 가져온다. 공유자는 그 버전을 게시한 사람이다. 개인 브라우저에서 실제로 내용을 입력한 사람은 인증하지 않는다. 팀 서버의 공유 메모와 이전 버전들은 개별 프로젝트 JSON에 포함되지 않는다.

![휴대폰에서 최초 공유본과 세 번째 공유본을 비교하는 예시](../screenshots/folio-team-history-ko.png)

공유 업무 번호를 보존하지 않던 버전의 사본은 같은 업무가 삭제와 추가로 보일 수 있다. 이전 사본에서 작업 중이라면 초안을 백업하고 최신본을 새 사본으로 열어 필요한 변경을 옮긴다.

## 서버 설정

기본값은 꺼짐이다. Node.js 서버 한 대에서 쓰기 가능한 영구 디렉터리를 지정한다. 같은 디렉터리 안에서 하드 링크 생성을 지원해야 한다. 버전마다 전체 파일이 남으므로 용량과 백업을 관리한다. 저장 파일은 평문이다. 공개 웹 경로와 저장소 밖에 두고 서비스 계정만 접근하도록 한다.

- 빌드와 실행 환경에 `NEXT_PUBLIC_FOLIO_TEAM=1`을 지정한다.
- 서버에만 `FOLIO_TEAM_DIR`을 절대 경로로 설정한다. 처음에는 빈 전용 디렉터리를 쓴다.
- 서버의 `FOLIO_TEAM_MEMBERS`에 표시 이름을 키로, 각자의 서로 다른 무작위 문자열을 값으로 갖는 JSON 객체를 넣는다. 각 문자열은 공백 없이 32~128자다. 키를 개인별로 전달하고 퇴사나 유출 시 교체한 뒤 서버를 재시작한다.
- 로컬 PC 밖에서 사용할 때는 HTTPS와 접근 제한을 적용한다. 개인 키는 서버 비밀 설정에 보관하고 로그나 저장소에 남기지 않는다.

## Local two-browser trial

Run from the repository root after installing dependencies. This creates temporary data and two disposable keys. Keep this terminal private. Use a separate browser profile for each member.

```sh
export NEXT_PUBLIC_FOLIO_TEAM=1
export FOLIO_TEAM_DIR="$(mktemp -d)"
export FOLIO_TEAM_MEMBERS="$(node -e 'console.log(JSON.stringify({Sora:crypto.randomUUID(),Jun:crypto.randomUUID()}))')"
printf '%s\n' "$FOLIO_TEAM_MEMBERS"
npm run dev:projects
```

Open [Projects](http://127.0.0.1:3457/projects). In **Team sharing**, enter Sora’s key, check the latest version and publish all tasks. Jun opens the latest copy with a separate key. Drafts stay local until explicitly published. A stale submission keeps both versions separate. Copy outstanding edits into the latest project before publishing again.

For the [browser regression test](../e2e/project-team.spec.ts), use a fresh empty trial directory. In the same shell environment with the trial server running in the background, run the following command. Never use live keys or production data.

```sh
FOLIO_QA_KEYS="$FOLIO_TEAM_MEMBERS" PLAYWRIGHT_SKIP_WEBSERVER=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3457 npx playwright test e2e/project-team.spec.ts
```

## 공유 이력 검증 기록

2026-12-18에 `e840eb7` 기반 작업본을 로컬에서 빌드하고 테스트 전용 저장소와 키 두 개로 확인했다.

- [두 사용자 시험](../e2e/project-team.spec.ts)에서 먼저 게시한 변경과 충돌한 초안이 모두 남았다. 390px 너비의 Chromium에서 v3를 v2와 v1에 각각 비교했고, 제목과 일정을 바꾼 업무가 한 건으로 표시됐다. [비교 화면](../screenshots/folio-team-history-ko.png)
- [개인 초안 시험](../e2e/projects.spec.ts)에서 WBS 검색, 간트차트에서 같은 업무 열기, JSON 사본 복원 후 사유 보존을 확인했다.
- [공유 API](../src/app/api/project-team/route.test.ts)와 [업무 번호 변환](../src/app/projects/project-backup.test.ts)은 자동 시험으로 확인했다. 전체 시험 중 대규모 WBS 순회, 체험판 전환, 영어 전환에서 시간 초과가 발생했고 각각 단독 재실행에서 통과했다.

실제 운영 데이터와 실물 휴대폰은 이 검증에 포함하지 않았다.

## 진행률 공유 검증

2026-12-18 공개 Folio 작업본(e840eb7 기반)의 로컬 개발 서버와 분리된 테스트 저장소에서 [두 사용자 시험](../e2e/project-team.spec.ts)을 진행했다. Jun이 2.2를 완료해 v4로 공유했다. Sora가 최신본을 열었을 때 2.2 완료 취소 버튼, 제품 개발 82%, 전체 실행 업무 7건 중 3건 완료를 확인했다. [WBS 시험](../e2e/projects.spec.ts)에서는 새로고침 후 완료 취소, 40% 복원, 65% 직접 입력, 처리자와 결과 메모 저장을 확인했다. [집계 및 백업 시험](../src/app/projects/task-progress.test.ts)에는 중첩된 업무, 미완료 반올림, 백업에서 이전 상태 복원을 포함한다.

## 내가 확인한 뒤 바뀐 업무

팀 최신본을 사본으로 열고 WBS의 **동료 변경**을 누른다. 첫 사본이나 첫 공유가 기준이다. 이후 여러 버전을 건너뛰어도 각 업무를 마지막으로 공유한 동료 이름이 보인다. 업무를 열면 그 사본의 버전까지 확인된다. 이전 사본에서 읽은 기록이 더 최근 버전의 변경까지 지우지는 않는다. 삭제된 업무는 공유 이력에서 확인한다.

확인 기록은 브라우저와 팀, 개인 키에 연결된 표시 이름별로 구분한다. 개인 키는 저장하지 않는다. 브라우저 데이터를 지우면 기록도 초기화된다. 기기 간 동기화와 실시간 수신은 지원하지 않는다. 업데이트 전 공유본에는 변경 표시가 없어 새 버전을 공유한 뒤부터 적용된다.
