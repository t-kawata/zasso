// @verifies C008
'use strict';
/**
 * The boundary projection must choose the sidecar by the note it will actually write.
 *
 * A package edge can already carry a descriptive note part from an earlier projection.
 * The registry part can fit the 240-character limit on its own while the composed note
 * does not. Measuring the registry part alone makes attach mode throw instead of falling
 * back to the sidecar, which blocks regeneration for the shared packages that carry many
 * boundary rows on one edge.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  projectBoundaryContracts,
} = require('../../scripts/rfc-graph/project-boundary-contracts.js');
const {
  boundaryNoteForRows,
  boundarySidecarNote,
} = require('../../scripts/sequences-slice/lib/boundary-contract.mjs');

const NOTE_LIMIT = 240;
const SIDECAR_NAME = 'RFC-BOUNDARY-CONTRACTS.json';
const DESCRIPTIVE_NOTE = 'The abstract names the boundary contracts this package carries.'.padEnd(120, '.');

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function boundaryRow(index) {
  return {
    contract_id: `contract-boundary-1${index}`,
    boundary_id: `boundary-1${index}`,
    clauses: {
      preconditions: [`the precondition ${index}`],
      postconditions: [`the postcondition ${index}`],
      invariants: [`the invariant ${index}`],
    },
    source_refs: [],
  };
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function fixture(rows) {
  return {
    graph: {
      nodes: [
        { id: 'N0001', unitIds: rows.map((row) => `ctr-${row.boundary_id}`) },
        { id: 'N0002', unitIds: [] },
      ],
      edges: [
        {
          from: 'N0001',
          to: 'N0002',
          type: 'depends_on',
          attributes: { note: DESCRIPTIVE_NOTE },
        },
      ],
    },
    registry: rows,
  };
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function withTempDir(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'boundary-note-'));
  try {
    return run(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('falls back to the sidecar when a descriptive note and the inline list overflow', () => {
  const rows = [0, 1, 2, 3, 4, 5].map(boundaryRow);
  const { graph, registry } = fixture(rows);
  const inline = boundaryNoteForRows(rows);

  assert.ok(inline.length <= NOTE_LIMIT, 'the inline registry note fits on its own');
  assert.ok(
    DESCRIPTIVE_NOTE.length + 1 + inline.length > NOTE_LIMIT,
    'the composed inline note overflows the limit',
  );

  withTempDir((directory) => {
    const sidecarPath = path.join(directory, SIDECAR_NAME);
    const projected = projectBoundaryContracts({ graph, registry, sidecarPath });
    const note = projected.edges[0].attributes.note;

    assert.ok(
      note.includes(boundarySidecarNote(SIDECAR_NAME, rows)),
      `the edge note must point at the sidecar, got ${note}`,
    );
    assert.ok(note.length <= NOTE_LIMIT, `the composed note stays within the limit, got ${note.length}`);
    assert.ok(fs.existsSync(sidecarPath), 'the sidecar holds the full clause table');
  });
});

test('keeps the inline list when the composed note fits', () => {
  const rows = [0, 1].map(boundaryRow);
  const { graph, registry } = fixture(rows);

  withTempDir((directory) => {
    const sidecarPath = path.join(directory, SIDECAR_NAME);
    const projected = projectBoundaryContracts({ graph, registry, sidecarPath });
    const note = projected.edges[0].attributes.note;

    assert.ok(note.includes(boundaryNoteForRows(rows)), `the edge note carries the inline list, got ${note}`);
    assert.ok(!fs.existsSync(sidecarPath), 'no sidecar is written when the inline list fits');
  });
});

test('refuses when the composed note overflows and no sidecar path is supplied', () => {
  const rows = [0, 1, 2, 3, 4, 5].map(boundaryRow);
  const { graph, registry } = fixture(rows);

  assert.throws(
    () => projectBoundaryContracts({ graph, registry, sidecarPath: null }),
    /BOUNDARY_NOTE_TOO_LONG/,
  );
});
