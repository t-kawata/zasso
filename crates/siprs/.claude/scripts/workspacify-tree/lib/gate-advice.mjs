// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
// [::TICKET::] PX-341 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-341 --for-spec --no-implementation-order`.
// [::TICKET::] PX-198, PX-200, PX-201 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-200|PX-198) --for-spec --no-implementation-order`.
// PX-198 @verifies C001 C002
/**
 * Failure advice.
 *
 * A gate failure is read by an AI agent that must repair the input without guessing.
 * Every failure therefore carries three things in plain English: what the gate found
 * (already in the gate's own message), why it matters for the workspace, and the
 * concrete steps that make the verification pass again — naming the artefact to edit
 * and the command to re-run.
 */

/** Per-gate advice: why the check exists and the steps that satisfy it. */
const ADVICE = Object.freeze({
  G0: {
    why: 'stage 2 refuses any manifest it cannot trust.',
    how: [
      'Confirm workspace root holds stage-1 WORKSPACIFY-TREE-MANIFEST.json (JSON, not spec or directory).',
      'Re-run /workspacify-tree to republish the manifest at workspace root.',
      'Re-run "node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-allocate/run.mjs" validate"; continue only on status PASS.',
    ],
  },
  'G0.1': {
    why: 'manifest must be machine-readable before claims can be checked.',
    how: [
      'Repair manifest JSON syntax at the reported position (usual causes: truncated write, hand edit).',
      'After hand edits, re-run /workspacify-tree to regenerate from spec and decisions.',
      'Re-run validate; repaired manifest prints PASS.',
    ],
  },
  'G0.3': {
    why: 'seed source references anchor to spec bytes; spec must match the recorded hash.',
    how: [
      'Keep original spec beside manifest, unmodified, at input.spec_path.',
      'If spec legitimately changed, re-run /workspacify-tree to record the new hash.',
      'Re-run validate; confirm source hash matches manifest.',
    ],
  },
  G2: {
    why: 'directory plan, package catalog, and ownership table must agree before disk writes.',
    how: [
      'Correct stage-1 decision input for reported path/package (tree leaves match package paths 1:1).',
      'Re-run /workspacify-tree to republish manifest; then re-run plan.',
      'Continue only when plan prints PASS with expected directory count.',
    ],
  },
  'G2.2': {
    why: 'paths leaving workspace root or crossing symlinks could write outside workspace.',
    how: [
      'Remove offending path from stage-1 workspace tree or replace symlink with real directory.',
      'Re-run /workspacify-tree to republish manifest; then re-run plan.',
    ],
  },
  'G2.4': {
    why: 'command builds only a fresh workspace; never merges or overwrites existing content.',
    how: [
      'Move/delete named existing directory or choose fresh workspace root.',
      'Re-run plan; passes once every planned path is absent or empty.',
    ],
  },
  G3: {
    why: 'decisions payload is the only AI-authored channel; it must satisfy schema before render.',
    how: [
      'Fix decisions JSON as reported: each seed_required package needs one entry with authoring sections 4-13 and a contract edge covering each declared boundary scope.',
      'Do not author sections 1, 2, 3, or 14: machine-injected; supplying them fails.',
      'Re-run gate with corrected payload.',
    ],
  },
  'G3.1': {
    why: 'section 1 is machine-injected proof of the directory position; a wrong reference is false.',
    how: [
      'Do not edit section 1: generated from manifest and disk files.',
      'Restore co-located spec, or republish manifest via /workspacify-tree if spec changed.',
      'Re-run gate; reference block rebuilds each render.',
    ],
  },
  'G3.2': {
    why: 'a contract mismatching a declared boundary cannot be honored by both sides.',
    how: [
      'Author a contract edge for every boundary touching this package; none for others.',
      'Copy contract_id from authoring packet ("packet" subcommand) to avoid typos.',
      'Re-run gate.',
    ],
  },
  'G3.5': {
    why: 'material no seed carries would silently vanish from workspace.',
    how: [
      'Add reported segments/inventory items to their owning seed: extend that package authoring sections and allocation index.',
      'Segments with no material need no reference; only non-empty owned_inventory_ids must be referenced.',
      'Re-run gate; confirm coverage reports zero uncovered segments.',
    ],
  },
  'G3.6': {
    why: 'malformed seed structure/body cannot be parsed; downstream cannot verify it.',
    how: [
      'Keep 14 required headings in order; give every section a non-empty body (use "not_applicable - <reason>" if nothing applies).',
      'Supply authoring sections 4-13; remove machine sections from payload.',
      'Re-run gate.',
    ],
  },
  'G3.7': {
    why: 'self-grill decides seed quality; its record must show every focus ran, the loop converged, and every unresolved question reached its answering seed. A residual stopping at the payload is never answered.',
    how: [
      'Read the reported artifact; message names failed focus, pass, residual/candidate id.',
      'Record self_grill.rounds for implementer, counterpart, test, grill, adversarial; give a reason where not_applicable; run adversarial when workspace declares a boundary.',
      'Set self_grill.converged: true; last pass lists no new finding (convergence proof).',
      'Carry every stage-1 residual verbatim into self_grill.residual: same candidate_id/topic plus human grill_question; copy from stage-1 manifest hand-off; do not reword.',
      'Re-run gate. Answer these yourself now; never ask a human; canonical per-directory grill runs later.',
    ],
  },
  G4: {
    why: 'coupling contract holds only when both directories state it; one-sided/diverging contracts build against two interfaces.',
    how: [
      'Make both sides of reported contract identical except direction label: same clauses, owners, source refs.',
      'If one side lacks the contract, add it using the packet contract_id.',
      'Re-run gate; confirm bilateral symmetry reports no mismatch.',
    ],
  },
  G5: {
    why: 'cross-directory graph proves workspace coupling; violation means two directories cannot be implemented together.',
    how: [
      'Read reported violation class and named contract/package; correct the coupling contract.',
      'For ordering violations, align seed with stage-1 proven implementation_order; never invent order.',
      'Re-run gate; graph summary must report zero violations.',
    ],
  },
  'G6.1': {
    why: 'staged set must equal published set; extra debris would be published.',
    how: [
      'Remove named unexpected staged entries (only planned directories, one seed per package, allocate manifest are staged).',
      'Re-run finalize; staging rebuilds from scratch.',
    ],
  },
  'G6.4': {
    why: 'published tree must match plan exactly; missing/extra directory means incomplete publish.',
    how: [
      'Compare reported directories with plan; remove extras from workspace root.',
      'If tree damaged, re-run finalize in fresh workspace root.',
    ],
  },
  'G6.5': {
    why: 'reload proves published artifacts satisfy every gate; divergence means post-verification change.',
    how: [
      'Do not edit seeds/allocate manifest after publication; regenerate via finalize in fresh workspace.',
      'If divergence names a seed, re-run gate first: same defect usually shows a more specific message.',
      'Re-run finalize; confirm reload reports PASS.',
    ],
  },
  'G6.6': {
    why: 'publication is atomic; failure writes nothing and leaves workspace unchanged.',
    how: [
      'Resolve destination conflict (existing non-empty directory or unwritable root).',
      'Re-run finalize; failed finalize leaves no partial workspace.',
    ],
  },
  GENERAL: {
    why: 'unexpected failure; command could not classify the problem.',
    how: [
      'Re-run same subcommand; confirm reproducibility.',
      'Check manifest and spec are readable/unmodified; re-run validate.',
    ],
  },
});

/**
 * Build the advice lines for a failure.
 *
 * @param {{ gateId?: string, reason?: string, stage?: string }} input
 * @returns {string[]} English sentences: what happened, why it matters, how to fix
 */
export function adviseFailure({ gateId, reason, stage = 'workspacify-allocate' } = {}) {
  const table = stage === 'workspacify-tree' ? TREE_ADVICE : ADVICE;
  const advice = table[gateId] ?? table.GENERAL;
  const lines = [
    `What happened: ${stage} stopped at gate ${gateId ?? 'GENERAL'}. ${reason ?? 'no reason was reported'}`,
    `Why this matters: ${advice.why}`,
    'How to fix it:',
    ...advice.how.map((step) => `  - ${step}`),
  ];
  return lines;
}

/**
 * Stage-1 advice.
 *
 * The gate ids are shared between the two stages but the artefacts are not: stage 1
 * repairs a decisions payload and a workspace design, stage 2 repairs seeds. Advising
 * stage 1 with stage-2 words would send the AI to edit a file that does not exist yet.
 */
const TREE_ADVICE = Object.freeze({
// [::TICKET::] PX-217 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-217 --for-spec --no-implementation-order`.
  G0: {
    why: 'spec must match gate-verified bytes; otherwise manifest source references point at missing text.',
    how: [
      'Pass the spec file itself (regular, readable, non-empty UTF-8), not a directory or edited copy.',
      'Re-run "node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-tree/run.mjs" parse"; continue only on reconstruction PASS.',
    ],
  },
  G1: {
    why: 'segments are addresses used by later checks; must recombine to original bytes exactly.',
    how: [
      'Normalize spec to UTF-8/LF; keep file unchanged during the run.',
      'Re-run parse; mismatch means file changed between read and verify.',
    ],
  },
  G2: {
    why: 'unconfirmed/unapproved candidate leaves inventory ambiguous; ambiguity cannot prove nothing omitted.',
    how: [
      'Review extract report; list REVIEW_REQUIRED and unresolved candidates.',
      'Record approvals entry (decisionId, rationale, approver) for each accepted candidate; correct extractor misfiles.',
      'Re-run gate; finalAudit reports remaining review candidates.',
    ],
  },
  G3: {
    why: 'workspace design has an AI-only inconsistency: duplicate owner, package without responsibility, or unanswered spec/dependency observation. Manifest is the only stage-2 input; unanswered observations would silently enter every RFC seed.',
    how: [
      'Read reported reason: names failed package, candidate id, or edge; finalAudit counts what remains.',
      'Answer every dependency_reviews candidate with decision (keep, replace_with_port, merge, split, residual) plus rationale; residual needs why_unresolved. replace_with_port valid only after edge and boundary are removed from payload.',
      'Settle every structure.spec_pulse candidate in spec_defects or residual_questions; answer yourself now, never ask a human (per-directory grill runs later).',
      'Give every package non-empty responsibilities; tree leaves match package paths 1:1.',
      'Name every numbered specification chapter (S00, S01, ...) in at least one package responsibility. spec_defect settles an observation but does not give the chapter a directory; state chapter and implementing package together.',
      'Give every adapter a home: adapter packages must be named by a port in adapters.ports; packages declaring externalImplementations need a port whose provides names that capability.',
      'Settle every named object/claim collision. Same normalized key as object and claim is a question, not a defect: record approvals entry with decisionId=normalized_key when dual by design; otherwise repair extractor output.',
      'Re-run gate; continue only on COMPLETE.',
    ],
  },
  G4: {
    why: 'dependency graph is build order; cycle or unknown-package edge makes implementation order unprovable, and stage 2 publishes it as plan.',
    how: [
      'Correct dependencies array for reported cycle/unknown endpoint: every from/to names a workspace catalog package id.',
      'Break each cycle by removing weaker direction or adding the named port.',
      'Re-run gate; confirm cycle_count and unknown_dependency_count are zero.',
    ],
  },
  G5: {
    why: 'manifest publishes only when complete/self-consistent; stage 2 would consume a half-verified manifest as proven. Database policy is judged on all three dimensions; migration atomicity cannot substitute for domain atomicity.',
    how: [
      'Fix the reported acceptance error (usually an unmet stage-2 requirement).',
      'If reason names a package treating migration atomicity as domain atomicity, fix it: an atomic migration says nothing about a domain operation spanning two migrations; model the domain transaction correctly or remove the claim.',
      'Re-run gate, then finalize. Failed check publishes nothing; existing manifest stays untouched.',
    ],
  },
  GENERAL: {
    why: 'run stopped before publishing; no manifest written and existing one unchanged.',
    how: [
      'Fix decisions payload named by the reported reason.',
      'Re-run failing subcommand; check input first via "node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-tree/run.mjs" parse".',
    ],
  },
});

/**
 * Gate ids that carry dedicated advice (used by the tests and the docs).
 *
 * @param {{ stage?: string }} [options] - which stage's table to list
 */
export function advisedGateIds({ stage = 'workspacify-allocate' } = {}) {
  return Object.keys(stage === 'workspacify-tree' ? TREE_ADVICE : ADVICE);
}
