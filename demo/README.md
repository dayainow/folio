# Folio offline project preview

[Open in English](https://dayainow.github.io/folio/?lang=en) · [한국어로 열기](https://dayainow.github.io/folio/?lang=ko)

Extract [Folio.zip](Folio.zip) and open **Folio.html** in a desktop browser. The demo starts in Korean for Korean browsers and English otherwise. Append `?lang=en` or `?lang=ko` to choose a language when sharing a link. Select **EN** or **한국어** to switch for the current session. [English walkthrough](../README.md) · [한국어 안내](../README.ko.md)

The preview bundles the project screen and the sample launch data. It uses an in-memory store for the current tab. Reset, reload, or close the tab to discard edits. The preview does not include the journal, external integrations, or persistent project storage. CSV downloads include task names and owners. Check the file before sharing.

To resume after a reset, use **Backup and restore → Download JSON backup** before closing the tab. Choose that file in the demo or the full project screen and review the preview. **Restore as new project** opens a separate WBS. Keep the JSON private because it includes descriptions and assignees in plain text. Each backup covers one project.

## Try a change from a message

1. Open **WBS → Revise plan → One change**. Paste two lines into the new task field, check one and choose **Save selected notes**. Close the dialog.
2. In **Today’s checks**, select **Review as new task**. Expand the task fields and enter 6.5 hours. Check the remaining work change before applying. Forecast dates for dependent tasks never move them automatically.

**WBS → 기획 변경 → 한 건**에서 두 줄을 붙여넣고 한 줄만 골라 **선택한 메모 저장**을 누르세요. 창을 닫고 **오늘 확인할 일 → 새 업무로 검토**에서 편집 항목을 펼쳐 6.5시간을 입력하면 반영 전에 잔여 공수가 얼마나 늘어나는지 볼 수 있습니다. [메모와 일정 영향 안내](../docs/projects.md#대화에서-필요한-내용만-남기기)

## Try the keyboard

1. Press **Tab** and activate **Skip to current view**. Open **Find menus and tasks** with **⌘K** or **Ctrl+K**, type `WBS`, then press **Enter**.
2. Choose **Unassigned**. On the first task checkbox press **Space**, then **↓** and **Shift+Space**. Check that **2 selected** appears. **Esc** clears the selection without changing either task.
3. For large imports, use **Home / End** on a WBS task name to reach the first or last row across pages. In **Weekly workload**, the assignee grid and task list each have their own 50-row range selector.

한국어 화면에서는 **현재 보기로 바로가기**로 메뉴를 건너뛰고 **WBS → 미배정**을 여세요. 첫 업무 체크박스에서 **Space → ↓ → Shift+Space**를 누르면 **2건 선택**이 표시됩니다. **Esc**로 선택을 해제하세요. 작업을 이어가려면 탭을 닫기 전에 **백업 및 복원 → JSON 백업 다운로드**로 저장하세요.

The full app has theme and high-contrast settings in the header. In the preview, **Reset demo** clears all edits in this tab after confirmation.

## Reproduce the download

Use Node.js 22.22.2 or later in the 22.x series and npm in the repository root.

```sh
npm ci
node scripts/build-project-preview.mjs --check
```

The check builds in memory and compares the ZIP byte for byte. To update it after changing the project screen, run `npm run preview:build`. The archive contains a single HTML file with inline styles, scripts and third-party notices. [Build script](../scripts/build-project-preview.mjs) · [Browser adapter](browser.tsx)

## Continue in the full app

On a phone, swipe the navigation bar for more views. Open **Filters & tools** to import a spreadsheet or export CSV. To keep the entire plan, use **Backup and restore** and save JSON.

To verify the handoff, run `npm run dev:projects` in one terminal. In another terminal at the repository root, run the command below. It schedules the missing task in the extracted preview, opens Gantt, transfers JSON to the full app and verifies both dates after a reload.

```sh
PLAYWRIGHT_SKIP_WEBSERVER=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3457 npx playwright test e2e/project-start.spec.ts
```

## Test offline

With Chromium installed for Playwright, run the following from the repository root in a POSIX shell.

```sh
PLAYWRIGHT_SKIP_WEBSERVER=1 npx playwright test e2e/project-preview.spec.ts
```

The test opens the extracted file with network access and browser storage disabled. It checks all eight views, keyboard search and focus return, weekly overlaps, WBS navigation, a draft edit, filtered CSV export, JSON backup and restore as a copy, undo, reset, and layout at 320, 390 and 1440 pixels.

A second test loads the bundled HTML offline and restores 1,000 synthetic tasks. It checks paging, search, and Gantt navigation at 320 and 390 pixels.

## Host the example

Run `docker compose -f compose.preview.yaml up` at the repository root for a local preview on http://127.0.0.1:3458. Set `FOLIO_PREVIEW_PORT` to choose a different port.

For a public demo, choose GitHub Actions as the Pages source, then manually run **Publish project demo** on main. The workflow compares the build with the committed ZIP and publishes just its HTML entry point. Verify the deployment URL before linking it from the README. This replaces the current Pages site for that repository.
