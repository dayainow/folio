# Folio

**Project planning for people and AI agents.** Work in WBS, Gantt or Kanban. Ask Codex, Claude Code or Gemini CLI to check dependencies and compare schedules through MCP.

[**Try the project offline**](demo/Folio.zip?raw=true) · [**Try the agent demo**](docs/agents.md) · [Connect a team WBS](docs/agents.md#connect-your-team) · [한국어](README.ko.md)

> **You** · “Sora has training during QA. Can we still launch on January 14?”

**Your agent** calls [`wbs_schedule_options`](src/mcp/wbs-options.ts) on the sample project. Folio checks who has overlapping work and which tasks depend on QA.

| QA plan | QA dates | January 14 launch |
| --- | --- | --- |
| Keep Sora | Jan 18–19 | Launch slips |
| Ask Jun to take QA | Jan 12–13 | **On track** if Jun agrees |

**You decide.** Check with Jun before requesting a handoff. The comparison leaves assignments and dates unchanged.

**Run the example** with the real MCP tool and fictional data. It runs locally without an AI key or team account. Live tasks require a compatible [Folio team server](docs/agents.md#connect-your-team).

```sh
# First run in the source directory with Node.js 22
npm ci
npm run mcp:demo
```

## Explore the project

Eight views share one project. Try the ten-task sample in English or Korean, then [install locally](#run-the-full-app) and bring your own spreadsheet.

| Start here | What you need | Where edits go |
| --- | --- | --- |
| [Offline preview](demo/Folio.zip?raw=true) | Unzip and open **Folio.html** in a desktop browser | Temporary. Download a JSON backup before reloading. |
| [Full app](#run-the-full-app) | Node.js 22.22.2 or later in the 22.x series and npm | This browser, across restarts. |
| [Team sharing](docs/team-sharing.md#local-two-browser-trial) | A configured server and individual keys | Publish a version when the team is ready. |

**My work** · Choose your name to see open tasks, overdue items, unfinished predecessors and follow-ups. Type a title and press Enter to add a task for yourself. Your selection and unfinished title stay in this tab for the current project. The offline demo resets on reload.

**First task** · On the dashboard, select **Find unscheduled tasks in WBS**. Open **#7 Check keyboard navigation**, set the dates to the 17th–19th of this month, and save. Choose **See the new dates in Gantt** to spot the overlap. On phones, swipe the view bar and open **Filters & tools** for import, export and baseline controls.

![Folio dashboard with daily workload, status breakdown, deadline heatmap and task hierarchy](screenshots/projects-dashboard-en.png)

**WBS → Revise plan** lets you compare capacity, deadlines and affected successors before applying selected changes in one undoable edit. Try the [sample change table](demo/replan.tsv) in the demo project. Publish separately to share with your team.

Choose **Tutorial** to practice adding or editing a task. Practice changes are never saved.

## Check delays and team changes

In WBS, **Overdue** shows unfinished tasks past their end date in your local calendar. **Waiting on predecessors** lists unfinished tasks with open dependencies. The row shows which WBS numbers are still open. Both filters work offline.

With [team sharing](docs/team-sharing.md), open the latest version as a copy. **Team updates** shows tasks published by others since you last opened each task in this browser. The first copy sets the starting point. Opening a task marks it as seen. The name is the publisher of the shared version.

## Keep working after you close the demo

1. Choose **Backup and restore → Download JSON backup** before reloading. One file holds the current project, including hidden tasks, descriptions, assignees, hierarchy, predecessors and the schedule baseline. The file is unencrypted. Store it privately.
2. Open **Backup and restore** in the demo or at `/projects` in the full app. Choose the original JSON file. Check the task count, links, baseline changes and proposed name.
3. Select **Restore as new project**. The copy opens in WBS. Existing projects stay intact. **Undo** removes the copy and **Redo** brings it back.

Use **Export CSV** for a filtered list. Use the full app’s data import for journal and document backups. [File limits and recovery](docs/projects.md#project-backup)

## Jump to a view or task

Press **⌘K** on Mac or **Ctrl+K** on Windows and Linux, or select **Find menus and tasks**. Try `weekly` to open Weekly workload, `#7` or `2.3` to edit Check keyboard navigation, or `Sora mobile` to combine an assignee and a title. Use **↑ ↓** to choose, **Enter** to open and **Esc** to close.

Quick search covers the current project, including tasks hidden by filters. The shortcut stays out of input fields and open dialogs. If the **Search tasks** filter leaves the list empty, choose **Clear filters and show all tasks**.

Press **Tab** when you enter the page, then **Enter** on **Skip to current view**. In WBS, focus a task name or checkbox and use **↑ ↓** or **Home / End** to move across rows and pages. **Enter** on a name opens the task. On a checkbox, press **Space**, move to another checkbox and press **Shift+Space** to select a range. **Esc** clears the selection.

For larger projects, **WBS** and **Gantt** show 50 rows at a time. Choose a range above or below the list to jump straight to rows 951–1000. Quick search checks every task. Use **Page Up** and **Page Down** to move 50 results at a time. In WBS, **Select tasks on all pages** follows the current filters and skips collapsed children. CSV includes every matching task, even inside collapsed branches.

## Try a release review

The examples below start from the original ten tasks. If you have already edited them, open **Folio.html** in a new tab to try another example while keeping your current tab open.

1. On the dashboard, choose **Find unscheduled tasks in WBS**. #7 **Check keyboard navigation** appears under Development.
2. Open #7. Set **Start date** and **End date** to the 17th and 19th of this month. Change **Status** to **In Progress** and select **Save changes**.
3. Open **Gantt** to see two days of overlap with **Adjust the mobile layout**. On **Kanban**, drag #7 to **Review**. The dashboard's review count goes from one to two.
4. Use **Calendar** for daily planning or **Roadmap** for milestones. Choose **Export CSV** to download the filtered list with column names in the selected language.

Use **Undo** and **Redo** to step through up to 30 draft edits in the current tab. Saving a new edit clears the redo list.

The preview forgets changes when you reload or close the tab. CSV exports omit descriptions. Importing creates new drafts. [Inspect the preview build](demo/README.md).

## Check weekly assignments

1. Open **Weekly workload**. In **Unscheduled**, open **Check keyboard navigation**. Set the dates to the 17th–19th of the sample month and **Task assignee** to **Sora**. Choose **Save changes**.
2. Jump to the 17th. Select **2!** in Sora’s row to see both tasks, including **Adjust the mobile layout**. Select a task name to edit it or **WBS ↗** to focus its row in the hierarchy.
3. Reassign the keyboard check to **Jun**. The overlap disappears. **Undo** brings it back.

The week runs from Monday through Sunday. The count includes each task once, even if it spans several days. Overlaps mark shared dates for one person. Phases and completed tasks are excluded by default. Select **Include completed** to review past work. Assignees and tasks have separate 50-row pages. **Export CSV** saves all matching tasks across pages.

## Review tasks in sequence

Open a task in **Kanban**, **WBS** or **Gantt**. Use **−1d** or **+7d** to shift its dates without changing the duration. **Save and next** opens the next task in the same column or list. Use **Ctrl+Shift+Enter** to keep going or **Ctrl+Enter** to save and close. On Mac, use **⌘** in place of **Ctrl**.

## Assign two tasks at once

1. In **WBS**, choose **Unassigned** and check **Select visible tasks (2)**. Only **Check keyboard navigation** and **Write the user guide** are selected. The two parent rows show where they belong.
2. Set **Change assignee** to **Sora** and **Change status** to **In Progress**. Choose **Apply (2)**. Both tasks leave the unassigned list.
3. Choose **Undo** once to bring both back. **Redo** reapplies both changes. Choose **All** to see the new assignments.

To change just one field, leave the other at **Keep current**. You can also enter a new name or choose **Unassign**. Shift-click a second checkbox to select a range.

## Link tasks in order

Open **Check keyboard navigation** in WBS. Its parent is **Development**. Choose **Add predecessor → Build the search page**, then **Save changes**. The WBS shows the predecessor number under the task. On the dashboard, switch between **Hierarchy** and **Dependencies** to see which tasks belong together and which should finish first. Linking tasks keeps their dates unchanged.

To keep links in a CSV, export all tasks together. **Parent ID** stores the hierarchy. **Predecessor IDs** lists the tasks that should finish first.

## Remember why dates changed

Enter a reason in the task editor. Open **Project decisions** in WBS or Gantt to find the note and dates. On a [team server](docs/team-sharing.md), compare a published version with the previous one or the first shared plan. Each publication shows who shared it and when.

## Preview a launch delay

Edit an existing task and select **Preview project impact**. Compare the latest end date and each affected assignee’s overlap days before moving linked tasks. Expand an assignee to see which tasks overlap. Counts include hidden tasks and exclude completed work, phases and unassigned tasks.

1. In WBS, open **Write the user guide**. Add **Adjust the mobile layout** as its predecessor and save. Then open **Approve the launch**, add **Write the user guide** as its predecessor and save.
2. Change the end date of **Adjust the mobile layout** from the 18th to the 21st of this month. Select **Save changes**. The preview moves the guide from the 20th–24th to the 22nd–26th and approval from the 26th to the 27th. Nothing has been saved yet.
3. **Cancel** returns to the edit. **Save predecessor only** keeps the other dates and shows the overlap in Gantt. **Apply all (3)** saves all three dates together. One **Undo** restores the original schedule.

You can also trigger the preview by moving or extending a Gantt bar. Folio keeps task durations in calendar days and checks linked tasks across the project, including those hidden by filters. Completed and unscheduled successors stay in place. Finishing early leaves later plans intact.

## Compare a plan with its baseline

In **WBS** or **Gantt**, choose **Save baseline** before trying the launch delay above. This records the dates of every task in the selected project, including hidden tasks. After **Apply all (3)**, the project ends one day later. Choose **Dates changed** in WBS to see why. The layout ends three days later, the guide two days later, and approval one day later. In Gantt, the thin line below each bar marks the original dates.

Each project has one baseline. You can replace or remove it without changing task dates. The full app keeps it in the same browser at the same address. Reopen the project to compare dates again. The offline demo clears it on reload. CSV exports contain current dates only.

## Start with a project template

Open **Templates** and select software development, customer implementation, or product launch. Name your project, choose a start date, review the phases, then select **Create project**. Leave the name blank to use the template name. Weekends are skipped by default. Public holidays are not included in the calculation.

The WBS opens with just your new plan. Use **Project** in the header to switch back to the sample or another plan. All eight views, new tasks, imports, and CSV exports follow the selected project. **Undo** immediately after creation returns you to the previous project. The full app remembers your selection on reload in the same tab. Reloading the demo clears your projects.

## Bring your own plan

Copy cells in Excel, including the column names. Open **WBS** and press **Ctrl+V** or **⌘V** outside a text field. On mobile, choose **Paste table** and paste into the box. Check the mapped columns and preview, fix any flagged rows, then confirm the draft count.

For an XLSX, CSV, or TSV file, choose **Import** and select the file. Only the task name is required. Use **ID** and **Parent ID** for a hierarchy. [Try a four-row launch plan](demo/launch-import.csv?raw=true).

Both methods run locally. Confirming adds new drafts, even if you import the same rows twice. **Undo** removes the last batch. The full app keeps drafts in this browser. The demo clears them on reload. [Supported columns and limits](docs/projects.md#file-import)

## Try the demo with Docker

From a checkout of this branch, run:

```sh
docker compose -f compose.preview.yaml up
```

Open [the local demo](http://127.0.0.1:3458). Docker pulls a Python image on first use. The container serves the bundled example on localhost. It needs no API keys, project files, or database. Stop it with Ctrl+C and remove it with `docker compose -f compose.preview.yaml down`.

## Run the full app

Install [Node.js 22.22.2+](https://nodejs.org/en/download) with npm. On this GitHub branch, choose **Code → Download ZIP**, extract the source archive and open a terminal in the folder containing `package.json`. The smaller **Folio.zip** above contains only the offline preview.

```bash
npm ci
npm run dev:projects
```

Open [Projects](http://127.0.0.1:3457/projects). The dashboard should show **10 tasks**. If you saved a preview backup, use **Backup and restore → Restore as new project**. To stop, press **Ctrl+C**. Next time, run only `npm run dev:projects` from the same folder.

Use the same browser profile and address to reopen drafts. Clearing site data removes them. Sharing is [opt-in](docs/team-sharing.md#local-two-browser-trial). Drafts never write back to OpenProject.

[Open the journal and Markdown workspace](http://127.0.0.1:3457/)

## Explore Folio

[Project guide](docs/projects.md) · [Contributing](docs/CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [Changelog](VERSION.md)

## License

Copyright (c) dayainow. All rights reserved. Copying, redistribution, and commercial use require prior permission.
