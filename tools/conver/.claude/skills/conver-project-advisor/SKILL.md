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

The CLI auto-discovers the workspace root from the three workspacify manifests. It loads manifests, Tickets.json, boundary state, contracts, history, sessions, git status, docs and source. Every analyzer is deterministic and read-only. The LLM interprets the result; it does not supply facts.

`--write` records the report under `.conver/advisories/` only. Nothing else is written.

The crossing preset is one grain of the same engine:

```bash
node .claude/scripts/conver/advisor.js \
  --preset=crossing --from=<package> --to=<package> \
  --reason=<text> --evidence=<fact> [--evidence=<fact>]
```

It returns `ALLOW`, `ALLOW_WITH_OBLIGATIONS`, `SPLIT_RECOMMENDED` or `DENY_PROTECTED_STATE`. It never mutates state or blocks; protected orchestration paths are the only hard deny.

## Input Grammar

| Flag | Meaning |
|---|---|
| `--angle` | One or comma-separated: `next-action`, `order`, `ticket`, `contract`, `omission`, `review`, `diagnosis`, `status`, `explain`, `planning`, `audit`, `asset-query`, `crossing` |
| `--purpose` | `understand`, `implement`, `plan`, `review`, `diagnose`, `decide`, `justify-crossing`, `split`, `resume`, `audit`, `report` |
| `--scope` | `workspace`, `package:<id-or-name>`, `file:<path>`, `glob:<pattern>` |
| `--question` | Optional natural-language question for `explain` and `asset-query` |
| `--json` | Emit the JSON sidecar instead of Markdown |
| `--write` | Record the report under `.conver/advisories/` |
| `--self-check` | Validate the asset index and analyzer registry |

When `--angle` is omitted, the purpose selects the minimal grain set. Unsupported names fail closed with the supported list.

## Output Contract

Every report contains:

- `Analyzed` — path, kind, count and hash of every asset read
- `Not analyzed` — path and reason for every asset that could not be read
- `Findings` — severity, angle, statement, and evidence (`file:line`, JSON pointer, command)
- `Obligations` — the work the advice implies
- `Minimal scope` — the smallest package/file set the request needs
- `Unknowns` — what the adviser could not prove
- `Reproduction` — the exact command that regenerates the report
- `Confidence` — `deterministic`, `high`, `medium` or `low`

Secrets are redacted. No claim is emitted without evidence.

## Failure Modes

- `MISSING_MANIFEST` — the workspace root lacks a required manifest; the exact path is named.
- `UNSUPPORTED_ANGLE` / `UNSUPPORTED_PURPOSE` — the supported list is printed; no analyzer runs.
- `ANALYZER_FAILED` — one analyzer failed; the remaining analyzers still report.
- `INVALID_SCOPE` — the scope grammar is printed.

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
