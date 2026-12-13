---
description: Consolidate existing STUB markers into ticket-sized units by normalizing resolve keys.
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted, non-interactively through the final Step. DO NOT ask, confirm, wait, or end the turn early.
Decide from code, types, tests, docs, and local conventions; choose minimal, backward-compatible, reversible changes.
STOP only on final-Step completion or an unresolvable external blocker.
OUT: final report only — outcome, artifacts, validation, assumptions, external blockers, risks.

# /consolidate-stubs

Role: reorganize `[::STUB::]` markers into one-ticket-sized units by editing marker lines (key normalization). never creates tickets — that stays with find-omissions.

First-Class Rule — [::STUB::]: every marker keeps a resolvable, non-PX, non-MUST key. no marker deleted without location preserved (true-duplicates only; survivor enumerates covered lines).

**Path anchor.** `CMD: printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"` → `CLAUDE_DIR`. MUST use that literal path in later blocks; do not re-run `git rev-parse`.

## Language Protocol

MUST: chat Japanese · code comments English · design docs/plans/tasks English · runtime logs English.

## Why

STUBs fragment into slivers (wiring hooks, accessor exposure, mechanical swaps, duplicates). key-normalization by unit → find-omissions creates one ticket per unit, not per marker.

## Design Principles

- markers stay at their sites — edit, never delete (file:line provenance preserved)
- one resolve key per unit
- completed-key re-pointing allowed → becomes a `resolvedCandidates` entry for find-omissions
- no ticket creation here — uncovered unit → find-omissions candidate only
- true-duplicate merge only (same defect, same region) — survivor enumerates all covered lines

## Workflow

cwd = Tickets.json root = the current directory = target tree.

### Step 0 — Unmarked incomplete implementations (mandatory, additive)

```bash
node "$CLAUDE_DIR/scripts/tickets/scan-incomplete-implementations.js" --dir=. --source-set=omission --classify
```

classify every finding: `unmarked-confirmed` | `needsJudgment` | `falsePositive`.
`unmarked-confirmed` → `insert-stub.js` with an existing resolve-by-ticket; else record a crime.
`needsJudgment` → decide, then record in `OMISSION-CLASSIFICATION.json`; no silent drop.
`falsePositive` → machine-readable reason; never edit source directly.

```bash
printf '%s\n' '[{"key":"src/a.rs:12:todo!()","classification":"unmarked-confirmed","reason":"unmarked todo"}]' | node "$CLAUDE_DIR/scripts/tickets/scan-incomplete-implementations.js" --dir=. --source-set=omission --record=OMISSION-CLASSIFICATION.json
node "$CLAUDE_DIR/scripts/tickets/scan-incomplete-implementations.js" --dir=. --source-set=omission --verify-classification=OMISSION-CLASSIFICATION.json
```

exit≠0 → classification incomplete; do not proceed to Step 1. exit0 → Step 1 unchanged.

### Step 1 — Enumerate

```bash
node "$CLAUDE_DIR/scripts/tickets/review/find-all-stubs.js" .
```
out: every marker as `{ file, line, content }`.

### Step 2 — Group into units (AI judgment — the only non-deterministic step)

judge: unit = markers sharing (1) same unlock (marker-plan prerequisite — "once X"/"after Y"/"requires Z") and (2) one deliverable (one ticket's ACs cover it).
test: one implementer, one pass, one test surface, after the unlock lands?

| Question | Split when… |
|---|---|
| Same unlock dependency? | Markers wait on different prerequisites — e.g. "once the FFI is linked" vs "once the runtime owns the event bus". |
| One deliverable? | Markers produce unrelated outcomes — e.g. one adds audio capture, another fixes error codes. |
| One pass / one test surface? | A marker alone would need its own test setup or its own review. |

merge only if same unlock + same deliverable + neither independently testable. when in doubt, split — an over-small ticket is a minor cost; a ticket bundling two deliverables is a review/testing liability.

Example: markers saying "once the FFI is linked" that produce FFI bindings (a `bindings` module, generated constants, callback stubs) form one unit. A marker also saying "once the FFI is linked" but producing a **user-facing audio API** with its own ACs/tests is a *different* unit — different deliverable despite the shared unlock.

### Step 3 — Author the units decision file

judge: key = active-future-todo ticket covering the work; else original completed ticket whose scope it belongs to. omit key → tool auto-derives from the markers' existing keys.

| Forbidden | Why | Instead |
|---|---|---|
| `MUST RESOLVE` | unspecified target — cannot be cloned/tracked, marker becomes orphan | re-point to original completed ticket (or active future todo) |
| `PX-*` (e.g. `PX-{id}`) | PX-phase ordering is ambiguous — rejected by tooling | use a normal `P{phase}-{id}` key |
| a key not in `Tickets.json` | non-existent ticket cannot be cloned by find-omissions | choose an existing ticket |
| a terminal-excuse plan (e.g. "awaiting approval") | plan must be AI-executable or no-excuse gate fails | rewrite as an imperative deliverable |

Write the decision once to JSON — the batch tool does the rest:
```json
[
  {
    "unitId": "U1",
    "resolveByTicket": "P4-2",
    "reason": "codec enumeration deferred until FFI types exist",
    "plan": "Implement pjsua codec enumeration via runtime codec API",
    "markerLines": ["src/call.rs:23", "src/config.rs:69"]
  }
]
```

| Field | What it is | Required? |
|---|---|---|
| `unitId` | unique id (e.g. `"U1"`); Step 4 tags markers `[::UNIT::<id>::]` for the manifest printer to regroup; unique across the file; in-memory only — not in the emitted manifest; decision file consumed on success | **Required** |
| `resolveByTicket` | the one resolve key for the unit. omit → tool derives from the FIRST marker's existing key only — a unit whose first marker is `MUST RESOLVE`/`PX-*` requires an explicit key | Optional |
| `reason` | merged "why this stays a stub," once per unit. omit → keep each marker's existing reason | Optional |
| `plan` | merged resolution plan, AI-executable, one line only (`validate-stub-format` rejects trailing lines — a multi-line plan fails the Step 5 gate). omit → keep each marker's existing plan | Optional |
| `markerLines` | every marker in the unit, as `"<file>:<line>"` from Step 1. a marker belongs to exactly one unit | **Required** |

Staging: `$TMPDIR/units-$(mktemp -u XXXXXX).json` — collision-free, never a fixed in-repo name (accidental-commit risk):
```bash
UNITS_JSON="$TMPDIR/units-$(mktemp -u XXXXXX).json"
```
consumed (deleted) by the batch tool on success.

### Step 4 — Verify the plan, then apply (batch-update-stub.js)

dry-run first (zero side effects, mandatory before apply):
```bash
node "$CLAUDE_DIR/scripts/tickets/batch-update-stub.js" "$UNITS_JSON" --dry-run
```
out: marker → unit → key changes, plus `UNASSIGNED` list. confirm, then apply:
```bash
node "$CLAUDE_DIR/scripts/tickets/batch-update-stub.js" "$UNITS_JSON"
```
atomic: validates every edit first; any failure → zero writes.
apply: writes rollback backup `manifests/ROLLBACK-<ts>.json` → re-points all listed markers to their unit key → merges true duplicates → emits manifest → strips `[::UNIT::]` tags → consumes decision file.
report: manifest path + `N markers -> M units`; Omissions (`UNASSIGNED: file:line, ...`); Failures (zero writes); Debris (clean on success); Rollback path.

undo (precise, no git): `node "$CLAUDE_DIR/scripts/tickets/batch-update-stub.js" --rollback manifests/ROLLBACK-<ts>.json`

### Step 5 — Verify the result (blocking gate)

marker key resolution: live key first; absorbed key through `identity.aliases`; non-existent key still fails. condense rewrite may leave an absorbed key only when the alias resolves it.

```bash
bash "$CLAUDE_DIR/scripts/tickets/consolidate-stubs-gate.sh"
```
exit0 → done. exit≠0 → real defect only (terminal-excuse plan / malformed marker / non-existent key / manifest not consumable by find-omissions) — a marker re-pointed to a completed key is intended output, not a failure.

rule (hard): exit≠0 ⇒ must NOT proceed.

Heal-loop recovery (strict order):
1. rollback: `node "$CLAUDE_DIR/scripts/tickets/batch-update-stub.js" --rollback manifests/ROLLBACK-<ts>.json`
2. fix: correct the offending Step-3 entry (`reason`/`plan`/`resolveByTicket`/`markerLines`) in a fresh `/tmp` decision file — or, if the failure is on a marker NOT in the units JSON (`UNASSIGNED`, or added after apply), fix that marker directly (re-point key / rewrite terminal-excuse plan / fold into a unit)
3. re-run Step 4 (`--dry-run` then apply)
4. re-run this gate
loop until rollback+apply+gate all exit 0.

manifest `./manifests/CONSOLIDATED-MANIFEST-<YYYYMMDDhhmmss>.json` — the newest one, never a concatenating glob — → find-omissions Step 1: one ticket per unit referencing a completed key (active-future-todo units already tracked, skipped). Step 1 commits through `ticket-mutation-gate.js` (snapshot→verify→promote/rollback); this command creates no tickets. find-omissions consumes+removes the manifest (and `ROLLBACK-*.json`) on full success — re-running requires a fresh consolidation.

**Amendment route (gate only):** amend through `design-amendment.js`; run `verify-amendment.js --report`; findings feed the repair loop.
absent artifact = skip, exit 0, never a block.
