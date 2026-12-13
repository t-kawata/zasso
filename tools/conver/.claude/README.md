# conver harness

## Read-only assist layer

`node .claude/scripts/conver/assist.mjs <subcommand> [flags]`

Read-only: `brief`, `doctor`, `next`, `triage`, `evidence`, `read-plan`, `test-matrix`, `impact`, `parallel`, `review-brief`.
Write (append-only): `decide`, `lessons` — require `--write --target=<path>`.

Flags: `--workspace=<root>`, `--ticket=<key>`, `--full`, `--json`, `--error=<text>`.
Default output: concise Markdown. `--json` is for machine consumption.
Findings are `severity: advisory` unless a later ticket opts into blocking.
Read-only subcommands never modify a file; a write subcommand without `--write` and `--target` exits 2.

## Prose verifier

`node .claude/scripts/conver/verify-command-prose.mjs --workspace=. --baseline=<dir> --check`

Read-only. Extracts script references and flags, diffs normative lines against the baseline, and reports per-file lines, characters, tokens, and normative count. A removed normative line is accepted only when a `GATE`, `STOP`, or test line covers it. Compression rule: prose is a cache of the gate; if a gate enforces it, replace it with a pointer; if no gate enforces it, keep it.
