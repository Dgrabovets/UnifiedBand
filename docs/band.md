# The band and Ponytail

Back to the [README](../README.md).

## The band

<p align="center"><img src="images/band.png" alt="The full band with invented figures" width="100%"></p>

### Buttons

- Level buttons: Off, Lite, Full, Ultra. The current level of this project is highlighted.
- Action buttons: Review, Audit, Board and Compact. Compact leaves only the buttons, and the button then reads **Expand**.
- A level button (other than the current one), Review and Audit run a command in the chat, which takes a turn and uses your usage. Board, Compact and Plan do not.

### Session and meters

- Session: the branch (or the folder), session age and prompt count.
- Meters: Context, 5-Hour Limit and Weekly Limit, the two limits with their reset times.
- A toast appears when a usage limit crosses 80% and 95%.

Each limit is the newest reading any session on this machine has taken, with its age, and reads **Reset** once its window is over. The band rereads the readings every 15 seconds, when you open the session, as you type and when you send a prompt, with no model call and no network. Usage elsewhere (the web, a phone) shows up after a local session sends a request.

### Facts

| Cell | What it shows |
| --- | --- |
| Tests | The last test run. **Stale** means code changed after it. |
| Reuse | Reused definitions as a share of reused and new ones, with callers left open. N/A below three. |
| Model Router | The model that answers the last prompt of this session, and what the router did with it |
| Project | Plan progress |

Tests follows a test runner that the Bash or PowerShell tool runs in the foreground, named where a command starts. Reading or installing a runner is no test run. The runners seen are `npm test`, `pnpm test`, `yarn test`, `bun test`, Jest, Vitest, pytest, `go test`, `cargo test`, `mvn test`, `gradle test`, RSpec, PHPUnit, `dotnet test`, `node --test`, `deno test` and `make test`.

Reuse counts only Claude's Edit and Write calls inside the project, in Python, JavaScript, TypeScript, Go, Rust and Ruby. Open callers are matched by name, so a same-named call elsewhere counts too.

Project is the share of checked boxes in a Markdown checklist (`- [x]` over all `- [ ]` and `- [x]` lines). The file is `PLAN.md` at the repo root; change it with the `progressFile` [option](data.md#plugin-options). It shows N/A when the file is missing or has no checkboxes. When the file has checkboxes, **Plan** in the Project cell opens it in a side pane, formatted and read-only.

A short window first drops the spacing and the frame, then the facts, then the session and the meters. Cost, tokens and agent time are recorded too and shown on the [Board](board.md).

## Ponytail

Ponytail tells Claude to make the smallest change that solves the whole task. While it is on, subagents get its rules too.

### Commands

| Command | What it does |
| --- | --- |
| `/unified-band:ponytail lite`, `full`, `ultra` or `off` | Sets the level. Lite names the smaller option, Full is the default, Ultra also questions the request. |
| `/unified-band:ponytail` | Switches it on at the default level (Full if the default is Off). If it is already on, keeps the level. |
| `/unified-band:ponytail default <level>` | Saves the level new sessions start in. |
| `/unified-band:ponytail band import` | Adds past sessions to the Board, in the background. |
| `/unified-band:ponytail-review` | Reviews what you name, else the uncommitted changes or the last commit. Changes no code. |
| `/unified-band:ponytail-audit` | Audits the repo, or a folder or package you name. Changes nothing. |
| `/unified-band:ponytail-debt` | Lists `shortcut:` and `ponytail:` comments, or another marker word you give. Writes a file only if you ask. |
| `/unified-band:ponytail-gain` | Shows benchmark figures. They are not measured on your repo. |
| `/unified-band:ponytail-help` | Shows a reference card. |

A message that is only `stop ponytail` or `normal mode` switches it off.

### Levels and settings

- The level belongs to the project folder, so its sessions share it. A new session, a resume or `/clear` sets it back to the default. A compaction keeps it.
- The default level is `PONYTAIL_DEFAULT_MODE`, else `defaultMode` in `config.json` (such as `{"defaultMode": "lite"}`), else Full. The file is in `$XDG_CONFIG_HOME/ponytail` when that variable is set, else `%APPDATA%\ponytail` on Windows and `~/.config/ponytail` elsewhere.
- At session start Claude also gets a short map of the project's functions and classes. `PONYTAIL_MAP=0` switches it off, and `PONYTAIL_MAP_CHARS` sets its size (default 2000 characters).
- `PONYTAIL_SUBAGENT_MATCHER` is a regular expression: only subagents whose type matches it get the rules.
- When no status line is configured, Claude is asked once to offer a `[PONYTAIL]` badge. The mod copies the badge script into `~/.claude` and does not edit `settings.json` itself. The badge shows the level written last, by any project.

### Import of past sessions

The import reads Claude Code's transcripts. It skips sessions nobody typed into and temporary folders, and does not add a session twice. It adds ledger rows only (no journal history, reuse or tests). Its cost is an estimate or Claude Code's own total, and can be empty.

## Limits

- The band cannot be hidden by a command. Use **Compact** to shrink it.
- Limit readings are shared by every session on this machine, whatever account it uses: with two accounts the band can show the other one's limits. The 80% and 95% warnings follow the session's own.
- Buttons are text only: the `Button` element has no icon prop.
