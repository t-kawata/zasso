// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// A finding is the only currency between assist modules.
// The schema is intentionally small and every field is required for a usable repair.

export const SEVERITY = Object.freeze({
  ADVISORY: 'advisory',
  BLOCKING: 'blocking',
});

const SEVERITIES = new Set(Object.values(SEVERITY));
const REQUIRED_TEXT_FIELDS = ['code', 'subject', 'why', 'fix'];

/** Validate one finding and return a normalized object. */
export function createFinding(input = {}) {
  const {
    code,
    severity = SEVERITY.ADVISORY,
    subject,
    why,
    fix,
    options = [],
    evidence = [],
    route = null,
    recheck = null,
  } = input;
  const required = { code, severity, subject, why, fix };
  for (const field of REQUIRED_TEXT_FIELDS) {
    if (typeof required[field] !== 'string' || required[field].trim().length === 0) {
      throw new Error(`finding requires a non-empty ${field}`);
    }
  }
  if (!SEVERITIES.has(severity)) {
    throw new Error(`finding severity must be one of ${[...SEVERITIES].join(', ')}`);
  }
  return {
    code,
    severity,
    subject,
    why,
    fix,
    options: Array.isArray(options) ? [...options] : [],
    evidence: Array.isArray(evidence) ? [...evidence] : [],
    route,
    recheck,
  };
}

export function advisory(input) {
  return createFinding({ ...input, severity: SEVERITY.ADVISORY });
}

export function blocking(input) {
  return createFinding({ ...input, severity: SEVERITY.BLOCKING });
}
