# Folio

**개발 일지부터 출시 계획까지 한곳에서 관리하는 로컬 우선 워크스페이스**

Folio에서 작업 내용을 일지에 남기고, 문서를 연결하고, 프로젝트의 진행 상황을 확인하세요. 프로젝트 화면에서는 하나의 업무 목록을 여섯 가지 방식으로 볼 수 있습니다.

[기업 도입 검토](docs/enterprise/README.md) · [English brief](docs/enterprise/README.en.md) · [빠른 시작](#빠른-시작) · [프로젝트 사용법](docs/projects.md) · [온보딩](docs/ONBOARDING.md) · [버전 이력](VERSION.md)

![제품 출시 예시 프로젝트의 WBS. 단계별 업무, 담당자, 일정과 진행률을 표시합니다.](screenshots/projects-wbs.png)

## 빠른 시작

Node.js 22와 npm을 사용합니다. 아래 명령은 현재 브랜치의 저장소 루트에서 실행하세요.

```bash
npm ci
npm run dev:projects
```

[프로젝트 열기](http://127.0.0.1:3457/projects) · [일지와 문서 열기](http://127.0.0.1:3457/)

별도 계정이나 API 키 없이 예시 업무 10건으로 시작합니다. 기존 `npm run dev` 명령을 사용하면 [3456 포트](http://localhost:3456/projects)에서 열립니다.

## 프로젝트

| 확인할 내용 | 보기 | 사용 방법 |
|---|---|---|
| 전체 진행 상황 | 대시보드 | 상태별 업무 수와 일정 미정 항목을 확인합니다. |
| 지금 진행 중인 작업 | 칸반 보드 | 카드를 다른 열로 옮기거나 상세 창에서 상태를 바꿉니다. |
| 빠진 일정이나 담당자 | WBS | **일정 미정** 또는 **미배정**을 선택합니다. 상위 경로와 계층 번호가 유지됩니다. |
| 업무별 기간 | 간트차트 | 월을 이동하며 업무 기간과 마일스톤을 확인합니다. |
| 날짜별 업무 | 캘린더 | 날짜를 선택해 초안을 만들고, 모바일에서 미정 업무를 배치합니다. |
| 단계별 목표 | 로드맵 | 단계별 마일스톤과 하위 업무를 펼쳐봅니다. |

![같은 예시 업무를 대기, 진행 중, 검토, 완료로 나눈 칸반 보드](screenshots/projects-board.png)

**저장 범위** · `/projects`에서 변경한 업무는 현재 브라우저의 **내 초안**에 저장됩니다. 다른 기기나 팀원에게 자동 공유되지 않습니다. 브라우저 데이터를 지우면 초안도 사라집니다.

**선택 연동** · 공개 GitHub 저장소의 이슈·PR·커밋을 업무에 연결할 수 있습니다. OpenProject 조회는 별도 Python 클라이언트가 있는 로컬 개발 환경에서만 지원하며 원본에 쓰지 않습니다. [설정과 제한 사항](docs/projects.md)을 확인하세요.

## 일지와 문서

![Folio 일지 화면](screenshots/dashboard.png)

날짜별 기록에 태그를 붙이고 Markdown 문서를 위키 링크로 연결할 수 있습니다. 검색은 `Cmd/Ctrl + K`로 엽니다. [저장 방식과 첫 설정](docs/GETTING-STARTED.md)에서 로컬 저장과 선택형 연동을 확인하세요.

## 사용 가이드

| 주제 | 문서 |
|------|------|
| **내부 사용 가이드** | [docs/INTERNAL.md](docs/INTERNAL.md) |
| 설치·시작 | [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md) |
| **기여 가이드** | [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) |
| **MCP 가이드** | [docs/MCP-GUIDE.md](docs/MCP-GUIDE.md) |
| MCP 레퍼런스 | [docs/MCP.md](docs/MCP.md) |
| 아키텍처 | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| 배포 | [docs/DEPLOY.md](docs/DEPLOY.md) |
| Beacon 연동 | [docs/BEACON.md](docs/BEACON.md) |
| 접근성 | [docs/A11Y.md](docs/A11Y.md) |
| API 레퍼런스 | [docs/API.md](docs/API.md) |
| 버전 이력 | [VERSION.md](VERSION.md) |
| **플러그인** | [docs/plugins/README.md](docs/plugins/README.md) |
| **보안** | [docs/SECURITY.md](docs/SECURITY.md) |

---

## 개발

```bash
npm run build
npm run lint          # --max-warnings 0
npm run typecheck
npm run qa:smoke
npm run runbook:backup
```

자세한 내용은 **[기여 가이드](docs/CONTRIBUTING.md)**를 참고하세요.

---

<details>
<summary>기존 기능별 안내와 릴리스 기록 펼치기</summary>

이전 릴리스의 사용법과 당시 시험 결과입니다. 현재 프로젝트 화면의 설정은 [프로젝트 사용법](docs/projects.md)을 참고하세요.

## 전체 기능 요약

| 영역 | 기능 |
|------|------|
| **일지** | 날짜별 기록 · 자동 저장 · 태그 · 트리/캘린더/목록 · 통계 · Writing-first · Obsidian |
| **문서** | 마크다운 편집/프리뷰 · `[[위키링크]]` · 링크 그래프 |
| **일정** | 4컬럼 칸반 DnD · 우선순위/태그/즐겨찾기 · Jira · GitHub Issues |
| **프로세스** | Local Gate(P0–P4) · Timeline · 선택형 Beacon 산출물/스냅샷 |
| **검색** | `Cmd/Ctrl+K` · 일지·문서·일정 통합 · 아이콘 확장 검색 |
| **저장** | local / cloud(Supabase) / beacon · 오프라인 큐 · PWA · **저장 관측(P47)** |
| **내보내기** | MD(frontmatter) · HTML · PDF · CSV · JSON · ZIP · 공유 링크 · 임베드 |
| **알림** | 허브(그룹/필터) · 인앱 메시지 · 이메일 요약 · rich 푸시 |
| **연동** | Slack Block Kit · Discord Embeds · GitHub Issues/PR · MCP · 팀 초대/공유 |
| **협업** | Presence · 커서/타이핑/상태 · Yjs Undo/이력 · guest·ACL · 알림 센터 · 주석/@멘션 |
| **배포** | Vercel Preview/Production · Docker/GHCR · Actions CI/Deploy/Rollback/Monitor |
| **레이아웃** | Writing-first · 우측 요약 사이드바(280px) · 모바일 하단 네비/글쓰기 FAB · 스와이프 |
| **모바일** | PWA · Background Sync · 음성/이미지 · 키보드 보정 · FAB · 풀스크린 · 동기화 상태 |

스택: **Next.js 16 · React 19 · Tailwind v4 · shadcn/ui**

---

## 화면

실제 화면(로컬 실행, `로컬` 저장 모드). Writing-first 레이아웃 + 우측 요약 사이드바.

### 일지 — 날짜별 기록 · 태그 · Obsidian 가져오기
![일지](screenshots/dashboard.png)

### 문서 — 마크다운 편집/프리뷰 · `[[위키링크]]` · 링크 그래프
![문서](screenshots/docs.png)

### 일정 — 4컬럼 칸반(Backlog/In Progress/Review/Done) · Jira 동기화
![일정](screenshots/board.png)

### 프로세스 — Local-first Gate(P0–P4) · Timeline · 선택형 Beacon 확장
![프로세스 - Gate와 산출물](screenshots/process.png)
![프로세스 - Timeline 이력](screenshots/process-2.png)

### 가이드 — 앱 안에서 바로 보는 온보딩/기능 안내(`/guide`)
![가이드 - 시작하기](screenshots/guide.png)
![가이드 - 단계별 안내](screenshots/guide-2.png)

---

## Phase 1~34

| Phase | 버전 | 요약 | 상태 |
|-------|------|------|------|
| **1** | 0.2.0 | Board DnD · Journal 태그 · Docs 프리뷰 · Supabase · Jira | ✅ |
| **2** | — | Auth UI · 멀티유저 · Obsidian 가져오기 · 통합 검색 · 고급 UI | ✅ |
| **3** | 0.4.0 | 팀 초대/공유 · 분석(recharts) · Slack/Discord/GitHub | ✅ |
| **4** | 0.5.0 | 배포 자동화 · PROCESS 규약 · Beacon 프로세스 탭 · 저장 모드 토글 | ✅ |
| **5** | 0.6.0 | 성능 · a11y · 문서화 · QA · 배포 강화 | ✅ |
| **6** | 0.7.0 | 모니터링/알림 · Beacon 고도화 · 운영 런북 | ✅ |
| **7** | 0.8.0 | Beacon 양방향 · 자동화/알림 | ✅ |
| **8** | 0.9.0 | 모바일 · 위젯 · PWA/오프라인 | ✅ |
| **9** | 1.0.0 | 실제 배포 (Vercel/Docker · 도메인/SSL · 롤백) | ✅ |
| **10** | 1.1.0 | 링크 그래프 · 내보내기 · MCP · Writing-first 레이아웃 | ✅ |
| **11** | 1.2.0 | 가이드/매뉴얼 · AI 요약 · 고급 분석 · Slack Block Kit | ✅ |
| **12** | 1.3.0 | Discord Embeds · GitHub PR/Board · 자동 배포 파이프라인 | ✅ |
| **13** | **1.4.0** | 실시간 협업 (Presence · Yjs · 주석 · 활동 스트림) | ✅ |
| **14** | **1.5.0** | 모바일 네이티브 (제스처 · 음성 · 이미지 · Background Sync) | ✅ |
| **15** | **1.6.0** | 협업 고도화 (커서 · Undo/diff · 역할 · 공유 · 알림) | ✅ |
| **16** | **1.7.0** | 모바일 고도화 (키보드 · FAB · 동기화 상태 · 풀스크린) | ✅ |
| **17** | **1.8.0** | 실시간 협업 고도화 (Presence 상태 · guest/ACL · 알림 센터) | ✅ |
| **18** | **2.0.0** | v2.0 기반 정비 (Vitest · CSP · CI · 마이그레이션 문서) | ✅ |
| **19** | **2.1.0** | 저장 관측 (감사 로그 · 대시보드 · 무결성 · 알림) | ✅ |
| **20** | **2.2.0** | 협업 서버 옵션 (WebSocket · Yjs · 채팅 · 충돌) | ✅ |
| **21** | **2.3.0** | 고급 보안 (2FA · SSO · RBAC · 감사 · GDPR) | ✅ |
| **22** | **2.4.0** | 성능 관측 · 자동 최적화 (Web Vitals · LHCI) | ✅ |
| **23** | **2.5.0** | 플러그인/확장 (위젯 · 필드 · 마켓) | ✅ |
| **24** | **2.6.0** | 고급 검색/필터 (Lunr · 저장검색 · 실시간) | ✅ |
| **25** | **2.7.0** | 번역/다국어 (ko · en · ja) | ✅ |
| **26** | **2.8.0** | 데이터 마이그레이션 (버전 · SQLite · 롤백) | ✅ |
| **27** | **2.9.0-wip** | 접근성/품질 강화 (WCAG · E2E · 온보딩 · 고대비) | ✅ |
| **28** | **3.0.0** | 실무 편의성 (Quick Capture · 템플릿 · 시간추적 · 북마크) | ✅ |
| **29** | **3.1.0-wip** | 모바일 네이티브 앱 (PWA · 제스처 · 오프라인 · 탭바) | ✅ |
| **30** | **3.2.0** | 일지 트리·캘린더·목록·통계 + UI/UX 개선 5건 | ✅ |
| **31** | **3.3.0** | 문서 버전 관리 (스냅샷 · Diff · 복원/체크아웃) | ✅ |
| **32** | **3.4.0** | 내보내기/공유 고도화 (PDF · HTML · 공유 링크 · 임베드 · 클라우드) | ✅ |
| **33** | **3.5.0** | 알림/메시지 시스템 고도화 (허브 · 인앱 · 이메일 · rich 푸시) | ✅ |
| **34** | **3.6.0** | 일지 보기/문서 탭 단순화 (카드 · 드로어 · 작성|보기) | ✅ |
| **35** | **3.7.0** | 내보내기/리포트 고도화 (PDF · 인쇄 · 자동 리포트) | ✅ |
| **36** | **3.8.0** | 키보드 단축키·커맨드 팔레트·슬래시 명령 | ✅ |
| **37** | **3.9.0** | 테마/다크/고대비/커스텀 프리셋·접근성 | ✅ |
| **38** | **4.0.0** | 성능 최적화 · 테스트 강화 | ✅ |
| **39** | **4.1.0** | AI 자동완성 · 의미검색 · 편집 · 분석 | ✅ |
| **40** | **4.2.0** | Local-first 업무 흐름 · Beacon 선택형 확장 | ✅ |

Phase 40 상세: **P68** Local Process Provider · Beacon 연결/전환 · 실패 복구 · 데이터 보존 — [docs/BEACON.md](docs/BEACON.md)
Phase 39 상세: **P67** OpenAI/Anthropic/Gemini · 의미검색 · 편집/분석 — [docs/AI.md](docs/AI.md)  
Phase 38 상세: **P66** 번들/예산 · Web Vitals · Vitest 80% · Playwright · Storybook/Chromatic · 가상화 — `542a006` · [docs/PERFORMANCE.md](docs/PERFORMANCE.md)  
Phase 37 상세: **P65** Light/Dark/System · 고대비 · 프리셋 · 글자/포커스/모션 — `d6400a1` · [docs/THEMES.md](docs/THEMES.md)  
Phase 36 상세: **P64** ⌘K 팔레트 · 단축키 커스터마이징 · `/` 슬래시 — `86745f8` · [docs/SHORTCUTS.md](docs/SHORTCUTS.md)  
Phase 35 상세: **P63** 고급 PDF · 인쇄 미리보기 · 주간/월간 리포트 · 템플릿 — `94077f7` · [docs/REPORTS.md](docs/REPORTS.md)  
Phase 34 상세: **P62** 일지 보기 카드/필터 드로어 · **P62-1** 문서 작성|보기 분리(`#write`/`#view`) — `61f2d2f` / `807f49c` · `filter-drawer`  
Phase 33 상세: **P61** 알림 허브 · 인앱 메시지 · 이메일 다이제스트 · rich 푸시 — `de0ff3a` · [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md)  
Phase 32 상세: **P60** PDF/HTML/MD · 공유 링크(암호·만료·추적) · iframe 임베드 · Storage 백업 — `7acbd2c` · [docs/EXPORT-SHARE.md](docs/EXPORT-SHARE.md)  
Phase 31 상세: **P59** 문서 스냅샷 · Diff · 복원/체크아웃 · 5분 자동 · `8abaf92`  
Phase 30 상세: **P58** 폴더/트리 · 캘린더 · 목록 · 통계 · 작성/보기 · bulk · UI/UX(에디터·웰컴·버튼·사이드바)  
이력: [VERSION.md](VERSION.md) · 테마: [docs/THEMES.md](docs/THEMES.md) · 단축키: [docs/SHORTCUTS.md](docs/SHORTCUTS.md) · 리포트: [docs/REPORTS.md](docs/REPORTS.md)

---

## v2.0 로드맵 · 마이그레이션

### 로드맵

| 테마 | 내용 | 상태 |
|------|------|------|
| **기반 정비** | Vitest · CI · ARCHITECTURE · CSP · sanitize | ✅ 2.0.0 |
| **저장·관측** | WithFallback 관측성 강화 (P47) | ✅ 2.1.0 |
| **협업** | Presence/Yjs 서버 동기화 옵션 (P48) | ✅ 2.2.0 |
| **보안** | 2FA · SSO · RBAC · 감사 · GDPR (P49) | ✅ 2.3.0 |
| **성능** | Web Vitals · 대시보드 · LHCI · 번들 예산 (P50) | ✅ 2.4.0 |
| **확장** | 플러그인 · 위젯 · 커스텀 필드 · 마켓 (P51) | ✅ 2.5.0 |
| **검색** | Lunr 고급 검색 · 저장 필터 · 실시간 (P52) | ✅ 2.6.0 |
| **다국어** | ko · en · ja i18n · 문서 locale (P53) | ✅ 2.7.0 |
| **마이그레이션** | 버전 스크립트 · SQLite · 롤백 · 검증 (P54) | ✅ 2.8.0 |
| **접근성/품질** | WCAG AA · Playwright · 온보딩 · 고대비 (P55) | ✅ 2.9.0-wip |
| **실무 편의** | Quick Capture · 템플릿 · 시간추적 · 북마크 (P56) | ✅ 3.0.0 |
| **모바일 네이티브** | PWA · 제스처 · 오프라인 · 탭바 (P57) | ✅ 3.1.0-wip |
| **일지 트리** | 폴더 · 캘린더 · 목록 · 통계 · bulk · UI/UX (P58) | ✅ 3.2.0 |
| **문서 버전** | 스냅샷 · diff · 복원 · 체크아웃 (P59) | ✅ 3.3.0 |
| **내보내기/공유** | PDF · HTML · 공유 링크 · 임베드 · 클라우드 백업 (P60) | ✅ 3.4.0 |
| **알림/메시지** | 허브 · 인앱 · 이메일 · rich 푸시 (P61) | ✅ 3.5.0 |
| **UI 단순화** | 일지 보기 · 문서 작성|보기 최소 UI (P62 · P62-1) | ✅ 3.6.0 |
| **내보내기/리포트** | 고급 PDF · 인쇄 · 주간/월간 리포트 · 템플릿 (P63) | ✅ 3.7.0 |
| **키보드 UX** | 커맨드 팔레트 · 단축키 · 슬래시 명령 (P64) | ✅ 3.8.0 |
| **테마/접근성** | Light/Dark/System · 고대비 · 커스텀 프리셋 (P65) | ✅ 3.9.0 |
| **성능/테스트** | 번들 · Web Vitals · E2E · Storybook · 가상화 (P66) | ✅ 4.0.0 |
| **AI** | 자동완성 · 의미검색 · 편집 · 분석 (P67) | ✅ 4.1.0 |
| **DX** | 성능 예산 · 기여/테스트 가이드 | ✅ |

상세: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/PERFORMANCE.md](docs/PERFORMANCE.md) · [VERSION.md](VERSION.md)

### 1.x → 2.0 마이그레이션

1. `npm run runbook:backup` (또는 전체 ZIP 내보내기)
2. `git pull` · `npm ci` · `docs/env.example` 대조
3. `npm run lint && npm run typecheck && npm run test && npm run qa:smoke`

**호환성 주의**

- localStorage / 저장 모드 / Supabase 스키마: **하위 호환**
- CSP 추가: 외부 스크립트 CDN 사용 시 `next.config.ts` CSP 확장 필요
- `npm run test` = Vitest (더 이상 typecheck 별칭 아님)
- deprecated: `WidgetDashboard` → `WidgetSidebar`

전체: **[docs/MIGRATION.md](docs/MIGRATION.md)**

---

## 모바일 / PWA 사용법

스마트폰·태블릿에서도 Folio를 앱처럼 쓸 수 있습니다.

### 설치 (PWA)

1. **Chrome / Edge (Android·데스크톱)** — 주소창 또는 하단 설치 배너에서 **앱 설치**
2. **iOS Safari** — 공유 → **홈 화면에 추가** (안내 배너가 7일마다 다시 표시될 수 있음)
3. 설치 후 홈 화면 아이콘으로 전체 화면 실행

### 모바일 조작

| 동작 | 설명 |
|------|------|
| **하단 네비** | 일지 · 문서 · 일정 · 프로세스 탭 |
| **쓰기 FAB** | 중앙 버튼 → 오늘 일지 바로 열기 |
| **스와이프** | 좌/우 → 탭·날짜 · 상/하 → 요약 사이드바 |
| **음성** | 일지 툴바 **음성** (Web Speech 지원 브라우저) |
| **사진** | 일지 툴바 이미지 첨부 → 리사이즈 후 Markdown에 삽입 |

### 모바일 고도화 (P44)

| 기능 | 설명 |
|------|------|
| **가상 키보드** | 키보드가 올라오면 에디터 높이가 `visualViewport`에 맞춰 자동 조절 |
| **터치 타깃** | 주요 버튼·네비 최소 **48px** |
| **FAB 클러스터** | **저장** · **쓰기** · **새로 만들기** (일지/문서 컨텍스트) |
| **풀스크린** | 헤더의 전체화면 버튼으로 크롬 UI 숨김 · 종료 FAB로 복귀 |
| **동기화 상태** | 헤더 뱃지: 오프라인 / 업로드 중 / 완료 / 실패 · 로컬 우선 병합 |

### 오프라인

- 네트워크가 끊겨도 작성·편집이 가능합니다 (IndexedDB 큐)
- 다시 온라인이 되면 **Background Sync**(Chromium) 또는 앱 복귀 시 자동 동기화
- **로컬 변경 우선**으로 서버와 병합 · 헤더에 업로드/완료/실패 상태 표시
- 동기화 완료/복구 시 토스트 · (가능하면) 알림으로 안내합니다

자세한 문제 해결: [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)

---

## 실시간 협업 고도화 사용법

팀과 함께 일지·문서를 편집하고 권한·알림을 관리합니다. (Phase 17 / P45)

### Presence · 커서 · 상태

| 기능 | 설명 |
|------|------|
| **접속 아바타** | 헤더·협업 패널에 함께 편집 중인 사용자 표시 |
| **원격 커서** | 선택 영역이 실시간 공유되고 색상·이름 라벨로 표시 |
| **타이핑** | 다른 사용자가 입력 중이면 「입력 중…」 표시 |
| **상태** | **online** / **away** / **busy** 점 · 5분 무입력 시 away |
| **Undo/Redo** | 에디터 툴바 또는 `Ctrl/⌘+Z` · `Ctrl/⌘+Shift+Z` / `Y` |
| **이력 · Diff** | **이력** 버튼 → 스냅샷 비교 · 「원격 병합」 이력 · 복원 |

### 역할 · ACL · 초대

- 역할: **owner** · **admin** · **editor** · **viewer** · **guest** (`member`는 editor 취급, guest는 읽기 위주)
- 문서/보드 **공유** 버튼으로 팀에 view/edit 부여 + **세부 ACL**(view/comment/edit/admin)
- 팀 초대: 역할 · 만료일(1~30일) · **초대 메모** · **최대 사용 횟수** · 커스텀 링크 (`/?invite=<token>&note=…`)
- DB 마이그레이션: [docs/supabase-schema-team-p43.sql](docs/supabase-schema-team-p43.sql)

### 알림 센터

| 종류 | 설명 |
|------|------|
| **@멘션** | 주석에서 멘션 시 실시간 푸시 + 알림 센터 기록 |
| **공유 초대** | 문서·보드 공유 시 팀 알림 |
| **팀 초대** | 초대 생성 시 수신자 핸들 매칭 알림 |
| **Gate** | Beacon Gate 상태 변경 → 팀 전체 알림 |
| **히스토리** | 헤더 **벨** 아이콘 → 미읽음 · 전체 읽음 · 삭제 |

헤더 **Users** 협업 패널에서 Presence·주석·활동·알림 탭을 확인할 수 있습니다.

---

## MCP 가이드 — 다른 프로젝트 작업을 Folio에 쌓기

전체 매뉴얼: **[docs/MCP-GUIDE.md](docs/MCP-GUIDE.md)** · 상세 스펙: [docs/MCP.md](docs/MCP.md)

```text
다른 프로젝트 ←(MCP)→ Folio(.folio-mcp) ←(MCP 가져오기)→ Folio 화면
```

### 1) 다른 프로젝트에 연결 (1회)

```bash
cd /path/to/folio
npm run mcp:link -- /path/to/your-project --name my-app
```

설치: `.cursor/mcp.json` · `.vscode/mcp.json` · `.cursor/rules/folio-worklog.mdc` · `FOLIO-MCP.md`

### 2) Cursor에서 작업

1. 대상 프로젝트를 Cursor로 연다  
2. Settings → MCP 에서 `folio` 연결 확인  
3. Agent로 작업 → 규칙이 일지/보드에 자동 기록  
4. 필요 시 「Folio에 남겨줘」 요청

### 3) Folio 화면에 반영

```bash
cd /path/to/folio && npm run dev
```

사이드바/헤더 **「MCP 가져오기」** → 일지/문서/일정 확인

### 4) (선택) Git 푸시·CLI

```bash
npm run mcp:client -- webhook '{"message":"feat: demo","author":"you"}'
npm run mcp:client -- tools
npm run mcp:client -- call journal_read '{}'
```

GitHub Webhook: `POST /api/mcp/git-webhook` + `FOLIO_MCP_WEBHOOK_SECRET`

---

## 배포 파이프라인

상세: [docs/DEPLOY.md](docs/DEPLOY.md) · 런북: [docs/runbooks/DEPLOY.md](docs/runbooks/DEPLOY.md)  
환경변수 템플릿: [.env.production.example](.env.production.example)

| 경로 | 동작 |
|------|------|
| **Vercel Git** | PR → Preview · `main` → Production |
| **Actions `ci.yml`** | lint · typecheck · qa:smoke · build |
| **Actions `deploy.yml`** | 게이트 → Vercel Production → `/api/health` · `/api/runtime` → 실패 시 롤백 |
| **Actions `docker.yml`** | multi-stage 이미지 → **GHCR** (`ghcr.io/<owner>/folio`) |
| **Actions `rollback.yml`** | `vercel rollback` (수동 · deploy 헬스 실패 시) |
| **Actions `monitor.yml`** | 30분마다 Production 헬스 프로브 |

```bash
# 로컬 Docker
cp docs/env.example .env.local
docker compose up --build -d
curl -sS http://localhost:3000/api/health

# 배포 후 헬스 (Actions와 동일 스크립트)
FOLIO_PRODUCTION_URL=https://your-domain.com npm run deploy:health
```

GitHub Secrets (선택): `VERCEL_TOKEN` · `VERCEL_ORG_ID` · `VERCEL_PROJECT_ID` · `FOLIO_PRODUCTION_URL`

---


## 협업 서버 (P48)

로컬 BroadcastChannel / Supabase Realtime에 더해 **전용 WebSocket 서버**로 Yjs·채팅·화이트보드·WebRTC 시그널링을 확장합니다.

### 빠른 시작

```bash
npm run collab:server   # ws://127.0.0.1:1234/collab
npm run dev
```

사이드바 **협업 · 로컬/서버/하이브리드**에서 모드 선택. 서버 모드에서는 `NEXT_PUBLIC_COLLAB_WS_URL` 또는 토글의 URL을 사용합니다.

| 기능 | 설명 |
|------|------|
| **Yjs sync** | 문서/일지 room · Awareness(커서/타이핑) |
| **채팅** | 협업 패널 → 채팅 탭 |
| **화이트보드** | 협업 패널 → 보드 탭 |
| **음성/화면공유** | WebRTC 시그널링 (`collab-webrtc`) — 옵션 |
| **충돌 해결** | 3-way merge UI · [CONFLICT-RESOLUTION.md](docs/CONFLICT-RESOLUTION.md) |

문서: [COLLAB-SERVER.md](docs/COLLAB-SERVER.md) · [WEBSOCKET.md](docs/WEBSOCKET.md)

## 고급 보안 사용법 (P49)

사이드바 계정 영역 **보안** 버튼에서 2FA·세션·감사·GDPR을 관리합니다. 상세: [docs/SECURITY.md](docs/SECURITY.md)

### 2FA (TOTP)

1. 로그인 후 사이드바 → **보안** → **2FA** 탭
2. **등록** → Authenticator 앱으로 QR/시크릿 스캔
3. 6자리 코드로 검증 완료
4. 해제 시 동일 탭에서 factor 삭제

요구: Supabase Dashboard에서 MFA(TOTP) 활성화.

### SSO (OAuth / SAML)

1. `.env`에 `NEXT_PUBLIC_AUTH_OAUTH_PROVIDERS=google,github` 설정
2. Supabase Auth에서 해당 OAuth provider 활성화
3. `/login`에 provider 버튼 표시 → 클릭 후 리다이렉트 로그인
4. SAML/Enterprise SSO는 Supabase Dashboard SSO 설정 사용

### RBAC · 리소스 권한

| 계층 | 설명 |
|------|------|
| **팀 역할** | viewer / editor / admin 등 기존 팀 RBAC |
| **리소스 ACL** | 문서·보드·프로세스별 `view` / `comment` / `edit` / `admin` / `owner` |
| **프로젝트 격리** | 다른 프로젝트 리소스 접근 차단 (`canAccessResource`) |

공유 패널에서 사용자·팀에 ACL을 부여합니다.

### 세션 관리

1. **보안** → **세션** 탭에서 활성 세션 목록 확인
2. **다른 기기 종료** / **전체 종료**로 원격 로그아웃
3. 만료된 세션은 자동 prune

### 감사 로그

1. **보안** → **감사** 탭 — CRUD · auth · ACL · export · GDPR 이벤트
2. 전체 내보내기 시 export 감사 이벤트 기록
3. 로그 비우기 가능 (브라우저 localStorage)

### GDPR · 개인정보

1. **보안** → **GDPR** 탭
2. **클라우드 데이터 삭제** · **익명화** · **로컬 정리** 실행
3. 실행 전 확인 — 되돌리기 어려움

### CSP · CSRF · 의존성 스캔

| 항목 | 동작 |
|------|------|
| **CSP** | `next.config` 강화 헤더 · Report-Only |
| **CSRF** | mutating `/api/*`에 `x-folio-csrf` 헤더 필요 (웹훅·health 제외) |
| **스캔** | `npm run audit` · `npm run security:scan` |



## 일지 보기 / 문서 탭 UI 개선 사용법 (P62 · P62-1)

기능은 숨기고, 필요할 때 1~2클릭으로 꺼냅니다.

### 일지 · 보기

| 항목 | 동작 |
|------|------|
| **날짜** | 월간 캘린더 팝업으로 이동 |
| **필터** | 태그/기간 · 통계는 「통계 보기」 |
| **정렬** | 최신순 / 오래된순 (드로어) |
| **카드** | 최대 120px · 빈 상태 CTA 「첫 일지 작성하기」 |

1. 일지 탭 → **보기**
2. **날짜**로 일 선택 · 카드 클릭으로 **작성** 이동
3. 필터·정렬은 상단 버튼 → 드로어(모바일은 하단 시트)

### 문서 · 작성 | 보기

| 탭 | 내용 |
|----|------|
| **작성** (`#write`) | 문서 선택기 · 제목+마크다운 · 미리보기 · 카테고리/저장/내보내기 · 3초 자동저장 |
| **보기** (`#view`) | 검색+칩(전체/내 문서/공유/북마크) · 폴더 2depth · 카드 그리드 · 필터/정렬 드로어 |

1. 문서 탭 상단 **작성 | 보기** 전환
2. 보기에서 카드 클릭 → 작성 탭으로 해당 문서 오픈
3. 작성 중 dirty 상태에서 보기 전환 시 저장 확인
4. 가져오기/내보내기/템플릿은 작성 하단 · 보기 **더보기** 드로어

모바일: 필터·정렬은 하단 시트(`filter-drawer`).

## 커맨드 팔레트 / 단축키 사용법 (P64)

키보드만으로 Folio 기능을 실행합니다. 상세: [docs/SHORTCUTS.md](docs/SHORTCUTS.md)

### 커맨드 팔레트

1. **⌘/Ctrl+K** — 팔레트 열기
2. 「일지 작성」「문서」「태스크」「설정」「내보내기」 등 검색
3. 최근 사용한 명령이 상단에 표시됩니다

### 주요 단축키

| 단축키 | 동작 |
|--------|------|
| ⌘/Ctrl+N | 새 일지 |
| ⌘/Ctrl+Shift+N | 새 문서 |
| ⌘/Ctrl+Shift+T | 새 태스크 |
| ⌘/Ctrl+/ | 단축키 목록 |
| ⌘/Ctrl+Shift+F | 통합 검색 |
| ⌘/Ctrl+Shift+G | 가이드 |
| ⌘/Ctrl+Shift+E | 내보내기 |
| ⌘/Ctrl+Shift+P | 플러그인 |

사이드바 **단축키**에서 조합을 바꿀 수 있습니다.

### 슬래시 명령

일지·문서 에디터에서 `/` 입력 → 머리말 · 태그 · 목록 · 템플릿 삽입.

## 테마 / 접근성 사용법 (P65)

상세: [docs/THEMES.md](docs/THEMES.md)

### 테마

1. 사이드바 **해/달/모니터** 아이콘 — Light → Dark → System 순환
2. **고대비** 아이콘 — WCAG AAA 지향 대비
3. **팔레트** 아이콘 — 테마 설정 패널 (프리셋 · 글자 크기 · 모션)

### 커스텀 프리셋

1. Primary/Accent 색 선택 후 **저장 후 적용**
2. JSON **복사/다운로드**로 공유 · **가져오기**로 복원

### 접근성

- 글자 크기 · 굵은 텍스트 · 포커스 강화 · `prefers-reduced-motion` 연동
- 커맨드 팔레트에서 「테마/접근성」 검색

## 내보내기 / 리포트 사용법 (P63)

헤더 **리포트**에서 PDF·인쇄·자동 리포트를 다룹니다.  
상세: [docs/REPORTS.md](docs/REPORTS.md)

### 고급 PDF

1. **PDF** 탭 — 용지(A4/Letter) · 여백 · 표지/목차/쪽 번호
2. 일지: **일별 / 주별 / 월별** · 문서: **개별 / 카테고리** · 보드: 전체 또는 상태 필터
3. **인쇄** — 미리보기 창 → 브라우저 인쇄

### 자동 리포트

1. **리포트** 탭 — 주간 / 월간 / 프로젝트 · 기준일 · 템플릿
2. **MD / HTML / PDF** 다운로드 · 선택적 **이메일** (알림 prefs 수신 주소)
3. 주간: 일지+태스크+Gate · 월간: 통계·트렌드·성과

### 템플릿

1. **템플릿** 탭 — 섹션 포함/제외 · 위/아래로 순서 변경
2. 주간·월간·프로젝트별로 저장 (`folio_report_templates_v1`)

기본 공유·단일 내보내기는 헤더 **공유·내보내기** (P60).

## 알림 / 메시지 시스템 사용법 (P61)

헤더 벨 → **알림 허브**에서 알림·인앱 메시지·구독을 한곳에서 관리합니다.  
상세: [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md)

### 알림 허브

| 기능 | 설명 |
|------|------|
| **그룹** | 저장 · 협업 · Gate · 팀 초대 · 시스템 |
| **필터** | 전체 / 안 읽음 · 검색 |
| **읽음** | 항목 클릭 · **모두 읽음** · 그룹 **비우기** |

1. 벨 아이콘으로 허브 열기
2. **알림** 탭에서 그룹 칩으로 필터
3. 항목 선택 시 읽음 처리 후 관련 URL로 이동

### 인앱 메시지

1. **메시지** 탭 — 문서·프로젝트·일반 채널
2. 메시지 전송 · 이모지 반응(👍👀🎉❤️) · 읽음 수 표시
3. 채널 내 키워드 검색

채널 저장소: `folio_message_channels_v1` · `folio_messages_v1`

### 이메일 알림 · 요약

1. **설정** 탭 — 수신 이메일 주소
2. 중요 알림 즉시 메일 · **일일 / 주간** 다이제스트
3. 유형별 앱 / 메일 / 푸시 구독 토글
4. `RESEND_API_KEY` + `FOLIO_EMAIL_FROM` 있으면 Resend 발송, 없으면 `.data/email-outbox/`에 기록

### rich 푸시

1. 브라우저 알림 권한 허용
2. 설정에서 진동 패턴 · 소리 옵션
3. rich 페이로드: 이미지 · 액션 버튼 · 그룹/스레드 ID
4. 허브 설정에서 **rich 푸시 테스트**로 확인

## 내보내기 / 공유 사용법 (P60)

사이드바 **공유·내보내기**에서 PDF·HTML·Markdown과 읽기 전용 공유 링크를 만듭니다.  
상세: [docs/EXPORT-SHARE.md](docs/EXPORT-SHARE.md)

### 포맷 내보내기

1. 사이드바 → **공유·내보내기**
2. 대상 문서 / 일지 선택 (보드는 PDF·HTML·MD 일괄)
3. **MD** — YAML frontmatter · 태그 · `exportedAt` 포함
4. **HTML** — 웹 게시용 단일 페이지
5. **PDF** — `jspdf` 클라이언트 생성 후 다운로드

### 공유 링크 · 임베드

| 기능 | 설명 |
|------|------|
| **읽기 전용 링크** | `/share/{token}` — 스냅샷 기반 공개 뷰 |
| **암호** | 선택 입력 시 SHA-256 해시 보호 |
| **만료** | 일수 설정 · 만료 시 HTTP 410 |
| **추적** | 조회수 · Markdown 다운로드 수 |
| **iframe** | `?embed=1` 코드 복사 → 외부 사이트 삽입 |

공유 생성 후 URL·임베드 코드를 복사하고, 목록에서 폐기할 수 있습니다.

### 클라우드 백업

1. 패널 **백업** 섹션에서 간격(시간)·충돌 전략 설정
2. **지금 백업** — Supabase `folio-backups` 업로드 (없으면 로컬 JSON 다운로드)
3. 첨부/이미지는 `folio-attachments` 버킷 (미설정 시 data URL 폴백)
4. 백업 JSON 가져오기로 버전 충돌 해결 (`merge` / prefer-local / prefer-incoming)

Storage 버킷은 Supabase Dashboard에서 생성하세요 (`docs/env.example` 참고).

## 문서 버전 관리 사용법 (P59)

문서 탭에서 스냅샷·Diff·복원/체크아웃을 사용합니다. 상세: [docs/DOC-VERSIONS.md](docs/DOC-VERSIONS.md)

### 스냅샷 · 이력

1. 문서 편집 화면 → 상단 **버전** 셀렉트 또는 우측 **버전 이력** 패널
2. **수동 스냅샷** — 현재 제목/본문 저장 (`v1.0` · `v1.1` …)
3. **자동** — 약 5분 간격 자동 스냅샷 · 중요 변경(제목/본문 20%+)은 `important` 종류
4. 문서당 최대 80개 보관 (`folio_doc_versions_v1`)

### Diff · 복원 · 체크아웃

| 동작 | 설명 |
|------|------|
| **비교** | 이력에서 버전 선택 → 라인/단어 Diff |
| **복원** | 선택한 버전 내용으로 현재 문서 덮어쓰기 |
| **체크아웃** | 버전을 편집 버퍼로 불러와 이어서 수정 |

## 데이터 마이그레이션 사용법

사이드바 **마이그레이션**에서 스키마 버전 업그레이드·롤백·SQLite/JSON 입출력을 합니다.  
상세: [docs/MIGRATION-TOOLS.md](docs/MIGRATION-TOOLS.md) · 1.x→2.0: [docs/MIGRATION.md](docs/MIGRATION.md)

### 버전 마이그레이션

1. 사이드바 → **마이그레이션**
2. 현재 스키마 버전 / 최신 버전 확인
3. **최신으로 마이그레이션** — `src/migrations/` 스크립트 순차 적용
4. **롤백** — 한 단계 down · **스냅샷 복원** — 직전 백업 복구
5. 진행률 표시줄 · 전/후 checksum · 마크다운 리포트 다운로드

### 내보내기 / 가져오기

| 포맷 | 설명 |
|------|------|
| **JSON** | Folio 데이터셋 (journals/docs/tasks + schemaVersion) |
| **SQLite** | `sql.js` 브라우저 덤프 (`.sqlite`) |
| **충돌** | 병합(최신 우선) · 덮어쓰기 · 건너뛰기 |
| **ZIP/CSV** | 기존 **전체 내보내기** 메뉴 유지 |

가져오기 후 스키마가 낮으면 자동으로 최신까지 점진 마이그레이션합니다.

### CLI · 백업 권장

```bash
npm run runbook:backup   # 배포·마이그레이션 전
```

대량 데이터·클라우드 모드에서는 마이그레이션 전에 반드시 백업하세요.

## 실무 편의성 사용법 (P56)

일상 입력·템플릿·시간 기록·북마크·단축키로 반복 작업을 줄입니다.

### Quick Capture

1. **⌘/Ctrl+Shift+N** — 어디서든 일지 빠른 입력 모달
2. 템플릿 칩(일일 회의·스크럼·회고·버그 리포트) 선택 후 내용 작성
3. **⌘/Ctrl+Enter** 또는 저장 — 오늘 일지에 이어 붙이고 모달 닫기
4. **Esc** 또는 바깥 클릭으로 닫기

### 템플릿

| 영역 | builtin 예 | 커스텀 |
|------|------------|--------|
| **일지** | 일일 회의 · 스크럼 · 회고 · 버그 리포트 | Quick Capture / 템플릿 추가 |
| **문서** | 요구사항 · 설계 · 회의록 · Retrospective | 문서 사이드바 **템플릿** |
| **보드** | 버그 · 기능 · 개선 · 태스크 | 새 태스크 폼 **템플릿** |

커스텀은 이름·본문 입력으로 추가하고, `*` 표시 항목은 삭제할 수 있습니다 (builtin은 읽기 전용).

### 시간 추적

1. 일정(Board) 카드의 **Play/Pause**로 타이머 시작·정지
2. 다른 태스크를 시작하면 이전 타이머는 자동 정지
3. 상단 **오늘 / 주 / 월** 집계로 합산 시간 확인
4. 카드를 **Done**으로 옮기면 활성 타이머 자동 정지

### 북마크

1. 문서 헤더 북마크 아이콘 · 보드 카드 ★(즐겨찾기와 연동)
2. 우측 요약 사이드바 **북마크**에서 폴더별 빠른 이동
3. 폴더 추가(+) · 폴더 우클릭으로 삭제(기본 폴더 제외)

### 키보드 단축키

| 단축키 | 동작 |
|--------|------|
| ⌘/Ctrl+Shift+**N** | Quick Capture (새 일지) |
| ⌘/Ctrl+Shift+**D** | 새 문서 |
| ⌘/Ctrl+Shift+**T** | 새 태스크 |
| ⌘/Ctrl+Shift+**F** | 통합 검색 포커스 |
| ⌘/Ctrl+Shift+**G** | 가이드 (`/guide`) |
| ⌘/Ctrl+**K** | 통합 검색 (기존) |

## 일지 관리 확장 사용법 (P58)

일지 탭에서 **작성**과 **보기**를 분리해, 에디터와 탐색/집계를 나란히 씁니다.

### 작성 / 보기 탭

| 탭 | 내용 |
|----|------|
| **작성** | Writing-first 단일 에디터 (통합 툴바 · 하단 태그/주석/필드) |
| **보기** | 트리 · 캘린더 · 목록 · 통계 하위 탭 |

보기에서 날짜를 고르면 **작성** 탭으로 이동해 해당 일지를 엽니다.

### 트리 폴더

1. 보기 → **트리** — 좌측 폴더 트리 · 우측 일지 목록
2. 기본 폴더: **미분류 / 날짜별 / 프로젝트별 / 태그별**
3. **+** 또는 우클릭으로 커스텀 폴더 생성 · 이름변경 · 삭제
4. 일지를 폴더로 **드래그**해 이동 (같은 일지를 여러 폴더에 참조 가능)
5. 폴더 선택 시 하위 일지만 목록에 필터

### 캘린더

1. 보기 → **캘린더** · 월간 / 주간 / 일간 전환
2. **파랑** = 작성 있음 · **회색** = 없음 · **노란 링** = 오늘
3. 날짜 클릭 → 작성 탭으로 이동
4. 작성된 날을 다른 날로 **드래그**하면 일지 날짜 키 이동 (대상에 본문이 있으면 거부)

### 목록 · bulk

1. 보기 → **목록** — 시간순 · 첫 100자 미리보기
2. 검색 · 태그 · 날짜 범위 · 폴더 필터
3. 체크박스 · **Shift+클릭**으로 범위 선택
4. 선택 후 **이동 / 태그 / 내보내기 / 삭제**

### 통계

1. 보기 → **통계**
2. 기간(1주·1개월·3개월·전체)별 작성 추이 · 태그 빈도
3. **연속 작성(streak)** · **작성 시간대 히트맵**

### 경로 딥링크

```
/journal/{folderSlug}/{YYYY-MM-DD}
→ /?tab=journal&date=…&folder=…
```

예: `/journal/uncategorized/2026-07-31`

## UI/UX 개선 사용법 (Phase 30)

Phase 30 마감 시 반영된 UI/UX 5건입니다.

### 1. 작성 / 보기 분리

| 탭 | 역할 |
|----|------|
| **작성** | 일지 에디터만 — 날짜 이동 · 저장 · 내보내기 · Obsidian |
| **보기** | 트리 · 캘린더 · 목록 · 통계 |

보기에서 날짜를 고르면 작성 탭으로 이동합니다.

### 2. 요약 사이드바

우측 사이드바는 **핵심 위젯**만 먼저 보여 주고, **더보기**로 추가 위젯·시스템 도구를 펼칩니다.

### 3. 일지 에디터

- **상단 툴바**: 이전/다음 날짜 · 저장(44px+) · 내보내기 · Obsidian 가져오기
- **하단 패널**: 태그 · 주석 · 커스텀 필드를 한 줄(넓은 화면 3열)로 배치
- 툴바/하단은 본문과 배경색으로 구분됩니다

### 4. 웰컴 모달

- 첫 방문 시만 표시 (`localStorage` 키 `welcome_seen`)
- 일지 / 문서 / 일정 세 가지를 한 화면에서 소개 · **시작하기**
- **다시 보지 않기** 체크 · 상단 닫기 · 모바일은 전체 화면 · blur/fade

### 5. 버튼 · 터치 타겟

- 인터랙티브 요소 **최소 44×44** · 버튼 간격 **8px+**
- `focus-visible` 2px ring · primary `slate-900` · secondary `slate-100` · danger `red-600`
- `rounded-lg` · `shadow-sm` 통일 (`src/components/ui/button.tsx`)

## 다국어 지원 사용법 (P53)

헤더 언어 토글(**ko / en / ja**)로 UI·가이드 문서를 전환합니다. 상세: [docs/I18N.md](docs/I18N.md)

### 언어 전환

1. 헤더 우측 **언어** 버튼 또는 `ko` / `en` / `ja` 칩 클릭
2. 저장값이 없으면 브라우저 언어 자동 감지 · 기본 **한국어(ko)**
3. 선택값은 `folio_locale` (localStorage + 쿠키)에 저장 · `<html lang>` 동기화

### UI 카탈로그

| 항목 | 설명 |
|------|------|
| **파일** | `src/locales/ko.json` · `en.json` · `ja.json` |
| **코어** | `src/lib/i18n.ts` — `t()` · `resolveLocale()` · `setLocale()` |
| **React** | `I18nProvider` · `useI18n()` · `LanguageToggle` |
| **폴백** | 현재 언어 → 한국어 → 키 문자열 |

### 문서 locale

1. `/guide` — 쿠키 `folio_locale` 기준 마크다운 로드
2. 경로: `docs/{ko,en,ja}/` (ONBOARDING · FEATURES · TROUBLESHOOTING 등)
3. 언어 전환 시 `/api/guide-docs?locale=` 로 즉시 갱신
4. 없으면 `docs/ko/` → 루트 `docs/` 순으로 폴백

## 고급 검색 / 필터 사용법 (P52)

헤더 **고급검색** 버튼에서 Lunr 기반 전문 검색과 저장 필터를 사용합니다. 간단 검색은 ⌘/Ctrl+K. 상세: [docs/SEARCH.md](docs/SEARCH.md)

### 검색 열기 · 실시간

1. 헤더 → **고급검색**
2. 쿼리 입력 — **150ms debounce**로 결과 즉시 갱신
3. 매칭 구간 **하이라이트** · 일지/문서/일정 **그룹** 미리보기 카드
4. 결과 클릭 시 해당 항목으로 이동

### 쿼리 문법

| 문법 | 예 |
|------|-----|
| **AND / OR / NOT** | `배포 AND API` · `TODO OR WIP` · `NOT draft` |
| **구문** | `"API 설계"` |
| **필드** | `title:가이드` · `tag:배포` · `content:마이그레이션` |
| **와일드카드** | `API*` |
| **정규식** | `/WIP/i` |

### 필터 · 프리셋

1. 소스(일지/문서/일정) · 날짜 범위 · 태그 · 상태 · 우선순위 조합
2. 정렬: **관련성** · **날짜** · **우선순위**
3. 내장 프리셋: **이번 주 내 일지** · **진행 중 태스크** · **미완료 문서** · **높은 우선순위**
4. 자주 쓰는 조건은 **저장 검색**으로 보관 · 최근 검색·추천어 재사용

### 일괄 · 내보내기

1. 결과 체크박스로 선택
2. **태그 추가/삭제** 일괄 적용
3. **CSV** / **JSON** 내보내기

## 플러그인 / 확장 사용법 (P51)

사이드바 **플러그인**에서 내부 마켓 설치·활성화·필드 관리를 합니다. 상세: [docs/plugins/README.md](docs/plugins/README.md)

### 마켓 · 설치

1. 사이드바 → **플러그인** → **마켓**
2. 검색 후 **설치** (의존성 미충족 시 안내)
3. **설치됨** 탭에서 활성/비활성 · 업데이트 · 제거
4. featured 플러그인(countdown · mood-tracker)은 앱 시작 시 자동 부트스트랩

### 위젯

1. 설치·활성화된 위젯이 우측 사이드바 **플러그인 위젯**에 표시
2. 위젯 우측 상단 설정(톱니)에서 **크기** · **순서** · **데이터 소스** 저장
3. 예제: Countdown · Mood · Sandbox Echo

### 커스텀 필드

1. **플러그인 → 필드** 탭에서 사용자 필드 추가 (entity · type · key · label)
2. 플러그인 contributes 필드는 활성 시 자동 병합
3. 일지 에디터 하단에 **커스텀 필드** 패널 표시
4. 타입: `text` · `number` · `date` · `select` · `multi-select` · `rich-text`
5. 그룹 · `showWhen` 조건부 표시 지원

### 샌드박스 · 개발

| 모드 | 설명 |
|------|------|
| `none` | 신뢰된 builtin (기본) |
| `worker` | DOM/네트워크 없는 Worker 실행 |
| `iframe` | UI 격리 호스트 골격 |

매니페스트: `src/plugins/*/package.json`의 `folio` 블록 · API는 `plugin-system.ts`

예제: countdown · mood-tracker · estimate-points · sandbox-echo

## AI 사용법 (P67)

사이드바 **AI** 버튼. 상세: [docs/AI.md](docs/AI.md)

1. **작성** — 문장 제안 · 완성 · 태그 · 요약 · 키워드 · 관련 문서/일지 추천
2. **편집** — 선택 요약/확장/재작성 · 문법 · 번역(ko/en/ja)
3. **의미검색** — 자연어 질문 · 로컬 임베딩 · 관련성 순
4. **분석** — 감정 · 키워드 트렌드 · 프로젝트 진행 요약

환경변수: `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` · `FOLIO_AI_MODEL`(gpt-4, claude-3, gemini-pro 등). 키 없으면 로컬 폴백.

고급 검색 **의미 검색** 체크 → Lunr + 임베딩 하이브리드.

## 성능 최적화 / 테스트 사용법 (P66)

상세: [docs/PERFORMANCE.md](docs/PERFORMANCE.md) · [docs/TESTING.md](docs/TESTING.md)

### 성능 대시보드

1. 사이드바 → **성능**
2. 기간: **24h** / **7d** / **30d**
3. 확인: **종합 스코어** · LCP p75 · API 평균/에러율 · 느린 렌더 · Web Vitals · 경로별 API
4. **비우기** — 브라우저 성능 로그 초기화

### 로컬 명령

```bash
npm run build && npm run bundle:size   # static ≤8MB · 초기 JS ≤900KB (CI fail)
ANALYZE=true npm run analyze           # @next/bundle-analyzer
npm run test:coverage                  # 코어 모듈 ≥80%
npm run test:e2e                       # Playwright (일지·문서·보드·팔레트)
npm run storybook                      # UI 스토리
npm run lhci                           # Lighthouse CI
```

### Web Vitals · CI 예산

| 지표 | good / 예산 |
|------|-------------|
| **LCP** | ≤ 2.5s |
| **INP** | ≤ 200ms |
| **CLS** | ≤ 0.1 |
| **TTFB** | ≤ 800ms |
| **`.next/static`** | ≤ 8 MB (CI fail) |
| **초기 JS** | ≤ 900 KB (CI fail) |

### 렌더 · 이미지

- 긴 일지 목록: `react-window` 가상화 · 행 `memo`
- 이미지: `OptimizedImage` + AVIF/WebP
- SVG: `public/icons/sprite.svg` · `SpriteIcon`

## 성능 관측 사용법 (P50)

사이드바 **성능** 버튼에서 Web Vitals·API·렌더 메트릭을 확인합니다. 상세: [docs/PERFORMANCE.md](docs/PERFORMANCE.md)

### 대시보드

1. 사이드바 → **성능**
2. 기간 필터: **24h** / **7d** / **30d**
3. 확인 항목:
   - **LCP p75** · **API 평균** · **API 에러율** · **느린 렌더**
   - Recharts 추이 (LCP · API ms · 에러)
   - Web Vitals 상세 (LCP · INP/FID · CLS · TTFB · FCP)
   - 경로별 API 지연 · 느린 컴포넌트 · 최근 이벤트
4. **비우기** — 브라우저 성능 로그 초기화

### Web Vitals · 알림

| 지표 | good | 알림 |
|------|------|------|
| **LCP** | ≤ 2.5s | poor 초과 시 Slack/Discord/푸시 |
| **INP** (FID 후속) | ≤ 200ms | 동일 |
| **CLS** | ≤ 0.1 | 동일 |
| **TTFB** | ≤ 800ms | 동일 |
| **API** | 기본 3s | `NEXT_PUBLIC_PERF_API_SLOW_MS` |

### 자동 최적화 · CI

| 항목 | 동작 |
|------|------|
| **이미지** | Docs 마크다운 → `OptimizedImage` (`next/image`) |
| **코드 분할** | 패널/차트 `next/dynamic` |
| **렌더** | `PerfProfiler` — 느린 렌더 기록 · dev 경고 |
| **API** | `timedFetch` (CSRF + 타이밍) |
| **번들** | `npm run bundle:size` — CI에서 예산 초과 시 fail |
| **Lighthouse** | `npm run lhci` · `npm run perf:regression` |

```bash
npm run build
npm run bundle:size
npm run lhci
```

## 저장 관측 (P47)

일지·문서·일정 저장 시 `saveWithFallback` 경로의 성공/실패·지연·모드를 기록하고, 사이드바에서 확인할 수 있습니다.

### 대시보드

1. 우측 요약 사이드바 → **저장 관측** 버튼
2. 확인 항목:
   - **성공률** · **평균 응답시간** · **실패/폴백** · **연속 실패**
   - 시간별 저장 추이 · 모드별(local/cloud/beacon) 사용량 (Recharts)
   - 실패 원인 상위 목록 · 최근 감사 이벤트
3. **검사 실행** — localStorage / Supabase 캐시 / Beacon checksum 비교 · 불일치 시 복구 제안
4. **로그 비우기** — 브라우저 감사 로그 초기화 (보존 기간 경과분도 자동 정리)

### 알림 · 재시도

| 항목 | 동작 |
|------|------|
| **원격 실패** | 최대 3회 지수 백오프 재시도 후 로컬 폴백 · 오프라인 큐 적재 |
| **연속 실패** | 임계값 이상이면 Slack / Discord / 브라우저 푸시 알림 |
| **쿨다운** | 웹훅·푸시 알림 과다 발송 방지 |

### 환경변수

| 키 | 기본 | 설명 |
|----|------|------|
| `AUDIT_LOG_RETENTION_DAYS` | `30` | 감사 로그 보존 일수 |
| `STORAGE_ALERT_THRESHOLD` | `3` | 연속 저장 실패 알림 임계 |

템플릿: [docs/env.example](docs/env.example) · 런타임 노출: `GET /api/runtime` (`auditLogRetentionDays` · `storageAlertThreshold`)

---

## Discord / GitHub 연동

환경변수: [docs/env.example](docs/env.example) · Production: [.env.production.example](.env.production.example)

### Discord Embeds

1. Discord 채널 → 연동 → 웹후크 → URL 복사
2. `DISCORD_WEBHOOK_URL` 설정 (`.env.local` / Vercel)
3. 저장 완료 · 태스크 Done · Gate 변경 시 **Rich Embed** 전송
   - 초록(완료) · 주황(경고) · 파랑(정보)
   - Footer: Folio 링크 + timestamp (`NEXT_PUBLIC_FOLIO_URL`)

### GitHub Issues / PR

1. `GITHUB_TOKEN` · `GITHUB_REPO=owner/repo` 설정
2. 일정(Board) 탭 → **GitHub 동기화** — Issue 상태·담당자·라벨 반영
3. Webhook: `POST /api/github/webhook` (Events: `pull_request`, `issues`, `workflow_run`)
   - 시크릿: `GITHUB_WEBHOOK_SECRET` (또는 `FOLIO_MCP_WEBHOOK_SECRET`)
4. PR 머지 시 연결된 Board 태스크가 **Done**으로 이동
5. (선택) Actions `folio-sync.yml` — `FOLIO_WEBHOOK_URL` / `FOLIO_WEBHOOK_SECRET`

---

## 실시간 협업

의존성: `yjs` · `y-protocols` · Supabase Realtime(선택) / BroadcastChannel 폴백

### 사용법

| 기능 | 사용법 |
|------|--------|
| **Presence** | 일지·문서 편집 시 접속 아바타 · 헤더 **Users** 아이콘 → 협업 패널 |
| **동시 편집** | Journal/Docs에서 같은 문서를 열면 `CollabTextarea`로 실시간 동기화 |
| **주석** | 에디터 하단 주석 · `@이름` 멘션 · 해결/미해결 토글 |
| **활동 스트림** | 우측 사이드바 · 협업 패널 · 저장/주석/태스크 완료 이벤트 필터 |

선택 스키마(클라우드 주석·활동): [docs/supabase-schema-collab.sql](docs/supabase-schema-collab.sql)

### Yjs / CRDT

Folio는 동시 편집 충돌 해결에 **[Yjs](https://yjs.dev/)** CRDT를 사용합니다.

- **CRDT**(Conflict-free Replicated Data Type): 각 클라이언트가 독립적으로 편집해도 병합 결과가 수렴합니다. 잠금(lock)이나 중앙 OT 서버가 필수는 아닙니다.
- **룸**: `journal:YYYY-MM-DD` · `doc:<id>` — 같은 룸을 연 탭/사용자가 업데이트를 교환합니다.
- **전송**: Supabase Realtime Broadcast가 있으면 사용하고, 없으면 같은 브라우저의 `BroadcastChannel`로 폴백합니다.
- **MVP**: 본문은 Y.Text에 미러링됩니다. Presence(접속·커서)는 Realtime Presence / BroadcastChannel으로 별도 공유합니다.

```text
클라이언트 A ──Yjs update──▶ Realtime / BroadcastChannel ──▶ 클라이언트 B
       ▲                         CRDT 병합                         │
       └──────────────────── 동일 문서 상태로 수렴 ◀────────────────┘
```

---

## 가이드 (처음 쓰는 분)

앱 헤더 **가이드** → [`/guide`](http://localhost:3456/guide) 또는 아래 문서:

| 문서 | 내용 |
|------|------|
| **[온보딩 10분](docs/ONBOARDING.md)** | Folio 열기 → 저장 모드 → 일지 → 태그 → 문서 → 일정 |
| **[기능 상세](docs/FEATURES.md)** | 일지·문서·일정·프로세스·검색·저장·내보내기·MCP |
| **[문제 해결](docs/TROUBLESHOOTING.md)** | 저장/로그인/Beacon/PWA/데이터 복구 |

---

## 로드맵

- **v1.0** ✅ — 일지·문서·일정·검색·팀·배포
- **v1.1** ✅ — 링크 그래프·내보내기·MCP·Writing-first
- **v1.2** ✅ — 가이드/매뉴얼 · AI 요약·고급 분석·Slack 고급
- **v1.3** ✅ — Discord Embeds · GitHub PR/Board · 자동 배포 파이프라인
- **v1.4** ✅ — 실시간 협업 (Presence · Yjs · 주석 · 활동 스트림)
- **v1.5** ✅ — 모바일 네이티브 (제스처 · 음성 · 이미지 · Background Sync)
- **v1.6** ✅ — 협업 고도화 (커서 · Undo/diff · 역할 · 공유 · 알림)
- **v1.7** ✅ — 모바일 고도화 (키보드 · FAB · 동기화 상태 · 풀스크린)
- **v1.8** ✅ — 실시간 협업 고도화 (Presence 상태 · guest/ACL · 알림 센터)
- **v2.0** ✅ — 기반 정비 · 테스트 · CSP · CI · 마이그레이션 문서
- **v2.1** ✅ — 저장 관측 (감사 로그 · 대시보드 · 무결성 · 알림)
- **v2.2** ✅ — 협업 서버 옵션 (WebSocket · Yjs · 채팅 · 충돌 해결)
- **v2.3** ✅ — 고급 보안 (2FA · SSO · RBAC · 감사 · GDPR)
- **v2.4** ✅ — 성능 관측 · 자동 최적화 (Web Vitals · LHCI)
- **v2.5** ✅ — 플러그인/확장 (위젯 · 커스텀 필드 · 마켓)
- **v2.6** ✅ — 고급 검색/필터 (Lunr · 저장검색 · 실시간)
- **v2.7** ✅ — 번역/다국어 (ko · en · ja)
- **v2.8** ✅ — 데이터 마이그레이션 (버전 · SQLite · 롤백)
- **v2.9** ✅ — 접근성/품질 강화 (WCAG · E2E · 온보딩 · 고대비) · 2.9.0-wip
- **v3.0** ✅ — 실무 편의성 (Quick Capture · 템플릿 · 시간추적 · 북마크)
- **v3.1** ✅ — 모바일 네이티브 앱 (PWA · 제스처 · 오프라인) · **3.1.0-wip**
- **v3.2** ✅ — 일지 트리·캘린더·목록·통계 · UI/UX 개선 · **3.2.0**
- **v3.3** ✅ — 문서 버전 관리 (스냅샷 · Diff · 복원) · **3.3.0**
- **v3.4** ✅ — 내보내기/공유 고도화 (PDF · HTML · 공유 · 임베드) · **3.4.0**
- **v3.5** ✅ — 알림/메시지 시스템 고도화 · **3.5.0**
- **v3.6** ✅ — 일지 보기/문서 탭 단순화 · **3.6.0**
- **v3.7** ✅ — 내보내기/리포트 고도화 · **3.7.0**
- **v3.8** ✅ — 키보드 단축키·커맨드 팔레트 · **3.8.0**
- **v3.9** ✅ — 테마/다크/고대비/접근성 · **3.9.0**
- **v4.0** ✅ — 성능 최적화 · 테스트 강화 · **4.0.0**
- **v4.1** ✅ — AI 기능 · 개인 업무 비서 UX · 보안·Standalone 패키징 · **4.1.0**
- **v4.2** ✅ — Beacon 없이 쓰는 Local-first 업무 흐름 · 선택형 확장 · **4.2.0**

## 작업 관리

- 현재 릴리스: **Phase 40** · v**4.2.0**
- 완료: **P68** Local-first 업무 흐름 · Beacon 선택형 확장 · 연결 실패 복구
- 품질: 전체 271개 테스트 · 린트 · 타입 검사 · 프로덕션 빌드 통과
- 다음: 4.3 로드맵
- 인수인계: **[2026-08-21 작업 현황과 다음 단계](docs/HANDOFF-2026-08-21.md)**
- 이어가기: `git pull origin main` 후 이 상태에서 진행 ([VERSION.md](VERSION.md) · [docs/BEACON.md](docs/BEACON.md))

---

</details>

## 라이선스

Copyright (c) dayainow. All rights reserved.

사전 허가 없이 복제·재배포·상업적 이용을 할 수 없습니다.
기여 시 [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)를 따라 주세요.
