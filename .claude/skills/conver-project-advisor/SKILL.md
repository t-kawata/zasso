---
name: conver-project-advisor
description: Read-only, evidence-backed advice about conver project assets (JSON, Markdown, code, git, history) at a chosen angle, purpose and scope. Use before cross-package writes, before implementation planning, when ticket/contract/order relationships are unclear, when a package is stuck, or before reviewing a multi-package change.
---

# conver-project-advisor

## Soul Rule — Never Refuse an Incomplete Workspace

An incomplete conver workspace is input, not a refusal condition. The adviser must
never fail merely because manifests, Tickets.json, artifacts or source are absent,
partial or unreadable. It reports what it observed within the analyzed scope, what is
incomplete or unreadable and what cannot be determined because of that, and the
maximum useful advisory checks available now.

Every output is **advisory only**:

- observations are limited to the assets the adviser could read;
- nothing in a report is presented as a confirmed fact base;
- the AI must judge, verify and decide before acting;
- obligations and next steps are advisory options, not orders that replace AI judgement.

## When to Use

Call the adviser before any of these decisions:

- referencing a directory outside the current workspace (detect whether it is a conver workspace first)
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
  [--question=<text>] [--json] [--write] [--root=<dir>]
```

When `--root` is omitted the CLI walks upward from the current directory and uses the
containing conver workspace. `--root` also accepts a package subdirectory and resolves
its containing workspace root. A `~` prefix expands against `$HOME`. Symlinked paths
are canonicalized and rendered as `~/...` when they resolve under the home directory.

Workspace shapes are detected in tiers:

- `complete-workspacify` — complete workspacify manifests and packages
- `incomplete-workspacify` — partial manifests or non-COMPLETE manifests; readable parts are still analyzed
- `legacy-single` — root `Tickets.json` with a conver marker such as `RFC.md` or command scripts
- `pre-manifest` — design source plus conver harness markers before manifests exist
- `none` — no conver evidence; `--workspace-of` returns `none`

Loading is tolerant: unreadable JSON, missing manifests and absent Tickets files become
explicit incomplete/not-determinable entries with their consequences instead of a fatal
error. The adviser loads manifests, Tickets.json, boundary state, contracts, distribution
units, formula obligations, history, sessions, locks, git status, root and package JSON
assets, docs and package source. Every analyzer is deterministic and read-only. The LLM
interprets the result; it does not supply facts.

Search and scanning use the same source-language extension set as the conver ticket
adapters, skip generated bundles/minified output/build trees, cap single-file size and
bound every excerpt. Package-level JSON assets are searchable by JSON pointer.

Read-only command helpers may be bridged only from an explicit allowlist of scripts that
do not write state; every bridge call records its command and failure as an unknown.
Side-effecting scripts (history writers, Malfeasance initializers, verdict/INDEX/certificate
writers, `assist.mjs cycle`) are never executed.

`--write` records the report under the target root's `.conver/advisories/` only; both
Markdown and JSON are sanitized. Workspace detection writes only the home cache
`~/.conver/workspaces.json`. Every other path is read-only.

## Cross-Workspace Use

Detect whether a directory belongs to a conver workspace (walks upward over conver evidence):

```bash
node .claude/scripts/conver/advisor.js --workspace-of=<dir>
node .claude/scripts/conver/advisor.js --workspace-of=<dir> --json
```

Text output is `workspace=<~path>` or `workspace=none`; JSON is
`{"contained":true|false,"workspace":"~path"|null}`; exit is 0 for a hit or miss. The
cache `~/.conver/workspaces.json` stores workspace roots only, sorted and deduplicated,
in `~/` form (absolute `$HOME` paths are rejected and ignored). A path under a recorded
workspace root returns that root with zero filesystem checks. Obvious non-workspace
prefixes (system directories and `~/Library`, `~/.cache`, `~/.local`, etc.) return `none`
without a walk. Paths outside `$HOME` are detected by walking but never cached.

For another conver workspace, the own adviser with `--root` is the primary path and
supports every angle, purpose, scope, crossing preset, `--self-check`, `--json` and `--write`:

```bash
node .claude/scripts/conver/advisor.js --root=<workspace> \
  --angle=order,ticket,contract --purpose=plan --scope=workspace
node .claude/scripts/conver/advisor.js --root=<workspace> \
  --preset=crossing --from=<package> --to=<package> --reason="..." --evidence=...
```

The peer workspace's own adviser is available as a secondary path when workspace conver
versions differ:

```bash
(cd <workspace> && node .claude/scripts/conver/advisor.js --angle=status --purpose=report --scope=workspace)
```

Use the peer adviser secondary path only when the peer workspace's version-specific
behavior is needed; otherwise prefer the own adviser with `--root`.

The crossing preset is one grain of the same engine:

```bash
node .claude/scripts/conver/advisor.js \
  --preset=crossing --from=<package> --to=<package> \
  --reason=<text> --evidence=<fact> [--evidence=<fact>] \
  [--files=<declared-write-path>]
```

It returns `ALLOW`, `ALLOW_WITH_OBLIGATIONS`, `SPLIT_RECOMMENDED` or `DENY_PROTECTED_STATE`.
`--evidence` is a fact; citing `Tickets.json` in evidence never denies. `--files` declares
the write targets, and a `.conver/` path, `Tickets.json`, `.conver-history.jsonl`,
`.conver-boundary.json` or `Malfeasance.json` there is the hard deny. The preset reads
distribution units (`counterpart`) and formula obligations (`implementation.path`/
`implementation.symbol`) to name the real boundary and cross-package target. An unknown
package cannot be allowed. It never mutates state or blocks.

## Input Grammar

| Flag | Meaning |
|---|---|
| `--angle` | One or comma-separated: `next-action`, `order`, `ticket`, `contract`, `omission`, `review`, `diagnosis`, `status`, `explain`, `planning`, `audit`, `asset-query`, `brief`, `preflight`, `outline`, `references`, `impact`, `build-test`, `crossing` |
| `--purpose` | `understand`, `implement`, `plan`, `review`, `diagnose`, `decide`, `justify-crossing`, `split`, `resume`, `audit`, `report` |
| `--scope` | `workspace`, `package:<id-or-name>`, `file:<path>`, `glob:<pattern>`; a file path must resolve inside the workspace |
| `--question` | Optional natural-language question for `explain` and `asset-query`; a `P<n>-<id>` or `PX-<id>` focuses `ticket` and `contract` |
| `--root` | Target conver workspace root or a subdirectory inside it; `~` expands; non-workspace target fails `MISSING_MANIFEST` exit 2 |
| `--diff` | With `review`: compare the working tree against `<base>` (`--diff=<base>`); read-only git inspection |
| `--staged` | With `review`: inspect staged changes (`git diff --cached`); cannot combine with `--unstaged` or `--diff` |
| `--unstaged` | With `review`: inspect unstaged changes; cannot combine with `--staged` or `--diff` |
| `--workspace-of` | Resolve a directory upward to its containing conver workspace: `workspace=<~path>` or `workspace=none`; with `--json` prints `{"contained":bool,"workspace":...}`; accepts only `--json` |
| `--json` | Emit the complete JSON sidecar instead of bounded Markdown |
| `--write` | Record the report under the target root's `.conver/advisories/` |
| `--self-check` | Print package, ticket, contract, boundary-unit, formula, stub and completeness counts; best-effort incomplete workspace exits 0 |
| `--help` | Print usage and supported vocabulary |
| `--capabilities` | Print a machine-readable capability manifest (angles, purposes, scopes, schema version) |

When `--angle` is omitted, the purpose selects the minimal grain set. Unsupported names fail
closed with the supported list. An empty `package:`, `file:` or `glob:` selector fails with
`INVALID_SCOPE`; an unknown package fails with `UNKNOWN_PACKAGE`; an unknown flag fails with
`INVALID_ARGUMENT`.

## Output Contract

Every report is advisory and contains:

- `Summary` — advisory qualifier, completeness, finding counts by severity and angle, scope limit
- `Analyzed` — path, kind, count and hash of every asset read (Markdown shows a bounded prefix)
- `Not analyzed — incomplete or unreadable inputs` — path, reason and the consequence of the gap
- `Findings` — severity, angle, statement, and evidence (`file:line`, JSON pointer, command); excerpts are bounded
- `Obligations — advisory options and next checks` — work the advice implies; not an order
- `Minimal scope` — the smallest package/file set the request needs
- `Not determinable from analyzed inputs` — what cannot be proven from the readable assets
- `Unknowns` — scan caps, bridge failures and other gaps
- `Reproduction` — the exact command that regenerates the report
- `Confidence` — `deterministic`, `high`, `medium` or `low`

Markdown caps analyzed assets, findings per severity, evidence rows and obligations with an
explicit `… and N more` line; `--json` carries every record produced by the selected
analyzers. Analyzer scan caps (`outline`, `references`, `impact`) emit a warning finding
that names the cap and advises narrowing `--scope`; narrow the scope to recover the
remaining records. Secrets are redacted and home paths are rendered as `~`. No claim is
emitted without evidence, and no finding is presented as a confirmed fact.

AI-support angles (all advisory and scope-limited):

- `brief` — observed ticket fields (title, status, background, scope, target files, contracts with plan/source-verified counts, prerequisites, canonical artifacts, distribution/formula counts) or package metadata/responsibilities; missing ticket keys become explicit unknown findings.
- `preflight` — read-only readiness checks before plan/start/review: status, prerequisites, order blockers, open crimes/stubs, contract coverage, targets, provenance and boundary endpoint. It never runs writing gates or mutates files.
- `outline` / `references` / `impact` — language-aware definitions, word-boundary references, and candidate tests, contracts, formulas, boundary units and packages. Observed syntax and heuristic candidates are labelled separately.
- `build-test` — static discovery of Make, Cargo, npm, pytest and Go commands from manifests plus candidate tests; commands are reported with evidence and cwd, never executed.
- `review` with `--diff` / `--staged` / `--unstaged` — changed files attributed to packages, renames, incomplete markers, provenance gaps, secret-shaped strings, test changes and contract/ticket references.
- `explain` / `asset-query` — include Markdown section anchors (`section:<heading>`), RFC graph node lookup (read-only bridge or graph JSON) and JSON pointers across package assets.

Angle-specific facts:

- `ticket` with a ticket key reports position, status, title, contract plan coverage, source-verified coverage, test counts, distribution units and formula targets.
- `contract` groups by ticket, reports plan and source `@verifies` coverage, and warns on uncovered contracts of terminal tickets; a pending ticket's missing tests are planning work, not a review defect.
- `omission` separates package code stubs from package-doc, tooling, docs and workspace markers.
- `explain` reads the target file for file scopes, reports source definitions before documentation mentions and includes JSON pointer hits from root and package JSON assets.
- `asset-query` reports exact JSON matches before substring matches across workspace and package JSON assets.
- `order` warns when an earlier package is not an endpoint even if it has zero pending tickets (for example, a pending resolve).
- `diagnosis` reports boundary state, the latest unfinished run per command, session failures and phase, foreign workspace roots and lock records.
- `next-action` names the assumed resolve cadence when the durable record does not store it.

## Failure Modes

- `MISSING_MANIFEST` — no conver workspace evidence was found; an incomplete conver workspace does not raise this for missing manifests.
- `INCOMPLETE_MANIFEST` / `ORDER_MISMATCH` — recorded as incomplete input reasons; analysis continues with readable parts.
- `UNSUPPORTED_ANGLE` / `UNSUPPORTED_PURPOSE` — the supported list is printed; no analyzer runs.
- `ANALYZER_FAILED` — one analyzer failed; the remaining analyzers still report.
- `INVALID_SCOPE` — a selector is empty, outside the workspace root, or malformed.
- `UNKNOWN_PACKAGE` — a package selector matches no package; candidates are printed.
- `INVALID_ARGUMENT` — an unknown flag is named, `--root`/`--workspace-of` is empty, or `--workspace-of` is combined with advisory flags; no analyzer runs.
- `CACHE_WARNING` — stderr warning for a malformed or unwritable `~/.conver/workspaces.json`; detection still falls back to the upward walk.
- `truncated=1` in self-check — a read or scan stopped early; the affected report names the cap in `Unknowns`.
- `bridge` failures — reported as unknown entries with the exact command and reason; the internal parser remains the primary path.

## Examples

Plan a package:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=order,ticket,contract,planning --purpose=plan --scope=package:<package>
```

Diagnose a stuck package:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=diagnosis,status,next-action --purpose=diagnose --scope=package:<package>
```

Ask for a crossing verdict:

```bash
node .claude/scripts/conver/advisor.js \
  --preset=crossing --from=<package> --to=<package> \
  --reason="core references StorePortTx" --evidence=contract:core-P0-6
```

Find where a symbol is used:

```bash
node .claude/scripts/conver/advisor.js \
  --angle=explain --purpose=understand --scope=workspace --question=StorePortTx
```

Detect a sibling workspace and inspect it:

```bash
node .claude/scripts/conver/advisor.js --workspace-of=~/path/to/workspace
node .claude/scripts/conver/advisor.js --root=~/path/to/workspace \
  --angle=status,order --purpose=plan --scope=workspace
```
