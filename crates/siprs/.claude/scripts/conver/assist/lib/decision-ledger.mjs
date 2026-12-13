// Append-only decision ledger. A decision is a judgment record, never an edit.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const REQUIRED_TEXT = ['context', 'chosen', 'rationale'];

/** Validate one decision record and return its normalized form. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function normalizeDecision(record) {
  for (const field of REQUIRED_TEXT) {
    if (typeof record?.[field] !== 'string' || record[field].trim().length === 0) {
      throw new Error(`decision record requires a non-empty ${field}`);
    }
  }
  if (!Array.isArray(record.options)) {
    throw new Error('decision record requires an options array');
  }
  if (!Array.isArray(record.evidence)) {
    throw new Error('decision record requires an evidence array');
  }
  return {
    context: record.context,
    options: [...record.options],
    chosen: record.chosen,
    rationale: record.rationale,
    evidence: [...record.evidence],
  };
}

/** Append one decision as a JSON line. Existing bytes are never rewritten. */
export function appendDecision(target, record) {
  const normalized = normalizeDecision(record);
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(normalized)}\n`, 'utf8');
  return normalized;
}

/** Read all decision records in file order. */
export function readDecisions(target) {
  if (!existsSync(target)) return [];
  const text = readFileSync(target, 'utf8').trim();
  if (text.length === 0) return [];
  return text.split('\n').map((line) => JSON.parse(line));
}
