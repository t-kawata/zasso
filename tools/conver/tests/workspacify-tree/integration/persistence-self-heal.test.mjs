import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ensurePersistenceMatrixForTree } from '../../../.claude/scripts/workspacify-tree/run.mjs';
import {
  makePersistenceDecisions,
  relationalPolicy,
} from '../../workspacify-expand/helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C004 C005 C006 the tree gate self-heals ports, contracts and boundaries', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-tree-persistence-integration-'));
  const decisionsPath = join(root, 'DECISIONS.json');
  const decisions = makePersistenceDecisions([], relationalPolicy());
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const result = ensurePersistenceMatrixForTree({ decisions, decisionsPath });
  assert.equal(result.status, 'SELF_HEALED');

  const written = JSON.parse(readFileSync(decisionsPath, 'utf8'));
  assert.equal(written.workspace.length, 6);
  const port = written.adapters.ports.find((entry) => entry.engine_model === 'relational');
  assert.equal(port !== undefined, true);
  assert.equal(port.implementedBy.length, 4);
  assert.equal(Object.values(written.adapters.store_contract).every((contract) => contract.from_connection === true), true);
  assert.equal(Object.values(written.adapters.store_contract).every((contract) => contract.injected_not_closed === true), true);
  assert.equal(written.boundaries.filter((boundary) => boundary.connectionKind === 'store_adapter').length, 4);
  assert.equal(written.boundaries.filter((boundary) => boundary.connectionKind === 'conformance').length, 3);
  assert.equal(written.semantic_review.status, 'APPROVED');

  const firstBytes = readFileSync(decisionsPath, 'utf8');
  const second = ensurePersistenceMatrixForTree({ decisions, decisionsPath });
  assert.equal(second.status, 'PASS');
  assert.equal(readFileSync(decisionsPath, 'utf8'), firstBytes);
});
