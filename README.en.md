# Folio

**Plan a release once. See it on a board, a timeline, a calendar, and a dashboard.**

[Download the offline preview](https://github.com/dayainow/folio/raw/30e1ff193dfc4d43bed6308770e13f1f177b0de4/demo/Folio.zip) · [Run the full app](#run-the-full-app) · [한국어](README.md)

Unzip the download and open **Folio.html** in a desktop browser. It includes ten tasks from a sample product launch. No account, server, or network connection is required. The project interface is in Korean. The steps below use the labels you will see.

![Folio dashboard with daily workload, status breakdown, deadline heatmap and task hierarchy](screenshots/projects-dashboard.png)

## Find the task that could delay the launch

1. On the dashboard, select **WBS에서 일정 미정 업무 찾기** to find unscheduled work. Task **#7 키보드 탐색 점검** is the keyboard navigation check. The WBS keeps its parent task visible.
2. Open task #7. Set **시작일** and **종료일** to the 17th and 19th of this month. Change **상태** to **진행 중** (In progress) and click **초안 저장** (Save draft).
3. Open **간트차트** (Gantt). The check now overlaps with mobile layout work on two days. Open **칸반 보드** (Kanban) and drag the card to **검토** (Review). The review count on **대시보드** (Dashboard) goes from one to two.
4. Use **캘린더** for daily planning or **로드맵** for milestones. Select **CSV 다운로드** to export the filtered task list.

The preview forgets changes when you reload or close the tab. CSV exports omit descriptions and cannot restore drafts. [Inspect the preview build](demo/README.md).

## Run the full app

Download the [matching source ZIP](https://github.com/dayainow/folio/archive/30e1ff193dfc4d43bed6308770e13f1f177b0de4.zip). Extract it, open a terminal in the directory containing `package.json`, and run these commands with Node.js 22 and npm.

```bash
npm ci
npm run dev:projects
```

Open [Projects](http://127.0.0.1:3457/projects) or the [journal and Markdown workspace](http://127.0.0.1:3457/). Project drafts stay in the current browser at the same address. Clearing site data deletes them. They do not automatically sync with teammates or write back to OpenProject.

## License

Copyright (c) dayainow. All rights reserved. Copying, redistribution, and commercial use require prior permission.
