// @verifies C013
'use strict';

/**
 * The candidate schema is the machine contract `create` validates before it
 * persists a candidate. The contract says `create` assigns `id`, fingerprint,
 * `status` and `note`, so the documented input omits them. Validation must
 * accept that input; it must still reject an explicit status outside the enum.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const CLAUDE_DIR = path.resolve(__dirname, '../../..');
const WORKSPACE = path.resolve(CLAUDE_DIR, '..');
const SCHEMA_MODULE = path.join(CLAUDE_DIR, 'scripts/pickup-conver-update-candidates/schema.js');
const { validateCandidate } = require(SCHEMA_MODULE);

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function documentedCandidate(overrides = {}) {
  return {
    location: {
      file: '.claude/scripts/pickup-conver-update-candidates/schema.js',
      hunkHeader: '@@ -1,1 +1,1 @@',
      lineStart: 1,
      lineEnd: 1,
    },
    changeType: 'modified',
    primaryCriterion: 'correctness',
    secondaryCriteria: [],
    generalization: 'direct',
    symptom: 'A symptom observed in real use.',
    remedy: 'A remedy that resolves it.',
    scope: 'Only the named decision changes.',
    risk: 'The named decision is unchanged.',
    verification: 'A test covers the remedy.',
    impact: 'high',
    confidence: 'high',
    riskLevel: 'low',
    evidence: {
      patch: 'diff --git a/example b/example',
      upstreamRef: 'origin/main',
      upstreamCommit: '0000000000000000000000000000000000000000',
      diffStat: '1 file changed, 1 insertion(+), 1 deletion(-)',
      extractCommand: 'git diff -U3 -- example',
      observedAt: '2026-01-01T00:00:00.000Z',
    },
    ...overrides,
  };
}

describe('pickup candidate validation', () => {
  test('accepts the documented input, where create assigns the status', () => {
    const result = validateCandidate(documentedCandidate(), {
      workspace: WORKSPACE,
      claudeDir: CLAUDE_DIR,
    });
    assert.deepStrictEqual(result, { ok: true });
  });

  test('still rejects an explicit status outside the enum', () => {
    const result = validateCandidate(documentedCandidate({ status: 'draft' }), {
      workspace: WORKSPACE,
      claudeDir: CLAUDE_DIR,
    });
    assert.strictEqual(result.ok, false);
    assert.ok(result.findings.some((finding) => finding.field === 'status'));
  });
});
