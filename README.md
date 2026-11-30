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

## What is in it

One install covers what usually takes a status line, a usage tracker, a lean code plugin, a model router and a session dashboard.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/diagram-parts-dark.svg"><img src="docs/images/diagram-parts-light.svg" alt="Unified Band holds four parts: the band (meters, controls), Ponytail (3 levels, 6 skills), the model router (4 workers, guard and judge) and the Board (usage, exports)" width="520"></picture></p>

| Part | What it does |
| --- | --- |
| [The band](#the-band) | A strip above the prompt with your session's figures and a few buttons |
| [Ponytail](#ponytail) | Tells Claude to make the smallest change that solves the whole task |
| [Model router](#model-router) | Sends a prompt to a cheaper worker agent when one can do the work |
| [The Board](#the-board) | A local page showing where your time, tokens and money went |

The band and the Board read the same recorded data. The Board needs no server, network or account.

## Quick start

```
/plugin marketplace add Dgrabovets/UnifiedBand
/plugin install unified-band@dgrabovets-plugins
```

If you have the original Ponytail plugin, disable it: this mod contains its code, and both together double every hook. Then restart Claude Code. The separate `auto-model-router` plugin is no longer needed. While it is enabled, the built-in router steps back. Press **Board** on the band to open the dashboard.

Built and tested on Claude Code 2.1.302. The band and the Board need a build with mod support. Without it only the Ponytail and router command hooks and the skills load.

## The band

<p align="center"><img src="docs/images/band.png" alt="The full band: level buttons and action buttons; branch, session age and prompts; Context, 5-Hour Limit and Weekly Limit meters; Tests, Reuse, Model Router and Project with its Plan button" width="100%"></p>
<p align="center"><img src="docs/images/band-compact.png" alt="The compact band: only the level buttons and Review, Audit, Board and Expand" width="100%"></p>
<p align="center"><sub>The band in Claude Desktop, full and compact, with invented figures.</sub></p>

| On the band | What you get |
| --- | --- |
| Off, Lite, Full, Ultra | The Ponytail level of this project |
| Review, Audit, Board, Compact | Run a review or an audit, open the Board, or leave only the buttons |
| Session | Branch or folder, session age, prompt count |
| Meters | Context, 5-Hour Limit and Weekly Limit with reset times, and warnings at 80% and 95% |
| Facts | Tests, Reuse, the router's last decision, and plan progress from `PLAN.md` |

A level button (other than the current one), Review and Audit run a command in the chat, which takes a turn and uses your usage. Board, Compact and Plan do not.

[What each figure counts](docs/band.md)

## Ponytail

While Ponytail is on, Claude and its subagents get its rules.

| Command | What it does |
| --- | --- |
| `/unified-band:ponytail lite`, `full`, `ultra` or `off` | Sets the level. Lite names the smaller option, Full is the default, Ultra also questions the request. |
| `/unified-band:ponytail-review` | Reviews your change. Changes no code. |
| `/unified-band:ponytail-audit` | Audits the repository. Changes nothing. |
| `/unified-band:ponytail-help` | Shows a reference card. |

A message that is only `stop ponytail` or `normal mode` switches it off. [All commands and settings](docs/band.md#ponytail)

## Model router

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/diagram-router-dark.svg"><img src="docs/images/diagram-router-light.svg" alt="The router checks whether to route your prompt, classifies it, asks the optional Haiku judge when unsure, and orders a worker agent only when that is cheaper and safe or you named it with #model=; otherwise the prompt stays on your model" width="100%"></picture></p>

The router never changes your session's model. On its own it only hands a prompt to a worker that is cheaper than that model.

| You want | Do this |
| --- | --- |
| Pick the worker yourself, also a dearer one | Add `#model=haiku`, `sonnet`, `opus` or `fable` |
| Keep one prompt on your model | Add `#noroute` or `#noshift` |
| Switch the router off | Set `CC_ROUTER_DISABLE=1` |
| See how a prompt would be classified | `/unified-band:route <prompt>` |

- You are asked before an Opus or Fable worker that costs more than your session's model starts. [Some cases skip the question](docs/router.md#the-question-before-a-dearer-worker), such as `claude -p`.
- A Haiku judge can settle unclear prompts. It is off by default.
- Plan mode delegates nothing at once, and shadow mode only logs what the router would do.
- On a Sonnet session nothing is routed automatically unless a rule, the judge or a lower route floor sends it to Haiku.

[Rules, the judge, settings and limits](docs/router.md)

## The Board

Press **Board** and a single local page opens, rebuilt each time from the task ledger, the event journal and the model router's log.

<table>
  <tr>
    <td width="50%"><a href="docs/images/overview.png"><img src="docs/images/overview.png" alt="Overview with four cards, a stacked chart and the projects table"></a><br><b>Overview</b>: sessions, agent time, cost and tokens</td>
    <td width="50%"><a href="docs/images/router.png"><img src="docs/images/router.png" alt="The Model Router section with a matrix and a sortable list of decisions"></a><br><b>Model Router</b>: what routing saved or cost</td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/images/context.png"><img src="docs/images/context.png" alt="Context and limits with fill curves and window peaks"></a><br><b>Context and limits</b>: how fast both fill up</td>
    <td width="50%"><a href="docs/images/share-card.png"><img src="docs/images/share-card.png" alt="The share card, a poster of the chosen period"></a><br><b>Share card</b>: a poster of the chosen period</td>
  </tr>
</table>

It also covers projects, reuse, plans, reviews and audits, and exports to PDF, Markdown, CSV or JSON. [Everything on the Board](docs/board.md)

## Your data

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/diagram-data-dark.svg"><img src="docs/images/diagram-data-light.svg" alt="The band writes task rows to a ledger and a journal, and the router writes its decisions to a log, all on your machine; a task row goes to your webhook and unclear prompt text to the Haiku judge only if you switch them on" width="100%"></picture></p>

What the mod records stays on your machine unless you set a webhook URL in the plugin options. The optional judge sends part of an unclear prompt to Haiku through your own session. The router saves prompt text only for a prompt you tag with `#label=`.

[Files, plugin options and how to delete the data](docs/data.md). See also [SECURITY.md](SECURITY.md).

## What it does not do

- Change your session's model.
- Ask before a dearer worker where nobody can answer: `claude -p`, the Agent SDK, the `dontAsk` mode.
- Count a review you asked for in plain words and got without the review commands or agents.
- Count reuse outside Python, JavaScript, TypeScript, Go, Rust and Ruby.
- Keep two accounts' limits apart.
- Hide the band by a command. **Compact** shrinks it.
- Delete the ledger or the journal for you, or switch the journal off while the plugin runs.

## Requirements

- Claude Code with mod support (hooks modules).
- Node.js 18 or later on PATH. The mode and router hooks are Node scripts, with no Python dependency.
- Git on PATH for the branch name, the Reuse figure and open callers.

## Update and uninstall

`claude plugin list` shows the name to use as `<plugin>`.

| Task | Command |
| --- | --- |
| Update | `claude plugin marketplace update dgrabovets-plugins`, then `claude plugin update <plugin>`, then restart |
| Pause | `claude plugin disable <plugin>`. `claude plugin enable <plugin>` brings it back. |
| Remove | `claude plugin uninstall <plugin>`, and `claude plugin marketplace remove dgrabovets-plugins` to remove the marketplace too |
| Delete the data | There is no command. See [Delete the data](docs/data.md#delete-the-data). |

## Development

Checks, tests and how the pictures are made are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The mode, skills, hooks, task tracking and board come from [Ponytail](https://github.com/DietrichGebert/PonyTail) by DietrichGebert (MIT, see `LICENSE-PONYTAIL`). Changes: the state key and skill namespace are `unified-band`, the band is redrawn, and the mode tracker also answers `/unified-band:ponytail`.

The model router (classifier, hooks, worker agents, the routing and planning skills, `/route` and `/route-status`) comes from [auto-model-router](https://github.com/IuriiTurok/auto-model-router) 0.9.2 by iuriiturok (MIT, see `LICENSE-ROUTER`). Changes: the Python hooks are rewritten in Node, the workers and skills are named `unified-band:...`, and the report tooling is left out (see [Compared with the original](docs/router.md#compared-with-the-original)).

## Licence

[MIT](LICENSE).
