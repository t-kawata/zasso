---
description: Generates a directory tree and Dirs-Tree.json from graph JSON produced by /graphify-rfc.
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an external blocker that cannot be resolved internally. Waiting is NOT completion: use Monitor, background tasks, or polling; resume immediately. NEVER say “waiting,” “I will report later,” or equivalent. Intermediate status is not output. Time limits change validation method only: narrow by impact, target tests, or parallelize/background work; NEVER reduce completion criteria, defer, or justify deferral.

Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation. Decide from code, types, tests, docs, and local conventions. If indeterminate, choose the minimal, backward-compatible, reversible, conventional, lowest-risk change. Flow: analyze → decide → implement → validate → fix → revalidate → complete. Ambiguity, uncertainty, failures, and missing preferences are not stopping conditions: inspect, retry, monitor, isolate, safely fall back, and continue. If about to ask, defer, wait, or provide progress-only output, delete it and perform the next concrete action. Final report ONLY: outcome, artifacts, validation, assumptions/rationale, unavoidable external blockers, and remaining risks.

# /boundify-graph

Role: accept `/graphify-rfc` graph; verify/heal graph junction; generate safe implementation directory tree.

Invariants:
- In: graph JSON only; absent graph → cannot run.
- graph repair: error/warning → fix graph per emitted remedy; re-run; no return to `/graphify-rfc`.
- after every graph fix → `verify-graph-integrity.js` regression check.
- prose kinds `rationale` / `glossary` / `requirement`: no file targets; traceability via header cross-references in edge-connected files.
- prune: directory with <2 child nodes → remove; single child → flatten into parent.
- empty implementation file → language/kind declaration stub, function signature + implementation TODO comment.
- header cross-reference to prose node: design intent, explicit `→` / `←`, connected file path.
- script errors: follow emitted problem/resolution; re-run required step.

**Path anchor (mandatory — resolve once).**

Run this once at the start of the command:

```bash
printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"
```

Record the printed absolute path as `CLAUDE_DIR`. In every later bash block, use that literal path: substitute it into `node "$CLAUDE_DIR/scripts/..."`, or assign `CLAUDE_DIR="<the printed path>"` at the top of the block. Do not run `git rev-parse` again, and do not assume the current directory is the repository root.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

## Arguments

In:
- none. This command takes no argument; the graph is fixed at `./RFC-GRAPH.json`.
- a non-empty argument list is refused, because a caller-supplied path would select a graph other than the package's canonical graph.

Preflight (runs before Step 0 writes anything):

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
graphPath="RFC-GRAPH.json"
dirsTreePath="RFC-Dirs-Tree.json"
statusPath="RFC-BOUNDIFY-Status.json"

if [ -n "$ARGUMENT_LINE" ]; then
  echo "[ERROR] UNEXPECTED_ARGUMENT: /boundify-graph takes no argument; the graph is ./RFC-GRAPH.json"
  echo "Cause: a caller-supplied path would select a graph other than the package's canonical graph"
  echo "Action: run /boundify-graph with no argument"
  exit 1
fi

if [ ! -f "$graphPath" ]; then
  echo "[ERROR] MISSING_GRAPH: ./RFC-GRAPH.json not found"
  echo "Cause: /boundify-graph reads only the package's canonical graph"
  echo "Action: run /graphify-rfc in this directory, then re-run /boundify-graph"
  exit 1
fi

sourcePath=$(node -p "JSON.parse(require('fs').readFileSync('${graphPath}','utf8')).sourceFile||''")
# crud.js stores sourceFile home-relative (~/...); expand it before testing the path.
case "$sourcePath" in
  "~") sourcePath="$HOME" ;;
  "~/"*) sourcePath="$HOME/${sourcePath#\~/}" ;;
esac
if [ -z "$sourcePath" ] || [ ! -f "$sourcePath" ]; then
  echo "[ERROR] MISSING_SOURCE: the graph records no readable source document"
  echo "Cause: verify-graph-integrity needs the Markdown the graph was built from"
  echo "Action: re-run /graphify-rfc in this directory so RFC-GRAPH.json records RFC.md"
  exit 1
fi
```

- `graphPath`: fixed input graph.
- `dirsTreePath`: fixed output Dirs-Tree.
- `statusPath`: fixed BOUNDIFY status; `update-boundify-step-status.js` reads/writes it.
- `sourcePath`: graph `sourceFile`; original Markdown path.

## Derived Paths

Every fixed path above is derived from the invocation directory. The scripts also default to the same names, so the Step calls do not pass them. An explicit `--graph=`, `--dirs-tree=`, `--status=` or `--source=` remains accepted as an override for non-canonical callers.

## Guidelines

- `/boundify-graph` takes `/graphify-rfc` output as sole input.
- scripts: `.claude/scripts/rfc-graph/`.
- status calls: default `./RFC-BOUNDIFY-Status.json`; `--status=<path>` overrides.
- main generator: default `./RFC-GRAPH.json`; `--graph=<path>` overrides.
- self-heal: script error/warning → graph fix per message → re-run; after graph fix → integrity regression check.
- prose exclusion: `rationale` / `glossary` / `requirement`; connected implementation header embeds design-intent reference.
- prune: <2-child directory remove; single child flatten.
- declaration stubs: empty unimplemented file → language/kind signature + implementation TODO.
- cross-references: connected prose-node design intent in file header.

## List of Scripts Used

Root: `.claude/scripts/rfc-graph/`.

| Script | Contract |
|---|---|
| `boundify-graph-to-dirs.js [--graph=<path>] [--json\|--quiet\|--dry-run\|--force]` | graph load, language collection, tree generation, edge projection, cycle detection, file output, modes |
| `validate-dirs-tree-schema.js [--dirs-tree=<path>] [--graph=<path>]` | Dirs-Tree nodes/edges/trees/dependencyDirections schema validation |
| `verify-graph-integrity.js [--graph-after=<path>] [--graph-before=<path>] [--source=<path>]` | regression: nodes/edges/headingRefs/orphans/coverage |
| `generate-all-dir-templates.js [--dirs-tree=<path>] [--dry-run] [--delete]` | all-language batch generation/deletion |
| `generate-dir-template.js [--dirs-tree=<path>] [--root-dir=<path>] --lang=<lang> [--dry-run] [--force] [--delete]` | one-language directory/file generation/deletion |
| `boundify-helpers.js` | library: edge projection, Tarjan SCC, filenames, language collection |
| `boundify-tree.js` | library: domain hierarchy, tree build, report |
| `update-boundify-step-status.js [--status=<path>] <start-step\|end-step\|fail-step\|reset-to-step\|status> <N>` | BOUNDIFY status; `backup` / `cleanup` commands below are retained |
| `show-graph-summary-markdown.js [--graph=<path>] [--source=<path>]` | kind-organized graph summary |
| `query.js [--graph=<path>] [--source=<path>] --id=<id> [--hops=<N>]` | auxiliary regression query |
| `project-step-contracts.js --mode=verify [--graph=<path>] [--view=<path>]` | read-only step-contract sidecar revalidation after graph repair |
| `validate-slug.js [--graph=<path>]` | lower_snake_case / 25-char / leading-lowercase validation; error `remedy` has graph CRUD fix example |

## Step 0: Graph Loading, Language Collection (Pre-processing)

Confirm valid graph; collect all node `language` fields.

```bash
RUN_ID="$(date +%s%N)-$$"
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" begin-run --run-id="$RUN_ID"
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" start-step 0
node "$CLAUDE_DIR/scripts/rfc-graph/boundify-graph-to-dirs.js" --dry-run
node "$CLAUDE_DIR/scripts/sequences-slice/verify-chain.mjs" --stage=boundify --preflight --package="$(dirname "$graphPath")"
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" end-step 0
```

`begin-run` counts one invocation; `end-step 3` advances `generation` only when the Dirs-Tree digest changes. Audit mode appends `--audit` to the final `end-step 3`: it counts the run, writes no generation, and exits 0 with `wouldExit`.

`verify-chain` also requires the workspace-level `SMOOTH-VERDICT.json` written by graphify. `MISSING_SMOOTH_RECEIPT` → run graphify first; `STALE_SMOOTH_VERDICT` → smooth or the root artifact moved after the receipt, so rerun graphify, then boundify. The same preflight reports `MISSING_OPERATION` when an active artifact operation is absent from the view and is not a valid suppliedRule residual; the artifact is the denominator, not the view.

### Recovery on Error

fail → fix graph per script output; always regression check; reset 0; re-run Step 0.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" reset-to-step 0
```

## Step 1: Verification and Self-Healing Loop (New)

Verify graphify→boundify junction. Graph problem → script fix instructions → fix → re-run → confirm disappearance.

### 5 Verification Axes

| Axis | Check | Detects |
|---|---|---|
| 1 | node ID set unchanged | accidental node add/delete |
| 2 | edges unchanged | accidental edge deletion/modification |
| 3 | all headingRefs resolve | broken references |
| 4 | no orphan node | disconnected edge set |
| 5 | all source headings covered | uncovered sections |

Start Step 1; replace previous backup with `$graphPath.bak`.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" start-step 1
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" backup
```

Heal-loop junction; max 5:
- run Checks.
- both `{"ok":true}` → run Success only.
- any fail → judge: fix graph per `remedies`; slug fail → run remedy CRUD command; repeat Checks.
- exhausted → print error; reset 1.

Checks:

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/verify-graph-integrity.js"
node "$CLAUDE_DIR/scripts/rfc-graph/validate-slug.js"
```

Success only:

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" cleanup
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" end-step 1
```

Exhausted:

```bash
echo "[ERROR] Self-healing loop reached maximum attempts (5)."
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" reset-to-step 1
```

### Recovery on Error

Fix graph per `verify-graph-integrity.js` / `validate-slug.js` `remedies`; slug → exact `remedy` CRUD command; run Checks again to prove disappearance. Start over only when required: reset 1.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" reset-to-step 1
```

## Step 2: Dirs-Tree.json Generation + Schema Validation

Generate Dirs-Tree; require output; schema-validate. Combines former tree-generation and schema-validation steps.

Automatic:
- hierarchy: domain structure.
- prune: <2 child nodes remove; single child flatten.
- prose exclusion: `rationale` / `glossary` / `requirement` not file targets.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" start-step 2
node "$CLAUDE_DIR/scripts/rfc-graph/boundify-graph-to-dirs.js"
test -f "$dirsTreePath" && echo "Dirs-Tree.json: OK" || echo "Dirs-Tree.json: MISSING"
node "$CLAUDE_DIR/scripts/rfc-graph/validate-dirs-tree-schema.js"
node "$CLAUDE_DIR/scripts/sequences-slice/verify-chain.mjs" --stage=boundify --package="."
node "$CLAUDE_DIR/scripts/rfc-graph/project-step-contracts.js" --mode=verify
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" end-step 2
```

When the graph carries `distributionDigest`, `boundify-graph-to-dirs.js` also writes the top-level `distribution` index from `mappedNodeIds`. The index is derived, never hand-edited. A unit-bearing node that resolves to no directory or file fails `MISSING_UNIT_AT_LAYER`; the node must be mapped or the unit recorded as a declared residual in the RFC.

### When Cyclic Dependencies Are Detected

`boundify-graph-to-dirs.js` `warnings` name cycles + fix procedure. Fix graph edge definitions per warning; regenerate; confirm cycle resolved; always run `verify-graph-integrity.js` after edge repair.

### On Schema Validation Error

Read priority-ordered `validate-dirs-tree-schema.js` errors; fix one error at a time from top; re-run after every fix.

### Recovery on Error

After graph repair per any script error: re-run; resolved → run `verify-graph-integrity.js`. Start over only when required: delete generated Dirs-Tree; reset 2.

```bash
rm -f "$dirsTreePath"
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" reset-to-step 2
```

### Mode Switching

- `--quiet`: stdout suppressed; stderr only on error; CI.
- `--json`: stdout JSON only; pipeline chaining.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/boundify-graph-to-dirs.js" --json
node "$CLAUDE_DIR/scripts/rfc-graph/boundify-graph-to-dirs.js" --quiet
```

## Step 3: Batch File Generation

Preview all languages; review; generate actual directories/template files.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" start-step 3
node "$CLAUDE_DIR/scripts/rfc-graph/generate-all-dir-templates.js" --dry-run
node "$CLAUDE_DIR/scripts/rfc-graph/generate-all-dir-templates.js"
node "$CLAUDE_DIR/scripts/rfc-graph/verify-unit-file-coverage.js"
node "$CLAUDE_DIR/scripts/rfc-graph/verify-formula-file-coverage.js"
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" end-step 3
```

### Structure of Generated Files

- header: source graph, mapped nodes, language, timestamp; language-appropriate comment.
- header units line: every mapped node's `unitIds` are written as `units: <comma-separated ids>`; a file with no mapped units omits the line.
- header formulas line: every mapped node's `formulaIds` are written as `formulas: <comma-separated fx ids>`; a file with no mapped formulas omits the line.
- formula placement: `distribution.formulas[<fx-id>]` records `{nodeIds, filePaths, symbols}`. Every formula resolves to one node and a leaf file whose header names it; a notation-only formula may name an RFC record instead of a runtime file, and a formula carried only by a prose node (`rationale` / `glossary` / `requirement`) is transcribed rather than realized so it too names no runtime file. Both exceptions still need a node and a symbol. `verify-formula-file-coverage.js` reports `FORMULA_WITHOUT_NODE`, `FORMULA_WITHOUT_INDEX`, `FORMULA_WITHOUT_FILE`, `FORMULA_WITHOUT_SYMBOL`, `FORMULA_HEADER_MISSING` and `HEADER_FORMULA_NOT_ON_NODE`.
- unit placement: every unit-bearing node resolves to a leaf file. An architecture node with units gets a designated entry file (`mod.rs`, `doc.go`, `index.ts`); a prose node with a unit is `UNIT_REQUIRES_FILE`. `verify-unit-file-coverage.js` reports `UNIT_WITHOUT_FILE`, `UNIT_WITHOUT_HEADER` and `HEADER_UNIT_NOT_ON_NODE`.
- empty/unimplemented: language/kind declaration stub: struct declaration or function signature + implementation TODO comment.
- prose-node connection: header embeds design-intent reference; explicit `→`/`←`, connected file path.

### Recovery on Error

generation fail → fix per error; re-run generator. Full output rebuild if required: `--delete`; then generate. Unavoidable restart: reset 3.

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/generate-all-dir-templates.js" --delete
node "$CLAUDE_DIR/scripts/rfc-graph/generate-all-dir-templates.js"
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" reset-to-step 3
```

## Completion Report

Clean remaining backup files:

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/update-boundify-step-status.js" cleanup
```

Report:
- input graph: `$graphPath`.
- output Dirs-Tree: `$dirsTreePath`.
- status: `$statusPath`.
- node count; edge count; cyclic dependencies detected/not detected.
- final schema validation result.
- final graph-integrity regression result.
- chain verdict: `verify-chain --stage=boundify` 0 findings; view/map/graph/dirs unit counts and digest equality.
- stage counters: `runs` and `generation` from `statusPath`; an unchanged Dirs-Tree digest is a verification.
- generated file count across languages.
- resolved prose-node/cross-reference count.
- prune: empty-directory removals / flattenings.
- auto-generated declaration stub count.

Done: implementation may begin from generated tree/files.

### Reverse Mode

**Rotation gate** — this section runs only when `measured-tree-root` holds. The forward rotation generates the tree from a Dirs-Tree and is given no `--root`, so this section cannot fire in one.

The implementation exists, so the tree exists: boundify describes it instead of creating it. Second entry point, and **Step 3 is not run at all** — running it would create the tree that is already there.

```bash
# Plan only. Nothing is written to the measured tree, which is the default.
node "$CLAUDE_DIR/scripts/rfc-graph/reverse-boundify.js" --root="$projectRoot" --out="$outDir"

# Attach the headers. --apply is required before anything is written.
node "$CLAUDE_DIR/scripts/rfc-graph/reverse-boundify.js" --root="$projectRoot" --out="$outDir" --apply
```

| Gate | FAIL | PASS |
|---|---|---|
| **B1 existing structure preserved** | a file created or removed inside the measured tree | none was |
| **B2 header attached afterwards** | a line outside the header changed | every diff is the header alone |
| **B3 correspondence table** | the table for the files not generated is absent | it exists, even when empty |

- **B2 reconstructs** the after-content from the before-content with one contiguous insertion. Byte-for-byte equality, so a same-length substitution in the body is refused rather than accepted as "no change in size". A refusal names the file and the line.
- **B1 compares** the measured file inventory before and after the write, so a created path fails it by name.
- **`--apply` is opt-in.** Forward writes by default; here a write is the exceptional act. At 150 subject files a body-modifying bug is a 150-file corruption rather than a small mistake.

An existing `Initial Design Artifact` header is **never** rewritten: preserved byte for byte, reported `header_preserved`. A declared path with no file is reported `absent` rather than dropped — that declaration is exactly what B3 exists to surface.

The header also names the unit ids of the node it cross-references, on a `units:` line inside the header itself, so the source side of the chain is greppable. The ids go **inside** the header rather than beside it: the header is the vessel the supreme law protects, and a second comment would be a second place to look. A node with no unit ids writes no `units:` line, so a header written before this change is still the header it was.

Placement is measured against the answer key rather than judged:

```bash
node "$CLAUDE_DIR/scripts/workspacify-reverse/run.mjs" oracle compare --stage headers \
  --candidate="$candidatePath" --project-root .
```

Disagreements are named by file, in both directions; never a score and never a verdict. Classifying each is a human's work (ABOUT-REVERSE 6.14, F1).

**Amendment route (never stop):** every amendment to SPEC, RFC.md, RFC-GRAPH.json, RFC-Dirs-Tree.json or
Tickets.json goes through `design-amendment.js`; preserve `## Design Amendments` on every re-render.
absent artifact = skip, exit 0, never a block.
