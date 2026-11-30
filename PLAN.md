# Plan: the new Board and its statistics

Status: the plan is agreed and the decisions are at the end of the file. Ticks are set as the work goes; the Project card on the band counts them for the completion percentage.

## Goal

The Board becomes one page about your work with Claude Code: no project or session pickers, a lot of statistics, and export of any section alone or all together. The Copy button leaves the band and moves into the Board.

## What stays from the first Board

- four cards with a chart inside: Sessions, Agent time, Cost, Tokens;
- the period switch 7d, 30d, 90d, All;
- the big per-day chart (stacked area) with tabs Agent time, Cost, Tokens;
- the Activity block: a hexagon map of the last 12 weeks, Active days, Streak, Busiest day, Longest session, Average per session, Average cost per session;
- the Share card button (a picture card to post).

## What goes away

- the global project and session picker in the side panel and every list that depended on it. Only the pages of large projects stay (see "Project categories");
- the Copy button on the band above the prompt (the function moves into the Board);
- extra fields of the old Board.

## Data: what exists and what must be collected

| Section | Exists now | To add |
| --- | --- | --- |
| Overview | task CSV (cost, turns, minutes, tokens, reuse, tests, level, model) | nothing |
| Context and limits | only the last value on the band | a journal: context and limit percent on every turn, compactions |
| Reuse | reuse_pct, reused, new, callers_open in the CSV | nothing, only show it |
| Model Router | the router's audit.jsonl | a link to the outcome: was the model corrected after the decision |
| Plans | the percent from PLAN.md, only now | a done/total snapshot on every turn, a list of projects without PLAN.md |
| Review and Audit | nothing | a journal of runs and the number of findings |

The event journal sits next to the CSV, one line per turn: time, session, project, context, 5-hour and weekly limits with reset times, cost, model, router decision, compaction flag, done and total from PLAN.md. The mod writes it. History before the journal is not available; the context and limit charts start on the first day of recording.

## Project categories

The Board has to tell a large project from a small one and from a one-question chat. Options were:

- **A. By size of work.** Chat: under 8 turns and under $1. Small: up to 50 turns. Medium: up to 200 turns or $25. Large: more. Simple, but a project with ten short sessions can look small.
- **B. By project traits.** Chat: no git repository. Experiment: a repository and at most two sessions. Project: three or more sessions or a PLAN.md. Big: ten or more sessions or over $100.
- **C. Points (recommended).** Turns, cost, number of sessions, number of working days and the presence of a plan add points; the sum gives four categories: Chat, Small, Medium, Large. Any project can be moved by hand in `board.json`.

Chosen: C.

Large projects get their own page with the same sections as the whole Board, for that project only. Nice names (for example "Sip & Tell" instead of the folder name) and manual moves between categories live in `board.json`.

## New sections

### Context and limits

- context fill rate, how long a context lives, compactions per session;
- 5-hour limit: burn rate, windows that reached 95%;
- weekly limit by day and a forecast to the end of the week.

### Reuse (how well Ponytail works)

- reuse share by week and by level (lite, full, ultra);
- new code created against code reused; callers left open; tasks without tests run;
- level comparison by cost and turns per task (a correlation, not proof).

### Model Router

- funnel: all prompts, skipped as too short, kept on your model (silent), routed, corrected by you afterwards;
- distribution by model, effort and tier, average confidence, most common reasons;
- estimated savings in dollars; a signal when the router routes nothing for a long time.

### Plans and pace

- done and total from PLAN.md on every turn: points per day, burn-down, completion forecast;
- projects without a PLAN.md and projects with a stalled plan.

### Review and Audit

- runs per project, findings per report (the skills end a report with `PONYTAIL_RESULT kind=review findings=N high=M`).

### Extras

Cache hit share by day, cost per closed plan item, tests (share, failures, turns to green), cost by model, a weekday-by-hour map, most expensive sessions and outliers, short corrections per 100 turns, compactions, subagents, time per Ponytail level.

## Export

- every section has Export: Markdown, CSV, JSON, PDF;
- Export all with a choice of sections; Raw data (one JSON for analysis);
- project names are shown; "Hide project names" is available and off by default;
- Copy summary in the Board header copies a short Markdown report.

## Style

Like the first Board: dark theme, large rounded cards, monospaced figures, a chart inside the card, the same period switch. Colour is never the only signal. Animations are off under `prefers-reduced-motion`.

## Stages

Sizes: S about half a day, M a day, L two days.

### 0. Agreement (S)

- [x] Agree this plan
- [x] Pick the metric options in every section
- [x] Pick the project category option
- [x] Write the plan rule into the global CLAUDE.md
- [x] Agree the section mock-ups

### 1. Data (M)

- [x] Event journal: format, a write on every turn
- [x] Journal write test
- [x] PLAN.md snapshots on every turn
- [x] Journal of Review and Audit runs and the result line in the skills
- [x] Link a router decision to a model correction

### 2. Board frame (M)

- [x] Remove the project and session pickers
- [x] Keep Overview: four cards, big chart, Activity
- [x] Projects card with categories (option C, points)
- [x] board.json: nice names and manual category moves
- [x] A page for every Large project
- [x] Section navigation and the period switch everywhere

### 3. Sections (L)

- [x] Context and limits
- [x] Reuse
- [x] Model Router
- [x] Plans
- [x] Review and Audit
- [x] Extras (cache, cost per plan item, tests, cost by model, weekday map, outliers, corrections, compactions, subagents, level time)

### 4. Export and band (M)

- [x] Export per section and Export all
- [x] Remove the Copy button from the band
- [x] Copy summary in the Board

### 5. Checks (M)

- [x] Board generation tests on fixtures
- [x] Check on real data
- [x] Screenshots for approval
- [x] Translate PLAN.md into English before publishing the repository
- [x] Update README and the repository

### 6. Board, second pass (S)

- [x] Ad hoc chats in one Chats group
- [x] Sections as tabs
- [x] Layout without overlapping blocks
- [x] PDF export (print to PDF)
- [x] Share card with the main figures

### 7. Board, third pass (S)

- [x] A more compact Activity honeycomb
- [x] A project picker in the header of every page
- [x] Raw data export

### 8. Board, animations (S)

Always on, one rich level; the system "reduce motion" setting turns everything off.

- [x] Page and card entrance, rolling figures, charts drawn left to right
- [x] Honeycomb wave and pulse, router matrix, bars growing
- [x] Menus and dialogs with a soft zoom; pressed and hover states
- [x] Chart morph between metrics, confetti on a 7-day streak, a breathing red limit card, glow under the pointer

### 9. Board, polish (S)

- [x] Honeycomb glow is not clipped by its box
- [x] Projects on the Overview page, before Activity
- [x] Final check of all current functions

### 10. Board, projects table (S)

- [x] The legend chips and the Projects card are one table: a swatch shows or hides a project in the chart, category filters
- [x] A chosen project shrinks the block to one line

### 11. Board, name, logo, table (S)

- [x] No Projects caption or hint line, no Open button, Select all and Select none
- [x] The dashboard is called Unified Band (the `title` key in board.json renames it), with a logo of its own

### 12. Audit fixes (M)

- [x] The event journal is one file per session and day, and a failed read no longer overwrites a file
- [x] The task ledger is one file per project and session, the import writes its own file, the Board is built only on the button press
- [x] A broken board.json costs only the config; hiding project names changes values only (tested)
- [x] An empty category in the projects table says so; dead CSS and JS removed
- [x] Author and licence in place, PLAN.md in English

### 13. Board, review notes (M)

- [x] Category pills with a separator, a header checkbox for multi-select, a clearer session subtitle
- [x] Large numbers as K, M, B
- [x] Last decisions can be sorted (with a Move column); plans of Chats are not counted
- [x] The model and the cache share are read from the end of the transcript with node (grep is missing on Windows)
- [x] Header: Share menu (Share card, Copy summary) and an Export button; Export dialog with PDF, Markdown and Raw data rows (JSON removed)
- [x] Share card as a poster: sessions as the big number, four figures and the period stream; shown whole in the dialog

### 14. Board, export dialog polish (S)

- [x] A custom checkbox in the Board's own style, with a mixed state
- [x] Raw data follows the ticked sections; "All" checkbox; Options set apart from Sections
- [x] The Share card no longer goes empty when every project is hidden in the table
- [x] A click anywhere on a project row shows or hides it
- [x] The Share card strip is two panels, cost and tokens per day, one rounded bar per day, each with its maximum and the date ends
- [x] Export dialog is split: sections and options on the left, format cards and one Download button on the right

### 15. Built-in model router (L)

Port auto-model-router 0.9.2 into this mod, in Node, so it needs no separate install and no Python.

- [x] Read the original (hooks, agents, skills, commands, tests) and decide what is ported
- [x] Check what the test loader accepts: CommonJS cannot be imported, so the logic is ESM modules with no imports and the hook script is a thin CommonJS wrapper
- [x] Classifier, decision, audit rows and waves as pure modules (`router-core.mjs`, `router-audit.mjs`, `router-waves.mjs`)
- [x] Hook wrapper and disk helpers (`router-hook.js`, `router-io.js`), registered in `hooks.json`
- [x] Differential test: 232 cases from the Python original in `tests/router-fixture.ts`, plus `scripts/router-differential.mjs` for end-to-end runs
- [x] Ported unit tests: waves, audit rows, session usage, reconcile
- [x] Agents `unified-band:router-*`, skills `auto-model-routing`, `plan-with-models`, `route`, `route-status`
- [x] Guard: the hooks do nothing while the original plugin is enabled
- [x] `LICENSE-ROUTER`, README Requirements, Credits and a Model router section
- [x] Run the hooks inside a real Claude Code session (done in the full check below)
- Left out on purpose: `/router-report` and the Python report tools
- [x] Full check of the router: the differential run again, edge cases (bad input, UTF-8, rotation, concurrency, opt-outs, latency) in `scripts/router-edge.mjs`, and a live run in a real Claude Code session (a forced `#model=haiku` delegation reached the `unified-band:router-haiku` worker and left its audit rows)
- [x] Fixed what the check found: the conflict guard let "any settings file says enabled" win instead of the narrowest one, and the band and the Board counted outcome rows as decisions
- [x] The classifier reads Russian task words too (stems for rewrite, refactor, implement, design, investigate, lookups, for each, follow-ups): a Russian prompt gets the decision of its English translation, checked on 35 pairs; the English parity with the Python original is unchanged (221 of 221)

### 16. Router report and a sharper classifier (L)

Why: in a real log of 42 decisions, 38 fell in the catch-all "moderate scope" tier and none was delegated. The classifier barely tells tasks apart.

- [x] Router report in the Board (replaces `/router-report`): cost, corrections routed against kept, time to the first turn, workers launched and their tokens, tier mix, fan-out, data-driven tips; part of the raw-data export
- [x] Shadow mode: the router only logs what it would do and injects nothing (`router.json` `"shadow": true`, `CC_ROUTER_SHADOW=1`)
- [x] Context guard: a prompt that points at earlier turns ("that function", "as before", "above") stays on the session model
- [x] More signals: pasted stack traces and logs, several `@file` mentions, big code blocks, task kind (debug, new, edit, explain)
- [x] Panel and Board show why a decision was made, including why nothing was delegated
- [x] Labeled eval set (opt-in "save this prompt" with its correct tier) and an accuracy script (built in stage 26)
- [x] Calibration of the confidence thresholds from the corrections in the log, with a guard against oscillation (built in stage 26)
- [x] Optional Haiku judge for decisions below the confidence threshold (off by default, latency bound) (built in stage 26)
- [x] Rule suggestions for `router.json` from repeated corrections (built in stage 26)
- [x] More languages (German, Chinese, Japanese) with language-free signals (built in stage 26)

### 17. Showcase (M)

- [x] The smoke script has a DEMO mode with invented data (neutral project names, a few chats)
- [x] Screenshots of every Board section, made with headless Chrome from `capture.mjs` in the demo project next to the repository
- [x] A Remotion video built from a recording of the real Board (camera, callouts, an intro where the pile of add-ons collapses into one), an animated WebP of it, and a social preview picture
- [x] README rewritten around the pictures, with a quick start, data locations and how to regenerate the media
- [x] Owner's brand on the social preview and on new intro and outro cards of the video; version 0.3.0

### 18. Unknown model and router review (M)

- [x] Cost by model: rows written without a model are filled from the transcripts (SessionStart hook, `/ponytail band import`), one model family function for every tab, Fable included
- [x] A Router button on the band: the review computed locally, an estimate with its baseline, refreshed at session start and when the Board opens
- Dropped in stage 20: the Router button is gone

### 19. Measured router savings (M)

The estimate of stage 18 counted orders that never ran and scaled a whole turn's cost. The owner chose this replacement on 27 November 2026.

- [x] An order counts as run only when a worker started under it in the same turn
- [x] Savings from each finished worker's tokens against the same tokens on the session's model: one line for orders, one for all router workers
- [x] A continued worker is recorded again, and the newest row counts; rotated router logs are read
- [x] Cache writes of a reply with several passes are priced; Fable 5.2 has a price
- [x] Version 0.4.0, so an installed 0.3.0 can update
- Dropped in stage 20: the two lines went with the button
- [x] New Router screenshot and video part (done in stage 20)

### 20. Router clean-up, private exports, new demo video (M)

Written as a spec first (the `to-spec` template of mattpocock/skills), then built.

**Problem.** The band has a Router button the owner does not use. The Model Router section shows a model called "Unknown". An export can carry session titles that were not asked for. Orders to start a cheaper worker are sent on the first prompt for a model the session is not on. The demo video moves unevenly.

**Solution.** The Board is the only place for router figures. Every row names a real model. Titles leave the page only when asked. The router never orders on a guess. The video is rebuilt with scripted, eased motion.

**Stories.**

1. As the owner, I want no Router button on the band, so the band holds only what I use.
2. As a user, I want a short follow-up shown as kept on my model, so no row says "Unknown".
3. As a user, I want the Model Router cell to name the model that answers, in plain words.
4. As a user, I want exports without session titles unless I tick the box, in every format.
5. As a user, I want a project's `router.json` limited to known effort levels, so it cannot write into the model's context.
6. As a user, I want no routing order while the session's model is unknown.
7. As a visitor, I want a smooth demo video that shows the current Board.

**Implementation decisions.**

- The router log keeps its format. Readers show a decision without a model as kept on the session's model.
- The session's model comes from the transcript, then the session start, then `ANTHROPIC_MODEL` or the `model` setting. With none of these the prompt is not classified, unless it carries `#model=`.
- One function hands a section to every export and swaps in titles only when the box is ticked. PDF hides them with a class.
- PDF does not hide project names: the option says so.
- The video adds a silver frame; the Board keeps its own colors.

**Testing decisions.** Test what a person sees: band and statistics functions through `claude plugin test`, the hook through `scripts/router-edge.mjs`, exports on the demo Board in a browser.

**Out of scope.** A new routing strategy (blocking costly workers, sending lookups to Haiku): it needs the owner's choice. The smaller audit items (CSV formulas, faint text contrast, phone layout).

**Work.**

- [x] Remove the Router button, its review and the cell's figure
- [x] No "Unknown" in the matrix, the decisions and the band cell; old ledger rows read "Not recorded" in Cost by model
- [x] The band cell shows the model that answers and plain outcome words
- [x] Exports carry session titles only when asked
- [x] Only known effort levels from project rules
- [x] No order on a guessed session model
- [x] CodeQL workflow
- [x] Version 0.5.0 and README
- [x] New demo video, screenshots of the changed section

### 21. The router knows the session's live model (S)

Status: built on 29 November, on the owner's request, and released in 0.5.0.

**Problem.** The router ordered a Sonnet worker from a session that was already on Sonnet. In 0.4.0 the first prompt has no reply to read the model from, the session start carries no model, and the router assumes Opus. Stage 20 falls back to the configured model instead, which covers that case when the settings match. It still orders the session's own model when the model was picked in the app and differs from the settings, and on the first prompt after a model switch (the transcript names the old model).

**Is code needed?** Releasing stage 20 alone fixes the case that was seen. The two cases left need this stage.

**Solution.** The band's module asks the engine for the session's model on every prompt and hands it to the router hook before the hook runs.

**Stories.**

1. As the owner, I want no order for the model my session is on, also on the first prompt and right after a switch.
2. As a user without the module, I want the router to behave as in stage 20.

**Implementation decisions.**

- The existing `prompt.submit` hook of the module reads `$.session.model()` and merges it into the router's session file before `next(e)`, which is what runs the command hooks. A file that cannot be read is not overwritten. A failed write never blocks the prompt.
- The hook reads the model in this order: the live one, the transcript, the session start, the settings. With none there is no order.
- The router log keeps its format.

**Checked with a throwaway plugin (print mode, prompt blocked, no model call).** At the first prompt the transcript file does not exist and the prompt hook gets no model. The module's file is written before a command hook of the same plugin reads it, and it names the model chosen with `--model`. Switches in the middle of a session were checked after the build, the same way. Not checked: the desktop app.

**Testing decisions.** A module test with a stand-in `$`: the model lands in the session file and the turn count stays. A hook case in `scripts/router-edge.mjs`: the live model is Sonnet, the settings and the last reply say Opus, so there is no order.

**Out of scope.** The conflict with the host's rule on subagents (see the open question). The installed copy and the hot-reload copy of the mod.

**Closed question.** The desktop app tells the model not to start subagents unless the user asks, and an order asks for exactly that. The owner turned shadow mode down and, on 29 November, wrote into their own global instructions that an order of this hook counts as their request. No code.

**Work.**

- [x] The module writes the live model
- [x] The hook reads it first; a note older than a minute is ignored
- [x] Both tests, README line on where the model comes from
- [x] `claude plugin validate .` and `claude plugin test .` pass
- [x] Checked in the engine without a model call: the first prompt and switches in the middle of a session (`opusplan` reads as the model in use)
- [x] Seen in the desktop app after the update: the live model is noted and the router reads it
- [x] A model switch in the desktop app (confirmed by the owner on 30 November)

### 22. The band's figures stay current (M)

Status: agreed and built on 29 November (variant A, 15 seconds, refresh on entering, on typing and on sending).

**Problem.** The band redraws its figures only when the session sends a request. In an idle session the limits grow old, so the owner opens Claude's own usage view to see them.

**Is code needed?** Yes. The engine reports the limits of the session's last response only, and nothing redraws the band on a timer.

**Solution.** A timer refreshes the band every 15 seconds, with no model call and no network. The band also refreshes when a prompt is sent, on typing and on entering the session. The limits shown are the newest reading any local session has seen, with its age. A reading whose window has reset shows as reset.

**Stories.**

1. As the owner, I want the limits to move while my session is idle, so I do not open another view.
2. As the owner, I want fresh figures when I come back to a session and start typing.
3. As a user, I want to see how old a limit figure is, so I know when to trust it.
4. As a user, I want a limit past its reset time not to show its old percentage.
5. As a user with several sessions, I want each band to show the newest figure of all of them.

**Implementation decisions.**

- One timer per process. A hot reload stops the old one (the engine does this). It is cancelled when the session ends, except on `/clear` and `/resume`, after which no new session start arrives, so the timer stays.
- The engine allows one hook per event without a matcher in a module, so the timer starts and stops in the tracker's session hooks.
- The timer rereads only the shared readings and redraws ages and countdowns. It runs no git command and reads no router log.
- Each session writes its own small file in the ledger folder: its limit readings and their time, so two sessions never write the same file. A reading is saved when the engine measures the session and it is news: the session's cost grew since the last measurement, or a figure is in no session's file. A dropped window, a compaction or a `/clear` alone leaves the old time. The band takes the newest reading of each limit across the files. A file that cannot be read is skipped.
- The journal keeps what the session's own responses reported, as before: another session's reading never lands in its history.
- Readings are shared whatever account a session uses; the README names this limit.
- The engine's file calls cannot delete, so the start-up script removes reading files older than eight days.
- Typing refreshes at most once every five seconds. No keystroke or prompt waits for the files.
- Context and cost change only with the session's own requests and stay as they are.

**Events, checked in the desktop app (29 November)** with a throwaway mod that logged event names. Opening the session raises an attach event, followed at once by a drawing of the band; leaving it raises a detach event. Typing raises an edit event, although the API types describe the desktop app as a host without a prompt box. A timer keeps running while nothing is attached, and while the app is attached a state change from it redraws the band with no request.

**Choice made earlier.** Local sessions only. Asking Anthropic's usage address with the session's credential (variant B) was not chosen. Usage outside this machine reaches the band only after a local session sends a request.

**Testing decisions.** What a person sees, through `claude plugin test` with a stand-in `$` and a mocked clock: the newest reading across sessions wins, a reset window shows as reset, the timer redraws the band with no new request, `/clear` keeps the timer and the end of the session stops it.

**Out of scope.** Variant B, limit history, changes to the Board.

**Work.**

- [x] The owner picks A or B
- [x] Check which events fire in the desktop app, then the owner picks the interval and the triggers
- [x] Shared reading and the timer
- [x] Age and reset on the band
- [x] Tests, README, version 0.6.0
- [x] Seen in the desktop app after the update (30 November; the bars had unequal widths, fixed)

The owner put every item that waited for a choice into scope on 29 November, with the two defects found by the README check. On 30 November the owner agreed to stages 23 and 24, chose A for the guard of stage 25 and B for stage 26.

### 23. Reuse and hidden names (S)

**Problem.** The band shows reused over new code, the ledger and the Board show reused over reused plus new, so one session has two Reuse figures. Raw data with **Hide project names** swaps only names that appear in the ledger or the journal, so a folder merged away by `board.json` (`aliases`) or listed in `chats` keeps its name.

**Is code needed?** Yes, both are wrong output; the second one can leak a name.

**Decisions.**

- One formula, the ledger's, in one function: the band calls it, shows N/A below three definitions, and its second line reads "N Reused · M New".
- Hidden names cover every name in `board.json` too: project keys, labels, alias keys and values, and chat folders.

**Testing.** A band test for the figure, a test that a name known only to `board.json` is not in the hidden raw data.

- [x] One Reuse figure
- [x] Hidden names cover `board.json`

### 24. Board leftovers of the audit (M)

**Problem.** A CSV cell that starts with `=`, `+`, `-` or `@` can run as a formula in a spreadsheet. The faintest text is hard to read: 2.2:1 to 3:1 against its background, and the muted text of the light theme is 4.2:1 on the page. The phone layout was not checked.

**Is code needed?** Yes for the first two. The third is looked at first and fixed only where it breaks.

**Decisions.**

- Text cells with such a start get a leading apostrophe, in the Board's CSV export and in both ledger writers; the Board removes it when it reads the ledger back. Numbers stay as they are.
- The faint and muted text colors reach 4.5:1 on the page and card backgrounds in both themes, the share card included.
- The demo Board is opened at 375 pixels: no page scrolls sideways and every control is reachable.

**Testing.** Cases for the CSV cells and a round trip through the ledger; a contrast check computed from the colors; the phone width in a browser.

- [x] CSV cells
- [x] Contrast
- [x] Phone width (the decisions table and the share menu were fixed; checked on the demo Board at 375 pixels)

### 25. Router: dearer workers and honest labels (S)

**Problem.** The hook orders only cheaper workers, but Claude itself or a plan step can start an Opus or Fable worker from a cheaper session, and nobody is asked. "Sent up / Sent down" sounds like work that was sent, while it counts the router's picks.

**Is code needed?** The label: yes, it is small. The guard: only if such launches matter to the owner.

**Options for the guard (the owner's choice).**

- A. The hook asks the user before such a launch, unless the prompt carried `#model=` (recommended: plan steps stay possible, and the person decides).
- B. The hook refuses it, unless the prompt carried `#model=`.
- C. No guard; the Board only counts such launches.

**Decisions.** The labels become "Picked dearer" and "Picked cheaper", and "Stayed" becomes "Picked yours". The demo video keeps the old words. Where nobody can answer (`claude -p`, the SDK, `dontAsk`), the guard stays silent, because a question there refuses the call.

**Testing.** Hook cases in `scripts/router-edge.mjs`; a Board test for the labels.

- [x] The owner picks A, B or C (A)
- [x] Guard
- [x] Labels

### 26. The rest of stage 16 (L)

**Problem.** The classifier has no measure of how often it is right.

**Is code needed?** Only part of it today. Calibration and rule suggestions learn from corrections and labelled prompts, and there are too few of both. The recommendation is to build the measure first and decide the rest on its numbers.

**Decisions.**

- Eval set: a prompt that carries `#label=haiku|sonnet|opus` is saved with its text and label to a file in the router's folder. This is the only place the router keeps prompt text, and only for a tagged prompt.
- A script reads the file, runs the classifier and prints accuracy and a table of expected against chosen.
- Calibration: the script proposes a confidence floor and changes nothing by itself; it stays silent below 50 labelled prompts.
- Rule suggestions: proposals for `router.json` from repeated labelled mistakes, never written automatically.
- Haiku judge: off by default, asked only below the floor, with a three second bound; the order falls back to today's decision. It spends the session's usage. Only `CC_ROUTER_JUDGE` or the owner's global `router.json` switches it on; a project's file can only switch it off, and project settings that set the judge's variables keep it off.
- More languages: German, Chinese and Japanese task words, checked against English pairs as the Russian ones are.

**Options (the owner's choice).**

- A. Eval set and accuracy script now; the rest after there are labelled prompts (recommended).
- B. All six points now. Calibration and suggestions will have nothing to learn from yet.

**Testing.** Hook cases for the tag, a script test on invented prompts, translation pairs for each new language.

- [x] The owner picks A or B (B)
- [x] Eval set and accuracy script
- [x] Calibration (proposed only from 50 labelled prompts; there are none yet)
- [x] Rule suggestions
- [x] Haiku judge (not tried with a real model call)
- [x] More languages (word lists not reviewed by a native speaker; no traditional Chinese)
- [x] Seen in a live session: the question before a dearer worker (confirmed by the owner on 30 November)
- [x] A labelled prompt saved by the installed mod (30 November, a headless run with its own folders)
- [x] Seen in a live session: one judged prompt (30 November in the desktop app: Haiku judged, a Haiku worker was ordered and started)

The owner chose the variants for stages 27 to 29 on 30 November (notes beside titles; the plan in a pane; every review counted). The specs below were written and built the same day and wait for the owner's look.

### 27. Session notes on the chart (S)

**Problem.** The chart shows how much a day cost, not what the work was. A project's name does not say it: sessions started in a parent folder look alike.

**Is code needed?** Yes. The titles are already on the page; nothing shows them on the chart.

**Decisions.**

- Hovering a day lists its three largest sessions by the chart's metric: project, value and a few words. The words are the session's note, else its title. A line says how many more sessions the day had.
- Notes live in `notes.json` beside the ledger: a row key to a few words. A missing or broken file means no notes. The mod only reads it.
- Notes never leave the page: no export and no share card carries them.

**Testing.** The rows of a day (order, note before title), `notes.json` read and a broken one ignored, raw data without notes.

- [x] Notes on the chart (checked in a browser with invented notes)

### 28. The plan in a pane (S)

**Problem.** The band shows how much of the plan is done; reading the plan means leaving the app.

**Is code needed?** Yes.

**Decisions.**

- A **Plan** button in the Project cell, only when the plan file has checkboxes. It opens a side pane that draws the file as formatted text, read-only.
- The pane shows the file as read at the press and after every turn. A very long file is cut, with a line saying so. Its text is a value of its own, so the band's timer does not redraw the pane.

**Testing.** The button, the pane's text, no button without a plan.

- [x] Button and pane
- [x] Seen in the desktop app (confirmed by the owner on 30 November)

### 29. Every review counted (M)

**Problem.** The Review and Audit page counts only Ponytail's review and audit.

**Is code needed?** Yes.

**Decisions.**

- Counted: Ponytail, `/code-review` and `/security-review` (typed or started by Claude), and agents whose type names a review or an audit. A run records its source.
- Findings come from Ponytail's result line and from the findings report of `/code-review`; other sources have none.
- Only calls that ran are counted. A typed `/code-review` runs apart from the session's turns, so it is journaled when the command ends, with the report made while it ran. A code-review Claude starts through its skill runs in a fork as well: that fork's report belongs to the turn. A report from any other agent adds nothing: the agent is the run. Only a run logged with its turn counts towards the average cost.
- Checked in a headless session against a stand-in model: a typed `/code-review`, a skill-started one, a typed `/security-review` and a reviewer agent gave one row each. The desktop app was not checked.
- A background agent is counted when it starts.
- The page gains **By source**. Older rows count as Ponytail. A review asked for in plain words and done without these is not counted.

**Testing.** Each source through the hooks, findings from the report, the page's numbers.

- [x] Journal the sources
- [x] By source on the Board
- [x] Seen in a live session (confirmed by the owner on 30 November)

### 30. Audit and review fixes (M)

**Problem.** An audit and a review found defects in the router, the band and the Board. The worst: a message from a subagent or another session counted as a typed prompt, so a report quoting `#model=fable` ordered a Fable worker.

**Is code needed?** Yes. The owner asked on 30 November to fix all findings and merge.

**Decisions.**

- Messages from agents, other sessions and CI monitors are harness events: not routed, judged, labelled, journaled as a prompt or used as a task name.
- A global `"disabled": true` holds over a project file. `CC_ROUTER_ROUTE_FLOOR` in a project's settings also switches the judge off, and those settings are read at the session's root.
- `/ponytail band on|off` is removed: nothing read its flag. `/ponytail band import` stays.
- The band shows the level of its own project. A test run counts only where a command starts, in the Bash or PowerShell tool, in the foreground.
- "Did it lead to edits?" leaves agent runs out. The weekly forecast fits the latest window only. Days are stepped on the calendar.
- Support for other hosts stays as it is.

**Testing.** Each fix has a test in the plugin tests, `router-edge.mjs` or `repair-check.mjs`.

- [x] Agent and session messages (router, guard, labels, judge, journal, task name)
- [x] Judge: session root, route floor; global `disabled`
- [x] Board: edits share, hidden names, weekly forecast, clock changes
- [x] Band: remembered cost per session, countdown, Tests card, project level
- [x] Router: file path time, old Agent marks, `/route` input, agent description
- [x] `/ponytail band on|off`, a type import and unused code removed
- [x] Seen in the desktop app: the level of this project, a PowerShell test run (confirmed by the owner on 30 November)

### 31. Texts that disagree with the code (S)

**Problem.** Two plugin options, the `ponytail-help` and `ponytail-gain` skills and `SECURITY.md` said things the code does not do, or pointed at the original Ponytail.

**Is code needed?** No. Text only, plus the version 0.8.3 so installed copies get it.

- [x] Option descriptions, both skills and the webhook fields match the code; all five checks pass
- [x] Merged in PR 23; the installed copy is 0.8.3

### 32. A shorter README with diagrams (M)

**Problem.** The README has about 5,000 words, about 1,450 of them from the last, uncommitted edit. A newcomer cannot take it in.

**Is code needed?** No product code. The README is rewritten and gets pictures.

**Decisions** (chosen by the owner on 30 November).

- A front page of about 1,200 words. The reference text moves to `docs/router.md`, `docs/board.md`, `docs/data.md` and `docs/band.md` (the band and Ponytail, added while writing so the front page stays short). Development notes move to `CONTRIBUTING.md`. No fact is dropped.
- Three diagrams in the Silver theme, light and dark: how a prompt is routed; what the mod reads, writes and sends; what one plugin holds.
- Archify runs outside the repository and its SVG is recoloured. Only the final SVG files and their JSON sources are added, under `docs/`.
- The prose goes through the `humanizer` skill.

**Testing.** `claude plugin validate .`; every link and anchor resolves; a list of facts is compared before and after; each picture is looked at in both themes, as an image.

**Out of scope.** The Board screenshots, the demo video, any change to the mod.

- [x] Archify exports a static SVG
- [x] Three diagrams drafted and looked at in both themes
- [x] The owner approves the diagrams
- [x] README rewritten, reference pages written; facts, links, pictures, validate, tests and router checks pass
- [x] The owner asked to merge; the caption under the video was removed at their request

### 33. One style for the owner's three repositories (M)

**Problem.** The pictures and README tops of Unified Band, the Admin Panel and the Bottle Game API differed.

**Is code needed?** No product code. Pictures and README text.

**Decisions** (the owner approved the drafts on 30 November).

- BottleGameAPI is the model. Diagrams have one dark version on a rounded black card with the project name, a title, a white bar on own blocks, two fonts and a legend. This replaces the pictures of PR 27; the Unified Band ones are now PNG files.
- The router picture runs straight down from "Your prompt" to "Route it?".
- README tops are left aligned with a plain description and logo badges. The word is "License".

- [x] Drafts approved
- [x] Applied on a branch in each repository; links, pictures, validate, tests and router checks pass
- [ ] Commit, pull requests, a look on GitHub, merge after a yes
- [ ] The owner uploads the new social preview in the repository settings

1. Project categories: option C (points), plus a page for every large project.
2. Metrics: all my suggestions are in; other sections use the recommended options.
3. Context and limit history starts when the journal is switched on: accepted.
4. Project names are shown in exports, hiding is optional.
5. This plan is translated into English before the repository is published.
6. Mock-ups are agreed. Copy summary, Export all and Share card form one group. Charts are smooth, bars fully rounded. Router shows a matrix "your model to chosen model" plus a table of the last decisions.

Category thresholds stay tunable: look at your real data first, then fix them.
7. Built-in router: the original plugin is detected through `enabledPlugins` and the built-in hooks step back; the audit log path and line format stay the original's.
