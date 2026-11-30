# Model router

Back to the [README](../README.md#model-router).

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="images/diagram-router-dark.svg"><img src="images/diagram-router-light.svg" alt="How a prompt is routed: it stays on your model or goes to a worker agent" width="100%"></picture></p>

## How a prompt is decided

A prompt hook classifies each prompt (tier and effort) with heuristics. When the chosen tier is strictly cheaper than the session's own model, the hook tells Claude to delegate the prompt to a worker agent (`unified-band:router-haiku`, `-sonnet` or `-opus`). `unified-band:router-fable` is picked only by `#model=fable` or a plan step. For a routed prompt with several parts, the order asks for parallel workers (skill `auto-model-routing`).

In plan mode nothing is delegated at once. The `plan-with-models` skill tells Claude to give each step a model and to run independent steps in parallel waves that do not write the same file.

The session's model is the live one, which the band's module notes on each prompt, so a model picked in the app or just switched to counts at once. Without the module it is read from the transcript. On a first prompt it comes from the session start, `ANTHROPIC_MODEL` or the `model` setting. With none of these the prompt is not classified, so no order is built on a guess (`#model=` is still obeyed).

Never routed:

- prompts under three words (except questions, and Chinese or Japanese text of four characters or more);
- prompts with `ultracode`, and `/goal` turns;
- short follow-ups without a `#model=` tag.

Two more guards keep a prompt on your model: it points back at earlier turns ("that function we discussed", "as before"), or it pastes a failure (a stack trace, a compiler error). A cheaper worker would start without that context. `#model=` is never held back by them.

Only your prompts count. A task notification, a scheduled run, or a message from a subagent, another session or a CI monitor is not routed, judged or saved as a labelled prompt, and a `#model=` tag in it is ignored.

Heuristic routing picks Opus or Sonnet, and only a cheaper model than the session's is ordered automatically. On a Sonnet session nothing is therefore routed automatically unless a `router.json` rule, the Haiku judge or a `CC_ROUTER_ROUTE_FLOOR` of 0.55 or lower sends it to Haiku. `#model=haiku` does it by hand.

## Pick a worker or opt out

- Force: `#model=haiku|sonnet|opus|fable` picks the worker, also a dearer one than your model. Nothing is delegated when it names your own model, or in plan mode.
- Opt out: add `#noshift` or `#noroute` to a prompt, set `CC_ROUTER_DISABLE=1`, or put `{"disabled": true}` in `router.json`. Set in the global file, it holds whatever a project's file says.
- When you say "do it yourself" or "don't delegate", Claude is told to keep the work on your model.

Workers start without your conversation (Claude writes them a short brief) and can edit files and run commands. When one stops as too complex, Claude is told to retry one tier up.

## The question before a dearer worker

Before a router worker on Opus or Fable that costs more than your session's model starts, you are asked. Other agents are not guarded.

There is no question when the current prompt names that worker with `#model=` or carries `#noshift` or `#noroute`, in shadow mode, with the router off, or when the session's model is unknown. There is also none where nobody can answer (`claude -p`, the Agent SDK, the `dontAsk` permission mode): there the worker starts unasked.

## Rules

Rules and a default model go in `.claude/router.json` (project) or `~/.claude/router.json` (global):

```json
{"default_model": "sonnet", "rules": [{"match": "typo", "model": "haiku", "reason": "cheap"}]}
```

- The default model is only written to the log. It never sends a prompt to a worker.
- The first matching rule wins, the project's rules before the global ones.
- A rule without `model` means Sonnet, and `confidence` defaults to 0.95.
- A rule may also set `effort` to `low`, `medium`, `high`, `xhigh` or `max`. Anything else falls back to the model's own level.
- A rule with `"regex": true` is read as a JavaScript regular expression.

## Haiku judge

The judge is off by default. Switch it on with `CC_ROUTER_JUDGE=1`, or `{"judge": true}` in your global `router.json`. A project's file can only switch it off. A project whose settings set `CC_ROUTER_JUDGE`, `CC_ROUTER_ROUTE_FLOOR`, `CC_ROUTER_GLOBAL_CONFIG` or `CLAUDE_CONFIG_DIR` has it off.

For a decision below the confidence floor, Haiku gets up to 4,000 characters of the prompt, has 3 seconds to answer and spends your usage. With no clear answer the decision stays. Short lookups are never judged. It is asked at most once per prompt, only when a cheaper pick could change the decision, also in shadow and plan mode. Each question is one Haiku call at low effort with at most 16 output tokens: a fixed instruction and the prompt without its `#label=` tag. The judge needs mod support.

To switch it off, remove `"judge": true` and unset `CC_ROUTER_JUDGE`, or set `{"judge": false}` in a project's file.

## Shadow mode and labelled prompts

Shadow mode (`CC_ROUTER_SHADOW=1` or `{"shadow": true}` in `router.json`) logs what the router would do and changes nothing. The Board shows those rows as "would route".

To measure the router, add `#label=haiku`, `#label=sonnet` or `#label=opus` at the start or end of a prompt, or on its own line. This saves the prompt with that label in `~/.claude/cache/router/labels.jsonl`. Nothing is saved where `router.json` turns the router off, or where a project's settings move the router's folder. `node scripts/router-eval.mjs` prints the accuracy, expected against chosen and rule ideas, and from 50 labelled prompts a confidence floor. It changes nothing.

## Commands

| Command | What it does |
| --- | --- |
| `/unified-band:route <prompt>` | Shows how a prompt classifies |
| `/unified-band:route-status` | Lists recent decisions |
| `/unified-band:route --show-last` | Shows the last five log rows |
| `/unified-band:route --force-haiku`, `--force-sonnet` or `--force-opus` | Sends a prompt to that worker |
| `/unified-band:route --parent <model>` or `--plan` | Previews another session model, or plan mode |

## Environment settings

| Variable | What it sets |
| --- | --- |
| `CC_ROUTER_CACHE_DIR` | Cache folder with the log and session files |
| `CC_ROUTER_GLOBAL_CONFIG` | Global rules file |
| `CC_ROUTER_ROUTE_FLOOR` | Lowest confidence that is routed (default 0.6) |
| `CC_ROUTER_CTX_WARN` | Context warning (default 600000 tokens) |
| `CC_ROUTER_AUDIT_MAX_BYTES` | Log size that starts a new file (default 3 MiB; keep it under 4 MiB, see [Limits](#limits)) |
| `CC_ROUTER_AUDIT_RETAIN_DAYS` | Days old log files are kept (default 30) |
| `CC_ROUTER_JUDGE` | `1` switches the Haiku judge on |

The cache folder is under `CLAUDE_CONFIG_DIR` when that is set, else `~/.claude`.

## The log

Hooks on Agent calls, subagent stops and turn ends write the outcomes to `~/.claude/cache/router/audit.jsonl`, the same log and line format the original wrote. The band and the Board read it, and the Board's **Model Router** page shows what routing saved or cost. One difference: a worker that is continued gets a second `worker_usage` row with its larger totals. The Board counts only the newest, while the original's reports would count both.

## Compared with the original

- Both installed: when the original `auto-model-router` plugin is enabled (`enabledPlugins` in the user, project or local settings), every router hook here does nothing and the original keeps working, so nothing runs twice. Disable it to switch to the built-in router.
- Languages: the original knew English words only. This classifier also reads Russian, German, simplified Chinese and Japanese task words, so a hard task in them is not mistaken for a moderate one. `tests/router-russian.test.ts` and `tests/router-languages.test.ts` keep the rule that a prompt gets the decision of its English translation. No native speaker has reviewed the German, Chinese and Japanese lists.
- Not ported: `/router-report`, `tools/usage-report.py`, `tools/analyze-audit.py`, `tools/replay_session_pivot.py`, `bin/cc-route` and the price table. They are reporting and launcher tools built on 1,500 lines of Python. The Board's Model Router page, with its router report, covers decisions, corrections, workers and estimated savings.
- The classifier is checked against the Python original: `tests/router-fixture.ts` holds 232 prompt cases generated from it, and `node scripts/router-differential.mjs <original plugin folder> --hooks` runs both implementations end to end (it needs Python).

## Limits

- The router hooks are tested with scripted payloads (`scripts/router-edge.mjs`, and a comparison with the original). In a live session a forced `#model=haiku` delegation, the question before a dearer worker, a labelled prompt and a judged one were seen.
- `${CLAUDE_PLUGIN_ROOT}` in the `route` skills is not verified on every build.
- A router log file over 4 MiB cannot be read: the band shows **No Log** and the Board leaves that file out.
