---
description: Condense every package a workspace manifest declares, including the workspace-root package whose path is ".".
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted, non-interactively through the final Step. DO NOT ask, confirm, wait, or end the turn early.
Decide from code, types, tests, docs, and local conventions; choose minimal, backward-compatible, reversible changes.
STOP only on final-Step completion or an unresolvable external blocker.
OUT: final report only — outcome, artifacts, validation, assumptions, external blockers, risks.

# /condense-workspace

Role: condense every manifest package in one mechanical run to the inclusive 32-64 contract range; oversized todo tickets are losslessly split and small tickets merged; root package `path: "."` included.
Scope: one workspacify workspace = current directory. Package-only → `/condense-tickets`.

Invariants:
- range: every mergeable todo ticket ends with 32-64 distinct contracts inclusive (maxContracts 64); only the trailing remainder of a mergeable run may carry fewer than 32 contracts; locked non-todo, zero-contract record, excluded PX and irreducible tickets stay untouched.
- conservation: contract-range normalization is lossless; every contract, test plan, acceptance criterion, authored prose, distribution unit, prerequisite, reference and provenance record is conserved and reference integrity is audited before write.
- policy: default `merge-status=todo`; only an all-todo contiguous group merges; `done`, `reviewed`, `R<n>`, `made`, `planned`, `remanded` and unknown statuses are barriers; non-todo authored fields stay byte-identical except live ticket-key references inside them, which are rewritten when the target key changes so no reference dangles.
- argument: none. Non-empty `$ARGUMENT_LINE` → refuse before any write. `--plan` / `--apply` / `--gate` / `--workspace` / `--merge-status` are script flags, never command arguments.
- targets: `workspace.packages[].path` is authoritative; `path: "."` = root package; rows deduped, manifest order.
- fallback: filesystem walk only when `WORKSPACIFY-TREE-MANIFEST.json` is absent.
- skip: no `Tickets.json` → `skipped:unsplit`; absent directory → `skipped:missing-directory`; never write.
- unlisted: `Tickets.json` outside the manifest → report, never condense. Root aggregate without graph + Dirs-Tree is not unlisted.
- failure: one package failure restores its archive, does not abort remaining targets, exit 1 after every target is attempted.
- order: workspace implementation order written once after the loop, only when ≥1 package changed.
- identity: every non-excluded package ends dense `1..N`; history keeps its old keys with a generation and `identity.aliases` resolves them. A package that was already gapped is repaired by the same renumber path, so the workspace is dense after one mechanical run. The PX phase stays excluded and byte-identical.
- derived repair: every package runs the shared preflight before condense: non-excluded `phase.nodeIds` reconcile against ticket ownership with the global-ownership guard, existing distribution unit records relocate intact to graph-carrier tickets, digests refresh, and ambiguous/conflicting/missing records fail named with zero write. Excluded phases and authored fields stay byte-identical.
- shared policy: all condense callers, omissions, split, drill, amend and assist paths use the same 32..64/excluded/derived-repair implementation; no workspace-specific branch exists.
- owner metadata: before any package archive, apply runs the owner metadata preflight: an intact declared chain is required (`SMOOTH_CHAIN_BROKEN` fails once with zero writes); stale formula sidecar digests refresh only with exact digest/location parity (`spec-formula/refresh-ledger-digests.js --package=<pkg> --write`); stale smooth status/receipts regenerate through the owner `smooth-sequences/run.mjs` then `rfc-graph/verify-smooth-verdict.mjs --package=<pkg> --write`; never bypass a gate. `check-ticket-set` gates manifest targets only and reports unlisted paths as information.
- judgment: none. Failing gate → restore that package's archive. Pre-existing structural defect → fix separately; never relax a gate.

**Path anchor.** `CMD: printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"` → `CLAUDE_DIR`. MUST use that literal path in later blocks; do not re-run `git rev-parse`.

## Language Protocol

MUST: chat Japanese · code comments English · design docs/plans/tasks English · runtime logs English.

## Arguments

In:
- none. The workspace is the current directory; the mode is fixed by this document.
- a non-empty argument list is refused, because the manifest determines every target and the command fixes its own mode.

Preflight (runs before any write):

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
if [ -n "$ARGUMENT_LINE" ]; then
  echo "[ERROR] UNEXPECTED_ARGUMENT: /condense-workspace takes no argument"
  echo "Cause: the command reads ./WORKSPACIFY-TREE-MANIFEST.json and fixes its own mode"
  echo "Action: run /condense-workspace from the workspace root"
  exit 1
fi

if [ ! -f "WORKSPACIFY-TREE-MANIFEST.json" ]; then
  echo "[ERROR] MISSING_TREE_MANIFEST: ./WORKSPACIFY-TREE-MANIFEST.json not found"
  echo "Cause: /condense-workspace condenses the packages this manifest declares"
  echo "Action: run it from a workspacify workspace root"
  exit 1
fi
```

## Procedure

1. Plan read-only for every manifest package; visible before any write:
   ```bash
   node "$CLAUDE_DIR/scripts/tickets/condense-tickets.js" --plan --workspace="$PWD"
   ```
2. Apply the same plan to every package: per-package derived-state preflight → archive → merge → phase-floor merge → remap → recompute → atomic write → gates. The phase-floor merge is the same pass `/condense-tickets` runs; it repairs an existing package whose split left one-ticket phases, in evolve mode too. Failing package restores its archive; remaining packages still run; every failure reported; exit 1. Excluded phases stay byte-identical; after the loop, workspace implementation order is regenerated once when ≥1 package changed.
   ```bash
   node "$CLAUDE_DIR/scripts/tickets/condense-tickets.js" --apply --workspace="$PWD" --merge-status=todo
   ```
3. Re-run → `NO_CHANGE` for every package; zero bytes written.
4. Postcondition gate: verify every package, including the omission-work check.
   ```bash
   node "$CLAUDE_DIR/scripts/tickets/check-ticket-set.js" --workspace="$PWD"
   ```
   A failing package is reported with its path and finding code; the workspace is not condensed twice to hide it.

## Report

```text
workspace <root>: source=manifest targets=N skipped=S unlisted=U
condense <pkg>: before -> after [NO_CHANGE]
FAILED <pkg> <CODE>: <message>
skipped <pkg>: unsplit|missing-directory
unlisted <pkg>
workspace summary: applied=A noChange=C failed=F skipped=S unlisted=U
```

- `skipped:unsplit` — manifest package without `Tickets.json`; never created.
- `skipped:missing-directory` — manifest row whose directory is absent.
- `unlisted` — `Tickets.json` below the root that no manifest row names (e.g. working copy); reported, never condensed.

## Done

- discovery printed with source, targets, skipped, unlisted.
- every target attempted; failures listed; exit 1 iff any failure.
- crystal root `10 → 9`; second run all `NO_CHANGE`.
- no command argument consumed; no gate relaxed.

**Amendment route (never stop):** every amendment to SPEC, RFC.md, RFC-GRAPH.json, RFC-Dirs-Tree.json or
Tickets.json goes through `design-amendment.js`; preserve `## Design Amendments` on every re-render.
absent artifact = skip, exit 0, never a block.
