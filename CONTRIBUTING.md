# Contributing

Thanks for looking at Unified Band. Small fixes and focused changes are welcome.

## Before you start

- Open an issue first for anything bigger than a fix, so we can agree on the shape of the change.
- `PLAN.md` holds the history of stages and decisions. Skim it to see why things are the way they are.

## Making a change

1. Branch from `master`: `git checkout -b feature/<short-name>`.
2. Make the change. Keep it small and keep the existing structure and naming.
3. Run the checks below.
4. Open a pull request into `master`. `master` only takes pull requests with a green **Validate and test** check.

## Checks

The same checks run in CI (`.github/workflows/ci.yml`) on every pull request and every push to `master`. Run them from the repository root:

```
claude plugin validate .
claude plugin test .
node scripts/router-edge.mjs
node scripts/repair-check.mjs
node scripts/smoke-board.mjs out.html
```

- The tests need the Claude Code CLI (the mod's tests import `claude-code/testing`). CI uses version 2.1.302.
- The smoke script needs Node 22.15 or later, and the repair check 22.18 or later. The smoke script builds the Board page from your ledger plus a synthetic journal, or from synthetic sessions when you have no ledger, and runs its script against a stand-in DOM. Set `REAL=1` to use your real journal as well. The page it writes can hold your real project names, so do not commit it.
- Type-checking with `tsc` was not run.
- A change to the Board page should be looked at in a browser too. Serve `out.html` over `http://localhost`, since `file://` pages do not open in some setups.

## Notes on the code

- Text the user sees in the band and in the Board is English.
- A bug fix comes with a test that fails without the fix. New logic with branches gets one small test.
- `tests/router-fixture.ts` is generated from the original Python router: after a change to the classifier or to `scripts/router-corpus.mjs`, run `node scripts/router-differential.mjs <original plugin folder>` (needs `python`), and add `--hooks` to compare the hook scripts end to end. Never edit the fixture by hand.
- The Board page is one generated HTML file. Its script lives in strings inside the TypeScript files, so avoid backticks, `${` and backslashes inside those strings.
- Never write a file by reading it, changing the text and writing it back without checking that the read worked: a failed read must not turn into an overwrite.

## Pictures

- The Board screenshots, the animated picture (`docs/demo.webp`) and the video come from invented data, so no real project names appear in them. `DEMO=1 node scripts/smoke-board.mjs out.html` builds that demo page. The pictures were taken from it with headless Chrome and the video was made with [Remotion](https://www.remotion.dev). The two pictures of the band are screenshots from Claude Desktop, also with invented figures. This tooling is not part of the repository.
- The three diagrams are drawn with [Archify](https://github.com/tt-a1i/archify) from the JSON files in `docs/diagrams`. The PNG files in `docs/images` are its exports, restyled like the other diagrams of the project theme: the dark colors on a rounded black card with the project name, a title and a legend, rendered with JetBrains Mono and IBM Plex Sans. The same picture serves both GitHub themes. The scripts that restyle and render them are not part of the repository.

## Licence

By contributing you agree that your changes are released under the MIT licence in `LICENSE`. `LICENSE-PONYTAIL` covers the code carried over from Ponytail and `LICENSE-ROUTER` the model router carried over from auto-model-router.
