'use strict';

/**
 * diagnostic.js — the one five-field failure block every pipeline check writes.
 *
 * A check that only prints a code forces the agent to reverse-engineer the
 * cause and the repair. This helper fixes the five fields, bounds the evidence
 * and keeps the machine code on the first line for existing parsers.
 */

const MAX_EVIDENCE_CHARS = 2000;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Print one diagnostic block to stdout, or to the caller's stream. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function emitDiagnostic(input) {
  const {
    code,
    problem,
    cause,
    why,
    remedy,
    recheck,
    evidence = '',
    stream = process.stdout,
  } = input;
  const bounded = String(evidence)
    .slice(-MAX_EVIDENCE_CHARS)
    .replace(CONTROL_CHARS, '');
  const evidenceLine = bounded === '' ? '' : `\nEvidence: ${bounded}`;
  stream.write(
    `[ERROR] ${code}\n` +
      `Problem: ${problem}\n` +
      `Cause: ${cause}\n` +
      `Why: ${why}\n` +
      `Remedy: ${remedy}\n` +
      `Recheck: ${recheck}` +
      `${evidenceLine}\n`,
  );
}

module.exports = { emitDiagnostic };
