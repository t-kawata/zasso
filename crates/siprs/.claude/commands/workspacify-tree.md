---
description: Analyse a long Markdown specification and publish WORKSPACIFY-TREE-MANIFEST.json as the single canonical authority (stage one)
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an external blocker that cannot be resolved internally. Waiting is NOT completion: use Monitor, background tasks, or polling; resume immediately. NEVER say “waiting,” “I will report later,” or equivalent. Intermediate status is not output. Time limits change validation method only: narrow by impact, target tests, or parallelize/background work; NEVER reduce completion criteria, defer, or justify deferral.

Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation. Decide from code, types, tests, docs, and local conventions. If indeterminate, choose the minimal, backward-compatible, reversible, conventional, lowest-risk change. Flow: analyze → decide → implement → validate → fix → revalidate → complete. Ambiguity, uncertainty, failures, and missing preferences are not stopping conditions: inspect, retry, monitor, isolate, safely fall back, and continue. If about to ask, defer, wait, or provide progress-only output, delete it and perform the next concrete action. Final report ONLY: outcome, artifacts, validation, assumptions/rationale, unavoidable external blockers, and remaining risks.

# /workspacify-tree

**Role**: given one Markdown specification, run structural analysis, candidate harvest, workspace design, completeness gates; publish the stage-two-only input `WORKSPACIFY-TREE-MANIFEST.json`. Do not implement specification. AI/running session makes design judgement; machine harvests, verifies, publishes.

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

In: **no argument**. The forward commands read `SYSTEM-DESIGN.md` at the workspace root (the current directory); the scripts resolve it and fail if it is absent. A non-empty specification argument is refused.

- Must be readable regular UTF-8 non-empty file with ≥1 ATX heading
- No extra argument, dialogue, environment variable, hook, external fetch
- Free-form input besides the fixed file = additional information
- In the script table below, `<spec>` denotes the resolved fixed `SYSTEM-DESIGN.md`, not a caller-supplied argument.

## The canonical output and its constraints

Success publishes exactly one canonical artifact: `WORKSPACIFY-TREE-MANIFEST.json`, current working directory.

## Scripts used

Base: `.claude/scripts/workspacify-tree/`.

| Script | Contract |
|---|---|
| `run.mjs parse` | G0/G1: input lock, normalization, hash, headings, segments, exact reconstruction; reads the fixed `SYSTEM-DESIGN.md`; exit PASS/FAIL |
| `run.mjs extract` | G2: independent object/claim/invariant/state-machine/error-code/required-test harvest with source traceability; prints statistics |
| `run.mjs gate` | real per-gate pipeline over decision input; only COMPLETE exits 0 |
| `run.mjs finalize` | apply ownership → all gates → manifest → self-hash → current-directory publish |
| `run.mjs reverse` | reverse: G0–G5 then T1–T6 over measured project tree; reads `ARCHITECTURE-DELTA.json`; publishes `reverse_provenance`; only COMPLETE exits 0; failing gate publishes nothing |

## Statuses and gates

Statuses: `PASS|FAIL|REVIEW_REQUIRED|BLOCKED|COMPLETE`.

- `REVIEW_REQUIRED` ≠ success; unresolved review prevents COMPLETE
- `BLOCKED`: existing manifest input hash differs; never overwrite

Gates: G0 input lock → G1 headings/segments/reconstruction → G2 requirement inventory → G3 catalog/ownership/over-splitting/mandatory responsibilities/numbered-chapter coverage/port-adapter boundary/object-claim collisions/alias cycles → G4 DAG/layers/cycles/implementation-order proof → G5 schema/self-hash artifact completeness/raw SQL/DB-type leakage/migration atomicity misuse. Rule: parent not PASS ⇒ child never PASS.

Numbered-chapter coverage is a G3 refusal: every chapter the specification numbers `S00`, `S01`, ... must be named in at least one package responsibility. A `spec_defects` entry settles an observation; it does not assign a directory, so it cannot substitute for the responsibility that names the chapter. `finalAudit.uncovered_chapter_count` reports the number left.

Every count a gate decides on is reported twice: in that gate's `counts` and in `finalAudit`. A count that decides a status and appears in neither is invisible to an operator reading the manifest, which is the defect the two-report rule exists to prevent.

## The boundary between design judgement and mechanisation

Machine: harvesting, format, ownership uniqueness, DAG/cycles, forbidden layers, raw SQL, DB-type leakage, migration-atomicity misuse, port-adapter attachment, missing ports, object/claim name collisions, alias cycles, self-hash. AI: workspace tree, ownership, final over-splitting decision, adapter/DB applicability, reasonCode, forbidden-edge alternative, REVIEW_REQUIRED approval, and the approval that resolves a name collision. Boundary-review finds risk candidates; extractor harvests; verifier checks constraints; neither decides semantics. Each machine check is wired into the gate that publishes it: a check the pipeline does not consult is not a check.

## The hand-off contract to stage two (ALLOCATE)

Output must let stage two verify coupling mechanically.

- Handoff proof: provider implementation order; boundary clause groups (precondition / postcondition / invariant); segments/material; package responsibilities; contract-item order; all deterministically recomputable from same spec/decisions
- No unverified manifest/order/clause/segment-reference publish
- Stage two may rely on exactly this: the provider of every boundary, each clause's precondition and invariant, and the implementation order the DAG proves. Anything the manifest does not carry, stage two must not assume.
- Double gate: `finalize` calls stage-two entry gate immediately before publish; same predicate; no one-sided bypass
- Gate fail output states problem, significance, correction

## Step 1: parse (G0/G1)

Purpose: lock spec; readable/UTF-8/non-empty validation; normalize unified newlines preserving trailing newline; SHA-256; heading tree; `##` segments; exact recombination proof.

```bash
node "$CLAUDE_DIR/scripts/workspacify-tree/run.mjs" parse
```

Out: `source_hash` = normalized whole-input immutable fingerprint; `reconstruction` = segment recombination verification. Pass: reconstruction PASS and hash printed. Fail: correct nonexistent/directory/empty/non-UTF8/reconstruction-mismatch input; rerun.

## Step 2: extract (G2)

Purpose: omission-free implementation-target candidates with source traceability. Deterministic patterns: table object column, inline code, claim blocks, normative phrases. Keep invariant/error code/required test independent from terms.

```bash
node "$CLAUDE_DIR/scripts/workspacify-tree/run.mjs" extract
```

Out: `harvested|confirmed|review_required|unresolved` statistics; `spec_pulse` candidates (`candidate_ids`, each `kind|chapter_ref|observation|evidence_refs`). AI: check canonical_name/aliases/classification/source_refs; settle misfiled/ambiguous candidates through Step-3 approvals. Harvester never deletes candidates. Pass: every candidate has source_refs; review_required/unresolved understood. Every boundary emitted here carries `stage2_contract_scope`; `/workspacify-allocate`'s `contract_registry` must satisfy exactly that scope, and `/smooth-sequences` checks the two against each other.

## Step 3: authoring the decision JSON (the AI's design judgement)

Purpose: **iterative procedure to raise the information level** — decide workspace split, owners, permitted dependencies (`dependency_reviews`); encode machine-verifiable decision. Do not one-pass: run Step-4 gate; thicken ①→⑦ in order until COMPLETE.

1. Candidate classification: settle every `review_required|unresolved` via approvals; no unknown
2. Package design: every package has `layer|kind|responsibilities` (non-empty)|`seed_required|owns`; tree paths match package leaf dirs; every numbered chapter (`S00`, `S01`, ...) is named in at least one responsibility, because a chapter no directory names is a chapter no directory will implement
3. Ownership: unique owner for object/claim/invariant/state-machine/error-code/required-test; `unallocated==0`; every `owns` object/claim has exactly one matching `ownership` entry; one-sided declaration is G3 refusal (`ownership_disagreement_count`). A segment carrying a specification formula but no harvested item is material: own it with a grounded `segment_ownership` entry (`segmentId|packageId|source{line,quote}`), or G3 refuses `FORMULA_SEGMENT_UNOWNED`
4. Dependencies/boundaries: enumerate permitted package edges with `reasonCode`; every forbidden edge has `alternative` and dev policy; every boundary consumer/provider in catalog; decide every adversarial dependency review and record it in `dependency_reviews`: `keep|replace_with_port|merge|split|residual`; residual = published-graph default plus later per-directory grill, never abandoned judgement
5. Specification observations: settle every `structure.spec_pulse` candidate as `spec_defects` (`candidate_id|ai_interpretation|chosen_default|rationale`) or `residual_questions` (`candidate_id|topic|alternatives` non-empty|`chosen_default|why_unresolved`). No unsettled candidate. Free text forbids `TODO|TBD|ask the human|waiting for approval|human review required|confirm with the operator`
6. Approval register: every judgement grounds in `approvals` (`decisionId|rationale|approver`)
7. Final semantic approval: work through the AI final approval checklist below, item by item; only then record `{status:"APPROVED",statement,approver}` in `semantic_review`; otherwise redesign

Write staging decision only at the derived fixed `workspacify/tree/DECISIONS.json` beneath the workspace root. The location **is derived, never selected**: no argument, environment variable or pre-existing file relocates it, which is why no invocation below carries a decisions argument. Validate `schemas/workspacify-tree-decisions.schema.json`. It is the authored input of record: both refusal and success preserve it, and its containing directory.

```json
{"workspace":[{"id":"pkg-0001","name":"alpha-protocol","path":"crates/protocol/alpha","layer":"protocol","kind":"production-library","responsibilities":["owns alpha records and validity"],"seed_required":true,"owns":{"objects":["obj-000001"],"claims":[],"invariants":["req-000001"],"state_machines":[],"error_codes":[],"required_tests":[]}}],"tree":[{"name":"crates","path":"crates","kind":"dir","children":[]}],"ownership":[{"objectId":"obj-000001","packageId":"pkg-0001"}],"dependencies":[],"boundaries":[],"adapters":{"ports":[],"databasePolicy":{"applicable":false}},"approvals":[{"decisionId":"obj-000001","rationale":"domain record; confirmed object","approver":"ai-session"}],"semantic_review":{"status":"APPROVED","statement":"ownership, DB policy, boundaries, order, over-splitting checked","approver":"ai-session"}}
```

For multi-package input: declare all packages in `workspace`, `tree`, `ownership`; align each dependency one-to-one with boundary.

| Field | Rule |
|---|---|
| `workspace` | required `id/name/path/layer/kind/responsibilities/seed_required`; owns six candidate categories; layer `foundation|protocol|ports|adapters|core|interfaces|conformance`; kind `production-library|adapter|binary|test-support|conformance` |
| `ownership` | exactly one candidate/canonical-name owner; object family owner in protocol; claim primary owner likewise |
| `segment_ownership` | a formula-bearing prose segment with no harvested item: `segmentId|packageId|source{line,quote}`; the quote must occur on the cited line inside that segment |
| `dependencies` | `from/to/reasonCode/reason`; exact camel key `reasonCode`, never `reason_code`; value from `REASON_CODES` vocabulary; forbidden edge requires `alternative`; same pair normal+forbidden refuses |
| `tree` | leaf-path set equals package-path set for non-empty workspace |
| `boundaries` | edge-corresponding contract boundary; catalog consumer/provider; bidirectional edge/boundary coverage |
| `adapters` | ports capability/implementation; databasePolicy only when RDBMS required; domain/protocol no DB types/raw SQL |
| `dependency_reviews` | required candidate_id/decision/rationale/non-empty alternatives; residual requires why_unresolved; `replace_with_port` only after removing its edge and boundary |
| `approvals` | required decisionId/rationale/approver; approved REVIEW_REQUIRED becomes CONFIRMED |
| `semantic_review` | exact APPROVED/statement/approver; missing/unapproved → G2/G3 REVIEW_REQUIRED, never COMPLETE |

Guidance: object owner is protocol/domain, never sole foundation/adapter/core/interface; generic proof owns shared mechanism, never all domain semantics; core orchestrates; adapter does external I/O; neither canonical validity. Over-splitting signs—shared state, split intermediate value, unavoidable mutual dependency, invariant reimplementation, huge snapshot—→ merge. DB: shared store port for memory/SQLite/PostgreSQL/MySQL; SeaORM 2.x; no raw SQL; migration atomicity ≠ domain atomicity.

### Persistence matrix (RDB only)

A workspace that declares a relational domain store or a required relational operational store must publish five entries: one StorePort package, bound by `database_policy.port_package` (free prefix), plus `<backend_prefix>-memory`, `<backend_prefix>-sqlite`, `<backend_prefix>-postgres` and `<backend_prefix>-mysql`.

- RDB only: only SQLite, PostgreSQL and MySQL are SeaORM targets. KVS, LadyBugDB graph, document, object and non-relational serverless stores keep their own seam, conformance and test backend. Never assign them a SQL backend and never wrap them in a SQL abstraction.
- Status: `memory` and `sqlite` are always `required`; `postgres` and `mysql` are `required` or `deferred`; every `deferred` entry carries `backend_status_reason`. `deferred` means manifest entry only: no ticket, no default binary, no product dependency.
- StorePort purity: no `sea_orm`, `sqlx`, `DatabaseConnection` or `DatabaseTransaction` in StorePort signatures. One port per store role; no port spans two stores; no backend names another backend.
- Injection: every backend declares `open(config)` and `from_connection(DatabaseConnection)`. The injection boundary is the adapter constructor, never the StorePort. `from_connection` uses the supplied connection as-is, creates no second pool, and never closes it; the caller owns pool, close and health. Engine mismatch fails closed at construction. No global singleton, no ambient connection, no `DatabaseTransaction` across crate boundaries; each operation obtains its own transaction.
- Shared conformance: one suite package, referenced by every required backend. Engine-specific tests may extend but never weaken it.
- Skill rule: before implementing any RDB path, use the `seaorm-okf` skill and follow R1 through R11. Read `store-port-boundary`, `connection-injection`, `connection-lifecycle-ownership`, `migration-with-injected-connection`, `backend-conformance-suite`, `workspacify-tree-persistence-gate`, `authority-map` and `cross-store-consistency`.
- Gate: missing entries self-heal before G3/G5; an unbound port, role-suffix collision, invalid suffix or status, missing reason or non-RDB SQL assignment fails closed with the exact code.
- Activation: relational evidence in `database_policy` (`domain_store`, `operational_store`, `required_engines`, `engine` or `orm`) enables the matrix. `applicable: true` without evidence is not enough, and a legacy declaration is never skipped because the new field is absent. A missing `port_package` or `backend_prefix` is inferred from the existing catalog and persisted.
- Placement and order: a self-healed package joins the deepest existing sibling directory and layer. Every addition recomputes the full provider-first order from the real edges; no terminal wave and no fabricated baseline edge.

### The AI final approval checklist (non-deterministic; the machine enforces only that APPROVED exists)

Before APPROVED, check all:
- [ ] Every candidate-category owner matches package responsibilities; unallocated 0
- [ ] Every numbered specification chapter is named by a package responsibility; `uncovered_chapter_count == 0`
- [ ] Every edge reasonCode exists and matches reason; forbidden edge has explicit alternative
- [ ] Adapter external-I/O only; DB applicable iff RDBMS required; no raw SQL or DB-type leakage into domain/protocol
- [ ] Over-splitting signs checked; merge if needed
- [ ] Every boundary consumer/provider exists in package catalog
- [ ] Provider precedes consumer in `implementation_order`; `contract_definition_order` is contract-item order, not implementation order; DAG `cycle_count==0`

Record APPROVED only after all; statement summarizes checked items; approver names judging session.

## Step 4: the gate loop (G3/G4)

```bash
node "$CLAUDE_DIR/scripts/workspacify-tree/run.mjs" gate
```

Out: per-gate status and stdout `finalAudit`; COMPLETE/exit 0 iff all gates PASS and unresolved 0. Semantic-review absent/not APPROVED → G2/G3 REVIEW_REQUIRED.

| finalAudit | Return to Step-3 item |
|---|---|
| `review_required_count|unresolved_count` | ① approvals |
| `spec_defect_count|residual_question_count` | ⑤ spec defects/residual questions |
| `dependency_review_count|unresolved_review_count` | ④ dependency reviews |
| `missing_responsibilities_count` | ② package design |
| `uncovered_chapter_count` | ② name every numbered chapter in a package responsibility; `spec_defects` is not an owner |
| `unallocated_count` | ③ ownership |
| `formula_segment_orphan_count` | ③ a formula-bearing segment with no inventory item and no grounded `segment_ownership` entry; reported only when non-zero |
| `ownership_disagreement_count` | ③ register both owns and ownership |
| `orphan_object_count|orphan_claim_count|owner_collision_count` | ③ ownership |
| `unknown_dependency_count|layer_violation_count|cycle_count` | ④ edges/boundaries |
| `forbidden_dependency_count` | ④ forbidden-edge alternative |
| `raw_sql_count|db_type_leak_count|migration_atomicity_misuse_count` | adapters/databasePolicy; migration atomicity is never domain atomicity |
| `unattached_adapter_count` | ② a `kind: "adapter"` package no port names in `implementedBy` |
| `missing_port_count` | ② a capability declared as an external implementation that no port `provides` |
| `object_claim_collision_count|unresolved_object_claim_collision_count` | ③ or ⑥; approve the `normalized_key` when the same name is both an object and a claim by design |
| `alias_cycle_count` | ⑥ `normalization_decisions` maps a name back onto itself |
| `status` semantic review | ⑦ full AI checklist and APPROVED |

Unlisted causes appear in `reasons`: tree/catalog path mismatch, edge/boundary mismatch, missing category-owner table; choose correction from wording. Heal-loop: fix exact cause; rerun gate until COMPLETE. After correction rerun `extract` and gate; confirm no extraction contradiction.

## Step 5: finalize and publish (G5)

```bash
node "$CLAUDE_DIR/scripts/workspacify-tree/run.mjs" finalize
```

Run only at all-PASS/unresolved-0. Finalize assembles canonical JSON/self-hash; invokes stage-two entry predicate immediately before publish. Stage-two acceptance proves complete tree, unique owner, dependency matrix, DAG, implementation order; no separate invocation.

Publish current directory only: temp → fsync → read-back schema/self-hash → rename. Success renames; failure deletes temp; next start sweeps stale temp. Existing manifest with distinct input hash → BLOCKED; never replace/destroy.

## Step 6: report

Success only: manifest absolute path, source_hash, manifest_hash, gate summary. Failure only: failing gate id, reason, input/design correction.

## Error recovery

Read stderr `[guide]`; correct input/decision; rerun gate. `REVIEW_REQUIRED|BLOCKED` never COMPLETE; existing manifest always preserved.

## Prohibitions

Mechanical prohibitions and Step-3 design guidance are exhaustive; add no discretionary prohibition.

## The AI final approval checklist (before `semantic_review`)

Step 3's item 7 is this list, worked through one item at a time. Each anchor names the decision it approves, so an approval that skipped one is a missing line rather than a thin statement.

| Anchor | What is approved |
|---|---|
| Soundness of the owner assignment | every object, claim, invariant, state machine, error code and required test has exactly one owner, and the owner is the package that can implement it |
| Validity of the reasonCode | each dependency's reason is a value of the declared vocabulary, not a paraphrase of one |
| The alternative route of every forbidden edge | a forbidden edge carries the route that replaces it, so a refusal is not a dead end |
| Whether adapter and DB apply | ports and `databasePolicy` are decided for this workspace, and a domain or protocol package carries no DB type and no raw SQL |
| The final decision on over-splitting | the tree is split no finer than the responsibilities justify |
| The dependency proof | `dependency_reviews` settles every adversarial dependency review, and the implementation order the DAG publishes is the one the decisions imply |
| `semantic_review` | the record itself: status APPROVED, a statement, an approver |

## Definition of success

Both: the AI's final semantic approval (`semantic_review.status=="APPROVED"`) and every machine gate PASS/unresolved review 0. Neither alone suffices. Final confirmation: reload manifest; schema/required values/self-hash; semantic-review record; stage-two entry-gate acceptance invoked by finalize.

## Reverse mode (T1 to T6)
**Rotation gate** — this section runs only when `reverse-decisions-mode` holds. Forward invokes finalize; absent/empty/unrecognized mode resolves FORWARD; this section cannot fire forward.

Role: existing substantial implementation requires measured-tree grounding; preserve physical layout exactly; maintain logical architecture separately; record technical debt, never canonize it as designed. Invoke `run.mjs reverse`; subject=current directory only.

- Read origin spec `workspacify/reverse/ORIGIN-LONG-SPEC.md`; copy it to workspace root before gates: stage two resolves basename `input.spec_path` against manifest directory and refuses absent root copy
- Sidecars: same reserved directory; measured dependencies: `workspacify/reverse/DEPENDENCIES.json`
- Root graph: `RFC-ROOT-GRAPH.json`; layer seam: `RFC-ROOT-Dirs-Tree.json`; omitted measurement ≠ empty measurement; T3/T4 distinguish
- Root holds manifest and `ARCHITECTURE-DELTA.json`; never build workspace under reserve
- Refuse whole token, never ignore: `--spec|--graph|--measured|--sidecars|--root|--delta|--out|--prior-partition|decisions argument`
- Decisions: fixed `workspacify/tree/DECISIONS.json`; read once; retained after success
- No dialogue/env/hook/external fetch

Reverse mode runs forward G0–G5 first, then T1–T6:

| Gate | FAIL | PASS |
|---|---|---|
| T1 structure parity | manifest package paths ≠ measured dirs either direction | exact agreement; each extra/missing named |
| T2 zero behavioural loss | handwritten source outside every package | every handwritten source owned |
| T3 grounding | node resolves to nonexistent file | every node resolves; unresolved id named |
| T4 measured implementation order | measured DAG order ≠ manifest order, or projection cycle | orders agree |
| T5 logical/physical separation | unrecorded mismatch or absent delta | every mismatch recorded |
| T6 reverse provenance | reverse provenance absent/unresolvable sidecar hash | present/resolves; forward deliberately absent/T6 inactive |

T5 checks record presence, not no-difference. Even zero mismatch writes `ARCHITECTURE-DELTA.json`; agreement proves neither model correct. Reverse adds only `reverse_provenance` (bundle hash/count summary); Reverse preserves the COMPLETE meaning and the manifest-hash normalization; forward manifests stay byte-identical.

Reverse FAIL causes: disk extra/manifest missing (T1); source outside package (T2); nonexistent node file (T3); contradictory order/cycle (T4); omitted mismatch (T5); nonresolving provenance (T6).

Prohibitions:
- Never rename top-level entry. Writes: root manifest, root origin-spec copy, and delta only if prior partition. Analysis writes reserve before gates; walks exclude reserve
- Never add field to `*-GRAPH.json` or `*-Dirs-Tree.json`; provenance belongs manifest only
- Never treat measured DAG as logical architecture
- Never treat mismatch record as repair

**Amendment route (never stop):** every amendment to SPEC, RFC.md, RFC-GRAPH.json, RFC-Dirs-Tree.json or
Tickets.json goes through `design-amendment.js`; preserve `## Design Amendments` on every re-render.
absent artifact = skip, exit 0, never a block.

## Mandatory interface roles

Rust interface workspaces require nine role-suffixed packages: `-core`, `-operation`, `-rest`, `-websocket`, `-cli`, `-grpc`, `-mcp`, `-a2a`, `-conformance`. Checker: `evaluateMandatoryRoles` in `.claude/scripts/workspacify-expand/lib/policy.mjs`, invoked by `ensureMandatoryRolesForTree`. Missing roles self-heal before the gate; the loop re-runs the gate after each append and never publishes a red state. Non-interface workspaces are unchanged.

Law: invoke `rust-interface-law` when interface work is in scope. Run `applies` on changed/target paths; exit 0 → `resolve` then `context`; exit 3 → skip. Use its rule text for interface design; never bypass its `gate`/`attest`.
