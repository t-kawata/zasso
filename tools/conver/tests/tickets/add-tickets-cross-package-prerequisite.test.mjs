// PX-504 @verifies C002
//
// The owner table records the implementer ticket key of a foreign package, so a
// cross-package sequence prerequisite can name the exact provider ticket.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { buildOperationOwners } = require('../../.claude/scripts/tickets/add-tickets-for-phase.js');
const { ticketPrerequisites } = require('../../.claude/scripts/sequences-slice/lib/implementation-order.mjs');

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function ticketDocument(ticket) {
  return {
    title: 'fixture',
    round: 1,
    metadata: { source: 'fixture', generatedAt: '2026-12-13' },
    phases: [{ id: 0, name: 'P0', summary: '', nodeIds: [], tickets: [ticket] }],
  };
}

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function buildWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px504-owner-'));
  writeJson(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), {
    status: 'COMPLETE',
    workspace: {
      packages: [
        { id: 'pkg-1', name: 'pkg-1', path: 'crates/pkg-1' },
        { id: 'pkg-2', name: 'pkg-2', path: 'crates/pkg-2' },
      ],
    },
  });
  writeJson(path.join(root, 'crates/pkg-1/SEQUENCES.json'), {
    packageId: 'pkg-1',
    ownedOperationUnits: [{ unitId: 'op-op-a', operationId: 'op-a', roleCandidate: 'implementer' }],
  });
  writeJson(path.join(root, 'crates/pkg-2/SEQUENCES.json'), {
    packageId: 'pkg-2',
    ownedOperationUnits: [{ unitId: 'op-op-b', operationId: 'op-b', roleCandidate: 'implementer' }],
  });
  writeJson(path.join(root, 'crates/pkg-1/Tickets.json'), ticketDocument({
    id: 1,
    phaseId: 0,
    title: 'provider',
    status: 'done',
    distribution: { units: [{ unitId: 'op-op-a', kind: 'operation', obligation: { mode: 'implement' } }] },
  }));
  const consumer = {
    id: 1,
    phaseId: 0,
    title: 'consumer',
    status: 'todo',
    distribution: { units: [{ unitId: 'op-op-b', kind: 'operation', obligation: { mode: 'implement' } }] },
  };
  writeJson(path.join(root, 'crates/pkg-2/Tickets.json'), ticketDocument(consumer));
  return { root, consumer };
}

test('C002: buildOperationOwners records the foreign implementer ticket key', () => {
  const { root, consumer } = buildWorkspace();
  const view = JSON.parse(fs.readFileSync(path.join(root, 'crates/pkg-2/SEQUENCES.json'), 'utf8'));
  const owners = buildOperationOwners({
    view,
    workspaceRoot: root,
    tickets: [consumer],
    rolesByPackage: {},
    activeOperationIds: null,
  });
  assert.equal(owners.get('op-a').implementerTicketKeys['pkg-1'], 'P0-1');
});

test('C002: the cross-package prerequisite names the provider ticket', () => {
  const { root, consumer } = buildWorkspace();
  const view = JSON.parse(fs.readFileSync(path.join(root, 'crates/pkg-2/SEQUENCES.json'), 'utf8'));
  const owners = buildOperationOwners({
    view,
    workspaceRoot: root,
    tickets: [consumer],
    rolesByPackage: {},
    activeOperationIds: null,
  });
  const result = ticketPrerequisites({
    tickets: [consumer],
    graph: { edges: [] },
    artifact: {
      sequences: [{ id: 'e-s1' }],
      steps: [
        { id: 'st-a', sequence: 'e-s1', operation: 'op-a', contract: { produces: ['object:a'], consumes: [] } },
        { id: 'st-b', sequence: 'e-s1', operation: 'op-b', contract: { produces: [], consumes: ['object:a'] } },
      ],
    },
    operationOwners: owners,
    packageId: 'pkg-2',
    treeManifest: { dependencies: { dag: { canonical_edges: [] } } },
  });
  const entries = result.prerequisites.get('P0-1');
  assert.deepEqual(entries.find((entry) => entry.source === 'sequence:e-s1:st-a->st-b'), {
    package: 'pkg-1',
    ticket: 'P0-1',
    kind: 'implementation',
    source: 'sequence:e-s1:st-a->st-b',
    ordering: 'display',
  });
});
