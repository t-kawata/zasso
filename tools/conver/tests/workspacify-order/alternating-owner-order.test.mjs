// PX-504 @verifies C001 C006
//
// An e-s10-shaped sequence alternates package ownership. The package order must
// stay architectural, the sidecar must stay acyclic, and the sequence relation
// must survive as a display prerequisite.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ORDER_SCRIPT = path.resolve('.claude/scripts/workspacify-order/run.mjs');
const VERIFY_SCRIPT = path.resolve('.claude/scripts/sequences-slice/verify-implementation-order.mjs');

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function packageDocument(tickets) {
  return {
    title: 'fixture',
    round: 1,
    metadata: { source: 'fixture', generatedAt: '2026-12-13' },
    phases: [{ id: 0, name: 'P0', summary: '', nodeIds: [], tickets }],
  };
}

// [::TICKET::] PX-504, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-504|PX-534)' --for-spec --no-implementation-order`.
function buildAlternatingWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px504-alternating-'));
  writeJson(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), {
    status: 'COMPLETE',
    workspace: {
      packages: [
        { id: 'pkg-1', name: 'pkg-1', path: 'crates/pkg-1' },
        { id: 'pkg-2', name: 'pkg-2', path: 'crates/pkg-2' },
      ],
    },
    dependencies: { dag: { canonical_edges: [] } },
  });
  const allocateManifest = {
    status: 'COMPLETE',
    implementation_order: { serial: ['pkg-1', 'pkg-2'], levels: [['pkg-1', 'pkg-2']] },
    contract_registry: [],
  };
  writeJson(path.join(root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json'), allocateManifest);
  writeJson(path.join(root, 'SYSTEM-DESIGN-sequences.json'), {
    sequences: [{ id: 'e-s10' }],
    steps: [
      { id: 'st-cluster-foca', sequence: 'e-s10', operation: 'op-a', contract: { produces: ['object:a'], consumes: [] } },
      { id: 'st-anycast-find', sequence: 'e-s10', operation: 'op-b', contract: { produces: ['object:b'], consumes: ['object:a'] } },
      { id: 'st-drain-flush', sequence: 'e-s10', operation: 'op-c', contract: { produces: ['object:c'], consumes: ['object:b'] } },
      { id: 'st-anycast-probe', sequence: 'e-s10', operation: 'op-d', contract: { produces: [], consumes: ['object:c'] } },
    ],
  });
  writeJson(path.join(root, 'crates/pkg-1/SEQUENCES.json'), {
    packageId: 'pkg-1',
    ownedOperationUnits: [
      { unitId: 'op-op-a', operationId: 'op-a', roleCandidate: 'implementer' },
      { unitId: 'op-op-d', operationId: 'op-d', roleCandidate: 'implementer' },
    ],
  });
  writeJson(path.join(root, 'crates/pkg-2/SEQUENCES.json'), {
    packageId: 'pkg-2',
    ownedOperationUnits: [
      { unitId: 'op-op-b', operationId: 'op-b', roleCandidate: 'implementer' },
      { unitId: 'op-op-c', operationId: 'op-c', roleCandidate: 'implementer' },
    ],
  });
  writeJson(path.join(root, 'crates/pkg-1/PKG-GRAPH.json'), { edges: [], nodes: [] });
  writeJson(path.join(root, 'crates/pkg-2/PKG-GRAPH.json'), { edges: [], nodes: [] });
  writeJson(path.join(root, 'crates/pkg-1/Tickets.json'), packageDocument([
    {
      id: 1,
      phaseId: 0,
      title: 'provider',
      status: 'done',
      nodeIds: ['N0001'],
      distribution: { units: [{ unitId: 'op-op-a', kind: 'operation', obligation: { mode: 'implement' } }] },
    },
    {
      id: 2,
      phaseId: 0,
      title: 'consumer',
      status: 'todo',
      nodeIds: ['N0004'],
      distribution: { units: [{ unitId: 'op-op-d', kind: 'operation', obligation: { mode: 'implement' } }] },
      prerequisites: [{
        package: 'pkg-2',
        ticket: 'P0-2',
        kind: 'implementation',
        source: 'sequence:e-s10:st-drain-flush->st-anycast-probe',
        ordering: 'display',
      }],
    },
  ]));
  writeJson(path.join(root, 'crates/pkg-2/Tickets.json'), packageDocument([
    {
      id: 1,
      phaseId: 0,
      title: 'consumer',
      status: 'todo',
      nodeIds: ['N0002'],
      distribution: { units: [{ unitId: 'op-op-b', kind: 'operation', obligation: { mode: 'implement' } }] },
      prerequisites: [{
        package: 'pkg-1',
        ticket: 'P0-1',
        kind: 'implementation',
        source: 'sequence:e-s10:st-cluster-foca->st-anycast-find',
        ordering: 'display',
      }],
    },
    {
      id: 2,
      phaseId: 0,
      title: 'provider',
      status: 'done',
      nodeIds: ['N0003'],
      distribution: { units: [{ unitId: 'op-op-c', kind: 'operation', obligation: { mode: 'implement' } }] },
      prerequisites: [{
        ticket: 'P0-1',
        kind: 'implementation',
        source: 'sequence:e-s10:st-anycast-find->st-drain-flush',
        ordering: 'display',
      }],
    },
  ]));
  return { root, allocateManifest };
}

test('C001: an alternating-owner sequence does not make the package order cyclic', () => {
  const { root } = buildAlternatingWorkspace();
  const run = spawnSync(process.execPath, [ORDER_SCRIPT], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /pkg-1/);
  assert.match(run.stdout, /pkg-2/);
});

test('C006: the written sidecar is acyclic and keeps the sequence as a display prerequisite', () => {
  const { root, allocateManifest } = buildAlternatingWorkspace();
  const run = spawnSync(
    process.execPath,
    [VERIFY_SCRIPT, `--workspace=${root}`, '--write'],
    { encoding: 'utf8' },
  );
  assert.equal(run.status, 0, run.stderr);
  const sidecar = JSON.parse(fs.readFileSync(path.join(root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json'), 'utf8'));
  assert.equal(sidecar.schemaVersion, 1);
  assert.deepEqual(sidecar.implementationOrder.serial, ['pkg-1', 'pkg-2']);
  assert.deepEqual(sidecar.implementationOrder.levels, [['pkg-1', 'pkg-2']]);
  assert.deepEqual(sidecar.buildOrder, allocateManifest.implementation_order);
  for (const source of [
    'sequence:e-s10:st-cluster-foca->st-anycast-find',
    'sequence:e-s10:st-drain-flush->st-anycast-probe',
  ]) {
    assert.ok(sidecar.prerequisites.some((entry) => entry.kind === 'sequence' && entry.source === source), source);
  }
});

// [::TICKET::] PX-504, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-504|PX-534)' --for-spec --no-implementation-order`.
function buildTicketCycleWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px504-cycle-'));
  writeJson(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), {
    status: 'COMPLETE',
    workspace: {
      packages: [
        { id: 'pkg-1', name: 'pkg-1', path: 'crates/pkg-1' },
        { id: 'pkg-2', name: 'pkg-2', path: 'crates/pkg-2' },
      ],
    },
    dependencies: { dag: { canonical_edges: [] } },
  });
  writeJson(path.join(root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json'), {
    status: 'COMPLETE',
    implementation_order: { serial: ['pkg-1', 'pkg-2'], levels: [['pkg-1', 'pkg-2']] },
    contract_registry: [],
  });
  writeJson(path.join(root, 'SYSTEM-DESIGN-sequences.json'), {
    sequences: [{ id: 'e-s1' }, { id: 'e-s2' }],
    steps: [
      { id: 'st-a', sequence: 'e-s1', operation: 'op-a', contract: { produces: ['object:a'], consumes: [] } },
      { id: 'st-b', sequence: 'e-s1', operation: 'op-b', contract: { produces: [], consumes: ['object:a'] } },
      { id: 'st-c', sequence: 'e-s2', operation: 'op-c', contract: { produces: ['object:c'], consumes: [] } },
      { id: 'st-d', sequence: 'e-s2', operation: 'op-d', contract: { produces: [], consumes: ['object:c'] } },
    ],
  });
  writeJson(path.join(root, 'crates/pkg-1/SEQUENCES.json'), {
    packageId: 'pkg-1',
    ownedOperationUnits: [
      { unitId: 'op-op-a', operationId: 'op-a', roleCandidate: 'implementer' },
      { unitId: 'op-op-d', operationId: 'op-d', roleCandidate: 'implementer' },
    ],
  });
  writeJson(path.join(root, 'crates/pkg-2/SEQUENCES.json'), {
    packageId: 'pkg-2',
    ownedOperationUnits: [
      { unitId: 'op-op-b', operationId: 'op-b', roleCandidate: 'implementer' },
      { unitId: 'op-op-c', operationId: 'op-c', roleCandidate: 'implementer' },
    ],
  });
  writeJson(path.join(root, 'crates/pkg-1/PKG-GRAPH.json'), { edges: [], nodes: [] });
  writeJson(path.join(root, 'crates/pkg-2/PKG-GRAPH.json'), { edges: [], nodes: [] });
  writeJson(path.join(root, 'crates/pkg-1/Tickets.json'), packageDocument([{
    id: 1,
    phaseId: 0,
    title: 'both ends',
    status: 'todo',
    distribution: { units: [
      { unitId: 'op-op-a', kind: 'operation', obligation: { mode: 'implement' } },
      { unitId: 'op-op-d', kind: 'operation', obligation: { mode: 'implement' } },
    ] },
    prerequisites: [{
      package: 'pkg-2',
      ticket: 'P0-1',
      kind: 'implementation',
      source: 'sequence:e-s2:st-c->st-d',
        ordering: 'display',
    }],
  }]));
  writeJson(path.join(root, 'crates/pkg-2/Tickets.json'), packageDocument([{
    id: 1,
    phaseId: 0,
    title: 'both ends',
    status: 'todo',
    distribution: { units: [
      { unitId: 'op-op-b', kind: 'operation', obligation: { mode: 'implement' } },
      { unitId: 'op-op-c', kind: 'operation', obligation: { mode: 'implement' } },
    ] },
    prerequisites: [{
      package: 'pkg-1',
      ticket: 'P0-1',
      kind: 'implementation',
      source: 'sequence:e-s1:st-a->st-b',
        ordering: 'display',
    }],
  }]));
  return root;
}

test('C005: a display-only cross-package sequence cycle is accepted while a true ticket cycle still refuses', async () => {
  const root = buildTicketCycleWorkspace();
  const run = spawnSync(
    process.execPath,
    [VERIFY_SCRIPT, `--workspace=${root}`, '--write'],
    { encoding: 'utf8' },
  );
  // Cross-package sequence relations are display prerequisites by policy (PX-504): they
  // no longer constitute implementation waits, so the alternating sequence does not
  // refuse the sidecar. A true implementation cycle is still refused by the detector.
  assert.equal(run.status, 0, run.stderr);
  assert.equal(fs.existsSync(path.join(root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json')), true);
  const { detectTicketPrerequisiteCycle } = await import('../../.claude/scripts/sequences-slice/lib/implementation-order.mjs');
  const cycle = detectTicketPrerequisiteCycle([
    { providerPackage: 'pkg-1', providerTicket: 'P0-1', consumerPackage: 'pkg-2', consumerTicket: 'P0-1', source: 'sequence:e-s2:st-c->st-d' },
    { providerPackage: 'pkg-2', providerTicket: 'P0-1', consumerPackage: 'pkg-1', consumerTicket: 'P0-1', source: 'sequence:e-s1:st-a->st-b' },
  ]);
  assert.equal(cycle.ok, false);
  assert.equal(cycle.findings[0].code, 'PREREQUISITE_CYCLE');
});
