---
description: Build or update a complete *-law skill from English Markdown sources; verify with the canonical verifier in dev and installed modes; install.
argument-hint: "<skill-name> <source-doc>... | <skill-name>=<source-doc>... | update <skill-name> <revision-doc>"
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an external blocker that cannot be resolved internally. Waiting is NOT completion: use Monitor, background tasks, or polling; resume immediately. NEVER say “waiting,” “I will report later,” or equivalent. Intermediate status is not output. Time limits change validation method only: narrow by impact, target tests, or parallelize/background work; NEVER reduce completion criteria, defer, or justify deferral.

Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation. Decide from code, types, tests, docs, and local conventions. If indeterminate, choose the minimal, backward-compatible, reversible, conventional, lowest-risk change. Flow: analyze → decide → implement → validate → fix → revalidate → complete. Ambiguity, uncertainty, failures, and missing preferences are not stopping conditions: inspect, retry, monitor, isolate, safely fall back, and continue. If about to ask, defer, wait, or provide progress-only output, delete it and perform the next concrete action. Final report ONLY: outcome, artifacts, validation, assumptions/rationale, unavoidable external blockers, and remaining risks.

# /build-law-skill

Role: build verified `*-law` skills from English Markdown. Derive profile, registry, source set, aliases, ledgers, OKF, runtime, tests, bundle, installer, integration. Canonical verifier decides completion in dev and installed modes. Never install unverified.

## Path Anchor

Run once:

```bash
printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"
```

Record the printed path as `CLAUDE_DIR`. Use that literal path below. Do not run `git rev-parse` again.

- `REPO_ROOT="${CLAUDE_DIR%/.claude}"`.
- `SKILL_DIR="$CLAUDE_DIR/skills/<name>-law"` — fixed. No other project `.claude`. No exception. `$CLAUDE_DIR` absent → stop.
- `ALIAS_PATH="$CLAUDE_DIR/skills/<name>-law.path-alias.json"` — outside the skill tree.
- `STAGING_DIR="$REPO_ROOT/target/law-build/<name>"`; `LAW_OUT="$REPO_ROOT/target/law"`.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

## Reference Exemplars

The repository installs `rust-interface-law` at `.claude/skills/rust-interface-law`.
It is the reference quality bar for every generated `*-law` skill. Read its
`SKILL.md`, `source/` ledgers, `okf/`, `dist/skill.mjs`, and verification
reports before Step 0. Reproduce its structure and evidence discipline; do not
copy its rules, source text, or acceptance set.

The exemplar proves these properties, and this command must reproduce them:

- every rule page is reachable with requirement, verification, enforcement, and source;
- every frontier action command is executable as printed;
- `implementation-check` prints one evidence row per finding;
- the conformance obligation list covers every rule in the registry;
- `PRE-OKF-ORIGINAL.md` keeps the build input beside the OKF form.

The exemplar is never a source, fixture, or acceptance target. The acceptance
set remains the invocation's source set.

## Arguments

- `<skill-name> <source-doc> [<source-doc> ...]` — one skill; every remaining argument is a source.
- `<skill-name>=<source-doc> [<skill-name>=<source-doc> ...]` — one or more skills; repeated name adds a source.
- Optional free-form block: the first blank line ends the source list; every following line is the instruction candidate. At most one skill per invocation when the block is present.
- `update <skill-name> <revision-doc>` — opt-in update subroute; the document is the update input and the installed skill is the baseline. The update form is exclusive; no flags.
- Mixing forms → rejected as `INVALID_ARGUMENT`. Empty argument → `INVALID_ARGUMENT`.
- No flags in the source list. Hyphen-leading source argument → `INVALID_ARGUMENT`.
- Source repository-relative. Absolute accepted only inside repository; manifest stores alias.
- Name matches `^[a-z][a-z0-9-]*-law$`.

## Invariants

- Positional only; no flag branch.
- Sources read-only; writes only under `STAGING_DIR`, `SKILL_DIR`, `ALIAS_PATH`, `LAW_OUT`.
- Canonical verifier: check_set_version 3; every dev-required check `machine_verified` is the only pass.
- Generated skill carries input ledger, alias map, redaction review, normative inventory, delivery coverage, rule-concept map, concept body hash, `source/source-view.md`, `source/source.baseline.md`.
- Generated skill carries `PRE-OKF-ORIGINAL.md` at its root and `source/pre-okf-original.json`. The original is the LF-normalized primary build input: `--package-path` when present, else the first source; multiple sources without a package path are concatenated in manifest order with `<!-- pre-okf-source: <alias> -->` separators. The ledger records the source alias or ordered aliases, `sha256`, and `bytes`.
- `PRE-OKF-ORIGINAL.md` is the unredacted build input. It is outside `okf/` and `source/`, is never a manifest file, and is exempt from redaction and generic-boundary scans. Every generated artifact remains redacted.
- Every emitted frontier action command is executable as printed. `template` takes `--interface` and `--unit`, never `--rule`; the action is omitted when the rule has no interface template.
- `implementation-check` renders one evidence row per finding; a finding count without its rows is incomplete evidence.
- The conformance obligation list covers every rule in the registry; a rule range that stops before the last rule is a defect.
- `$LAW_OUT/law-builds.json` contains one non-empty build entry per built skill with `check_set_version`, dev and installed closures, installed SHA, and integration status.
- No install before verification; failed verification leaves existing skill untouched.
- Exact generated-skill CLI only in `SKILL.md`.
- Source generation reads `docs/archive/IMPLEMENTATION-SPEC/EXPERT-REVIEW-PACKAGE.md` as the primary input (`--package-path`); split documents and the registry are reconciliation inputs. `source/coverage-v3.json` proves every heading and rule row is mapped.
- `SKILL.md` carries a `## Traversal Contract` section generated from `okf-core/traversal-protocol.md`: the envelope fields, the `stop|expand|back` table, `stop_when`, `must_run`, `if_back`, and the rule that an absent id exits 2.
- The generated `SKILL.md` documents the Markdown view only: Page, Coverage, Frontier, and Decision, each with a one-line description, lossless and never truncated. It does not name a JSON output mode.
- The JSON envelope is the verification contract: tests and verifiers pass `--format json`; the AI-facing manual stays Markdown-only.
- Free-form trigger: if the block describes a specific-case trigger, the AI authors the instruction and conditions; the machine validates and injects. Never template-generate the instruction.
- Trigger instruction: English, jargon-dense, telegraphic, compressed, non-essential-free, lossless, minimal characters. ASCII one line, at most 240 characters.
- Every installed specific-case skill carries `source/applicability.json`; `applies` reads it and exits 0 inside the trigger, 3 outside.
- Integration: one generic checkpoint line + one per-skill trigger line per host file; marked; idempotent; CLI-free; no other generated text.
- Integration gate: missing, drift, duplicate, location, stale, CLI leak, invalid instruction, or invalid skill → no completion.
- Identical inputs → identical lock, coverage, OKF, bundle.
- `node --test` for impact set; never `make test`.

## Input Contract

| Condition | Decision |
|---|---|
| English UTF-8 Markdown with headings, tables, or fenced code | accept |
| Markdown with no headings | accept as one root document |
| Non-Markdown, binary, or NUL-containing file | reject `SOURCE_NOT_MARKDOWN` |
| CJK text | reject `SOURCE_NOT_ENGLISH` |
| CRLF or CR line endings | normalize to LF before hashing |
| Empty file, or no normative statement | reject `RULE_ZERO` after measurement |
| Self-described derived view (`derived view`, `generated from`, `summary of`, `index of`) | exclude with `DERIVED_EXCLUDED`; record alias + phrase |
| Ambiguous derivation | include; record `DERIVED_AMBIGUOUS`; never silently drop |
| Source outside repository root | reject `SOURCE_OUTSIDE_ROOT` |
| Source missing | reject `SOURCE_MISSING` |
| Registry table with `ID`, `Class`, `Applicability`, `Parent`, `Source`, `Statement`, `Verification`, `Gate` | use as rule registry |
| No registry table | author `source/rule-registry.md`; include in source set |

- Sources read-only.
- Manifest: alias path + `SHA-256` of LF-normalized text.
- CJK anywhere in a source → reject whole build; no silent translation.
- Free-form block may be any language; the generated instruction must be English.
- Trigger classification is AI-authored and recorded in `source/applicability.json`; ambiguous conditions → `TRIGGER_AMBIGUOUS`, no install.

## Generated Skill Layout

```text
<name>-law/
├── PRE-OKF-ORIGINAL.md
├── SKILL.md
├── DESIGN.md
├── IMPLEMENTATION-LEFTOVERS.md
├── install.js
├── atoms.lock.json
├── coverage.json
├── coverage.md
├── dist/skill.mjs
├── source/manifest.toml
├── source/pre-okf-original.json
├── source/redaction.sha256.json
├── source/input-ledger.json
├── source/redaction.review.json
├── source/normative-inventory.json
├── source/delivery.json
├── source/skill-registry.toml
├── source/rule-registry.md     # only when the sources have no registry
├── okf/index.md
├── okf/log.md
├── okf/rules/<class>/<rule-id>.md
├── okf/sources/<doc>/<section>.md
├── okf-core/
├── source/rule-concepts.json
├── source/applicability.json   # only when the free-form block is a specific-case trigger
├── source/source-view.md
├── source/source.baseline.md
├── source/asset-manifest.toml
├── source/asset-inventory.json
├── source/asset-coverage.json
├── <asset-root>/           # supplied enforcement assets; name is declared or discovered
├── okf/assets/<asset>.md   # one asset concept per included file
├── package.json
├── THIRD_PARTY_NOTICES.md
├── scripts/{cli.mjs, commands.mjs, ingest.mjs, lib/}
├── tests/{atom-lock, redaction, generic-boundary, skill-runtime, integration,
│          bootstrap, scaffold, context-phases, render, applicability,
│          pipeline-checkpoints, source-rederivation, installed-parity,
│          verifier-negative}.test.mjs
├── tests/fixtures/host/CLAUDE.md
├── tests/fixtures/host/commands/{make,plan,start,review,resolve}-ticket.md
└── tests/fixtures/runtime/runtime.json
```

Sibling: `<name>-law.path-alias.json` — outside the skill tree; holds `input_roots` and alias → original path.

## Execution Assets

Assets are first-class inputs: checkers, policy scripts, fixtures, schemas,
templates, and host/bootstrap files. Discovery precedence is explicit input
manifest, bundle directory, specification reference or asset map, a validated
AI semantic proposal, content heuristics, then none. The command must not
require a fixed directory name.

Every included asset becomes one concept under `okf/assets/` with its exact
text, `x-asset-sha256`, `x-source-span`, and `x-requires` to the source or rule
it enforces. Law assets also carry `x-enforces: [RULE-ID...]` and a
`source/rule-concepts.json` link. The asset ledgers are
`source/asset-manifest.toml`, `source/asset-inventory.json`, and
`source/asset-coverage.json`; `source/input-ledger.json` records every asset
decision.

A fact-bearing asset is a `Procedure`. `source/delivery.json` must mark it
`must` or `reference` with a `delivered_by` id. An unlinked asset is
`ASSET_RULE_UNLINKED`; a missing delivery decision is
`ASSET_DELIVERY_OMISSION`. `law-asset/integrate.mjs` is the single bridge from
discovery to rule link, delivery, asset concepts, ledgers, and install roots.

Policy is data. The manifest `[assets]` may set `max_file_bytes`,
`max_total_bytes`, `max_candidates`, `include_binary`, and `low_confidence`;
the profile `[limits]` may set the `asset_`-prefixed variants. Defaults live in
`okf-asset/constants.mjs`.

No execution assets were provided is a normal outcome: write zero-count asset
ledgers, no asset concepts, and a `SKILL.md` section that states the absence.
Do not fail because an asset directory is absent. Fail only on a missing strong
signal, a path outside the root, a secret/CJK/oversized asset, a duplicate
concept id, an unlinked law asset, or an undelivered fact-bearing asset.

## Procedure

### Step 0: Baseline

- Require `$CLAUDE_DIR/scripts/amend-rfc-up/verify-law-skill.mjs`.
- Require `$CLAUDE_DIR/scripts/amend-rfc-up/verify-law-integration.mjs` and `$CLAUDE_DIR/scripts/amend-rfc-up/law-integration/contract.mjs`.
- Require `$CLAUDE_DIR/scripts/amend-rfc-up/law-asset/index.mjs`; it owns asset discovery, measurement, rule linking, delivery, ledgers, and verification.
- Read `$CLAUDE_DIR/scripts/amend-rfc-up/law-verify/checks.json`; require `check_set_version: 3`, the named checks, and `both` / `dev` modes.
- Missing or mismatched → stop before any write. Never copy, patch, or replace the canonical verifier.

### Step 1: Parse

- Split the raw invocation at the first blank line: source list, then the free-form block.
- Absolute source → repository-relative.
- Reject empty, hyphen-leading, bad name, mixed forms.
- Classify the free-form block: `specific-case-trigger` when it states the only cases in which the skill may run; `general` otherwise. Record the classification and the raw block in `$LAW_OUT/build-units.json`.
- Write `$LAW_OUT/build-units.json`; no skill write before all units pass.

### Step 2: Measure

- Per source: read bytes; reject NUL/non-Markdown; normalize LF; reject CJK; hash; measure lines, headings, fences, table rows, normative statements.
- Derived-view phrase → exclude + record; ambiguous → include + `DERIVED_AMBIGUOUS`.
- Zero normative → `RULE_ZERO`; never invent a rule.
- Write `$STAGING_DIR/source/measurements.json`; re-read → hash unchanged.

### Step 2.5: Pre-OKF original

- Primary input = `--package-path` when present, else the first accepted source.
- One primary input → copy its LF-normalized text to `$STAGING_DIR/PRE-OKF-ORIGINAL.md`.
- Multiple sources without a package path → concatenate in manifest order, each block preceded by `<!-- pre-okf-source: <alias> -->`.
- Write `$STAGING_DIR/source/pre-okf-original.json`: `schema: pre-okf-original/v1`, `source` or `sources`, `sha256`, `bytes`.
- The file stays outside `okf/` and `source/`; never add it to the manifest, the input ledger, the coverage ledger, or the redaction map. Missing or hash drift → `PRE_OKF_ORIGINAL_MISSING` / `PRE_OKF_ORIGINAL_DRIFT`.

### Step 2.6: Discover and measure assets

- Run `discoverAssets` from `law-asset` with the source paths, source root, free-form block, and any manifest. It selects the mode and records included, excluded, and ambiguous entries.
- If the free-form block or source prose describes assets, write `$LAW_OUT/asset-plan.proposal.json` with evidence and confidence; validate it with the shared semantic validator before accepting it.
- Measure each included asset and classify it. `law-asset/rule-link.mjs` maps it to Rule IDs and sets `x-enforces`; `law-asset/delivery.mjs` binds fact-bearing assets to `source/delivery.json`.
- `asset_mode: none` is valid: emit zero-count ledgers and no asset concepts.

### Step 3: Profile

Derive `law-profile.toml`; never copy Rust values.

| Field | Derivation |
|---|---|
| `domain` | level-1 title, slugged; fall back to first source path |
| `surfaces` | level-2 headings, slugged, ordered; max 16 |
| `roles` | `core`, `operation`, `adapter`, `conformance`, `docs` + every surface |
| `phases` | `scope`, every surface, `review`; source order |
| `rule_prefixes` | uppercase first alphabetic segment per phase; numeric suffix on collision |
| `canonical_roles` | role → project path glob; map to discovered units |
| `discovery` | manifest names, source roots, globs; generic scan, never Rust-only |
| `detectors` | `todo`, `unimplemented`, `panic`, task markers (`todo`, `fixme`, `hack`, `xxx`), secrets; domain detector only with positive + negative fixture |
| `templates` | optional catalog; empty valid |
| `gate_levels` | V1 process, V2 structural, V3 command, V4 attestation |
| `language` | `en` |
| `applicability` | free-form trigger when specific-case; AI-authored instruction, conditions, and applies predicates |

Applicability record (`source/applicability.json`, `law-applicability/v1`):

- `classification`: `specific-case-trigger` or `general`.
- `conditions[]`: every condition from the free-form block, each with `id` and `terms`.
- `instruction`: AI-authored telegraphic English; carries every `terms` token, the skill name, `applies`, `exit 3`, and `skip`.
- `applies`: `discovery` (`workspace-units` or `path-glob`), `paths`, `roles`, `sharedRoles`, `sharedCondition`, `skipExit: 3`.
- Never template-generate the instruction. The machine validates it; it does not write it.

Write with stable sort. Profile is data: source heading change → profile change, no script edit.

### Step 4: Registry

No registry table → write `source/rule-registry.md` with `ID | Class | Applicability | Parent | Source | Statement | Verification | Gate`.

| Rule | Requirement |
|---|---|
| ID grammar | `^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d+$`; multi-segment valid |
| Granularity | one normative statement per row; no multi-rule cell |
| Allocation | source order, heading order, `01`, `02`, … per prefix |
| Stability | keep ID on statement change; append new; retire without reuse |
| Provenance | `Source` = document + heading; `Statement` self-contained |
| Verification | `V1`, `V2`, `V3`, `V4`; `Gate` = stage |
| Bijection | Rule Atoms ↔ registry rows: equal count, equal ID set |

Untestable statement → refine before extraction.

### Step 5: Source set, redaction, alias, input ledger

- `source/manifest.toml`: `spec_version`, `source_set_sha256` (over alias `path\0sha256`), `redaction_sha256`, one `[[file]]` per source; alias only, never original path.
- `source/redaction.sha256.json`: `[{sha256, placeholder}]`; hash-only, injective placeholder.
- Redact project, product, repository, organization, user, ticket, private-host identifiers. Keep normative constants (versions, ports, protocols, technologies).
- Apply to text + heading path. Unknown proper noun → review list.
- `source/redaction.review.json`: every candidate (capitalized token, or token already in the map) → `redacted` / `allowlist` / `generic`; `redacted` requires a category; over-redacted normative constant fails.
- `<name>-law.path-alias.json`: `law-path-alias/v1`; `input_roots` + alias → original; placed outside the skill tree; every distributable path is an alias.
- `source/input-ledger.json`: `law-input-ledger/v1`; every input under the declared roots → `included` or `excluded` + reason + source phrase; included ↔ manifest; asset entries carry `kind: asset`.
- `source/asset-manifest.toml`: `okf-asset-manifest/v1`; one `[[file]]` per included asset with path, SHA-256, bytes, lines, concept, and type.
- `source/asset-inventory.json`: `okf-asset-inventory/v1`; every asset path, concept id, hash, and line count.
- `source/asset-coverage.json`: `okf-asset-coverage/v1`; `asset_roots`, per-root records, and zero `unmappedFiles` / `unmappedLines`; zero assets write `asset_roots: []` and zero counts.
- `source/rule-concepts.json` includes every asset-to-rule link produced by `law-asset/rule-link.mjs`.
- `source/skill-registry.toml`: invariants + runnable verification.

### Step 6: Engine TDD

Red first: failing tests per library.

| Library | Responsibility | Red test |
|---|---|---|
| `atoms` | block parse, Atom identity, classification | registry row is Rule Atom; identity survives line shift |
| `markdown` | headings, tables, fences, lists | fenced block and table are typed Atoms |
| `coverage` | line partition | every line attributed or excluded |
| `redact` | hash-only mapping | map has only `sha256` and `placeholder` |
| `registry` | ID grammar and bijection | duplicate or malformed ID fails |
| `path-alias` | alias → original resolution | unmapped alias fails |
| `redaction-review` | candidate completeness | undecided candidate fails |
| `normative-inventory` | normative coverage | orphan normative atom fails |
| `delivery` | fact-bearing coverage | silent reference fails |
| `closure` | manifest and delivery | only planned phases + `must` nodes delivered |
| `okf` | frontmatter and node render | structural Atom never `must` |
| `context` | phase delivery and ledger | out-of-order phase fails |
| `gate` | statuses and findings | `unverifiable`, `not_run`, `failed` never pass |
| `attest` | phase rows | `unset` blocks completion |
| `render-ai` | Markdown output | deterministic |
| `autoconfig` | profile-driven discovery | renamed unit changes manifest, no script edit |
| `units` | profile roles and path match | unrelated path exits 3 |
| `applicability` | record load, instruction validation, path/role selection | trigger inside exits 0; outside exits 3; narrowed roles change the result |
| `commands` | CLI dispatch | unknown command exits 2 |

- Green: behavior, not literal test wording.
- Refactor: remove duplicated path resolution, hardcoded values, false comments, untested branches; check Green before/after; rollback break.
- Generalize reference fixed values: interface list, Cargo discovery, role list, phase map, source-file list, single-directory `basename`.
- Generated `scripts/`: no Rust token, no example literal.

### Step 6.5: Normative inventory and delivery coverage

- `source/normative-inventory.json`: `law-normative-inventory/v1`; every normative Atom → Rule ID or `non-rule` + explicit reason. No orphan normative statement.
- `source/delivery.json`: `law-delivery/v1`; defaults + every normative or fact-bearing Atom → `must` or explicit `reference` with a specific reason and `delivered_by`. No silent delivery omission.
- Fact-bearing: `Rule`; normative `Paragraph`/`List`; non-empty `CodeBlock`; `Table` whose header carries a fact column.
- A fact-bearing `Table`/`Paragraph`/`List` left `reference` requires `delivered_by` IDs that exist in the lock.
- A fact-bearing asset (`Procedure`) is a delivery obligation: `source/delivery.json` marks it `must` or `reference` with `delivered_by`; otherwise `ASSET_DELIVERY_OMISSION`.
- Inventory and delivery are deterministic and reproducible from the source set.

### Step 7: OKF

- One registry row = one Rule concept at `okf/rules/<class>/<rule-id>.md`.
- One source section = one Section concept at `okf/sources/<doc>/<section>.md`.
- Rule frontmatter: `type`, `title`, `description`, `sources`, `generated`, `verified`, `status`, `x-rule-id`, `x-rule-class`, `x-applies-to`, `x-parent`, `x-source-part`, `x-verification`, `x-enforcement`, `x-phase`, `x-requires`.
- Section frontmatter: `type`, `title`, `description`, `sources`, `generated`, `verified`, `status`.
- `okf/index.md` is a linked list; `okf/log.md` uses `YYYY-MM-DD` headings.
- `source/rule-concepts.json` maps every rule id to its concept id, path, phase, requires, applies_to, source alias, and source span; asset links add the asset path and `x-enforces` rule ids.
- Every included asset is one concept at `okf/assets/<asset>.md` with exact text, `x-asset-sha256`, `x-source-span`, `x-requires`, and `x-enforces`. Binary assets get a metadata concept and are shipped raw.
- `source/source-view.md` = manifest order, `# Source: <alias>` headers, redacted source text; `source/source.baseline.md` byte-identical.
- When the free-form block is a specific-case trigger, write `source/applicability.json`; the generated `applies` reads it.
- `SKILL.md` description includes the AI-authored instruction; an `## Applicability` section repeats it verbatim.
- Delivered context from okf-core; the AI uses the CLI, not raw grep.

### Step 8: Bundle and installer

- `dist/skill.mjs`: pinned esbuild, one entry, ESM, no source map, `createRequire` banner for CommonJS dependencies; resolves `okf-core/` and `okf/` siblings; `absWorkingDir` pinned to the skill root; atomic write.
- `install.js`: copy-only; copies `dist/skill.mjs`, `okf-core/`, `okf/`, `source/`, `templates/`, `PRE-OKF-ORIGINAL.md`, `package.json`, `THIRD_PARTY_NOTICES.md`, `tests/fixtures/runtime/runtime.json`, `tests/fixtures/host/`, and every root listed in `source/asset-coverage.json` `asset_roots`. The installer reads the ledger; it does not hardcode a directory name. Missing or extra assets are `ASSET_INSTALL_MISSING` / `ASSET_HASH_MISMATCH`; empty roots install successfully; no build, judge, or target edit.

### Step 9: Test matrix

- `node --test`; optional dist/esbuild test reported, never pass.
- Required: `atom-lock`, `redaction`, `generic-boundary`, `skill-runtime`, `integration`, `bootstrap`, `scaffold`, `context-phases`, `render`, `applicability`, `trigger-instruction`, `pipeline-checkpoints`, `source-rederivation`, `installed-parity`, `verifier-negative`, `assets`, `asset-rule-link`, `asset-delivery`, `asset-e2e`, `asset-installed-parity`.
- `pipeline-checkpoints`: find host root (`LAW_HOST_ROOT`, else walk up to `.claude/commands/make-ticket.md`); assert the six canonical lines from `## Integration Contract`; assert `SKILL.md` names the five commands; use bundled `tests/fixtures/host/` only when no host; never skip.
- Include determinism, performance, forbidden-token, leak, coverage, style: `STYLE_NOT_ENGLISH`, `STYLE_NOT_TELEGRAPHIC`, `STYLE_LOW_DENSITY`, `STYLE_REDUNDANT`.
- Never `make test`.

### Step 10: Verify

Dev mode:

```bash
node "$CLAUDE_DIR/scripts/amend-rfc-up/verify-law-skill.mjs" \
  --skill "$STAGING_DIR" \
  --root "$REPO_ROOT" --mode dev \
  --source-root "$REPO_ROOT" \
  --path-alias "$ALIAS_PATH" \
  --out "$LAW_OUT/<name>-dev-verification.json"
```

Require exit 0, `check_set_version: 3`, every dev-required check `machine_verified`, closure recorded.

Installed mode:

```bash
INSTALL_TARGET="$(mktemp -d)"
node "$STAGING_DIR/install.js" "$INSTALL_TARGET"
node "$CLAUDE_DIR/scripts/amend-rfc-up/verify-law-skill.mjs" \
  --skill "$INSTALL_TARGET/.claude/skills/<name>-law" \
  --root "$REPO_ROOT" --mode installed \
  --path-alias "$ALIAS_PATH" \
  --out "$LAW_OUT/<name>-installed-verification.json"
```

Require exit 0, 19/19 installed required checks `machine_verified`, source/installed SHA match. Then `check lint`, `check graph`, `check coverage --lock`, `check audit --lock`; `rebuild` byte-identical; forbidden-token scan; runtime scan. Any failure → no install.

### Step 11: Install

- Copy staging tree atomically → `SKILL_DIR`; existing `SKILL_DIR` → backup under `LAW_OUT/backup/`.
- Copy/post-check fail → rollback backup; `INSTALL_BLOCKED`.
- Copy `ALIAS_PATH` beside `SKILL_DIR`; never inside it.
- Installed `dist` resolves sibling `okf/`; installed mode passes; `applies` 0 on target, 3 unrelated.

### Step 12: Integrate

- Run `verify-law-integration.mjs --mode write` with `--root "$REPO_ROOT"`, `--claude "$CLAUDE_DIR/CLAUDE.md"`, `--commands "$CLAUDE_DIR/commands"`, `--skills "$CLAUDE_DIR/skills"`.
- It inserts or repairs the generic checkpoint line and one per-skill trigger line from `source/applicability.json`; idempotent; atomic with backup/rollback.
- Never hand-edit a line. Never add a second block; never duplicate a skill line; never add JSON, CLI, or metadata.
- `INTEGRATION_DUPLICATE`, `INTEGRATION_LOCATION`, or `TRIGGER_LOCATION` → stop; no write.
- Write only under `$CLAUDE_DIR`; never mirror the skill into another project `.claude/skills`.

### Step 12.5: Integration gate

- Run `verify-law-integration.mjs --mode check --require-skill` with the same roots.
- Require exit 0; generic + per-skill trigger lines; no missing, drift, duplicate, location, stale, CLI leak, too-long, invalid instruction, or invalid skill.
- Failure → `INTEGRATION_*`; stop before Step 13.

### Step 13: Acceptance

- Acceptance set = the invocation's source set. No fixed external fixture, document name, or path.
- Per build: run end to end; record source hashes, lines, Atom/Rule counts, gaps, overlaps, mode, asset modes, asset roots, asset files/concepts, zero unmapped asset counts, asset tree SHA, `ASSET_RULE_UNLINKED` / `ASSET_DELIVERY_OMISSION` counts, `check_set_version`, closure, installed SHA, integration status, integration closure, six line hashes in `$LAW_OUT/law-builds.json`.
- Asset mutations: remove an asset concept → `ASSET_COVERAGE_GAP`; tamper an asset → `ASSET_HASH_MISMATCH`; remove an asset root → `ASSET_INSTALL_MISSING`; unlink a rule → `ASSET_RULE_UNLINKED`; omit delivery → `ASSET_DELIVERY_OMISSION`; weak signal only → mode none; rename the root → same concept set and asset tree digest.
- Producer proof: a synthetic mini law skill verified in dev and installed modes.
- Mutation matrix:

| Mutation | Required result |
|---|---|
| Rename directory or file | Atom IDs + content hashes unchanged after path normalization |
| Reorder sources | rule set + coverage unchanged |
| Combine sources into one skill | gaps 0, overlaps 0 |
| Remove registry | registry authored; bijection holds |
| `MUST`→`SHALL`, `Never`→`Prohibited` | classification adapts via profile vocabulary |
| Inject CRLF | LF-normalized; hashes stable |
| Duplicate heading | Atom IDs unique |
| Remove all headings | one root heading path |
| Add derived-view document | excluded with recorded phrase |
| Add no-normative document | `RULE_ZERO`; no install |
| Inject forbidden token | redaction test fails until mapped |
| Remove input ledger | `ARTIFACT_MISSING`; no install |
| Remove alias map | `PATH_ALIAS_MISSING`; no install |
| Inject unmapped candidate | `REDACTION_CANDIDATE_UNRESOLVED` |
| Add normative paragraph without inventory | `NORMATIVE_ORPHAN` |
| Fact-bearing table without `delivered_by` | `DELIVERY_OMISSION` |
| Tamper node body | `LOCK_BODY_HASH_MISMATCH` |
| Tamper `source.md` | `SOURCE_VIEW_DRIFT` |
| Tamper installed copy | `INSTALLED_SHA_MISMATCH` |
| Run from another cwd | same output |
| Expand to 2.5k Atoms | performance budget met |

Scan generated tree for example literals + Rust tokens. The command body names no fixture.

### Step 14: Report

- Report per skill: name, sources, profile hash, source count, lines, Atom count, Rule count, gaps, overlaps, ledger counts, `check_set_version`, dev closure, installed closure, installed SHA parity, integration status, integration closure, install path, leftovers.
- Report mutation results + adoption gaps.
- Completion: every skill `machine_verified` in dev and installed, `rebuild` byte-identical, install verified, acceptance record pass.

## Update Subroute

The default path remains build mode (`Step 0`–`Step 14`). The update subroute is opt-in and only runs when the first positional token is `update` or the first source carries `update: true` / `revision: true`. It does not change the build steps, check-set v3, or build outputs.

- L0 Mode and role: infer the skill, baseline, version, date, language, id policy, and role (`law-revision`, `build-source`, or `NO_NORMATIVE_CHANGE`).
- L1 Baseline: verify the installed skill in installed mode; adopt its artifacts; stop on drift.
- L2 Document: normalize, measure, and record line and heading hashes; keep raw text only in the original.
- L3 Plan: parse structured operations or author the plan; validate targets, IDs, evidence, specialization, and rename policy.
- L4 Coverage and interpretations: every block has a disposition or interpretation; no silent omission.
- L5 Coherence: apply the law profile to every referenced artifact class.
- L6 Identity: preserve rule IDs; tombstone retired IDs; keep `kept_id` on split and merge.
- L7 Authorization: destructive or weakening operations carry document evidence; external approval is optional.
- L8 Generate: copy the baseline skill tree to staging; patch only the rule, lock, delivery, coverage, index, and log artifacts the revision changes; keep the runtime (`dist/`, `okf-core/`, `scripts/`) byte-identical to the baseline.
- L9 Ledger: hash the canonical ledger; record baseline and document digests.
- L10 Original: write the cumulative `pre-okf-original/v2` pair — the preserved build input plus every applied revision, each with alias, sha256, bytes and optional date; copy each revision input under `source/revisions/<date>/`; never overwrite `source/baseline/PRE-OKF-ORIGINAL.md`.
- L11 Version and freshness: bump the version, write the log, and set freshness metadata.
- L12 Verify: run the canonical verifier in `--kind update --mode dev` with the staging alias map; every required v4 check must be `machine_verified`.
- L13 Install: atomic replace with backup and rollback; a failure leaves the baseline untouched. Run the verifier in `--kind update --mode installed` on the installed tree; source/installed SHA must match.
- L14 Report: record the baseline digest, role, version, change counts, closures, and install path.

Execution: call `applyLawRevision` from `law-revision/apply.mjs` with `{baselineSkill, plan, documentMap, context, outDir, documentText, documentAlias, sourceRoot, revisionPath, aliasPath, baselineAliasPath}`. It copies the baseline tree, patches changed rule pages, rebuilds `atoms.lock.json`, `source/rule-concepts.json`, `source/coverage-v3.json`, `source/delivery.json`, the OKF indexes, and the log, and writes the cumulative `pre-okf-original/v2` pair with the revision archive while keeping `source/baseline/PRE-OKF-ORIGINAL.md` unchanged. Verify dev with `verify-law-skill.mjs --kind update --mode dev --source-root <root> --path-alias <staging alias>`. Install with `installWithRollback` from `revision/install.mjs`. Verify installed with `--kind update --mode installed --path-alias <staging alias>` and compare `sha256Tree` source/installed.

## Verification Gates

| Gate | Pass |
|---|---|
| Canonical verifier dev | `verify-law-skill.mjs` exit 0; `check_set_version: 3`; 36 checks; every dev-required check `machine_verified`; closure recorded |
| Check set | `layer`, `manifest`, `lock`, `coverage`, `registry`, `genericBoundary`, `delivery`, `runtime`, `reproduction`, `tests`, `installer`, `determinism`, `redaction`, `coverageSemantics`, `inputLedger`, `pathAlias`, `installedLeak`, `style`, `conformance`, `lint`, `profile`, `graph`, `context`, `navigation`, `ruleIdentity`, `performance`, `traversalEnvelope`, `frontierCompleteness`, `unknownId`, `graphReach`, `facetSufficiency`, `guidanceDeterminism`, `sourceCoverage`, `aliasResolution`, `rulePreservation`, `bodyFidelity` |
| Canonical verifier installed | installed tree; 19 required checks `machine_verified`; source/installed SHA match |
| Canonical verifier update | `verify-law-skill.mjs --kind update`; `check_set_version: 4`; dev and installed required checks `machine_verified`; adapter output is a full installable skill; source/installed SHA match |
| Integration | `verify-law-integration.mjs --mode check --require-skill` exit 0; six canonical lines; no drift, duplicate, location, or CLI leak |
| Check set | `layer`, `manifest`, `lock`, `coverage`, `registry`, `genericBoundary`, `delivery`, `runtime`, `reproduction`, `tests`, `installer`, `determinism`, `redaction`, `coverageSemantics`, `inputLedger`, `pathAlias`, `installedLeak`, `style` |
| Bundle lint | `check lint` exit 0 |
| Graph | `check graph` exit 0 |
| Coverage | `check coverage --lock` exit 0 |
| Audit | `check audit --lock` exit 0 |
| Reproduction | `rebuild` prints byte-identical |
| Boundary | forbidden-token scan zero; alias map outside the skill tree; `PRE-OKF-ORIGINAL.md` exempt and otherwise unredacted |
| Pre-OKF original | `PRE-OKF-ORIGINAL.md` + `source/pre-okf-original.json` present; build mode keeps v1 and its hash/bytes/source checks; update mode writes v2 and every section hash, the composite hash, and the declared bytes must match; the preserved baseline original and `source/revisions/` copies are present and the installed copy matches |
| Frontier executable | every rule frontier action command is executable as printed; `template` carries `--interface` and `--unit`, never `--rule` |
| Implementation evidence | `implementation-check` renders one row per finding, not only a count |
| Obligation coverage | the conformance obligation list names every rule in the registry |
| Acceptance record | `$LAW_OUT/law-builds.json` has one non-empty build per skill with `check_set_version`, dev/installed closures, installed SHA, and integration status |
| Applicability | `applies` 0 on target, 3 unrelated |
| Install | installed `dist/skill.mjs` resolves sibling `okf/` |
| Trigger contract | `source/applicability.json` valid; AI-authored instruction passes style and term coverage |
| Trigger behavior | `applies` exit 0 inside the trigger, 3 outside; narrowing roles changes the result |
| Trigger injection | six host files carry one exact line per installed skill; no stale, duplicate, location, CLI leak, or too-long |
| Acceptance | strict record + generality mutations pass |

## Failure Modes

| Code | Cause | Action |
|---|---|---|
| `INVALID_ARGUMENT` | empty, hyphen-leading, bad name, or mixed forms | print grammar; write nothing |
| `SOURCE_MISSING` | source absent | print path; write nothing |
| `SOURCE_OUTSIDE_ROOT` | source outside repository | print resolved path; write nothing |
| `SOURCE_NOT_ENGLISH` | CJK detected | print line; write nothing |
| `SOURCE_NOT_MARKDOWN` | binary, NUL, unsupported extension | print detection; write nothing |
| `DERIVED_EXCLUDED` | self-described derived view | record alias + phrase; continue |
| `RULE_ZERO` | no normative statement | stop before profile |
| `ARTIFACT_MISSING` | a v2 artifact is absent | write the artifact; re-verify |
| `LEAK_DETECTED` | forbidden token or original path | map the candidate; no install |
| `PATH_ALIAS_MISSING` | alias absent or map inside the tree | write the sibling map; re-verify |
| `PRE_OKF_ORIGINAL_MISSING` | `PRE-OKF-ORIGINAL.md` or `source/pre-okf-original.json` absent | write both; re-verify; no install |
| `PRE_OKF_ORIGINAL_DRIFT` | local hash/bytes or dev source re-hash differs from the ledger | re-copy the original; re-verify; no install |
| `FRONTIER_ACTION_INVALID` | an action command cannot run as printed, or `template` carries `--rule` | fix the profile/template command; re-verify |
| `ACCEPTANCE_RECORD_MISSING` | `$LAW_OUT/law-builds.json` has no build entry | record the build; re-verify |
| `NORMATIVE_ORPHAN` | normative Atom without inventory decision | add the decision; re-verify |
| `DELIVERY_OMISSION` | fact-bearing Atom without delivery | add the ledger entry; re-verify |
| `COVERAGE_GAP` | gap, overlap, attribution mismatch | re-extract; never hand-edit lock |
| `REGISTRY_MISMATCH` | Rule Atoms ≠ registry rows | repair IDs; reclassify |
| `NON_DETERMINISTIC` | rebuild drift | remove timestamps, unordered iteration, absolute paths |
| `VERIFIER_FAILED` | any check not `machine_verified` | repair; re-verify; no install |
| `VERIFIER_V2_FAILED` | v3 check contract not satisfied | repair the artifact; re-run dev and installed |
| `INSTALLED_SHA_MISMATCH` | source and installed differ | reinstall; no completion |
| `INTEGRATION_MISSING` | host file or canonical line is absent | write it; re-check |
| `INTEGRATION_DRIFT` | line differs from the canonical text | rewrite with `--mode write`; re-check |
| `INTEGRATION_DUPLICATE` | more than one marker line | remove the extra; re-check |
| `INTEGRATION_LOCATION` | marker outside the law section or not at the anchor | move it to the anchor; re-check |
| `INTEGRATION_CLI_LEAK` | canonical line carries exact CLI | remove the flag; exact CLI stays in `SKILL.md` |
| `INTEGRATION_SKILL_INVALID` | `skills/*-law` lacks `SKILL.md` or `dist/skill.mjs` | complete the skill; re-check |
| `INTEGRATION_NO_SKILL` | `--require-skill` with zero skills | install the built skill; re-check |
| `INTEGRATION_WRITE_FAILED` | atomic write failed | restore backup; fix permissions; retry |
| `CHECKPOINT_INVALID` | checkpoint over 5 lines or carries exact CLI | rewrite the checkpoint |
| `TRIGGER_INVALID` | record or instruction fails validation | repair; re-verify; no install |
| `TRIGGER_MISSING` | per-skill line absent in a host file | run `--mode write`; re-check |
| `TRIGGER_DRIFT` | line differs from the record | run `--mode write`; re-check |
| `TRIGGER_DUPLICATE` | more than one line for the skill | remove the extra; re-check |
| `TRIGGER_LOCATION` | line outside the law section or not after the generic line | move it; re-check |
| `TRIGGER_STALE` | line for an uninstalled skill | remove it; re-check |
| `TRIGGER_CLI_LEAK` | line carries exact CLI | remove the flag; re-check |
| `TRIGGER_TOO_LONG` | line exceeds the no-noise boundary | compress; re-check |
| `TRIGGER_AMBIGUOUS` | free-form trigger cannot be structured | refine the conditions; no install |
| `ASSET_REFERENCE_MISSING` | a strong source reference does not resolve | add the asset or record an explicit exclusion; no install |
| `ASSET_ROOT_MISSING` | a declared asset root is absent | fix the manifest or the tree; no install |
| `ASSET_OUTSIDE_ROOT` | an asset resolves outside the declared root | keep the asset inside the root; no install |
| `ASSET_SECRET_EXCLUDED` | an asset is secret-bearing | exclude it; never ship it |
| `ASSET_NOT_ENGLISH` | an asset contains CJK | exclude or translate explicitly; no install |
| `ASSET_SIZE_EXCLUDED` | an asset exceeds the size limit | metadata-only concept or explicit exclusion |
| `ASSET_BINARY_INDEXED` | a binary asset is indexed | ship the raw file; no text fence |
| `ASSET_ALIAS_DUPLICATE` | two assets map to one concept id | rename or disambiguate; no install |
| `ASSET_COVERAGE_GAP` | assets and concepts or ledgers disagree | repair the ledger or concept set; no install |
| `ASSET_MANIFEST_MISSING` | the asset manifest is absent | write it; re-verify |
| `ASSET_HASH_MISMATCH` | a copied asset differs from staging | reinstall; no completion |
| `ASSET_INSTALL_MISSING` | an installed asset root or file is absent | copy the asset root; no completion |
| `ASSET_RULE_UNLINKED` | an enforcement asset has no Rule ID link | add `x-enforces`; no install |
| `ASSET_DELIVERY_OMISSION` | a fact-bearing asset has no delivery decision | add `must` or `reference` with `delivered_by`; no install |
| `INSTALL_BLOCKED` | copy or post-check fail | restore backup; report |

## Integration Checkpoints

- `make-ticket`: invoke each built law skill; record `Law:` scope; law skill built/changed → record v3 `dev` and `installed` closure, every required check `machine_verified`.
- `plan-ticket`: read `Law:`; plan phases; `SKILL.md` owns exact CLI; plan v3 `dev` + `installed`; check set is 36.
- `start-ticket`: re-run applicability; resolve; deliver context; gate; attest; before completion run v3 `dev` + `installed`; every required check `machine_verified`.
- `review-ticket`: regenerate manifest; gate; attest; re-run v3 `dev` + `installed`; compare `closure`; state V1-only honesty.
- `resolve-ticket`: repair gate findings; fill attestation; no status change; repair until v3 `dev` + `installed` pass.

## Integration Contract

Six host files carry one generic checkpoint line and one per-skill trigger line per installed specific-case `*-law`.

Generic marker: `<!-- law-skill:checkpoint -->`. Fixed anchor: first content line after the law section heading.

Per-skill marker: `<!-- law-skill:trigger:<name> --> <instruction>`. It sits immediately after the generic line, in skill-name order. The instruction is the AI-authored, machine-validated telegraphic English sentence; the host file carries no JSON, no CLI, no metadata, and no other generated text.

Example:

```text
<!-- law-skill:trigger:<name>-law --> `<name>-law`: apply only when changed/target path matches `<path-glob>` unit role `<role>`; shared `<role>` only if `<condition>`. `applies` exit 3 = skip.
```

`--mode write` inserts or repairs the generic line and every installed trigger line; it removes stale lines and collapses duplicate whitespace. `--mode check` gates missing, drift, duplicate, location, stale, too-long, CLI leak, and invalid instruction.

```text
<!-- law-skill:checkpoint --> Only when a `skills/*-law` trigger matches: apply; completion `gate` 0 + `attest` ok; built/changed: v3 `dev` + `installed`, every required check `machine_verified`, record `closure`. No match → skip.
<!-- law-skill:checkpoint --> Law skill built/changed: record `Law:` scope; apply each `skills/*-law` per `SKILL.md`; v3 `dev` + `installed`; every required check `machine_verified`; record `closure`.
<!-- law-skill:checkpoint --> Law skill built/changed: plan phases from each `skills/*-law` `SKILL.md`; check set 36 (v3); v3 `dev` + `installed`; every required check `machine_verified`; record `closure`.
<!-- law-skill:checkpoint --> Law skill built/changed: apply each `skills/*-law`; `gate`; `attest`; v3 `dev` + `installed`; every required check `machine_verified`; record `closure`.
<!-- law-skill:checkpoint --> Law skill built/changed: regenerate manifest; `gate`; `attest`; re-run v3 `dev` + `installed`; every required check `machine_verified`; compare `closure`.
<!-- law-skill:checkpoint --> Law skill built/changed: repair `gate` findings; fill `attest`; no status change; v3 `dev` + `installed`; every required check `machine_verified`; record `closure`.
```

- `verify-law-integration.mjs --mode write`: idempotent, atomic, backup/rollback.
- `verify-law-integration.mjs --mode check --require-skill`: exit 0 only when the generic line and every installed per-skill trigger line are canonical and every `skills/*-law` has `SKILL.md` + `dist/skill.mjs`.
- `INTEGRATION_*` or `TRIGGER_*` findings block Step 13.

## Completion

- Every built skill: canonical verifier v3 dev and installed `machine_verified`, `rebuild` byte-identical, forbidden-token scan zero, installed bundle resolves `okf/`, source/installed SHA match, acceptance record pass, integration checkpoints present.
- Every built skill carries `PRE-OKF-ORIGINAL.md` and `source/pre-okf-original.json`, byte-identical to the primary input; every frontier action command is executable; `implementation-check` findings are rendered; the conformance obligation list covers the registry; `$LAW_OUT/law-builds.json` has a non-empty build entry.
- Assets: every provided strong-signal asset is included or explicitly excluded; every included asset has one concept and one ledger entry; every enforcement asset is linked to a Rule ID; every fact-bearing asset has a delivery decision; `install.js` copies every asset root; zero assets is a valid zero-count build.
- Integration: generic line and one per-skill trigger line per installed specific-case skill; `--mode check --require-skill` exit 0; no drift, duplicate, location, stale, CLI leak, or too-long; integration closure recorded.
- Report adoption gaps; never claim V1 as rule-level proof.
