// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// PX-506 @verifies C006
//
// A deterministic failure is named; the watcher stops only when the explicit flag is on.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyGateFailure,
  isDeterministicFailure,
  shouldStopBeforeBackoff,
} from '../../.claude/scripts/conver/assist/lib/failure-classifier.mjs';

test('C006: a cycle is deterministic and a lock timeout is transient', () => {
  assert.equal(classifyGateFailure({ code: 'PREREQUISITE_CYCLE' }).classification, 'deterministic');
  assert.equal(classifyGateFailure(new Error('ORDER_CYCLE')).classification, 'deterministic');
  assert.equal(classifyGateFailure({ code: 'LOCK_TIMEOUT' }).classification, 'transient');
  assert.equal(isDeterministicFailure('IDENTITY_DUPLICATE_KEY'), true);
  assert.equal(isDeterministicFailure('network timeout'), false);
});

test('C006: no backoff only when deterministic and enabled', () => {
  assert.equal(shouldStopBeforeBackoff({ classification: 'deterministic', enabled: true }), true);
  assert.equal(shouldStopBeforeBackoff({ classification: 'deterministic', enabled: false }), false);
  assert.equal(shouldStopBeforeBackoff({ classification: 'transient', enabled: true }), false);
});

test('boundary: an unknown error is transient with low confidence', () => {
  const result = classifyGateFailure('something happened');
  assert.equal(result.classification, 'transient');
  assert.equal(result.confidence, 'low');
});
