# Contributing

1. Install Node 22 or newer, then run `bash scripts/setup.sh`.
2. Turn on the repository hooks: `git config core.hooksPath scripts/hooks`.
3. Make a small, focused change with a test that fails without it.
4. Run `bash scripts/check.sh`. It must pass before every commit; CI runs the same script.
5. Use [Conventional Commits](https://www.conventionalcommits.org/) with a subject of 72 characters or fewer.

If a change moves an engine score on purpose, run `cd site && npm run results`, review the difference in
`results/engine.json`, and commit it together with the change.
