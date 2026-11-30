# The Board

Back to the [README](../README.md#the-board).

Press **Board** on the band and a single local page opens, rebuilt from the task ledger, the event journal and the model router's log every time. The dashboard is called Unified Band, with a hexagon-and-bars mark of its own.

<table>
  <tr>
    <td width="50%"><a href="images/overview.png"><img src="images/overview.png" alt="Overview with four cards, a stacked chart and the projects table"></a><br><b>Overview</b><br>Sessions, agent time, cost and tokens, a stacked chart by project, and the Activity honeycomb. Pick 7d, 30d, 90d or All.</td>
    <td width="50%"><a href="images/router.png"><img src="images/router.png" alt="The Model Router section with a matrix and a sortable list of decisions"></a><br><b>Model Router</b><br>What the router's workers saved or cost, a matrix from your model to the one the router picked, and a sortable list of decisions with a Move column.</td>
  </tr>
  <tr>
    <td width="50%"><a href="images/context.png"><img src="images/context.png" alt="Context and limits with fill curves and window peaks"></a><br><b>Context and limits</b><br>Context fill curves, life before a compaction, 5-hour window peaks, burn rate and a weekly forecast.</td>
    <td width="50%"><a href="images/share-card.png"><img src="images/share-card.png" alt="The share card, a poster of the chosen period"></a><br><b>Share card</b><br>A poster of the chosen period (30 days at first): sessions, cost, agent time, active days, streak, reuse, plan pace, and cost and tokens per day.</td>
  </tr>
</table>

## Pages

The sections are tabs, one page at a time. A project switcher in the header picks all projects or one of the large ones. A button in the sidebar switches the theme between dark, light and system, and the browser remembers it.

### Overview

Four cards with sparklines (Sessions, Agent time, Cost, Tokens), a stacked chart by project that morphs between Agent time, Cost and Tokens, the Activity honeycomb, and the period switch 7d, 30d, 90d, All. Hover a day for its three largest sessions: project, value and what the work was.

### Projects

One table on the Overview page, above Activity, which is also the chart's legend: a click on a row shows or hides a project. Filters pick a category: Large, Medium, Small or Chats. The first three are scored from turns, cost, sessions, days of work and whether the project has a plan. A click on a Large project's name filters every section to that project.

Ad hoc chats (the app's `spare-*` and `scratch-*` folders, `sandbox`, a drive root) form one Chats group, counted in sessions and never opened one by one.

### The other sections

| Section | What it shows |
| --- | --- |
| Context and limits | Context fill curves, fill rate, life before compaction, 5-hour window peaks, burn rate, weekly forecast, blocks |
| Reuse | How often code was reused instead of written new |
| Plans | Burn-up, velocity, projects without a plan |
| Review and Audit | Runs by source: Ponytail, `/code-review`, `/security-review` and review or audit agents |
| Model Router | Savings estimated from the workers' tokens against the same tokens on the session's model (orders that ran, and all router workers), the matrix, a router report (corrections routed against kept, time to result, workers and their tokens, tier mix, tips) and the last decisions with the reason for each. Shadow mode rows show as "would route". |
| Extras | Cache, tests, cost by model, working hours, expensive sessions, push backs, subagents |

A typed `/code-review` is counted when it ends, and a background agent when it starts. A review asked for in plain words and done without these is not counted. "Did it lead to edits?" leaves agent runs out.

## Export and share

- Share holds the Share card (**Save PNG** or **Save SVG**) and Copy summary, a short Markdown report on the clipboard.
- **Export** opens a dialog: pick sections and options on the left, a format on the right (PDF, Markdown or Raw data), then Download. Each section card also has its own Export (PDF, Markdown, CSV). PDF opens the browser's print dialog: choose "Save as PDF".
- Raw data is one JSON with the ledger, the journal, the router log, the config and the sections' numbers, with a schema, for sending to someone who will analyse it. It follows the sections you tick.

### Privacy in exports

Session titles are included only with **Include session titles** ticked. **Hide project names** works only on Markdown and Raw data downloaded from the Export dialog. It covers the names in the data and those written in `board.json`. PDF, a section's own Export and Copy summary keep the real names.

## Motion

Motion is always on and turns off with the system "reduce motion" setting. Numbers roll like a departures board, charts draw in, the honeycomb pops in as a wave, a limit close to its end breathes a red ring, and a streak of a week or more throws confetti once.

## board.json

Optional, next to the journal. Rename a project, force its category, merge two folders into one project (`aliases`), add folders to the Chats group (`chats`) or rename the dashboard (`title`):

```json
{
  "title": "Unified Band",
  "projects": { "Atlas": { "label": "Atlas Web", "category": "Large" } },
  "aliases": { "atlas-old": "Atlas" },
  "chats": ["sandbox2"]
}
```

## More screenshots

| Projects | Export dialog |
| --- | --- |
| <img src="images/projects.png" alt="The projects table"> | <img src="images/export.png" alt="The export dialog"> |
| **Reuse** | **Plans** |
| <img src="images/reuse.png" alt="The reuse section"> | <img src="images/plans.png" alt="The plans section"> |
| **Review and Audit** | **Extras** |
| <img src="images/runs.png" alt="Review and audit runs"> | <img src="images/extras.png" alt="The extras section"> |

## Limits

- The Board button builds `~/.config/ponytail/band/board.html` from what has been recorded so far. Before the first finished turn it shows an empty page.
- It opens the page with `start` on Windows and `xdg-open` elsewhere. Where `xdg-open` does not exist (macOS), open the file by hand.
- Cost is the API-priced figure Claude Code reports, not a bill.
