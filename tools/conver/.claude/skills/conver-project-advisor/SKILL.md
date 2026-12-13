---
name: conver-project-advisor
description: Read-only, evidence-backed advice about conver project assets (JSON, Markdown, code, git, history) at a chosen angle, purpose and scope. Use before cross-package writes, before implementation planning, when ticket/contract/order relationships are unclear, when a package is stuck, or before reviewing a multi-package change.
---

# conver-project-advisor

## When to Use

Call the adviser before any of these decisions:

- a write or command outside the current package
- implementation planning for a ticket or package
- a ticket, contract, graph or implementation-order question
- a package that appears stuck or a watcher that stopped
- a review of a multi-package change
- a request for status, omissions, risks or a minimal implementation scope

## How It Works

Run the bundled, read-only CLI:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=<angle[,angle]> \
  --purpose=<purpose> \
  --scope=<workspace|package:<id>|file:<path>|glob:<pattern>> \
  [--question=<text>] [--json] [--write]
```

The CLI auto-discovers the workspace root from the three workspacify manifests. It loads manifests, Tickets.json, boundary state, contracts, distribution units, formula obligations, history, sessions, locks, git status, root JSON assets, docs and package source. Every analyzer is deterministic and read-only. The LLM interprets the result; it does not supply facts.

Every list is scoped. A `package` question returns that package's contracts, stubs, changes and diagnostics, not the whole workspace. The Markdown report is a bounded reading surface: it names how many findings, evidence rows or assets were omitted, and `--json` carries every scoped record.

`--write` records the report under `.conver/advisories/` only. Nothing else is written.

The crossing preset is one grain of the same engine:

```bash
node .claude/scripts/conver/advisor.js \
  --preset=crossing --from=<package> --to=<package> \
  --reason=<text> --evidence=<fact> [--evidence=<fact>] \
  [--files=<declared-write-path>]
```

It returns `ALLOW`, `ALLOW_WITH_OBLIGATIONS`, `SPLIT_RECOMMENDED` or `DENY_PROTECTED_STATE`. `--evidence` is a fact; citing `Tickets.json` in evidence never denies. `--files` declares the write targets, and a `.conver/` path, `Tickets.json`, `.conver-history.jsonl`, `.conver-boundary.json` or `Malfeasance.json` there is the hard deny. The preset reads distribution units (`counterpart`) and formula obligations (`implementation.path`/`implementation.symbol`) to name the real boundary and cross-package target. An unknown package cannot be allowed. It never mutates state or blocks.

## Input Grammar

| Flag | Meaning |
|---|---|
| `--angle` | One or comma-separated: `next-action`, `order`, `ticket`, `contract`, `omission`, `review`, `diagnosis`, `status`, `explain`, `planning`, `audit`, `asset-query`, `crossing` |
| `--purpose` | `understand`, `implement`, `plan`, `review`, `diagnose`, `decide`, `justify-crossing`, `split`, `resume`, `audit`, `report` |
| `--scope` | `workspace`, `package:<id-or-name>`, `file:<path>`, `glob:<pattern>`; a file path may be workspace-relative or absolute; a glob matches package paths, ids or names |
| `--question` | Optional natural-language question for `explain` and `asset-query`; a `P<n>-<id>` or `PX-<id>` focuses `ticket` and `contract` |
| `--json` | Emit the complete JSON sidecar instead of bounded Markdown |
| `--write` | Record the report under `.conver/advisories/` |
| `--self-check` | Print package, ticket, contract, boundary-unit, formula and stub counts; exit 2 if a read or scan is incomplete |

When `--angle` is omitted, the purpose selects the minimal grain set. Unsupported names fail closed with the supported list. An empty `package:`, `file:` or `glob:` selector fails with `INVALID_SCOPE`; an unknown flag fails with `INVALID_ARGUMENT`.

## Output Contract

Every report contains:

- `Summary` — finding counts by severity and angle
- `Analyzed` — path, kind, count and hash of every asset read (Markdown shows a bounded prefix)
- `Not analyzed` — path and reason for every asset that could not be read
- `Findings` — severity, angle, statement, and evidence (`file:line`, JSON pointer, command)
- `Obligations` — the work the advice implies
- `Minimal scope` — the smallest package/file set the request needs
- `Unknowns` — what the adviser could not prove, including any scan cap
- `Reproduction` — the exact command that regenerates the report
- `Confidence` — `deterministic`, `high`, `medium` or `low`

Markdown caps analyzed assets, findings per severity, evidence rows and obligations with an explicit `… and N more` line; `--json` is the complete scoped record. Secrets are redacted. No claim is emitted without evidence.

Angle-specific facts:

- `ticket` with a ticket key reports position, status, title, contract coverage, test counts, distribution units and formula targets.
- `contract` groups by ticket and only warns on uncovered contracts of terminal tickets; a pending ticket's missing tests are planning work, not a review defect.
- `omission` separates package code stubs from package-doc, tooling, docs and workspace markers.
- `explain` reports source definitions before documentation mentions and includes JSON pointer hits.
- `asset-query` reports exact JSON matches before substring matches.
- `order` warns when an earlier package is not an endpoint even if it has zero pending tickets (for example, a pending resolve).
- `diagnosis` reports boundary state, the latest unfinished run per command, session failures, foreign workspace roots and lock records.
- `next-action` names the assumed resolve cadence when the durable record does not store it.

## Failure Modes

- `MISSING_MANIFEST` — the workspace root lacks a required manifest; the exact path is named.
- `UNSUPPORTED_ANGLE` / `UNSUPPORTED_PURPOSE` — the supported list is printed; no analyzer runs.
- `ANALYZER_FAILED` — one analyzer failed; the remaining analyzers still report.
- `INVALID_SCOPE` — the selector is empty or the scope grammar is printed.
- `INVALID_ARGUMENT` — an unknown flag is named; no analyzer runs.
- `truncated=1` in self-check — a read or scan stopped early; the affected report names the cap in `Unknowns`.

## Examples

Plan a package:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=order,ticket,contract,planning --purpose=plan --scope=package:p2pbx-core
```

Diagnose a stuck package:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=diagnosis,status,next-action --purpose=diagnose --scope=package:p2pbx-core
```

Ask for a crossing verdict:

```bash
node .claude/scripts/conver/advisor.js \
  --preset=crossing --from=p2pbx-core --to=p2pbx-store \
  --reason="core P0-6 references StorePortTx" --evidence=contract:core-P0-6
```

Find where a symbol is used:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=explain --purpose=understand --scope=workspace --question=StorePortTx
```
