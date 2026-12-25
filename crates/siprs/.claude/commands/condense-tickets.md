---
description: Condense the current package's Tickets.json to the deterministic contiguous partition minimum.
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted, non-interactively through the final Step. DO NOT ask, confirm, wait, or end the turn early.
Decide from code, types, tests, docs, and local conventions; choose minimal, backward-compatible, reversible changes.
STOP only on final-Step completion or an unresolvable external blocker.
OUT: final report only — outcome, artifacts, validation, assumptions, external blockers, risks.

# /condense-tickets

Role: condense `./Tickets.json` to the inclusive 32-64 contract-range minimum; oversized todo tickets are losslessly split into contract chunks and small tickets are merged. Non-todo barriers stay untouched and a trailing remainder may carry fewer than 32 contracts.
Scope: one package = current directory. Workspace-wide → `/condense-workspace`.

Invariants:
- range: every mergeable todo ticket ends with 32-64 distinct contracts inclusive (maxContracts 64); only the trailing remainder of a mergeable run may carry fewer than 32 contracts; locked non-todo, zero-contract record, excluded PX and irreducible tickets are explicit exceptions.
- conservation: oversized todo tickets are split contiguously without information loss; every contract, test plan, acceptance criterion, authored prose, distribution unit, prerequisite, reference and provenance record is conserved and reference integrity is audited before write (lossless).
- policy: default `merge-status=todo`; only a contiguous all-todo group merges; `done`, `reviewed`, `R<n>`, `made`, `planned`, `remanded` and unknown statuses are barriers; non-todo authored fields stay byte-identical except live ticket-key references inside them, which are rewritten when the target key changes so no reference dangles.
- argument: none. Non-empty `$ARGUMENT_LINE` → refuse before any write. `--plan` / `--apply` / `--gate` / `--workspace` / `--merge-status` are script flags, never command arguments.
- target: current directory; requires `./Tickets.json`.
- prose: preserved, not authored. Absorbed ticket → `### From <key>: <title>` under `background` / `notes` / `invariants` / `scope`.
- identity: every non-excluded phase ends dense `1..N` in implementation order. Absorbed keys → `condensedFrom`; history keeps its old keys with the generation they belong to; `identity.aliases` resolves every historical key. `identity.excludedPhases` (default `[-1]`, the PX phase) is byte-identical.
- repair: an existing gapped package is fixed by `normalize-ticket-ids.js --apply`; it uses the same shared renumber function and never re-condenses.
- derived repair: preflight reconciles non-excluded `phase.nodeIds` against ticket ownership with a global-ownership guard and relocates existing distribution unit records to graph-carrier tickets; ambiguous, conflicting or missing records fail named, excluded phases and authored fields stay byte-identical, and a second run is `NO_CHANGE`. Standalone preview/apply: `repair-ticket-derived-state.js --tickets=Tickets.json [--apply]`.
- shared policy: every condense caller uses the same 32..64 range, excluded-phase, merge-barrier and derived-repair policy; no workspace/package branch exists in production.
- distribution: merged from split-time per-ticket records, never re-derived from a newer view; only absorbed keys remapped.
- owner metadata: apply runs the owner metadata preflight before archive: a broken declared chain fails as `SMOOTH_CHAIN_BROKEN` with zero writes; stale `RFC-FORMULAS.json` digests refresh only when digest/location parity matches current spec+ledger; smooth status/receipts regenerate through owner commands before final verification; no gate is weakened.
- phase floor: condensation is per phase, so it can leave a phase below three tickets. After the partition, every non-excluded phase below `MIN_TICKETS_PER_PHASE` merges with its neighbour (the following phase; the last merges backward), and a sole phase is exempt. The merge moves whole tickets, preserves status and authored fields, and records every moved key in `identity.aliases`. This runs in fresh and evolve mode, so an existing package is repaired by the same command.
- boundary: only `budget`-proven or proven `ownership-boundary` survives in a v3 phase; legacy `cohesion` / `tdd-order` replaced by the partition.
- derived fields: never copied without remap; package gates prove the result.
- judgment: none. Failing gate → restore archive. Pre-existing structural defect → fix separately; never relax a gate.

**Path anchor.** `CMD: printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"` → `CLAUDE_DIR`. MUST use that literal path in later blocks; do not re-run `git rev-parse`.

## Language Protocol

MUST: chat Japanese · code comments English · design docs/plans/tasks English · runtime logs English.

## Arguments

In:
- none. The package is the current directory; the mode is fixed by this document.
- a non-empty argument list is refused, because the command derives both its target and its mode internally.

Preflight (runs before any write):

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
if [ -n "$ARGUMENT_LINE" ]; then
  echo "[ERROR] UNEXPECTED_ARGUMENT: /condense-tickets takes no argument"
  echo "Cause: the command reads ./Tickets.json and fixes its own mode"
  echo "Action: run /condense-tickets from the package directory that holds Tickets.json"
  exit 1
fi

if [ ! -f "Tickets.json" ]; then
  echo "[ERROR] MISSING_TICKETS: ./Tickets.json not found"
  echo "Cause: /condense-tickets condenses the package in the current directory"
  echo "Action: run it from a package directory that holds Tickets.json"
  exit 1
fi
```

## Procedure

1. Plan read-only; visible before any write:
   ```bash
   node "$CLAUDE_DIR/scripts/tickets/condense-tickets.js" --plan --tickets=Tickets.json
   ```
2. Apply the same plan: derived-state preflight (non-excluded `phase.nodeIds` and distribution unit relocation, fail closed) → archive → merge contiguous groups → merge phases below the floor → remap absorbed and moved keys → recompute contracts / formulas / prerequisites / related ids → atomic write → coverage, closure, chain, implementation-order gates. Failing gate restores the archive; exit 1. A phase merge is re-condensed in the same apply, so one run reaches the fixed point and the second run reports `NO_CHANGE`.
   ```bash
   node "$CLAUDE_DIR/scripts/tickets/condense-tickets.js" --apply --tickets=Tickets.json --merge-status=todo
   ```
3. Package in a workspacify workspace → regenerate the workspace order once:
   ```bash
   WORKSPACE_ROOT="$(node -e "const p=require('$CLAUDE_DIR/scripts/lib/package-artifacts').findAllocateManifest(process.argv[1]);process.stdout.write(p?require('path').dirname(p):'')" "$PWD")"
   if [ -n "$WORKSPACE_ROOT" ]; then
     node "$CLAUDE_DIR/scripts/sequences-slice/verify-implementation-order.mjs" --workspace="$WORKSPACE_ROOT" --write
   fi
   ```
4. Re-run → `NO_CHANGE`; zero bytes written.
5. Postcondition gate: the committed set must pass the read-only gate, including the omission-work check.
   ```bash
   node "$CLAUDE_DIR/scripts/tickets/check-ticket-set.js" --workspace="$PWD"
   ```
   A package not at its contiguous partition minimum, or carrying an omission ticket with no measured work or no live `omissionUnits`, fails with the package path and finding code.

## Repairing an existing workspace

A package written before dense identity may still hold gapped ids and live references to
keys that no longer exist. Repair it with the same renumber rule, without re-condensing:

```bash
node "$CLAUDE_DIR/scripts/tickets/normalize-ticket-ids.js" --check --tickets=Tickets.json
node "$CLAUDE_DIR/scripts/tickets/normalize-ticket-ids.js" --apply --tickets=Tickets.json
```

`--workspace=<root>` applies the command to every `Tickets.json` below the root. The apply
archives the pre-repair bytes as `Tickets.pre-renumber-<stamp>.json`, writes atomically,
and restores the archive if any package gate fails. A second run prints `NO_CHANGE`.
`--archives=<dir>` adds old documents whose `nodeIds` resolve a pre-consolidation key.
The PX phase stays excluded unless `--include-px` is supplied together with an annotation
update.

Derived graph metadata repairs separately, with preview first:

```bash
node "$CLAUDE_DIR/scripts/tickets/repair-ticket-derived-state.js" --tickets=Tickets.json
node "$CLAUDE_DIR/scripts/tickets/repair-ticket-derived-state.js" --tickets=Tickets.json --apply
```

`--apply` archives `Tickets.pre-derived-repair-<stamp>.json`, writes atomically, and
leaves `Tickets.json` untouched on any named finding (`DERIVED_PHASE_NODE_UNOWNED`,
`DERIVED_UNIT_RECORD_MISSING`, `DERIVED_UNIT_RECORD_CONFLICT`,
`DERIVED_UNIT_TARGET_UNRESOLVED`).

## Done

- plan printed before write; apply passes or the archive is restored.
- second run `NO_CHANGE`.
- no command argument consumed; no gate relaxed.

**Amendment route (never stop):** every amendment to SPEC, RFC.md, RFC-GRAPH.json, RFC-Dirs-Tree.json or
Tickets.json goes through `design-amendment.js`; preserve `## Design Amendments` on every re-render.
absent artifact = skip, exit 0, never a block.
