'use strict';

/**
 * PX-534 C005 — formula node ownership outranks file-only candidates and closure
 * normalizes arrow and typed annotation forms.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { extractFormulas, uniqueFormulas } = require('../../.claude/scripts/spec-formula/index.mjs');
const { sha256Hex } = require('../../.claude/scripts/workspacify-tree/lib/hash.mjs');
const { mergeFormulasToTickets } = require('../../.claude/scripts/tickets/merge-formulas-to-tickets.js');
const { verifyClosure } = require('../../.claude/scripts/tickets/verify-ticket-closure.js');

const SPEC_TEXT = ['# Specification', '', '\\[ M=2^b \\]', ''].join('\n');

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function formulaFixture(tickets) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px534-formula-'));
  const specPath = path.join(root, 'spec.md');
  fs.writeFileSync(specPath, SPEC_TEXT, 'utf8');
  const formula = uniqueFormulas(extractFormulas(SPEC_TEXT))[0];
  const sidecar = {
    version: 1,
    specDigest: sha256Hex(Buffer.from(SPEC_TEXT, 'utf8')),
    rfcDigest: 'a'.repeat(64),
    specPath: 'spec.md',
    rfcPath: 'RFC.md',
    formulas: [{
      id: formula.id,
      digest: formula.digest,
      body: formula.body,
      display: formula.display,
      normalized: formula.normalized,
      specLocation: { path: 'spec.md', lineStart: formula.lineStart, lineEnd: formula.lineEnd },
      rfcLocation: { section: 'Design', lineStart: 3, lineEnd: 3 },
      theory: { symbols: [{ symbol: 'M', definition: 'bit width' }], normative: [formula.body.trim()] },
      implementation: {
        class: 'structural',
        location: 'src/state.rs#PLAN',
        symbols: ['src/state.rs#PLAN'],
        design: 'A named constant carries the plan state.',
        verification: 'tests/state.rs::plan',
      },
      tests: ['tests/state.rs::plan'],
    }],
  };
  const sidecarPath = path.join(root, 'RFC-FORMULAS.json');
  fs.writeFileSync(sidecarPath, JSON.stringify(sidecar, null, 2));
  const dirsTreePath = path.join(root, 'RFC-Dirs-Tree.json');
  fs.writeFileSync(dirsTreePath, JSON.stringify({
    distribution: {
      digest: 'a'.repeat(64),
      units: {},
      formulas: {
        [formula.id]: {
          nodeIds: ['N0050'],
          filePaths: ['src/state.rs'],
          symbols: ['src/state.rs#PLAN'],
        },
      },
    },
  }));
  const ticketsPath = path.join(root, 'Tickets.json');
  fs.writeFileSync(ticketsPath, JSON.stringify({
    title: 'fixture',
    metadata: { source: 'test', generatedAt: '2026-12-25' },
    phases: [{ id: 0, name: 'P0', tickets }],
  }, null, 2));
  return { root, formula, sidecarPath, dirsTreePath, specPath, ticketsPath };
}

test('C005: the ticket owning the formula node wins over a file-only candidate', () => {
  const tickets = [
    { id: 1, phaseId: 0, status: 'todo', title: 'node owner', nodeIds: ['N0050'], default_files: [], contracts: [] },
    { id: 2, phaseId: 0, status: 'todo', title: 'file owner', nodeIds: ['N0051'], default_files: ['src/state.rs'], contracts: [] },
  ];
  const fixture = formulaFixture(tickets);
  try {
    const result = mergeFormulasToTickets({
      ticketsPath: fixture.ticketsPath,
      dirsTreePath: fixture.dirsTreePath,
      sidecarPath: fixture.sidecarPath,
      specPath: fixture.specPath,
      write: true,
    });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    const after = JSON.parse(fs.readFileSync(fixture.ticketsPath, 'utf8'));
    const nodeOwner = after.phases[0].tickets.find((ticket) => ticket.id === 1);
    const fileOwner = after.phases[0].tickets.find((ticket) => ticket.id === 2);
    assert.ok((nodeOwner.formulaObligations ?? []).some((formula) => formula.id === fixture.formula.id));
    assert.equal((fileOwner.formulaObligations ?? []).some((formula) => formula.id === fixture.formula.id), false);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('C005 error: two tickets owning the formula node still report FORMULA_DUPLICATE_TICKET', () => {
  const tickets = [
    { id: 1, phaseId: 0, status: 'todo', title: 'owner A', nodeIds: ['N0050'], default_files: [], contracts: [] },
    { id: 2, phaseId: 0, status: 'todo', title: 'owner B', nodeIds: ['N0050'], default_files: [], contracts: [] },
  ];
  const fixture = formulaFixture(tickets);
  try {
    const result = mergeFormulasToTickets({
      ticketsPath: fixture.ticketsPath,
      dirsTreePath: fixture.dirsTreePath,
      sidecarPath: fixture.sidecarPath,
      specPath: fixture.specPath,
      write: false,
    });
    assert.equal(result.ok, false);
    assert.ok(result.findings.some((finding) => finding.code === 'FORMULA_DUPLICATE_TICKET'));
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function closureTickets(extraEdge) {
  return [
    {
      id: 1,
      phaseId: 0,
      nodeIds: ['N0001'],
      contracts: [{ id: 'C001', sourceEdge: extraEdge, precondition: 'p', postcondition: 'q', invariant: 'r' }],
    },
  ];
}

test('C005: closure normalizes ASCII and Unicode arrows and strips trailing typed annotations', () => {
  const graph = {
    nodes: [{ id: 'N0001', unitIds: [] }, { id: 'N0002', unitIds: [] }],
    edges: [{ type: 'depends_on', from: 'N0001', to: 'N0002' }],
  };
  for (const edge of [
    'N0001->N0002',
    'N0001→N0002',
    'N0001->N0002 (refines)',
    'N0001→N0002 (depends_on)',
    'N0001->N0002 (internal)',
    'N0001→N0002 (inbound)',
  ]) {
    const result = verifyClosure(closureTickets(edge), graph, {
      registryBoundaryIds: [],
      registryContracts: [],
      stepIds: [],
    });
    assert.equal(result.valid, true, `${edge}: ${JSON.stringify(result.errors)}`);
  }
  const invented = verifyClosure(closureTickets('N0099→N0098 (refines)'), graph, {
    registryBoundaryIds: [],
    registryContracts: [],
    stepIds: [],
  });
  assert.equal(invented.errors.some((error) => error.code === 'INVENTED_TICKET_CONTRACT'), true);
});


test('C005: an invented node edge stays invented even when its contract id exists on a graph edge', () => {
  const graph = {
    nodes: [{ id: 'N0001', unitIds: [] }, { id: 'N0002', unitIds: [] }, { id: 'N0009', unitIds: [] }],
    edges: [{
      type: 'depends_on',
      from: 'N0001',
      to: 'N0002',
      contracts: [{ id: 'C001', precondition: 'p', postcondition: 'q', invariant: 'r' }],
    }],
  };
  const tickets = [{
    id: 1,
    phaseId: 0,
    nodeIds: ['N0001'],
    contracts: [{ id: 'C001', sourceEdge: 'N0009→N0098', precondition: 'p', postcondition: 'q', invariant: 'r' }],
  }];
  const result = verifyClosure(tickets, graph, { registryBoundaryIds: [], registryContracts: [], stepIds: [] });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.code === 'INVENTED_TICKET_CONTRACT'));
});

test('C005: a non-node omission source label resolves through a matching graph contract id', () => {
  const graph = {
    nodes: [{ id: 'N0001', unitIds: [] }, { id: 'N0002', unitIds: [] }],
    edges: [{
      type: 'depends_on',
      from: 'N0001',
      to: 'N0002',
      contracts: [{ id: 'C994', precondition: 'p', postcondition: 'q', invariant: 'r' }],
    }],
  };
  const tickets = [{
    id: 1,
    phaseId: 0,
    nodeIds: ['N0001'],
    contracts: [{ id: 'C994', sourceEdge: 'scope→C994', precondition: 'p', postcondition: 'q', invariant: 'r' }],
  }];
  const result = verifyClosure(tickets, graph, { registryBoundaryIds: [], registryContracts: [], stepIds: [] });
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});


test('C001: excluded phases neither own formulas nor lose their existing obligations', () => {
  const fixture = formulaFixture([]);
  try {
    fs.writeFileSync(fixture.ticketsPath, JSON.stringify({
      title: 'fixture',
      metadata: { source: 'test', generatedAt: '2026-12-25' },
      identity: { excludedPhases: [-1] },
      phases: [
        {
          id: -1,
          name: 'PX',
          tickets: [{
            id: 1,
            phaseId: -1,
            status: 'reviewed',
            title: 'excluded record',
            nodeIds: ['N0050'],
            default_files: ['src/state.rs'],
            contracts: [],
            formulaObligations: [{ id: 'historical-formula' }],
          }],
        },
        {
          id: 0,
          name: 'P0',
          tickets: [{
            id: 1,
            phaseId: 0,
            status: 'todo',
            title: 'active owner',
            nodeIds: ['N0050'],
            default_files: [],
            contracts: [],
          }],
        },
      ],
    }, null, 2));
    const result = mergeFormulasToTickets({
      ticketsPath: fixture.ticketsPath,
      dirsTreePath: fixture.dirsTreePath,
      sidecarPath: fixture.sidecarPath,
      specPath: fixture.specPath,
      excludedPhases: [-1],
      write: true,
    });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    const after = JSON.parse(fs.readFileSync(fixture.ticketsPath, 'utf8'));
    const excluded = after.phases.find((phase) => phase.id === -1).tickets[0];
    const active = after.phases.find((phase) => phase.id === 0).tickets[0];
    assert.deepEqual(excluded.formulaObligations, [{ id: 'historical-formula' }]);
    assert.ok((active.formulaObligations ?? []).some((row) => row.id === fixture.formula.id));
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});
