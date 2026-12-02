// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
/**
 * The declared sub-checks of the smooth-sequences gate.
 *
 * Every check states the surfaces it reads, whether it claims something about the
 * specification or only about a projection, and the denominator it measures. The
 * evaluator resolves the check to `executed` only when every required surface is
 * present and the denominator is positive; otherwise it resolves to `blocked` with the
 * surface and reason. The union of executed and blocked is the registry itself, which
 * is the property a test can assert without knowing which branch a workspace takes.
 */
import { ORIGIN, SURFACES, surfaceAvailabilityOf } from './surfaces.mjs';

// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
const ACTIVE_DISPOSITION = 'active';
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
const AUTHORED_FACT_FIELDS = Object.freeze(['pre', 'post', 'consumes', 'produces', 'errors']);

/** The number of check families the detector evaluates. */
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
export const CHECK_FAMILY_COUNT = 7;

/** One descriptor with every field the evaluator reads. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function check(id, family, { requires, claims, denominator }) {
  return Object.freeze({ id, family, requires: Object.freeze(requires), claims, denominator });
}

/** The active operations a status or effect surface is measured over. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countActiveOperations(index) {
  return (index.artifact?.operations ?? []).filter((operation) => operation?.disposition === ACTIVE_DISPOSITION).length;
}

/** The rows of one artifact array. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countRows(rows) {
  return Array.isArray(rows) ? rows.length : 0;
}

/** The steps that carry a typed (object) contract. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function collectTypedSteps(index) {
  return (index.artifact?.steps ?? []).filter((step) => step?.contract !== null
    && typeof step?.contract === 'object'
    && !Array.isArray(step.contract));
}

/** Whether a step carries typed authored facts or an authored prose contract. */
// [::TICKET::] PX-285, PX-288, PX-306 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-285|PX-288|PX-306) --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
// [::TICKET::] PX-306 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-306 --for-spec --no-implementation-order`.
function hasAuthoredContract(step) {
  if (['synthesized', 'projected'].includes(step?.contract?.contract_origin)) return false;
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
  const authored = step?.contract?.authored;
  if (authored !== null && typeof authored === 'object') {
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
    const hasTypedFact = AUTHORED_FACT_FIELDS.some((field) => Array.isArray(authored[field]) && authored[field].length > 0);
    if (hasTypedFact) return true;
  }
  return typeof step?.contract_prose === 'string' && step.contract_prose.trim() !== '';
}

/** The steps that carry an authored contract rather than a registry projection. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countAuthoredSteps(index) {
  return (index.artifact?.steps ?? []).filter((step) => hasAuthoredContract(step)).length;
}

/** Whether a step carries at least one typed authored fact. */
// [::TICKET::] PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-383 --for-spec --no-implementation-order`.
function hasTypedAuthoredContract(step) {
  if (['synthesized', 'projected'].includes(step?.contract?.contract_origin)) return false;
  const authored = step?.contract?.authored;
  return authored !== null
    && typeof authored === 'object'
    && AUTHORED_FACT_FIELDS.some((field) => Array.isArray(authored[field]) && authored[field].length > 0);
}

/** The steps a typed check can actually evaluate: typed authored facts only. */
// [::TICKET::] PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-383 --for-spec --no-implementation-order`.
export function countTypedAuthoredSteps(index) {
  return (index.artifact?.steps ?? []).filter((step) => hasTypedAuthoredContract(step)).length;
}

/** Whether the workspace states any prose contract at all. */
// [::TICKET::] PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-383 --for-spec --no-implementation-order`.
function hasProseContractSteps(index) {
  return (index.artifact?.steps ?? []).some((step) => typeof step?.contract_prose === 'string'
    && step.contract_prose.trim() !== '');
}

/** The typed steps that declare at least one crossing. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function collectCrossingSteps(index) {
  return collectTypedSteps(index).filter((step) => Object.prototype.hasOwnProperty.call(step.contract, 'crosses'));
}

/** The distinct boundaries the typed steps cross. */
// [::TICKET::] PX-285 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-285 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countCrossingBoundaries(index) {
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
  const boundaries = new Set();
  for (const step of collectCrossingSteps(index)) {
    for (const boundary of step.contract.crosses ?? []) boundaries.add(boundary);
  }
  return boundaries.size;
}

/** The realized sequences with at least two steps. */
// [::TICKET::] PX-288 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-288 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countMultiStepSequences(index) {
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
  let count = 0;
  for (const [sequenceId, steps] of index.stepsBySequence ?? new Map()) {
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
    const sequence = index.sequencesById?.get(sequenceId);
    if (sequence?.outcome === 'notASequence') continue;
    if (steps.length >= 2) count += 1;
  }
  return count;
}

/** The realized sequences. */
// [::TICKET::] PX-288 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-288 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countRealizedSequences(index) {
  return (index.artifact?.sequences ?? []).filter((sequence) => sequence?.outcome !== 'notASequence').length;
}

/** The boundary grounds the artifact records. */
// [::TICKET::] PX-288 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-288 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countBoundaryGrounds(index) {
  return (index.artifact?.boundary_grounds ?? []).length;
}

/** Every check id, in the order the report lists its family. */
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
// [::TICKET::] PX-307 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-307 --for-spec --no-implementation-order`.
export const CHECK_REGISTRY = Object.freeze([
// [::TICKET::] PX-386 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-386 --for-spec --no-implementation-order`.
// [::TICKET::] PX-312 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-312 --for-spec --no-implementation-order`.
  check('S1.duplicate-id', 'enumeration', {
    requires: [SURFACES.OPERATIONS, SURFACES.SEQUENCES, SURFACES.STEPS],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.operations) + countRows(index.artifact?.sequences) + countRows(index.artifact?.steps),
  }),
  check('S1.step-unresolved-operation', 'enumeration', {
    requires: [SURFACES.OPERATIONS, SURFACES.STEPS],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.steps),
  }),
  check('S1.step-unresolved-sequence', 'enumeration', {
    requires: [SURFACES.SEQUENCES, SURFACES.STEPS],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.steps),
  }),
  check('S1.sequence-without-step', 'enumeration', {
    requires: [SURFACES.SEQUENCES, SURFACES.STEPS],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.sequences),
  }),
  check('S1.not-a-sequence-ground-missing', 'enumeration', {
    requires: [SURFACES.SEQUENCES],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.sequences),
  }),
  check('S3.status-initial-unknown', 'envelope', {
    requires: [SURFACES.OPERATIONS, SURFACES.OPERATION_TRANSITIONS, SURFACES.OPERATION_INITIAL_STATUS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S3.transition-target-unknown', 'envelope', {
    requires: [SURFACES.OPERATIONS, SURFACES.OPERATION_TRANSITIONS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S3.transition-out-of-terminal', 'envelope', {
    requires: [SURFACES.OPERATIONS, SURFACES.OPERATION_TRANSITIONS, SURFACES.TERMINAL_STATUSES],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S3.finality-missing-for-external', 'envelope', {
    requires: [SURFACES.OPERATIONS, SURFACES.EXTERNAL_DEPENDENCY],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S3.interface-mapping-missing', 'envelope', {
    requires: [SURFACES.OPERATIONS, SURFACES.REQUIRED_INTERFACES],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S3.interface-value-unknown', 'envelope', {
    requires: [SURFACES.OPERATIONS, SURFACES.REQUIRED_INTERFACES],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S4.boundary-contract-missing', 'boundaries', {
    requires: [SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.allocateManifest?.contract_registry),
  }),
  check('S4.contract-source-refs-missing', 'boundaries', {
    requires: [SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.allocateManifest?.contract_registry),
  }),
  check('S4.boundary-clause-missing', 'boundaries', {
    requires: [SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.allocateManifest?.contract_registry),
  }),
  check('S4.boundary-clause-extra', 'boundaries', {
    requires: [SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.allocateManifest?.contract_registry),
  }),
  check('S4.boundary-side-mismatch', 'boundaries', {
    requires: [SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.allocateManifest?.contract_registry),
  }),
  check('S4.contribution-missing', 'contribution', {
    requires: [SURFACES.REGISTRY_CONTRIBUTION],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S4.contribution-ground-missing', 'contribution', {
    requires: [SURFACES.REGISTRY_CONTRIBUTION],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S4.contribution-unowned', 'contribution', {
    requires: [SURFACES.REGISTRY_CONTRIBUTION],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S7.view-missing', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.view-package-mismatch', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.view-unit-mismatch', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.rfc-boundary-missing', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.obligation-unit-unknown', 'consistency', {
    requires: [SURFACES.OBLIGATION_UNITS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.operation-distribution-missing', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.OPERATIONS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S7.sequence-distribution-missing', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.SEQUENCES],
    claims: 'spec',
    denominator: countRealizedSequences,
  }),
  check('S7.sequence-steps-undistributed', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.SEQUENCES, SURFACES.STEPS],
    claims: 'spec',
    denominator: countRealizedSequences,
  }),
  check('S7.sequence-step-order', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.SEQUENCES, SURFACES.STEPS],
    claims: 'spec',
    denominator: countRealizedSequences,
  }),
  check('S7.step-operation-missing', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.OPERATIONS, SURFACES.STEPS],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.steps),
  }),
  check('S7.active-operation-residual', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.OPERATIONS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S7.distribution-map', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.owner-role-undeclared', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS],
    claims: 'spec',
    denominator: (index) => countRows(index.packages),
  }),
  check('S7.root-unit-uncovered', 'consistency', {
    requires: [SURFACES.PACKAGE_VIEWS, SURFACES.OPERATIONS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S5.crossing-boundary-unknown', 'meshing', {
    requires: [SURFACES.STEP_CROSSINGS],
    claims: 'spec',
    denominator: (index) => collectCrossingSteps(index).length,
  }),
  check('S5.crossing-direction-mismatch', 'meshing', {
    requires: [SURFACES.STEP_CROSSINGS, SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => collectCrossingSteps(index).length,
  }),
  check('S5.crossing-side-missing', 'meshing', {
    requires: [SURFACES.STEP_CROSSINGS, SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: countCrossingBoundaries,
  }),
  check('S5.precondition-not-implied', 'meshing', {
    requires: [SURFACES.AUTHORED_CONTRACTS],
    claims: 'spec',
    denominator: (index) => countAuthoredDeclarations(index, ['pre']),
  }),
  check('S5.consumes-not-produced', 'meshing', {
    requires: [SURFACES.AUTHORED_CONTRACTS],
    claims: 'spec',
    denominator: (index) => countAuthoredDeclarations(index, ['consumes']),
  }),
  check('S5.error-set-mismatch', 'meshing', {
    requires: [SURFACES.AUTHORED_CONTRACTS],
    claims: 'spec',
    denominator: (index) => countAuthoredDeclarations(index, ['errors']),
  }),
  check('S5.boundary-uncovered', 'meshing', {
    requires: [SURFACES.STEP_CROSSINGS, SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.treeManifest?.dependencies?.boundaries),
  }),
  check('S5.boundary-ground-unverified', 'meshing', {
    requires: [SURFACES.BOUNDARY_GROUNDS, SURFACES.CONTRACT_REGISTRY],
    claims: 'spec',
    denominator: (index) => countRows(index.treeManifest?.dependencies?.boundaries),
  }),
  check('S5.projection-only', 'meshing', {
    requires: [SURFACES.TYPED_STEP_CONTRACTS],
    claims: 'spec',
    denominator: (index) => collectTypedSteps(index).length,
  }),
  check('S5.authored-source-missing', 'meshing', {
    requires: [SURFACES.AUTHORED_CONTRACTS],
    claims: 'spec',
    denominator: (index) => countAuthoredDeclarations(index, ['pre', 'post', 'invariants']),
  }),
  check('S6.cycle', 'danger', {
    requires: [SURFACES.TYPED_STEP_CONTRACTS],
    claims: 'spec',
    denominator: (index) => collectTypedSteps(index).length,
  }),
  check('S6.unreachable-operation', 'danger', {
    requires: [SURFACES.OPERATIONS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S6.escape-ungrounded', 'danger', {
    requires: [SURFACES.OPERATIONS],
    claims: 'spec',
    denominator: countActiveOperations,
  }),
  check('S6.object-flow-missing', 'danger', {
    requires: [SURFACES.TYPED_STEP_CONTRACTS, SURFACES.SEQUENCES],
    claims: 'spec',
    denominator: countMultiStepSequences,
  }),
  check('S6.graph-empty', 'danger', {
    requires: [SURFACES.TYPED_STEP_CONTRACTS],
    claims: 'spec',
    denominator: (index) => collectTypedSteps(index).length,
  }),
  check('S6.orphan-object', 'danger', {
    requires: [SURFACES.TYPED_STEP_CONTRACTS, SURFACES.GROUNDED_OBJECTS],
    claims: 'spec',
    denominator: (index) => collectTypedSteps(index).length,
  }),
  check('S6.unannotated-repeat', 'danger', {
    requires: [SURFACES.OPERATIONS, SURFACES.STEPS],
    claims: 'spec',
    denominator: (index) => countRows(index.artifact?.steps),
  }),
  check('S6.order-contradiction', 'danger', {
    requires: [SURFACES.TYPED_STEP_CONTRACTS],
    claims: 'spec',
    denominator: (index) => collectTypedSteps(index).length,
  }),
  check('S6.boundary-effect-drift', 'danger', {
    requires: [SURFACES.BOUNDARY_EFFECTS],
    claims: 'projection',
    denominator: countActiveOperations,
  }),
]);

/** A check that executed, with the denominator and the claims it measured. */
// [::TICKET::] PX-285, PX-289, PX-290 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-285|PX-289|PX-290) --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function buildExecutedEntry(entry, denominator, evaluatedClaims = denominator) {
  return { id: entry.id, family: entry.family, status: 'executed', denominator, evaluatedClaims };
}

/** A check that could not execute, with the surface and reason. */
// [::TICKET::] PX-285, PX-289, PX-290 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-285|PX-289|PX-290) --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function buildBlockedEntry(entry, surface, reason) {
  return { id: entry.id, family: entry.family, status: 'blocked', surface, reason, denominator: 0, evaluatedClaims: 0 };
}

/** A check whose surface is present but whose evaluated claim count is zero. */
// [::TICKET::] PX-289, PX-290 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-289|PX-290) --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function buildVacuousEntry(entry, denominator) {
  return {
    id: entry.id,
    family: entry.family,
    status: 'vacuous',
    denominator,
    evaluatedClaims: 0,
    reason: 'zero evaluated claims',
  };
}

/** A check the project states does not apply, with the ground it cites. */
// [::TICKET::] PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-383 --for-spec --no-implementation-order`.
function buildNotApplicableEntry(entry, reason, ground = null) {
  return {
    id: entry.id,
    family: entry.family,
    status: 'notApplicable',
    reason,
    ground,
    denominator: 0,
    evaluatedClaims: 0,
  };
}

/** The authored applicability family each check belongs to. */
export const APPLICABILITY_KEY_BY_CHECK = Object.freeze({
  'S3.status-initial-unknown': 'S3.status',
  'S3.transition-target-unknown': 'S3.status',
  'S3.transition-out-of-terminal': 'S3.status',
  'S3.interface-mapping-missing': 'S3.interface',
  'S3.interface-value-unknown': 'S3.interface',
  'S4.contribution-missing': 'S4.contribution',
  'S4.contribution-ground-missing': 'S4.contribution',
  'S4.contribution-unowned': 'S4.contribution',
  'S5.precondition-not-implied': 'S5.meshing',
  'S5.consumes-not-produced': 'S5.meshing',
  'S5.error-set-mismatch': 'S5.meshing',
  'S5.authored-source-missing': 'S5.meshing',
  'S6.cycle': 'S6.danger',
  'S6.object-flow-missing': 'S6.danger',
  'S6.graph-empty': 'S6.danger',
  'S6.orphan-object': 'S6.danger',
  'S6.order-contradiction': 'S6.danger',
  'S6.boundary-effect-drift': 'S6.danger',
});

/** The authored not-applicable record for a check, or null. */
// [::TICKET::] PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-383 --for-spec --no-implementation-order`.
function applicabilityForCheck(checkId, index) {
  const key = APPLICABILITY_KEY_BY_CHECK[checkId];
  const record = key === undefined ? undefined : index.vocabulary?.applicability?.[key];
  return record?.applicable === false ? record : null;
}

/**
 * Classify one check by its denominator and the claims it actually evaluated.
 *
 * A zero denominator is blocked; a positive denominator with no evaluated claim is
 * vacuous; only a positive evaluated claim count is executed.
 */
// [::TICKET::] PX-289 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-289 --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
export function classifyCheck({
// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-476 --for-spec --no-implementation-order`.
  denominator,
  evaluatedClaims,
  required = true,
  applicable = true,
  emptyPopulationIsExecuted = false,
}) {
  // A declaration-based check counts an explicit empty array as the statement it is,
  // so its zero evaluated facts have already been evaluated. Callers of that shape
  // pass required=false; every other check keeps the vacuous guard.
  if (applicable === false) return { status: 'notApplicable', reason: 'declared not applicable', evaluatedClaims: 0 };
  if (denominator === 0) {
    return emptyPopulationIsExecuted
      ? { status: 'executed', reason: null, evaluatedClaims: 0 }
      : { status: 'blocked', reason: 'empty denominator', evaluatedClaims: 0 };
  }
  if (required && evaluatedClaims === 0) return { status: 'vacuous', reason: 'zero evaluated claims', evaluatedClaims: 0 };
  return { status: 'executed', reason: null, evaluatedClaims };
}

/**
 * The steps that declare one authored fact family.
 *
 * An explicit empty array is a statement ("this step has no preconditions"), so it
 * counts as a declaration. A family the author never wrote is absent, and a check
 * over it has no surface to evaluate.
 */
function countAuthoredDeclarations(index, fields) {
  let count = 0;
  for (const step of collectTypedSteps(index)) {
    const authored = step.contract?.authored;
    if (authored === null || typeof authored !== 'object') continue;
    if (fields.some((field) => Array.isArray(authored[field]))) count += 1;
  }
  return count;
}

/** The facts the authored arrays carry, which is what a typed comparison walks. */
// [::TICKET::] PX-289, PX-290, PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-289|PX-290|PX-383) --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function countAuthoredFacts(index, fields) {
  let count = 0;
  for (const step of collectTypedSteps(index)) {
    const authored = step.contract?.authored;
    if (authored === null || typeof authored !== 'object') continue;
    for (const field of fields) {
      if (Array.isArray(authored[field])) count += authored[field].length;
    }
  }
  return count;
}

/**
 * The typed checks whose denominator counts declarations rather than facts.
 *
 * An explicit empty array is an authored statement, so these checks execute over it
 * even when no fact follows. Their denominator is already zero when the family is
 * absent, which is the state that must block.
 */
const DECLARATION_DENOMINATOR_CHECK_IDS = Object.freeze(new Set([
  'S5.precondition-not-implied',
  'S5.consumes-not-produced',
  'S5.error-set-mismatch',
  'S5.authored-source-missing',
]));

/**
 * The checks whose denominator counts a population that may legitimately be empty.
 *
 * An authored `crosses: []` or an artifact with no multi-step sequence is a statement
 * the workspace measured. It is executed zero, not blocked; a missing surface still
 * blocks before this classification runs.
 */
const EMPTY_POPULATION_CHECK_IDS = Object.freeze(new Set([
  'S5.crossing-side-missing',
  'S6.object-flow-missing',
]));

// [::TICKET::] PX-383 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-383 --for-spec --no-implementation-order`.
function evaluatedClaimsFor(entry, index, denominator) {
  if (entry.id === 'S3.interface-mapping-missing' || entry.id === 'S3.interface-value-unknown') {
    const requiredInterfaces = index.vocabulary?.requiredInterfaces;
    if (!Array.isArray(requiredInterfaces) || requiredInterfaces.length === 0) return 0;
    return countActiveOperations(index) * requiredInterfaces.length;
  }
  if (entry.id === 'S5.precondition-not-implied') return countAuthoredFacts(index, ['pre']);
  if (entry.id === 'S5.consumes-not-produced') return countAuthoredFacts(index, ['consumes']);
  if (entry.id === 'S5.error-set-mismatch') return countAuthoredFacts(index, ['errors']);
  if (entry.id === 'S5.authored-source-missing') return countAuthoredFacts(index, ['pre', 'post', 'invariants']);
  if (entry.id === 'S6.boundary-effect-drift') return countActiveOperations(index);
  return denominator;
}

/** The first reason a descriptor cannot execute over this index, or null. */
// [::TICKET::] PX-285, PX-286 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-285|PX-286) --for-spec --no-implementation-order`.
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
function findBlockingReason(entry, index) {
  for (const surface of entry.requires) {
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
    const availability = surfaceAvailabilityOf(index, surface);
    if (!availability.present) return { surface, reason: `${surface} is absent` };
    if (entry.claims === 'spec' && availability.origin === ORIGIN.MIGRATION) {
      return {
        surface,
        reason: `${surface} is synthesized by migration (authored ${availability.authoredCardinality}/${availability.cardinality})`,
      };
    }
    if (entry.claims === 'spec' && availability.origin === ORIGIN.UNKNOWN) {
      return { surface, reason: `${surface} has unknown provenance; rerun migrate-v3 with annotations` };
    }
  }
  return null;
}

/**
 * The status of every check in one family.
 *
 * `skippedReasons` is reserved for a family that can state a more precise reason than
 * the generic surface message, such as the vocabulary derivation text. A reason in
 * this map blocks the check even when the surface record looks present.
 *
 * @param {string} family
 * @param {object} index
 * @param {Map<string, string>} [skippedReasons] — check id to the reason it could not run
 * @returns {Array<{id: string, family: string, status: string, surface?: string,
 *   reason?: string, denominator?: number}>}
 */
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
// [::TICKET::] PX-384 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-384 --for-spec --no-implementation-order`.
// [::TICKET::] PX-385 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-385 --for-spec --no-implementation-order`.
export function buildFamilySubChecks(family, index, skippedReasons = new Map()) {
  return CHECK_REGISTRY
    .filter((entry) => entry.family === family)
    .map((entry) => {
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
      const stated = skippedReasons.get(entry.id);
      if (stated !== undefined) {
        const surface = typeof stated === 'string' ? (entry.requires[0] ?? 'unknown') : stated.surface;
        const reason = typeof stated === 'string' ? stated : stated.reason;
        return buildBlockedEntry(entry, surface, reason);
      }
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
      const applicability = applicabilityForCheck(entry.id, index);
      if (applicability !== null) {
        return buildNotApplicableEntry(entry, 'declared not applicable', applicability.ground);
      }
      const reason = findBlockingReason(entry, index);
      if (reason !== null) return buildBlockedEntry(entry, reason.surface, reason.reason);
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
      const denominator = entry.denominator(index);
      // A prose-only step set is not typed evidence, so the typed checks do not apply.
      // A step set that authored any typed fact has declared itself typed: an empty
      // fact family is then a missing surface with a producer, not a prose artifact.
      if (denominator === 0
        && entry.requires.includes(SURFACES.AUTHORED_CONTRACTS)
        && hasProseContractSteps(index)
        && countTypedAuthoredSteps(index) === 0) {
        return buildNotApplicableEntry(entry, 'prose contracts are not typed evidence');
      }
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
      const evaluatedClaims = evaluatedClaimsFor(entry, index, denominator);
// [::TICKET::] PX-295, PX-296 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-295, PX-296 --for-spec --no-implementation-order`.
      const resolution = classifyCheck({
        denominator,
        evaluatedClaims,
        required: !DECLARATION_DENOMINATOR_CHECK_IDS.has(entry.id),
        emptyPopulationIsExecuted: EMPTY_POPULATION_CHECK_IDS.has(entry.id),
      });
      if (resolution.status === 'blocked') {
        return buildBlockedEntry(entry, entry.requires[0] ?? 'unknown', resolution.reason);
      }
      if (resolution.status === 'vacuous') return buildVacuousEntry(entry, denominator);
      return buildExecutedEntry(entry, denominator, resolution.evaluatedClaims);
    });
}
