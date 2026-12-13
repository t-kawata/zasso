// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Triage classifies a failure without changing the watcher. The classification is
// advisory until a later ticket opts into deterministic fail-fast.

const DETERMINISTIC_TERMS = [
  'cycle',
  'prerequisite',
  'order',
  'schema',
  'contract',
  'stub',
  'identity',
  'duplicate',
];
const TRANSIENT_TERMS = ['lock', 'timeout', 'temporary', 'network', 'busy', 'econn'];

/** Classify one error string. */
export function classifyFailure(message = '') {
  const text = String(message).toLowerCase();
  const deterministic = DETERMINISTIC_TERMS.find((term) => text.includes(term));
  if (deterministic !== undefined) {
    return {
      classification: 'deterministic',
      confidence: 'high',
      why: `the error names a deterministic condition: ${deterministic}`,
      next: 'fix the named invariant; do not retry the same input',
    };
  }
  const transient = TRANSIENT_TERMS.find((term) => text.includes(term));
  if (transient !== undefined) {
    return {
      classification: 'transient',
      confidence: 'high',
      why: `the error names a transient condition: ${transient}`,
      next: 'retry after the condition clears',
    };
  }
  return {
    classification: 'transient',
    confidence: 'low',
    why: 'no deterministic term was found',
    next: 'inspect the full error before retrying; attach the next report',
  };
}
