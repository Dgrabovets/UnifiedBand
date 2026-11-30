<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header.svg"><img src="docs/images/header-light.svg" alt="Unified Band" width="100%"></picture></p>

<h1 align="center">Unified Band</h1>

<p align="center">
  <b>One Claude Code plugin instead of many</b>: one band above the prompt, <a href="https://github.com/DietrichGebert/PonyTail">Ponytail</a> and a model router built in,<br>
  and a local Board that shows where your time, tokens and money went.
</p>

<p align="center">
  <a href="https://github.com/Dgrabovets/UnifiedBand/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Dgrabovets/UnifiedBand/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-4a5260.svg"></a>
  <img alt="Claude Code mod" src="https://img.shields.io/badge/Claude%20Code-mod-4a5260">
  <img alt="Data stays local" src="https://img.shields.io/badge/data-stays%20local-4a5260">
</p>

https://github.com/user-attachments/assets/40551ca7-c7c2-45c9-89ec-5814b86ea253

<p align="center"><sub>A one minute tour, recorded from the real Board with invented demo data. <a href="docs/demo.mp4">Open the full quality video</a>.</sub></p>

## One plugin instead of many

A usual Claude Code setup grows into a pile: a status line here, a usage tracker there, a Ponytail plugin for lean code, a model router, a separate dashboard. Each has its own install, its own buttons, its own numbers, and they fight over the same space above the prompt.

Unified Band puts them in one place, behind one interface:

| You used to install | In Unified Band |
| --- | --- |
| A status line | **The band** above the prompt: Ponytail level, branch, session age, context and limits, tests, reuse, the router's last decision and plan progress in one strip |
| A usage and limit tracker | **Context and limit meters** with reset times, limit warnings at 80% and 95%, cost and tokens on the Board, and its **Context and limits** section |
| [Ponytail](https://github.com/DietrichGebert/PonyTail) for lean code | **Built in**: levels, skills, task tracking and the task ledger |
| [auto-model-router](https://github.com/IuriiTurok/auto-model-router) or another model router | **Built in**: the classifier, worker agents, routing skills and the **Model Router** section (see [Model router](#model-router)) |
| A dashboard of past sessions | **The Board**: projects, cost by model, reuse, plans, reviews, extras |

One install, one set of buttons, one place to look. And it keeps growing: the band takes new cards, the Board takes new sections, and the same recorded data feeds both, so a new feature costs no extra setup.

- **The band** is a single, tidy strip above the prompt.
- **The Board** is a local dashboard built from what the band records and what the router logs. No server, no network, no account.
- **The model router** sends a prompt to a cheaper worker agent when one can do the work.

## Quick start

```
/plugin marketplace add Dgrabovets/UnifiedBand
/plugin install unified-band@dgrabovets-plugins
```

If you have the original Ponytail plugin, disable it: this mod contains its code, and both together double every hook. Then restart Claude Code. The separate `auto-model-router` plugin is no longer needed: while it is enabled, the built-in router steps back. Press **Board** on the band to open the dashboard.

Built and tested on Claude Code 2.1.302. The band and the Board need a build with mod support; without it only the Ponytail and router command hooks and the skills load.

## The band

<p align="center"><img src="docs/images/band.png" alt="The full band: level buttons and action buttons; branch, session age and prompts; Context, 5-Hour Limit and Weekly Limit meters; Tests, Reuse, Model Router and Project with its Plan button" width="100%"></p>
<p align="center"><img src="docs/images/band-compact.png" alt="The compact band: only the level buttons and Review, Audit, Board and Expand" width="100%"></p>
<p align="center"><sub>The band in Claude Desktop, full and compact, with invented figures.</sub></p>

- **Level buttons**: Off, Lite, Full, Ultra. The current level of this project is highlighted.
- **Action buttons**: Review, Audit, Board and Compact. Compact leaves only the buttons; the button then reads **Expand**.
- **Session**: the branch (or the folder), session age and prompt count.
- **Meters**: Context, 5-Hour Limit and Weekly Limit, the two limits with their reset times.
- **Current limits**: each limit is the newest reading any session on this machine has taken, with its age, and reads **Reset** once its window is over. The band rereads the readings every 15 seconds, when you open the session, as you type and when you send a prompt, with no model call and no network. Usage elsewhere (the web, a phone) shows up after a local session sends a request.
- **Facts**: Tests, Reuse (reused definitions as a share of reused and new ones, N/A below three, with callers left open), Model Router (the model that answers the last prompt of this session, and what the router did with it) and Project (plan progress). Tests follows a test runner that the Bash or PowerShell tool runs in the foreground, named where a command starts: reading or installing a runner is no test run.
- **Toasts** when a usage limit crosses 80% and 95%.
- **Plan** (in the Project cell, when the plan file has checkboxes) opens the file in a side pane, formatted and read-only.

A short window first drops the spacing and the frame, then the facts, then the session and the meters. Cost, tokens and agent time are recorded too and shown on the Board.

Project is the share of checked boxes in a Markdown checklist (`- [x]` over all `- [ ]` and `- [x]` lines). The file is `PLAN.md` at the repo root; change it with the `progressFile` option. It shows N/A when the file is missing or has no checkboxes.

## The Board

Press **Board** and a single local page opens, rebuilt from the task ledger, the event journal and the model router's log every time.

<table>
  <tr>
    <td width="50%"><a href="docs/images/overview.png"><img src="docs/images/overview.png" alt="Overview with four cards, a stacked chart and the projects table"></a><br><b>Overview</b><br>Sessions, agent time, cost and tokens, a stacked chart by project, and the Activity honeycomb. Pick 7d, 30d, 90d or All.</td>
    <td width="50%"><a href="docs/images/router.png"><img src="docs/images/router.png" alt="The Model Router section with a matrix and a sortable list of decisions"></a><br><b>Model Router</b><br>What the router's workers saved or cost, a matrix from your model to the one the router picked, and a sortable list of decisions with a Move column.</td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/images/context.png"><img src="docs/images/context.png" alt="Context and limits with fill curves and window peaks"></a><br><b>Context and limits</b><br>Context fill curves, life before a compaction, 5-hour window peaks, burn rate and a weekly forecast.</td>
    <td width="50%"><a href="docs/images/share-card.png"><img src="docs/images/share-card.png" alt="The share card, a poster of the chosen period"></a><br><b>Share card</b><br>A poster of the chosen period (30 days at first): sessions, cost, agent time, active days, streak, reuse, plan pace, and cost and tokens per day.</td>
  </tr>
</table>

### Everything on the Board

- **Overview**: four cards with sparklines (Sessions, Agent time, Cost, Tokens), a stacked chart by project that morphs between Agent time, Cost and Tokens (hover a day for its three largest sessions: project, value and what the work was), the Activity honeycomb, and the period switch 7d, 30d, 90d, All.
- **Projects** (on the Overview page, above Activity) is one table that is also the chart's legend: a click on a row shows or hides a project. Filters pick a category: Large, Medium, Small or Chats. The first three are scored from turns, cost, sessions, days of work and whether the project has a plan. A click on a Large project's name filters every section to that project.
- **Context and limits**: context fill curves, fill rate, life before compaction, 5-hour window peaks, burn rate, weekly forecast, blocks.
- **Reuse** (how often code was reused instead of written new), **Plans** (burn-up, velocity, projects without a plan), **Review and Audit** (runs by source: Ponytail, `/code-review`, `/security-review` and review or audit agents; a typed `/code-review` is counted when it ends, a background agent when it starts, and a review asked for in plain words and done without these is not counted; "Did it lead to edits?" leaves agent runs out), and **Extras** (cache, tests, cost by model, working hours, expensive sessions, push backs, subagents).
- **Model Router**: savings estimated from the workers' tokens against the same tokens on the session's model (orders that ran, and all router workers), the matrix, a router report (corrections routed against kept, time to result, workers and their tokens, tier mix, tips) and the last decisions with the reason for each. Shadow mode rows show as "would route".
- **Pages**: the sections are tabs, one page at a time. A project switcher in the header picks all projects or one of the large ones.
- **Chats**: ad hoc chats (the app's `spare-*` and `scratch-*` folders, `sandbox`, a drive root) form one group, counted in sessions and never opened one by one.
- **Share** holds the Share card and Copy summary, a short Markdown report on the clipboard.
- **Export** opens a dialog: pick sections and options on the left, a format on the right (PDF, Markdown or Raw data), then Download. Each section card also has its own Export (PDF, Markdown, CSV). PDF opens the browser's print dialog: choose "Save as PDF".
- **Privacy in exports**: session titles are included only with **Include session titles** ticked. **Hide project names** works only on Markdown and Raw data downloaded from the Export dialog; it covers the names in the data and those written in `board.json`. PDF, a section's own Export and Copy summary keep the real names.
- **Raw data** is one JSON with the ledger, the journal, the router log, the config and the sections' numbers, with a schema, for sending to someone who will analyse it. It follows the sections you tick.
- **Motion** is always on and turns off with the system "reduce motion" setting: numbers roll like a departures board, charts draw in, the honeycomb pops in as a wave, a limit close to its end breathes a red ring, and a streak of a week or more throws confetti once.

The dashboard is called Unified Band, with a hexagon-and-bars mark of its own.

<details>
<summary>More screenshots</summary>

<br>

| Projects | Export dialog |
| --- | --- |
| <img src="docs/images/projects.png" alt="The projects table"> | <img src="docs/images/export.png" alt="The export dialog"> |
| **Reuse** | **Plans** |
| <img src="docs/images/reuse.png" alt="The reuse section"> | <img src="docs/images/plans.png" alt="The plans section"> |
| **Review and Audit** | **Extras** |
| <img src="docs/images/runs.png" alt="Review and audit runs"> | <img src="docs/images/extras.png" alt="The extras section"> |

</details>

## Model router

A prompt hook classifies each prompt (tier and effort) with heuristics. When the chosen tier is strictly cheaper than the session's own model, the hook tells Claude to delegate the prompt to a worker agent (`unified-band:router-haiku`, `-sonnet` or `-opus`). `unified-band:router-fable` is picked only by `#model=fable` or a plan step. In plan mode nothing is delegated at once: the `plan-with-models` skill tells Claude to give each step a model and to run independent steps in parallel waves that do not write the same file. For a routed prompt with several parts, the order asks for parallel workers (skill `auto-model-routing`).

The session's model is the live one, which the band's module notes on each prompt, so a model picked in the app or just switched to counts at once. Without the module it is read from the transcript; on a first prompt, from the session start, `ANTHROPIC_MODEL` or the `model` setting. With none of these the prompt is not classified, so no order is built on a guess (`#model=` is still obeyed).

Hooks on Agent calls, subagent stops and turn ends write the outcomes to `~/.claude/cache/router/audit.jsonl`, the same log and line format the original wrote. The band and the Board read it, and the Board's **Model Router** page shows what routing saved or cost. One difference: a worker that is continued gets a second `worker_usage` row with its larger totals. The Board counts only the newest; the original's reports would count both.

- Skills: `/unified-band:route <prompt>` shows how a prompt classifies, `/unified-band:route-status` lists recent decisions.
- Languages: unlike the original, which knew English words only, the classifier also reads Russian, German, simplified Chinese and Japanese task words, so a hard task in them is not mistaken for a moderate one. `tests/router-russian.test.ts` and `tests/router-languages.test.ts` keep the rule that a prompt gets the decision of its English translation. No native speaker has reviewed the German, Chinese and Japanese lists.
- Opt out: add `#noshift` or `#noroute` to a prompt, set `CC_ROUTER_DISABLE=1`, or put `{"disabled": true}` in `router.json`. Set in the global file, it holds whatever a project's file says.
- Only your prompts count: a task notification, a scheduled run, or a message from a subagent, another session or a CI monitor is not routed, judged or saved as a labelled prompt, and a `#model=` tag in it is ignored.
- Force: `#model=haiku|sonnet|opus|fable` picks the worker, also a dearer one than your model. Nothing is delegated when it names your own model, or in plan mode.
- Rules and a default model go in `.claude/router.json` (project) or `~/.claude/router.json` (global): `{"default_model": "sonnet", "rules": [{"match": "typo", "model": "haiku", "reason": "cheap"}]}`. The default model is only written to the log; it never sends a prompt to a worker. A rule may also set `effort` to `low`, `medium`, `high`, `xhigh` or `max`; anything else falls back to the model's own level. A rule with `"regex": true` is a JavaScript regular expression now.
- Dearer workers: before a router worker on Opus or Fable that costs more than your session's model starts, you are asked. No question when the current prompt names it with `#model=` or carries `#noshift` or `#noroute`, in shadow mode, with the router off, when the session's model is unknown, or where nobody can answer (`claude -p`, the Agent SDK, the `dontAsk` permission mode): there the worker starts unasked. Other agents are not guarded.
- Haiku judge, off by default: `CC_ROUTER_JUDGE=1`, or `{"judge": true}` in your global `router.json`. A project's file can only switch it off, and a project whose settings set `CC_ROUTER_JUDGE`, `CC_ROUTER_ROUTE_FLOOR`, `CC_ROUTER_GLOBAL_CONFIG` or `CLAUDE_CONFIG_DIR` has it off. Short lookups are never judged. For a decision below the confidence floor, Haiku gets up to 4,000 characters of the prompt, has 3 seconds to answer and spends your usage; with no clear answer the decision stays. It needs mod support.
- Measuring: add `#label=haiku`, `#label=sonnet` or `#label=opus` at the start or end of a prompt, or on its own line, to save the prompt with that label in `~/.claude/cache/router/labels.jsonl`. Nothing is saved where `router.json` turns the router off, or where a project's settings move the router's folder. `node scripts/router-eval.mjs` prints the accuracy, expected against chosen and rule ideas, and from 50 labelled prompts a confidence floor. It changes nothing.
- Shadow mode: `CC_ROUTER_SHADOW=1` or `{"shadow": true}` in `router.json` logs what the router would do and changes nothing; the Board shows those rows as "would route".
- Two guards beyond the original: a prompt that points back at earlier turns ("that function we discussed", "as before") or pastes a failure (a stack trace, a compiler error) stays on your model, because a cheaper worker would start without that context. `#model=` is never held back by them.
- Settings by environment: `CC_ROUTER_CACHE_DIR` (cache folder with the log and session files), `CC_ROUTER_GLOBAL_CONFIG` (global rules file), `CC_ROUTER_ROUTE_FLOOR` (lowest confidence that is routed, default 0.6), `CC_ROUTER_CTX_WARN` (context warning, default 600000 tokens), `CC_ROUTER_AUDIT_MAX_BYTES` (log size that starts a new file, default 3 MiB), `CC_ROUTER_AUDIT_RETAIN_DAYS` (days old log files are kept, default 30), `CC_ROUTER_JUDGE` (`1` switches the Haiku judge on). The cache folder is under `CLAUDE_CONFIG_DIR` when that is set, else `~/.claude`.
- **Both installed:** when the original `auto-model-router` plugin is enabled (`enabledPlugins` in the user, project or local settings), every router hook here does nothing and the original keeps working, so nothing runs twice. Disable it to switch to the built-in router.
- Not ported: `/router-report`, `tools/usage-report.py`, `tools/analyze-audit.py`, `tools/replay_session_pivot.py`, `bin/cc-route` and the price table. They are reporting and launcher tools built on 1,500 lines of Python; the Board's Model Router page, with its router report, covers decisions, corrections, workers and estimated savings.
- Heuristic routing picks Opus or Sonnet, and only a cheaper model than the session's is ordered automatically. On a Sonnet session nothing is therefore routed automatically unless a `router.json` rule or a `CC_ROUTER_ROUTE_FLOOR` of 0.55 or lower sends it to Haiku. `#model=haiku` does it by hand.

The classifier is checked against the Python original: `tests/router-fixture.ts` holds 232 prompt cases generated from it, and `node scripts/router-differential.mjs <original plugin folder> --hooks` runs both implementations end to end (it needs Python).

## Where the data lives

The Board's own data is under `~/.config/ponytail/band` (`$XDG_CONFIG_HOME/ponytail/band` when that variable is set), and the router's log under `~/.claude/cache/router`. Nothing of it leaves your machine, unless you set a webhook URL in the plugin options; the optional Haiku judge sends part of an unclear prompt to Haiku through your own session (see [SECURITY.md](SECURITY.md)).

- **The ledger** is one CSV per project and session (`<project>-<session>.csv`, and `<project>-import.csv` from `/ponytail band import`). The Board merges them. A text cell that starts with `=`, `+`, `-` or `@` gets a leading apostrophe, here and in the Board's CSV export, so a spreadsheet does not run it as a formula. Rows an earlier version wrote without a model get it from the session's transcript: a hook does this in the background when a session starts. A session whose transcript is gone stays without a model: the Board shows it as **Not recorded**.
- **The event journal** is `events-YYYY-MM-DD-<session>.jsonl`, one file per session and day, with one line per turn, prompt, compaction, `/model` command, subagent turn and review or audit run. It never stores prompt text, only counts and flags. History starts the day the journal is first written.
- **The router's log** is `~/.claude/cache/router/audit.jsonl`, written by the built-in router (or by the original plugin while that one is enabled).
- **Session notes** are optional, in `notes.json` next to the ledger: a ledger row key to a few words, shown instead of the session's title when you hover the chart. The mod only reads the file, and no export carries the notes.
- **Labelled prompts** are in `~/.claude/cache/router/labels.jsonl`: the text and label of each `#label=` prompt, kept until you delete the file. It is the only prompt text the router keeps.
- **Limit readings** are `limits-<session>.json`, one small file per session with its last usage-limit figures and their time. Files older than eight days are removed when a session starts.

### board.json

Optional, next to the journal. Rename a project, force its category, merge two folders into one project (`aliases`), add folders to the Chats group (`chats`) or rename the dashboard (`title`):

```json
{
  "title": "Unified Band",
  "projects": { "Atlas": { "label": "Atlas Web", "category": "Large" } },
  "aliases": { "atlas-old": "Atlas" },
  "chats": ["sandbox2"]
}
```

## Requirements

- Claude Code with mod support (hooks modules).
- Node.js 18 or later on PATH (the mode and router hooks are Node scripts; there is no Python dependency).
- Git on PATH for the branch name, the Reuse figure and open callers.
- If you have the original Ponytail plugin, disable it: this mod contains its code, and both together double every hook.
- The model router is built in, so the separate `auto-model-router` plugin is no longer needed. If it is still enabled, the built-in router steps back (see [Model router](#model-router)).

## Known limits

- The router hooks are tested with scripted payloads (`scripts/router-edge.mjs`, and a comparison with the original); in a live session only a forced `#model=haiku` delegation was checked. `${CLAUDE_PLUGIN_ROOT}` in the `route` skills is not verified on every build.
- The band cannot be hidden by a command. Use **Compact** to shrink it.
- Limit readings are shared by every session on this machine, whatever account it uses: with two accounts the band can show the other one's limits. The 80% and 95% warnings follow the session's own.
- The Board button builds `~/.config/ponytail/band/board.html` from what has been recorded so far; before the first finished turn it shows an empty page.
- It opens the page with `start` on Windows and `xdg-open` elsewhere. Where `xdg-open` does not exist (macOS), open the file by hand.
- Buttons are text only: the `Button` element has no icon prop.
- Type-checking with `tsc` was not run.

## Development

CI runs the same checks on every pull request and every push to `master` (`.github/workflows/ci.yml`): validate, the tests, the router hook checks, the ledger repair check and a smoke test of the Board page.

```
claude plugin validate .
claude plugin test .
node scripts/router-edge.mjs
node scripts/repair-check.mjs
node scripts/smoke-board.mjs out.html
```

The smoke script builds the page from your real ledger plus a synthetic journal (or from synthetic sessions when you have none) and runs its script against a stand-in DOM. It needs Node 22.15 or later, and the repair check 22.18 or later. The page it writes can hold your real project names, so do not commit it. See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change.

### The demo pictures

The screenshots, the animated picture (`docs/demo.webp`) and the video come from invented data, so no real project names appear in them. `DEMO=1 node scripts/smoke-board.mjs out.html` builds that demo page; the pictures were taken from it with headless Chrome and the video was made with [Remotion](https://www.remotion.dev). The tooling is not part of this repository. The two pictures of the band are screenshots from Claude Desktop, also with invented figures.

## Credits

The mode, skills, hooks, task tracking and board come from [Ponytail](https://github.com/DietrichGebert/PonyTail) by DietrichGebert (MIT, see `LICENSE-PONYTAIL`). Changes: the state key and skill namespace are `unified-band`, the band is redrawn, and the mode tracker also answers `/unified-band:ponytail`.

The model router (classifier, hooks, worker agents, the routing and planning skills, `/route` and `/route-status`) comes from [auto-model-router](https://github.com/IuriiTurok/auto-model-router) 0.9.2 by iuriiturok (MIT, see `LICENSE-ROUTER`). Changes: the Python hooks are rewritten in Node, the workers and skills are named `unified-band:...`, and the report tooling is left out (see [Model router](#model-router)).

## Licence

[MIT](LICENSE).
