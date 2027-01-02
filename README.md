# Folio

**See what moves when a deadline changes.** Plan a launch in a task list, spot overlaps on a Gantt chart, and let an AI agent compare handoffs before anyone edits the schedule.

[**Try the live demo →**](https://dayainow.github.io/folio/?lang=en) · [Download offline ZIP](demo/Folio.zip?raw=true) · [Walkthrough](docs/walkthrough.md) · [한국어](README.ko.md)

[![Folio’s sample launch dashboard, showing workload, deadlines and one task without dates](screenshots/projects-dashboard-en.png)](https://dayainow.github.io/folio/?lang=en)

## Find the two-day overlap

The demo opens a ten-task launch plan. No account or API key required.

1. Select **Find unscheduled tasks in WBS** and open **#7 Check keyboard navigation**.
2. Select **Try the 17th–19th**, then **Save changes**.
3. Choose **See the new dates in Gantt**. Task **#6 Adjust the mobile layout** overlaps on the **17th and 18th**. What happens if you move #7 to the 19th?

Reloading or closing the tab resets the sample. To keep your edits, choose **Backup and restore → Download JSON backup** first. To work offline, unzip the download and open `Folio.html`.

## Run the full app

Use Git, npm and [Node.js 22.22.2 or later in the 22.x series](https://nodejs.org/en/download).

```sh
git clone https://github.com/dayainow/folio.git
cd folio
npm ci
npm run dev:projects
```

Open [Projects](http://127.0.0.1:3457/projects). To continue from the demo, choose **Backup and restore → Restore as new project**. Drafts stay in this browser profile at this address. Stop with `Ctrl+C` and restart with `npm run dev:projects`.

[Import a spreadsheet](docs/walkthrough.md#bring-your-own-plan) · [Share with a team](docs/team-sharing.md#local-two-browser-trial) · [Troubleshooting](docs/TROUBLESHOOTING.md)

## Can we still launch on January 14?

Sora has training during QA. Keeping her on the task pushes QA to January 18–19. If Jun can take it on, QA finishes January 13 and **the launch stays on track**.

Run `npm run mcp:demo` in the installed checkout. Folio’s [MCP scheduling tool](src/mcp/wbs-options.ts) compares both plans using fictional data, without an AI key or changes to assignments.

[Connect Codex, Claude Code or Gemini CLI](docs/agents.md) · [Use a team project](docs/agents.md#connect-your-team)

## Explore Folio

[Project guide](docs/projects.md) · [Contributing](docs/CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [Changelog](VERSION.md)

## License

Copyright (c) dayainow. All rights reserved. Copying, redistribution, and commercial use require prior permission.
