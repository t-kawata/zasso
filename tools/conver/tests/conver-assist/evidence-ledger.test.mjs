// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// PX-505 @verifies C008 C009
//
// Evidence items carry file, line, and why. The decision ledger and the lessons
// store are append-only and never rewrite an earlier record.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildEvidence } from '../../.claude/scripts/conver/assist/lib/evidence.mjs';
import {
  appendDecision,
  readDecisions,
} from '../../.claude/scripts/conver/assist/lib/decision-ledger.mjs';
import {
  appendLesson,
  readLessons,
} from '../../.claude/scripts/conver/assist/lib/lessons.mjs';
import { cleanup, createWorkspace } from './support/workspace.mjs';

test('C008: a ticket node produces an evidence item with file, line, and why', () => {
  const root = createWorkspace({
    tickets: [{ title: 'A', nodeIds: ['N1'], referenceSection: 'RFC.md section 1' }],
    artifacts: {
      'RFC-GRAPH.json': {
        nodes: [{ id: 'N1', title: 'A node', file: 'src/a.js', line: 12 }],
        edges: [],
      },
    },
  });
  try {
    const items = buildEvidence({ workspaceRoot: root, ticketKey: 'P0-1' });
    assert.ok(items.length > 0);
    const nodeItem = items.find((item) => item.file === 'src/a.js');
    assert.ok(nodeItem);
    assert.equal(nodeItem.line, 12);
    assert.ok(nodeItem.why.length > 0);
  } finally {
    cleanup(root);
  }
});

test('C008: a ticket without graph nodes falls back to its target files', () => {
  const root = createWorkspace({
    tickets: [{ title: 'A', default_files: ['src/fallback.js'] }],
  });
  try {
    const items = buildEvidence({ workspaceRoot: root, ticketKey: 'P0-1' });
    assert.ok(items.some((item) => item.file === 'src/fallback.js'));
    assert.ok(items.every((item) => item.why.length > 0));
  } finally {
    cleanup(root);
  }
});

test('C009: two decisions preserve order and the first record byte-identically', () => {
  const root = createWorkspace();
  try {
    const target = join(root, 'assist-decisions.jsonl');
    const first = { context: 'ctx', options: ['a', 'b'], chosen: 'a', rationale: 'r', evidence: ['e'] };
    appendDecision(target, first);
    appendDecision(target, { ...first, chosen: 'b' });
    const records = readDecisions(target);
    assert.equal(records.length, 2);
    assert.deepEqual(records[0], first);
    assert.equal(readFileSync(target, 'utf8').trim().split('\n').length, 2);
  } finally {
    cleanup(root);
  }
});

test('C009: an incomplete decision record is refused', () => {
  const root = createWorkspace();
  try {
    assert.throws(
      () => appendDecision(join(root, 'assist-decisions.jsonl'), { context: 'ctx' }),
      /decision record/i,
    );
  } finally {
    cleanup(root);
  }
});

test('C009: lessons append and read without rewriting', () => {
  const root = createWorkspace();
  try {
    const target = join(root, 'assist-lessons.jsonl');
    appendLesson(target, { topic: 'cycle', lesson: 'split provider and consumer' });
    appendLesson(target, { topic: 'gate', lesson: 'fail closed' });
    const lessons = readLessons(target);
    assert.equal(lessons.length, 2);
    assert.equal(lessons[0].topic, 'cycle');
  } finally {
    cleanup(root);
  }
});
