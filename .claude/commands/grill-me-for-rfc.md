---
description: Interactive grill session for writing RFC design documents under strict constraints (complete coverage, no delegation, no stubs).
argument-hint: [<material file|directory>...]
disable-model-invocation: true
---

# /grill-me-for-rfc

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

**Path anchor (mandatory — resolve once).**

Run this once at the start of the command:

```bash
printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"
```

Record the printed absolute path as `CLAUDE_DIR`. In every later bash block, use that literal path: substitute it into `node "$CLAUDE_DIR/scripts/..."`, or assign `CLAUDE_DIR="<the printed path>"` at the top of the block. Do not run `git rev-parse` again, and do not assume the current directory is the repository root.

## Overview

Interactive grill session for writing an RFC design document under strict constraints: complete design-tree coverage, no scope delegation, no stub implementations.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

## ★ Cross-directory resolution (first-class, top priority)

A grill reads records. Some of what it reads is wrong, and a design that cannot be
implemented is wrong whatever its records say. A run that only answers questions carries
the wrongness forward — and a defect whose fix lives in another directory is invisible to
a run that never looks outside its own.

A **defect** is a place where the design cannot be implemented: a **contradiction**
(two statements cannot both hold), a **conflict** (two declarations compete for one
thing, or one side demands an outcome the other cannot produce), or a **deficiency**
(a name is used but not defined, a contract is missing, a boundary is unstated). The
test is one question: can an implementer read this design and write the implementation
to the end, inventing nothing? A place where they must invent is a defect.

- **resolve all of them**: every defect this run finds is resolved before the run declares
  DONE. "Recorded and left open" is not a disposition this command admits.
- **the inspection is the whole workspace**: this package is a part. Read the neighbours'
  designs, not only their appendices, and check the composition — that the types this
  document names are the types its neighbours pass, that its ordering claims are the ones
  they assume, that every edge names a counterpart that exists. A part is implementable
  only in composition.
- **the target may be another directory**: a defect owned by another package is resolved by
  correcting that package's artifacts. Reaching across directories is the expected case,
  not an exception.
- **the edit surface is what this command generates**: `RFC.md`, `DesignTree.json`,
  `CheckList.md` and `Status.json` are editable **anywhere**. `RFC-SEED.md`,
  `INFO-RFC-SEED.md`, `EXPLAIN-RFC-SEED.md`, the `WORKSPACIFY-*.json` manifests and the
  specification are **never** edited: their hashes are recorded and chained.
  `guard-edit-surface.js` refuses them by name.
- **a seed defect is resolved in the output, not in the input**: where a stage-1 artifact
  asserts something a higher record contradicts, the resolution is the RFC naming the
  contradiction, taking the correct reading, and indexing it in the ledger. That is a
  resolution, not a deferral.
- **verify before carrying**: a defect inherited from another package's appendix is a
  *reading*, not a record. Open the cited section with `show-record.js` and confirm it
  before it travels. A false defect propagates: one reached two RFCs and a checklist before
  anyone read the source.
- **follow the fix downstream**: after a cross-directory fix, every artifact that recorded
  the defect as live is corrected — the target's, and the recording package's.
- **an unread neighbour is not a clean neighbour**: "no defect found" is a result, and the
  ledger records the checks that produced it. A run that did not look has not cleared
  anything.

Gates this section adds, carried outside the shared question-gate block:

- **G6 defects** — every defect found in any package is resolved: `resolved-here`,
  `resolved-other` (naming the directory and the date) or `withdrawn`. None is `open`. No
  input artifact was edited. The seed divergence ledger and the defect ledger are both
  present and well formed, and the defect ledger records the composition checks performed.

Rule: G5 and G6 are both required for DONE; a run may not trade one for the other.
Prohibition: never resolve a G6 failure by recording the defect and moving on.

<!-- question-gate:begin -->
## Core Rule

Never put a point to the human. Put only direction questions.

- **point**: one recorded open item. The set is not closed: a viewpoint the human
  brings is refined into an orderly point before it is recorded, and is then a point
  like any other, put through the same settle-and-bundle filter.
- **direction question**: one question on a priority, a desired state, or whose
  experience comes first. One answer lets the AI settle many points itself.
- **order**: AI settles first; only what it cannot settle is bundled; only the bundle
  is asked.
- **direction ≠ vague**. Wide in span, concrete in words: each direction names who,
  in what situation, gains what, loses what. No implementation term.
- **count**: questions ≪ points. At most three axes to a round.
- **the human sees little**: only what the choice needs.
- **end**: only when the AI has settled every point. Unsettled points remain → new
  direction questions on those points only.

## The question gate (settle before drafting)

A question may not be drafted until the settle test has been written out and has
failed. For every point about to become a question, write these three lines first, in
this order:

- 決定: <what is decided>
- 根拠: <the record id, the upstream document, or the question and letter it rests on>
- 覆す条件: <the fact that would overturn it>

If all three lines can be written, the point is settled: it goes to
「先に決めておいたこと」 and no question is drafted. Only a point whose three lines
cannot be written becomes a question. The gate's output is those three lines, not a
feeling: a question drafted without them is a defect even if it reads well. The line
that records the failed test is `決められなかった理由`.

Five inferences this gate forbids. Each has produced a wrong question.

| inference | refusal, and why it is wrong |
|---|---|
| 「a flag named this point, so it is the human's」 | `flag-is-not-a-ground` — a flag is not a ground and is not weight. |
| 「a doubt about this record means there is no ground」 | `foreign-package-doubt` — a doubt filed under another package is not this package's point. Establish whose point it is before treating it as material. |
| 「the doubt says only the author can decide, so it must be asked」 | `author-only-is-material-not-exemption` — that sentence is material *for* the test above, not an exemption from it. Write the three lines. |
| 「the point is weighty, so it is the human's」 | `weight-alone-does-not-bind` — weight alone does not bind a point to a question. The binding condition is weighty **and** no ground. A ground the AI has not looked for is not an absent ground. |
| 「a read record was named, so this point may be asked」 | `read-record-not-shown-silent` — naming a record is not showing it silent. The trace must state, for each record it names, the fact that leaves the point open. |

## The ladder

Read the prior records before drafting anything. Every point takes the first rung that
matches:

- **Q0** — a published record already decides it → settle; ground is that record.
- **Q0'** — an upstream artifact or a neighbour clearly settled it → settle; ground is
  that document. It stands in 「先に決めておいたこと」 and is never re-asked, never
  reopened, and never moved back into a question.
- **Q1** — the material entails it, once the AI has **finished looking** → settle;
  ground is the place in the material.
- **Q2** — the result is light and reversible → settle, with an override condition.
- **Q3** — weighty or hard to reverse, **and** the three lines cannot be written after
  looking → bind to a direction question.

A question binds at least two points, unless fewer than two are open. One answer
settles every point bound to it. The axes a round may open are capped, and what does
not fit stays open for a later round rather than being dropped or folded into an axis
it would weaken.

## The question block, in order

1. 状況 — who does what, when, with what consequence.
2. 私の結論 — the AI's own answer, in words, with its reason. No option letter yet.
3. すでに決まっていること — one sentence: 「これ以外は決まっています」.
4. 残っている選択 — one sentence: 「あなたに残っているのは〜だけです」.
5. 選択肢 — `A: <meaning>` / `B: <meaning>`. The letters appear here for the first time.
6. 推奨 — the letter, now that it is defined.
7. 推奨が覆る条件 — the fact that would change it.

The failed settle test is the only thing that makes a point a question: a point whose
three lines can be written is settled, and only a point whose 根拠 cannot be written is
asked. Lines 2 and 6 are what the human is shown — the AI's own answer in words, and
the letter it recommends — and neither is a condition on asking, nor a ground: a
recommendation can be written for any point, so it can decide none of them. If line 4
cannot be written narrowly, stop: go back to the question gate. A name used before the
line that defines it is a defect at that line; fix the line, never append a gloss later.

## The loop

- A reply carrying a letter is an answer; prose is added to the letter, never put in
  its place.
- A reply carrying no letter is not an answer — and it is not nothing: what it raised
  is refined into a point, and the settle test is re-run on that point before any
  prose is rewritten. A reply that is not an answer is evidence about the **point**,
  not only about the wording.
- An answered axis is never re-asked. A later round asks a new axis built from the
  still-open points and the added ones only.

## Gates

- **G0 records** — the prior records were read and the scan recorded. Not read → stop.
- **G1 settle** — every point the records ground is settled, with its three lines.
- **G2 fill** — every block carries its lines and its settle trace.
- **G3 ask** — every question is a direction, binds at least two points, and reads top
  to bottom.
- **G4 check** — the structural gate: `check` exits 0.
- **G5 answers** — the verdict: every question answered and no point unsettled.

Rule: G0–G2 — a parent that is not PASS never yields a child that is PASS.
Rule: G5 asks only a round G4 accepted; G4 accepts only a round G2 filled.
Exception: G4 PASS is not G3 PASS; G4 is structural only.
Prohibition: never resolve a G4 failure by moving a question into 「先に決めておいたこと」.

## Re-entry (Done is not the end of the conversation)

Done means: no point is open for the material read so far. It does not close the
conversation, and it does not close this command.

A viewpoint the human brings after Done is a point like any other. On any human message
after Done, run the same settle test over what it raised — the three lines, in writing —
and act on the result:

- the three lines can be written → settle the point, with its override condition; update the
  documents; re-issue the report.
- the three lines cannot be written → record the point with this command's own point-writer,
  open a round on the point, and re-run the gate and the verdict.

Re-entry is this command's own loop, not another command: the human is never asked to run
anything again. A revision never renumbers a question (W7) and never overwrites an answer;
an answered axis is never re-asked (W6). A revision round asks a new axis built from the
point it raised and the still-open points only.

A command that carries this block carries a writer for a point the human brings. Which
writer it is belongs to that command's own section, not to this one.
<!-- question-gate:end -->

## Usage

```
/grill-me-for-rfc [<material file|directory>...]
```
- material: discovered mechanically on every invocation — every non-hidden entry of
  `$RFC_DIR` except this command's own outputs (`RFC.md`, `Status.json`,
  `DesignTree.json`, `CheckList.md`, `SEQUENCES.md`, `SEQUENCES.json`,
  `SEQUENCES-DISTRIBUTIONS.json`, `*.bak.md`),
  plus the workspace root's single `*-sequences.json`
- arguments are **additions**: every argument is appended to the discovered list,
  deduplicated, in argument order. An argument never replaces or suppresses discovery
- zero arguments is a complete invocation. A workspace root with no artifact runs
  without one; two artifacts stop the run naming both
- the RFC is not an argument. The run writes `./RFC.md`, always

Invocation:
```bash
/grill-me-for-rfc
/grill-me-for-rfc <material-file-or-dir> ...
```

---

## Mechanical Variable Binding

| Variable | Derivation | Value |
|----------|------------|-------|
| `$MATERIAL_PATHS` | discovered entries then arguments, recorded by `init.js` | the files/directories this run reads |
| `$RFC_DIR` | the invocation directory | dir holding RFC artifacts (Status.json, DesignTree.json, CheckList.md, etc.) |
| `$RFC_PATH` | `"$RFC_DIR/RFC.md"` | the canonical RFC this run writes |
| `$WORKSPACE_ROOT` | `init.js` stdout `workspaceRoot`; null → `$RFC_DIR` | root the obligation gates read |
| `$SEQUENCES_ARTIFACT` | `init.js` stdout `sequenceArtifact` | the one artifact the carriage reads |

`$ARGUMENT_LINE` is deliberately unquoted, as in `/drill-rfc-down`: the shell passes each
space-separated argument as argv, and init.js appends each one to the material it
discovers. Discovery is unconditional; arguments never replace it.

invariant: once `init.js` runs, `$MATERIAL_PATHS` persist in `Status.json` — only `$RFC_DIR` needs tracking thereafter.

### Schema Validation Gate

gate: every file-modifying script (`init.js`/`update-tree.js`/`update-status.js`/`generate-checklist.js`) auto-calls `check-all-schema.js` post-op to validate Status.json/DesignTree.json/CheckList.md schema integrity.
fail (exit1) → read error, fix affected file, re-run. do not proceed until pass — skipping forbidden.
standalone: `node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-all-schema.js" "$RFC_DIR"` (any time).

### Session Status

`session-status.js` mechanically determines current step + next action from Status.json+DesignTree.json. run first whenever unsure where you are:
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/session-status.js" "$RFC_DIR"
```
out:
```
📋 Session Status
  State: GRILLING
  Step: STEP 2 — STEP 2: Grill Session Active
  Next Action: Run tree-query.js tree to review unresolved nodes and generate questions
  Nodes: 5 total / 3 open
  Loop Count: 0
```

---

## Execution Steps

### STEP 0: Initialization

**Source identity gate — before any write.** The specification is the authority this
run transcribes. The seed `source_spec.sha256` must equal the bytes on disk; `INFO-RFC-SEED.md`
and the workspace `*-sequences.json` are secondary records.

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/verify-source-identity.js" "$RFC_DIR"
```

exit 1 → stop on a blocking finding: `SPEC_HASH_MISMATCH`, `SPECIFICATION_UNREADABLE`,
`SEED_IDENTITY_MISSING`. Fix the input; never edit the specification. `STALE_SECONDARY_RECORD`
is advisory: list the record and hash, continue, and name `/explain-seed` or `/educe-sequences`.

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/init.js" "$RFC_DIR" $ARGUMENT_LINE
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" begin-run
```

Run the identity gate again once `Status.json` exists, so the specification enters the
recorded material list:

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/verify-source-identity.js" "$RFC_DIR"
```
`begin-run` opens this invocation's generation. It moves once per run whatever path the run
takes — a fresh session, a resume, or a re-entry after DONE — so the number answers "how many
times was the grill run", not "how many sessions reached DONE".

generates in `$RFC_DIR`: `CheckList.md` (populated at STEP 4), `DesignTree.json` (empty), `Status.json` (state: GRILLING), and records the material list and the fixed RFC path in `Status.json`. The material list is what discovery found in `$RFC_DIR` and at the workspace root, then every argument. A material path that does not exist is reported and the run stops before writing anything. Its stdout names `discovered`, `addedArguments`, `workspaceRoot`, `sequenceArtifact`, `ambiguousSequenceArtifacts` and `excluded`: record `workspaceRoot` as `$WORKSPACE_ROOT` (null → `$RFC_DIR`) and `sequenceArtifact` as `$SEQUENCES_ARTIFACT`.

It also makes the recorded view current, in this call and under the same condition the sequences rail below is owed at all: when the merged material list holds a `*-sequences.json`, discovered at the workspace root or added on the command line. A view projected from an older artifact was read as material by every later run and nothing in the run's state said it predated the obligation carriage, so the repair is done where the material already is rather than as a step a run has to remember. It reports what it refreshed in `refreshed`, and it records the two view files it wrote as material in the same step, because a view written and not recorded is a view the strict readers never walk. With no artifact in the material nothing of this runs and the files are exactly what they were.

ask; stop — Resume mode: `Status.json` exists → ask the user: "Resume from where we left off?" (the RFC may or may not exist yet — first written at STEP 5).
ask; stop — Overwrite mode: `$RFC_PATH` exists but `Status.json` doesn't → ask the user to confirm overwrite. approved → delete the old RFC, re-run `init.js`.

Resume mode carrying material: arguments and newly discovered entries are a re-entry round, not a fresh read. `init.js` records them beside the ones already held — in the order given, each once — and reports the paths this invocation appended in `addedMaterials`; the material list is never replaced, and a path already recorded changes nothing. `list-files.js` below walks the whole recorded list, so the new material reaches the reading step with no second command to run.

Guard — before any question is drafted and before anything is written, classify the derivation state:

```bash
CANON_JSON="$(node "$CLAUDE_DIR/scripts/grill-me-for-rfc/canon-state.js" "$RFC_DIR" --json)"
CANON_EXIT=$?
printf '%s\n' "$CANON_JSON"
if [ "$CANON_EXIT" -eq 1 ]; then
  exit 1
fi
CANON_STATE="$(printf '%s' "$CANON_JSON" | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>console.log(JSON.parse(s).state))')"
case "$CANON_STATE" in
  partial|materialized-stale)
    node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" record-rederive --chain=graphify,boundify,split
    ;;
esac
```

exit 1 → stop: **materialized-fresh** — tickets + every stage receipt matches this RFC; evolve with `/drill-rfc-down`, write no RFC here.

`partial` — graph/tree, no tickets: drill cannot run; grill owns the rewrite; `record-rederive` writes `/graphify-rfc` → `/boundify-graph` → `/split-to-tickets`; DONE carries the debt as `pending` and names the chain; the split final step discharges it when every receipt matches.

`materialized-stale` — tickets, but a receipt mismatches or a rederive is recorded: grill owns the repair; same chain; a debt recorded by this run is `pending`, an older debt keeps the gate closed; drill is not owner until fresh.

`standalone` — no obligation.

Sequence material — an optional input this run may have been handed. `sequences-material.js` is the tolerant reader: it reports whether a sequences artifact or a generated per-package view is available, and it exits 0 for every input, so it can never stop the command. It runs here, after the guard and before the strict reader below, because that ordering is what keeps a recorded-but-deleted view from wedging the session.

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/sequences-material.js" "$RFC_DIR"
```

one JSON object: `present`, `source`, `view`, `viewExists`, `viewIsCurrent`, `viewStalenessReason`, `materialPaths`, `staleMaterialPaths`, `searched`. `searched` names every record read and whether it could be read, so an answer of "absent" can always be explained rather than taken on trust.

- `present` false → this package has no sequences material. Read no sequences and continue; the run is exactly the run it would have been before this input existed.
- `present` true and `view` non-null → the view is already at `$RFC_DIR/SEQUENCES.md`. Read it as material alongside the files below.
- `present` true and `view` null → the view is missing. Initialization has already written it and recorded it when the run has an artifact, discovered or added, so there is nothing to run here; when the run has none, this package owes no carriage and the run continues without one. A view that was recorded and then deleted is regenerated by that same call, byte for byte, before `list-files.js` looks for it — which is what makes the deletion survivable.
- `viewIsCurrent` false with a view on disk → the view is there and was written by a reader that did not know about obligations. Initialization has replaced it when the run has an artifact. `viewStalenessReason` names which absence it is, in the same words the verdict uses, and it is printed so a run with no artifact can tell that this directory still owes a carriage.

The carriage read says which directory needs what. It is advisory, in the shape `report-obligation-state.js` has always had:

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/report-obligation-state.js" "$WORKSPACE_ROOT" ${SEQUENCES_ARTIFACT:+"$SEQUENCES_ARTIFACT"}
```

It prints the two gate summaries it has always printed, and — only when one of the arguments ends in `-sequences.json` — a section per directory naming the state, the reason in words, every unit the directory has carried and not accounted for, what has to be written, and the commands that verify it afterwards. It exits 0 on every path, so it is a read and not a second blocking point; the blocking stays with the gate at STEP 8. A directory the section reports as failed is the one to open next, and the units it lists are the rows the ledger is missing.

Do not pass the view paths to `preflight`-style material walking, and never hand them back to `/educe-sequences`: its supplied-material rail absorbs and deletes per-crate artifacts, which is the mechanism that removed them in the first place.

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/list-files.js" "$RFC_DIR"
```
flat JSON array of every file beneath every material the run reads, in discovery-then-argument order. An empty array means the run has no material. read all, internalize as research material.

**Before any question is drafted, read what this package already holds.**

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/settle-run.js" "$RFC_DIR" prior
```

Reads `RFC.md` (or `RFC-<SLUG>.md`), `RFC-SEED.md`, `INFO-RFC-SEED.md` and
`EXPLAIN-RFC-SEED.md` in `$RFC_DIR`, and the same in each neighbour directory the
stage-one manifest names, passed as further arguments, records the scan in `DesignTree.json`, and prints what those documents
decide. What they decide is settled by the ladder in STEP 2 and is never asked. A
package where they decide everything opens no question at all, and that is a
completed run rather than a failure.

---

### STEP 1: DesignTree — Initial Node Generation

after reading all research material, before the first grill question: generate initial design-tree nodes from research content, write them.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" add '{"id":"...","title":"...","status":"open","questions":[],"children":[]}'
```

Before a node is seeded, the demand is settled — a unit that does not exist yet cannot be seeded, so resolving a demand afterwards would leave every unit it created without a node, a header and a ledger row.

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-obligation-coverage.js" "$WORKSPACE_ROOT"
```

The gate names every demand no relation and no recorded judgment covers, by axis and id. Resolve each one by the cheapest faithful route first: a side of a boundary the allocate manifest already names, a surface route through an interface the package declares, an ownership reach. Only where no route exists does the run make the judgment itself, and it records that judgment in the package's obligation record — `OBLIGATION.json` beside the package's own documents — with a ground naming the specification evidence it rests on. The record is writable; the stage-1 inputs and the generated views are not, and a judgment written into one of those would be indistinguishable from the material it was derived from.

```bash
node "$CLAUDE_DIR/scripts/sequences-slice/run.mjs" "<workspace>/<spec>-sequences.json" "<package-dir>"
node "$CLAUDE_DIR/scripts/sequences-slice/run.mjs" "<workspace>/<spec>-sequences.json"
```

The first form projects the one package directory. The second takes the artifact alone and projects a view for every package the allocation names that carries none, leaving the packages that already carry one byte-identical — which is the form that reaches the directories no run has been in, and the only one that can close K8 once and for all rather than one directory per session. It reports `projected`, `present` and `reported` apart, because a package the allocation names and the material cannot carry is the residue `check-distribution-completeness.js` reads as K8, and that residue is repaired by what the reason names, not by running the command again in the same place.

A candidate column that is not an interface is adjudicated away in the same record, as an `adjudications` row of `{ column, ground }` — the artifact's own `exemptions` array is written only by a readings pass, so the record is the route a run can take. An operation or a sequence is never exempted from either route: a grounded row naming one is refused by name, the demand stays unassigned, and the reason is the rule it broke, because the duty is placed and never removed. A column may be adjudicated away with its ground, and a declaration is accepted only when every value of its column instantiates the vocabulary it declares — a column whose values the vocabulary does not cover is a declaration about something other than what it says it is, and the gate names it instead of counting it.

The gate also reports the **denominator**: one line naming what each axis is measured against, and a gap for every axis the workspace cannot answer for because nothing outside the artifact states it. A gap is not an unassigned demand and assigning faster does not repair it — the demand list is complete against nothing, and placing every member of a list nobody checked is not the guarantee. The repair travels with the gap: supply the census material for the operations and entries roles beside the run, or declare the interfaces for the surfaces. A gap withholds the verdict without stopping the run, in the same shape as a workspace holding no artifact, where the refusal is the gate's answer rather than unfinished work — the run continues and records what it resolved.

The whole of that is answered in one place when the loop is done:
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-distribution-completeness.js" "$WORKSPACE_ROOT"
```
It prints one line per clause of the distribution criterion — the denominator, the placement, the grounds, the exemptions, the ledger in both directions, the ledger locations, the claim closure and the reach — each with the check that measured it, and it prints the boundary line saying that whether the specification names every procedure the project needs is not measured by any of them. A short clause is repaired by the act its own line names, and a run is never refused over one: the rail writes and the gate withholds.

Then run the gate again: the views carry the units the record placed, and the report names the correspondingly smaller list. Repeat until no demand is unassigned. The re-projection above is run for **every** package the tree manifest names, not for one of them.

A target that carries no obligation record at all is the ordinary case: the gate names every demand, the run resolves what it can, and the second run differs from the first only by what it resolved.

A target that carries **no sequences artifact** is a different case and not unfinished work: the demand cannot be measured there at all, the gate refuses by name — `refused: <root> does not hold both an artifact and a WORKSPACIFY-ALLOCATE-MANIFEST.json` — and the run proceeds exactly as it did before the obligation existed. Do not read that refusal as a demand to resolve; there is nothing to resolve until the workspace has an artifact.

Every grounded judgment must cite evidence the workspace holds: a line or a line range of the specification, a section id the artifact carries, or an id it names. A ground that cites nothing, or that cites something the artifact does not hold, leaves its demand unplaced and is reported by name. The gate prints what it does and does not guarantee — the placement is checked, the judgment behind it is not.

Nodes also come from the material. When STEP 0 found sequences material, `$RFC_DIR/SEQUENCES.md` names the units this package must implement, and each becomes a node with the unit's own id:

- one node per owned operation, id `op-<operationId>`;
- one node per sequence this package owns, id `seq-<sequenceId>`;
- one node per sequence that crosses this package boundary, id `xdir-<sequenceId>`, carrying its steps as child nodes, because a cross-boundary sequence is work that reaches beyond this package and its steps are what a reader needs to see.

Nodes also come from the obligation section, `$RFC_DIR/SEQUENCES.md` under `## Obligation`, and it is seeded beside the three lists above:

- one node per boundary this package holds a side of, id `ctr-<boundaryId>`, because a boundary is work two packages owe and the contract states the clauses each side must honour;
- one node per declared surface, id `obl-<interfaceId>`, because a surface owes the whole path to every operation the artifact records against it.

A view carrying no obligation section is `absent`: regenerate it, or report `absent` with the reason. A view is never treated as a satisfied obligation set because it is silent.

An id is used exactly as the view spells it, for the obligation units as for the three lists. Nothing is renamed, because the distribution ledger is checked against these ids and a renamed node would look like an undisclosed unit.

When STEP 0 found no sequences material there are no such nodes and nothing changes: the tree is seeded from the research material exactly as before.

Ask what the registry obliges rather than testing whether the material is there — the obligation set is what the gates loop over, and an empty one is the ordinary case:

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/sequences-ledger.js" "$RFC_DIR" --stage=upstream
```

Verdicts use the machine vocabulary: `proved` and `not proved`. The words success and failure are not verdicts.

---

### STEP 2: Grill Session

## ★ First-Class Rules (MUST be followed without exception)

The rule a question obeys is stated once, above, in **Core Rule**, **The question
gate**, **The ladder**, **The question block, in order**, **The loop** and **Gates**.
It is not restated here. What this section adds is the mechanics of this command.

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/settle-run.js" "$RFC_DIR" next <n>
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" bind <n> '<block_json>'
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" settle <node_id> '<settlement_json>'
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" answer <n> '<the human reply>'
```

1. run the ladder — **Q0**, **Q0'**, **Q1**, **Q2**, **Q3** — over every node before
   drafting any question; the first matching rung wins. A node the records ground is
   settled with `settle`, which refuses a settlement that carries no ground or no
   override.
2. `next <n>` opens at most three numbered blocks. Fill each with `bind`, which
   refuses a block binding fewer than two nodes: a single-point question is a
   fact-question wearing a question's clothes.
3. the block's seven lines are 状況 / 私の結論 / すでに決まっていること /
   残っている選択 / 選択肢 / 推奨 / 推奨が覆る条件, in that order.
4. every block carries a settle trace: a list of entries, each names a record the scan
   returned and the fact that leaves the point open. `check` refuses a block whose trace
   is empty, refuses a block whose trace names none of the records the scan found, and
   refuses an entry that names a read record without saying what leaves its point open
   (`read-record-not-shown-silent`) — naming a record is not showing it silent, and a
   point the records leave open is the only point there is to ask about.
5. no RFC content during the grill session — questions and answers only.
6. after every user answer: record it with `answer`, then settle with `settle` the
   nodes that answer entails, or leave them bound and say what the answer failed to
   entail. An answer that is not a letter is not an answer — and what it raised is
   refined into a node rather than discarded.

The closed answer vocabulary is unchanged: user answers ONLY Yes/No or A/B/C. AI must
NEVER ask for free-form answers (if the user volunteers one anyway, AI may accept it).

### Question Format Validation Gate (MANDATORY)

gate: every question passes through `validate-question-format.js` **before** presenting to the user. presenting unvalidated = forbidden.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/validate-question-format.js" "question text here"
```
`valid:false` → reformulate per the error message, re-validate. skipping this gate = first-class rule violation.

ask; stop — the grill loop itself: present each validated question, wait for the user's closed-vocabulary answer.

## DesignTree Updates (run after every user answer)

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" resolve "<node_id>" "<answer_summary>"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" batch-resolve '["id1","id2","id3"]' "<answer_summary>"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" add '<node_json>'
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" add-child "<parent_id>" '<node_json>'
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" refine "<node_id>" "<new_title>"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" delete "<node_id>"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" open-count
```

## DesignTree Visualization & Search

`tree-query.js` (read-only, no schema validation needed):
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/tree-query.js" "$RFC_DIR" tree
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/tree-query.js" "$RFC_DIR" search "<keyword>"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/tree-query.js" "$RFC_DIR" path "<node_id>"
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/tree-query.js" "$RFC_DIR" stats
```

## Status Update

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state GRILLING
```

---

### STEP 3: Grill Session End Condition

`open-count`==0 → propose ending the grill session; ask; stop — ask the user: "Shall I start generating the RFC requirements checklist?"
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" open-count
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state CHECKLIST_PENDING
```

Before proposing the end, gate the coverage: every demand of every axis is assigned to a named package or adjudicated away with a ground. An unassigned demand is reported by axis and by id, and the session does not end while one stands.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-obligation-coverage.js" "$WORKSPACE_ROOT"
```
A declaration that bound to no unit is reported apart from an unserved demand, because the two call for different repairs. So is a refused exemption: a grounded adjudication row naming an operation or a sequence is refused by name, the demand it named stays unassigned, and the reason is the rule it broke — that exemption would delete a duty rather than place it. A grounded exemption that names no `carriedBy` is refused the same way, because an exemption places a demand only when it says which package the duty went to, and a row naming nobody would otherwise read as a placement while the demand stayed owed. The report also prints the assigned count and the relation mix per axis, and which package was handed what, so a workspace that placed everything on one package is visible rather than summarised away. The denominator line is printed before the partition, so a count of assigned demands is readable against what it was measured against: an axis resting on a borrowed census means one thing and an axis resting on the artifact's own reading means another. An unstated axis is named with the structure to supply, apart from the unassigned list, because the two are repaired by different acts.

---

### STEP 4: CheckList.md Generation

user approves → generate mechanically:
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/generate-checklist.js" "$RFC_DIR"
```
The generator emits one row per node in the tree, so the units seeded at STEP 1 reach the checklist with no generator change: an `op-` node is a row, and a `seq-` or `xdir-` node carries its own. A package with no sequences material has no such nodes and its checklist is exactly the checklist it would have had.
structure (two-level):
```
## §N Section Name  ← top-level node
- [ ] Section is fully described
- [ ] Code snippets are included
- [ ] No occurrences of TBD / TODO / "handle in a future version"

  ### §N.M Child Node Name  ← DesignTree node level
  - [ ] <node title> is fully described as a design decision
  - [ ] Code snippets are included
  - [ ] No occurrences of TBD / TODO / "handle in a future version"
```
judge: review all items, add clarifying notes for resolved-but-ambiguous nodes; append project-specific constraint items (language/framework/perf/etc).
ask; stop — present the completed `CheckList.md` to the user for review and approval.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state CHECKLIST_APPROVED
```

---

### STEP 5: RFC Writing

begin once the user approves the checklist.
write the document to `$RFC_PATH` — `$RFC_DIR/RFC.md`, the one name this command gives the RFC.

Take a copy of the document being replaced before writing it:

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/backup-rfc.js" "$RFC_PATH"
```

The grill writes the whole RFC from the settled tree. The tree holds the decisions; it does not hold the prose or the code examples that carry them, and nothing else in this command keeps a copy. The copy taken here is what makes an unfaithful rewrite diffable by the human or by the next run instead of silent. It is not a gate: the write still replaces the file, and the copy is a second file beside it.

## RFC Hard Constraints (MUST be followed without exception)

- zero occurrences of TBD, TODO, "handle in a later version", stub, or scope delegation — in any form
- a single RFC document stands alone as a complete design fully covering the entire Design Tree
- every design decision accompanied by a code example
- IETF-style structure: Abstract / Motivation / Design / Implementation / Appendix
- the document carries a **seed divergence ledger** appendix (STEP 5b)
- the document carries a **defect ledger** appendix (STEP 7b)
- the document carries a **Formula ledger** appendix when the specification it owns
  contains mathematics (STEP 5c)
- every formula the package owns is transcribed with its body, its theory, its
  realization class, its implementation site and its verification test — omission is a
  gate failure, not a stylistic gap
- every type, trait, constant and operation the document names is **defined in this document
  or named with the record that defines it** — a name used and defined nowhere is a deficiency
- every cross-package edge states its **counterpart**: the artifact on the other side and the
  type or contract that crosses it

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state WRITING
```

---

### STEP 5b: Seed divergence ledger

The RFC carries an appendix titled **Seed divergence ledger**. Its job is the precedence
question a reader otherwise has to guess at: this document is canonical, and the three
stage-1 artifacts beside it are inputs.

It contains, in this order:

1. a **precedence statement** — `RFC.md` is canonical; `RFC-SEED.md`, `INFO-RFC-SEED.md` and
   `EXPLAIN-RFC-SEED.md` are the stage-1 inputs this run read, not authorities; where a
   reader finds one of them disagreeing, this ledger is the index;
2. the **reason the seed is not edited** — its header marks the reference paths, the
   implementation order and the contract ids as machine-injected and states that "a
   disagreement with the manifests is a gate failure", and `INFO-RFC-SEED.md` records the
   seed's sha256, so a rewrite breaks both the gate and the chain;
3. a **table**, one row per departure:
   `Artifact | Location | What the artifact says | What this document decides | Ground`;
4. a **testable form** — a `DIVERGENCES` const and a test asserting every row names one of
   the three stage-1 artifacts and a resolvable location, so a departure cannot quietly
   disappear.

A package with **no** departure still carries the appendix, and it records the **checks**
that establish that. "No departure" is a result, not an omission, and it must be auditable
rather than trusted.

gate: `node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-divergence-ledger.js" "$RFC_DIR"`

---

### STEP 5c: Formula ledger

Source: formulas in the specification line ranges the seed's `source_segments` claim,
resolved through `WORKSPACIFY-TREE-MANIFEST.json`. Four delimiter forms are one identity:
display `\[...\]` and `$$...$$`, inline `\(...\)` and `$...$`.

Write `$RFC_DIR/RFC.md` appendix `## Formula ledger`:

```markdown
- specDigest: `<sha256 of the specification bytes>`
- rfcDigest: `<sha256 of the RFC body above this appendix>`

| Formula | Spec location | RFC location | Theory | Class | Implemented by | Implementation design | Verification |
|---|---|---|---|---|---|---|---|
| `fx-<digest12>` ( <body> ) | <spec path>:L<a>-L<b> | §<section>:L<a>-L<b> | symbols: <name = definition; ...>; normative: <line; ...> | computational\|structural\|constraint\|notation | <path#symbol, ...> | <where and how> | <test id> |
```

Write `$RFC_DIR/RFC-FORMULAS.json`:

```json
{
  "version": 1,
  "specDigest": "<64 hex>",
  "rfcDigest": "<64 hex>",
  "specPath": "<seed source_spec.path>",
  "rfcPath": "RFC.md",
  "formulas": [{
    "id": "fx-<digest12>", "digest": "<64 hex>", "body": "<body>",
    "display": true, "normalized": "<token sequence>",
    "specLocation": { "path": "<spec path>", "lineStart": 1, "lineEnd": 1 },
    "rfcLocation": { "section": "<section>", "lineStart": 1, "lineEnd": 1 },
    "theory": { "symbols": [{ "symbol": "M", "definition": "<meaning>" }], "normative": ["<line>"] },
    "implementation": { "class": "<class>", "location": "<path#symbol>", "symbols": ["<path#symbol>"], "design": "<where and how>", "verification": "<test id>" },
    "tests": ["<test id>"]
  }]
}
```

Rules:
- every owned formula: one row in both places, same `id`, `digest`, `specDigest`, `rfcDigest`
- the ledger row and sidecar carry the same theory, class, implementation symbols, design and tests; the gate normalizes and compares them
- `specPath` is the seed `source_spec.path`; `Spec location` and sidecar `specLocation` are the extracted formula's exact line range
- theory: symbol definitions and the normative lines that bind them
- implementation: class + concrete site + how the computation or realization happens
- non-computational formulas are not exempt: name the type, constant, validation or serialization that realizes them
- tests: at least one verification per row
- a formula absent from the specification is invented → refused
- a row missing any field fails by field name
- every seed `source_segments` id must resolve; `SEGMENT_UNRESOLVED` is blocking
- `specPath` resolves to the seed specification; `specLocation` equals the extracted line range
- zero owned formulas → no ledger or sidecar required; an existing one is validated
- a second `Formula ledger` heading → `DUPLICATE_LEDGER_HEADING`

gate:

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-formula-coverage.js" "$RFC_DIR" --workspace="$WORKSPACE_ROOT"
```

exit 1 → repair every finding (`MISSING_LEDGER_ROW`, `DIGEST_MISMATCH`, `MISSING_THEORY`, `MISSING_IMPLEMENTATION_DESIGN`, `MISSING_TESTS`, `INVENTED_FORMULA`, `SPEC_DIGEST_MISMATCH`, `RFC_DIGEST_MISMATCH`, `SEGMENT_UNRESOLVED`, `SPEC_PATH_MISMATCH`, `SPEC_LOCATION_MISMATCH`, `DUPLICATE_LEDGER_HEADING`, `LEDGER_SIDECAR_MISMATCH`) with its `Action`, re-run its `Verify`, and continue until exit 0. No progress → `REPAIR_NO_PROGRESS`.

---

### STEP 6: CheckList Verification and Revision

mechanically verify every `CheckList.md` item.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state REVIEWING
```
heal-loop: fix unmet items, repeat until all ✅.
invariant: TBD/TODO/"handle in a future version" detected anywhere → immediate warning; do not declare completion until that section is fully written.
out: report to the user once all items pass.

---

### STEP 7: Re-grill Decision

new unresolved nodes / required design-tree expansion discovered while writing → back to STEP 2, re-grill.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state GRILLING
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" inc-loop
```
loop-count > 3 → report the reason for the extended cycle + current status to the user before continuing *(ambiguous in the source between a pure status report and an implicit pause for acknowledgment — preserved as found, not resolved either way)*.
declare RFC completion only when re-grilling is no longer needed.

---

### STEP 7a: I/O Boundary Reference Information

Downstream (role): future graph-splitting commands (`/graphify-rfc`, `/boundify-graph`).
- consumes: I/O boundary reference info in the RFC
- contract: lets them split the document along natural seams safely

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/insert-io-boundary-template.js" "$RFC_PATH"
```
heal-loop: AI reads each `<!-- [::IO-INFO-STUB::] ... -->` marker, follows its instruction, generates content from the existing RFC, replaces the marker. repeat until none remain.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/check-io-stubs.js" "$RFC_PATH"
if [ $? -ne 0 ]; then
  echo "ERROR: Remaining [::IO-INFO-STUB::] markers found. AI content completion is incomplete."
  exit 1
fi
```

---

### STEP 7b: Cross-directory defect resolution

Every defect this run found is resolved, including the ones no fix inside this directory
can reach. A defect is a contradiction, a conflict or a deficiency — a place where the
design cannot be implemented. The inspection covers the workspace: the neighbours'
designs, not only their appendices.

1. Name each defect's **class** and its **target**: the directory whose artifact is wrong.
2. Guard the edit surface before touching it.
   ```bash
   node "$CLAUDE_DIR/scripts/api-consistency/cross-package-evidence.mjs" --workspace="$WORKSPACE_ROOT" --package="$TARGET_DIR" --id=<package-id> --gates=<gate-results.json> --out=<evidence.json> --repair=<finding-id>
   node "$CLAUDE_DIR/scripts/grill-me-for-rfc/guard-edit-surface.js" "<TARGET_PATH>" --package="$RFC_DIR" --allow-cross-package=<evidence.json>
   ```
   The evidence records the API baseline and the finding this edit repairs; it does not
   require the pre-edit workspace to be API-clean, because the repair is what removes the
   finding. The completion command proves the delta after the edit.
   exit 1 → the path is an input, the invocation package is unnamed, or the evidence is
   missing or failing; do not edit it. Resolve the defect in the owning RFC's output
   instead, and never in the seed.
3. Correct the target's `RFC.md`, and settle a DesignTree node there so the fix passes that
   package's own gate. Regenerate its `CheckList.md`, then run
   `complete-run.js "$TARGET_DIR" --cross-package --edited-package=<package-id> --cross-package-evidence=<evidence.json>`.
   If it refuses, record the refusal and leave the target's state unchanged; never write
   DONE with `update-status.js`.
4. Correct every other artifact that recorded the defect as live — the recording package's
   RFC and checklist included. A resolution that exists only in the target is a defect in
   the record that still asserts it.
5. Write the **defect ledger** appendix (format below) and return here to re-run STEP 6 →
   STEP 8: the cross-directory fix invalidates every record that read the old text.

**Defect ledger format.** The appendix title ends with `Cross-directory defect ledger`.
One table, six columns, in this order:

| Defect | Class | Target | Disposition | Evidence | Ground |
|---|---|---|---|---|---|

- `Class` — `contradiction`, `conflict` or `deficiency`. No other value.
- `Target` — repository-relative path of the artifact that must change; it ends in `RFC.md`.
- `Disposition` — `resolved-here`, `resolved-other` or `withdrawn`. `open` and `unresolved`
  are not members of this vocabulary.
- `Evidence` — `resolved-other`: `<target> @ YYYY-MM-DD`; `resolved-here`: `§<section>`;
  `withdrawn`: the artifacts the withdrawal was recorded in.
- `Ground` — the record that makes the disposition right. Never empty.

A package with **no** defect still carries the appendix, and it carries a **composition
check** subsection listing the neighbours whose designs were read and what was checked —
types crossing each edge, ordering claims, contract counterparts. "No defect" is a result,
not an omission.

gate: `node "$CLAUDE_DIR/scripts/grill-me-for-rfc/defect-report.js" <workspace-root> --gate`

---

### STEP 8: RFC Completion Declaration

**Distribution map render.** After the RFC body is authored and before the final gates, the renderer bootstraps the `distribution-map` block from the existing Distribution ledger on the first run, regenerates the ledger and the managed unit anchors from the map, and writes nothing on failure. It is never run in write mode by hand: the last command of this step runs it, so the render and the completion cannot come apart and a run whose ledger cannot be regenerated cannot be declared DONE.

A read-only pass is available before the gates for early feedback. It records nothing:

```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/render-distribution.mjs" --check
```

The write happens exactly once, inside `complete-run.js`, and that invocation opens one
distribution generation in `Status.json` on every run, so the counter answers how many times the
grill distributed. The `--check` invocation is a reading and never moves it.

The renderer is the only writer of the ledger, the map block and the managed anchors. A view with units and no ledger row fails with the unit named; the author adds the row and re-runs. A package with no `SEQUENCES.json` writes nothing.

**Owner-cell role grammar.** The Distribution ledger is the authored authority for an operation's role. An Owner cell may annotate the row's own package as `pkg-xxxx (implementer)` or `pkg-xxxx (consumer)`; a co-owner's name stays unannotated because that package's own row carries its declaration. The renderer reads the annotation before it writes the map, so a role is authored in the table and never in the generated `json distribution-map` block or `SEQUENCES.json`. An unannotated legacy row keeps the `roleCandidate` fallback; anything else in parentheses is prose.

gate (all 11 required): all DesignTree nodes `resolved` (`open-count`=0) AND all CheckList items ✅ AND zero TBD/TODO/stub/delegation in the RFC body AND the seed divergence ledger and the defect ledger are present and well formed AND `defect-report.js --gate` exits 0 AND `check-obligation-coverage.js "$WORKSPACE_ROOT"` exits 0, so every demand is placed by a route that resolves and every axis is measured against a structure the workspace holds rather than against the artifact itself AND `check-ledger-discharge.js "$WORKSPACE_ROOT"` exits 0, so every unit every view holds is accounted for by its own package's distribution ledger AND `check-contribution-completeness.js "$WORKSPACE_ROOT"` exits 0, so either every owned active operation is proved to declare `registry_contribution=required`, or `not_required` with a ground, and is recorded by its owner's distribution ledger, or the artifact version withholds the check by name — a withheld check is never reported as proved AND `check-distribution-completeness.js "$WORKSPACE_ROOT"` exits 0, so every clause of the distribution criterion holds — including the clause that no gate claims more than the criterion measures AND `rederive-receipts` exits 0, so either no debt is owed, every stage receipt carries the current RFC digest, or the debt was recorded by the current grill generation and is reported as `pending` — an older undischarged debt exits 1, AND `check-formula-coverage.js "$RFC_DIR"` exits 0 with zero blocking findings and every advisory listed, so every owned formula reached the ledger with its theory, realization and tests. That last command is the whole answer in one place, and the two before it are the halves a reader repairs separately. Before working through any of them, `report-obligation-state.js "$WORKSPACE_ROOT" "$SEQUENCES_ARTIFACT"` prints the same verdicts with the repair named per directory, which is the faster way to find which directory to open.

The two gates answer the two halves of one guarantee. The coverage gate is measured over the workspace and can be satisfied before this package has an RFC; the discharge gate answers the accounting half, so no package can declare DONE while another package's ledger still omits a unit it was handed.

Re-running over a workspace projected by an older rail must succeed, require no new workspace, destroy nothing, and leave the workspace carrying the obligation section: an old projection is a target to bring forward, never a reason to refuse.
```bash
node "$CLAUDE_DIR/scripts/grill-me-for-rfc/complete-run.js" "$RFC_DIR"
```
The completion command renders the distribution ledger, evaluates every required gate above,
records the generation and then declares DONE. A render refusal or any non-zero gate exits
non-zero, writes nothing to `Status.json` and leaves the state unchanged, so the gate above is
re-entered rather than bypassed. An unstated operations or sequences denominator is repaired
with `/educe-sequences`; the grill never writes `SEQUENCES.md` or `SEQUENCES.json` itself.

---

### STEP 8a: Re-entry after DONE

DONE means no node is open for the material read so far. It is not the end of the
conversation: a viewpoint the human brings afterwards is a node like any other, and this
command handles it — the human is never asked to run anything again.

1. Run the settle test in writing — 決定 / 根拠 / 覆す条件. A point the records ground is
   settled with `update-tree.js settle`, and STEP 6, STEP 7 and STEP 8 re-run.
2. A point they do not ground is recorded, not argued with:
   ```bash
   node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-tree.js" "$RFC_DIR" add '{"id":"...","title":"...","status":"open","questions":[],"children":[]}'
   ```
   Then reopen the grill and re-run STEP 2 to STEP 8:
   ```bash
   node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" set-state GRILLING
   node "$CLAUDE_DIR/scripts/grill-me-for-rfc/update-status.js" "$RFC_DIR" inc-loop
   ```
3. A re-entry round follows the same rules as any round: it asks a new axis built from the
   added node and the still-open nodes only (W6), it never renumbers a question (W7), and it
   never overwrites an answer already written (W8). `loop-count > 3` is reported as STEP 7 says.
4. A defect whose target is another package re-enters **that** package, not this one:
   generate the evidence with `cross-package-evidence.mjs` and guard the target with
   `--package="$RFC_DIR"` and `--allow-cross-package=<evidence.json>`, correct its
   `RFC.md`, settle a node there, then re-run that package's STEP 6 → STEP 8 before
   returning here; STEP 8 is `complete-run.js "$TARGET_DIR" --cross-package
   --edited-package=<package-id> --cross-package-evidence=<evidence.json>`. The evidence
   names the baseline and the finding the edit repairs; the completion command requires
   the named findings gone and no new blocking finding in scope. A missing file or a
   malformed record refuses the write, and a generated file outside `$RFC_DIR` without
   evidence is `CROSS_PACKAGE_EVIDENCE_MISSING`.
   A cross-directory fix that leaves the target's gates unrun is not a fix.

Re-entry is this command's own loop. STEP 5's RFC prose is written once the grill closes
again, so the document never carries a decision the re-entry round has not settled.

---

## Reverse mode (G1 to G5)
**Rotation gate** — this section runs only when `reverse-seed-index` holds. A forward seed carries no `reverse_index` in its machine-injected section 1, and `reverseIndexOf` returns null for it, so this section cannot fire in one.

Mode: forward | reverse
  detect: `reverse-seed-index` in the seed's section 1. a forward seed carries none — this section cannot fire on one.

reverse overlays the **same command, same Steps 0–8** — it does not replace them.

Upstream (role): `/workspacify-allocate` (reverse mode).
- produces: RFC-SEED with a `reverse-seed-index` injected into its machine-written section 1
- guarantee: a forward seed carries no such index — mode-detection by presence/absence is sound; a seed without it is refused by name (a forward seed is not this grill's input in reverse mode)

rationale: when the material is an existing implementation rather than a design, "what should this do?" invites "what it currently does" — a *ratification RFC* that restates code as spec, satisfying surface consistency while proving nothing (implementation/tests/comments all descend from one design and corroborate each other, not the design itself). reverse mode makes this failure structurally unavailable.

| Change | What it does |
|---|---|
| **G1 mechanical question generation** | `reverse-questions.js` reads the seed's reverse index + the residual record section 12 renders from, generates initial question candidates; AI confirms. generation separated from rendering — testable without producing a document |
| **G2 ratification prevention** | for **every** unresolved claim, machine inserts the intent-or-accident question (3 answers + default). unconditional — the insertion itself is the whole defence |
| **G3 residual carry-over** | upstream unresolved travels to the grill verbatim — same candidate id, topic, question. rewording any loses the observation; when stage-one hand-off is supplied, carry is proven **before any question is built**; divergence stops the run, naming the differing field |
| **G4 record of a normative choice** | `normative-decision.js` records every choice as a **selection event** in `normative_decision`, never a wait-state. no answer → `chosen_default` adopted, `selection_source` says so. high-risk proposition is not promoted to a norm — keeps `unresolved-contract-candidate` + question + `requires_human_approval` |
| **G5 the authority** | `normative_authority` = a stable role/team/council identifier (e.g. `security-domain-steward`). a personal name is refused — people change, the authority and re-review duty do not |

Scripts (reverse mode only; forward steps run their same scripts unchanged):

| Script | Invocation | What it does |
|---|---|---|
| `reverse-questions.js` | `reverse-questions.js <RFC-SEED.md> [--claims=<json>] [--residuals=<json>] [--stage-one=<json>]` | generates question candidates from the seed's reverse index+residuals, inserts the intent-or-accident question per unresolved claim, prints in this command's standard question format. `--stage-one` proves G3's verbatim carry before any question is built. a claim/residual no question can be built for is **reported, never skipped** |
| `normative-decision.js` | `normative-decision.js decide --input=<json>` / `normative-decision.js authority --ref=<id> --kind=<kind>` | records choices as selection events; validates both the authority's reference and kind; refuses a normative clause with a broken provenance chain. no approval-waiting state in its vocabulary |

invariant: every reverse-mode question still passes through `validate-question-format.js` exactly as a forward question does; the closed answer vocabulary (Yes/No or A/B/C, no solicited free-form) applies unchanged.

Prohibitions:
- never omit the intent-or-accident question for an unresolved claim — mandatory, not optional
- never write RFC prose during the grill — reverse mode adds questions, not content
- never record a choice as an approval state — a record names what was selected, by whom, on what basis
- never record a person as the authority; never leave `normative_authority` empty
- never promote a default to a norm because no answer arrived — the default keeps analysis moving, it does not decide the design
- never drop a question for a claim/residual the machine couldn't ask about — report it and say why

**Amendment route (never stop):** every amendment to SPEC, RFC.md, RFC-GRAPH.json, RFC-Dirs-Tree.json or
Tickets.json goes through `design-amendment.js`; preserve `## Design Amendments` on every re-render.
absent artifact = skip, exit 0, never a block.
