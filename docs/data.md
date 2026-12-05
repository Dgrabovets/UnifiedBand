# Data and plugin options

Back to the [README](../README.md#your-data).

<p align="center"><img src="images/diagram-data.png" alt="What the mod writes on your machine, and what leaves it only if you switch it on" width="100%"></p>

The Board's own data is under `~/.config/ponytail/band` (`$XDG_CONFIG_HOME/ponytail/band` when that variable is set), and the router's log under `~/.claude/cache/router`. None of it leaves your machine unless you set a webhook URL in the plugin options. The optional Haiku judge sends part of an unclear prompt to Haiku through your own session. See [SECURITY.md](../SECURITY.md).

## Files

| File | What it holds |
| --- | --- |
| The ledger | One CSV per project and session (`<project>-<session>.csv`, and `<project>-import.csv` from `/unified-band:ponytail band import`). The Board merges them. |
| The event journal | `events-YYYY-MM-DD-<session>.jsonl`, one file per session and day, with one line per turn, prompt, compaction, `/model` command, subagent turn and review or audit run |
| The router's log | `~/.claude/cache/router/audit.jsonl`, written by the built-in router (or by the original plugin while that one is enabled) |
| Session notes | Optional `notes.json` next to the ledger: a ledger row key to a few words, shown instead of the session's title when you hover the chart. The mod only reads it, and no export carries the notes. |
| Labelled prompts | `~/.claude/cache/router/labels.jsonl`: the text and label of each `#label=` prompt, kept until you delete the file. It is the only prompt text the router keeps. |
| Limit readings | `limits-<session>.json`, one small file per session with its last usage-limit figures and their time. Files older than eight days are removed when a session starts. |

The journal never stores prompt text, only counts and flags. A turn line also holds `tools` (calls, errors and refusals for each tool the main session used) and `skills` (the skills it started): names and counts, never a command or a path. Its history starts the day it is first written.

In the ledger and in the Board's CSV export, a text cell that starts with `=`, `+`, `-` or `@` gets a leading apostrophe, so a spreadsheet does not run it as a formula. Rows an earlier version wrote without a model get it from the session's transcript: a hook does this in the background when a session starts. A session whose transcript is gone stays without a model, and the Board shows it as **Not recorded**.

Other files:

- Ponytail's `config.json` (see [Levels and settings](band.md#levels-and-settings));
- in `~/.claude`, the level flags `.ponytail-active` and `ponytail-modes/`, and the status line script with `.ponytail-statusline-nudged`;
- in the router's folder, per-session state (`sessions/`, `agent-marks/`) and older logs (`audit.jsonl.<time>`, kept 30 days by default).

On Windows the Board's data is under `.config` in your user folder, while Ponytail's `config.json` is under `%APPDATA%` unless `XDG_CONFIG_HOME` is set.

## Task names

A ledger row is named after the session's sidebar name. Without one it takes the first line of the first typed prompt, cut to 60 characters. Without `grep` on PATH, a session whose transcript is over 4 MiB gets no sidebar name in the ledger.

## Plugin options

`claude plugin configure <plugin>` shows them.

| Option | Default | What it does |
| --- | --- | --- |
| `progressFile` | `PLAN.md` | The Markdown checklist behind the Project figure |
| `ledger` | on | Writes the task's CSV row after every turn. Off stops these rows only: the journal, limit readings and router log are still written. |
| `webhookUrl` | empty | Gets the task's row as JSON after every turn, also with `ledger` off. HTTPS only, except plain HTTP to `localhost`, `127.0.0.1` or `[::1]`. |
| `webhookToken` | empty | Sent to the webhook as a Bearer token |
| `sendNames` | on | Off sends the row with an empty task name |

### The webhook row

It holds the row key, start time, project, task name, session ID, level, model, session cost, last turn's cost, turns, agent time, token counts, reuse percentage, reused and new counts, open callers and the test result. The task name can be the start of your first prompt (see [Task names](#task-names)): switch `sendNames` off to keep it on your machine. A refused address, an error answer or an unreachable server shows in the status line.

## Delete the data

The mod has no command for it. Remove by hand what this page lists. `board.json` and `notes.json` are your own files, and the original Ponytail and router plugins use some of the same places. If you added the status line badge, take its `statusLine` entry out of `settings.json`.
