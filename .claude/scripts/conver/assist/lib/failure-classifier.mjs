// Deterministic failures are named so a caller can choose to stop instead of retry.

export const DETERMINISTIC_CODES = Object.freeze([
  'PREREQUISITE_CYCLE',
  'ORDER_CYCLE',
  'IMPLEMENTATION_ORDER_CYCLE',
  'CYCLE_REPORT_BLOCKED',
  'STALE_CYCLE_VERDICT',
  'UNRESOLVED_CYCLE',
  'IDENTITY_DUPLICATE_KEY',
  'CONTRACT_CLAUSE_UNTESTED',
]);

const DETERMINISTIC_TERMS = /cycle|prerequisite|order|schema|contract|stub|identity|duplicate/i;
const TRANSIENT_TERMS = /lock|timeout|temporary|network|busy|econn/i;

/** Extract a code and message from an Error, a finding, or a string. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function partsOf(input) {
  if (typeof input === 'string') return { code: null, message: input };
  if (input instanceof Error) return { code: input.code ?? null, message: input.message };
  if (input !== null && typeof input === 'object') {
    return { code: input.code ?? null, message: input.message ?? input.why ?? '' };
  }
  return { code: null, message: String(input) };
}

/** Classify one failure. */
export function classifyGateFailure(input) {
  const { code, message } = partsOf(input);
  const text = `${code ?? ''} ${message}`;
  if ((typeof code === 'string' && DETERMINISTIC_CODES.includes(code)) || DETERMINISTIC_TERMS.test(text)) {
    return {
      classification: 'deterministic',
      code,
      confidence: 'high',
      why: `the failure names a deterministic condition: ${code ?? message}`,
      next: 'fix the named invariant; do not retry the same input',
    };
  }
  if (TRANSIENT_TERMS.test(text)) {
    return {
      classification: 'transient',
      code,
      confidence: 'high',
      why: `the failure names a transient condition: ${message}`,
      next: 'retry after the condition clears',
    };
  }
  return {
    classification: 'transient',
    code,
    confidence: 'low',
    why: 'no deterministic term was found',
    next: 'inspect the full error before retrying; attach the next report',
  };
}

/** Whether the failure is deterministic. */
export function isDeterministicFailure(input) {
  return classifyGateFailure(input).classification === 'deterministic';
}

/** Whether a caller should stop before registering exponential backoff. */
export function shouldStopBeforeBackoff({ classification, enabled }) {
  return classification === 'deterministic' && enabled === true;
}
