#!/usr/bin/env node
/**
 * project-boundary-contracts — bind every contract_registry row to its graph edge.
 *
 * The graph edge schema accepts only C### contract ids and four fields, so the registry
 * id and the full-clause digest travel in attributes.note. The projection is deterministic:
 * one C9xx id per registry row, the three projected clause fields, and one note that names
 * every boundary the edge carries. The script never writes the graph directly; attach
 * mode hands each changed edge to crud.js, the sole graph write path.
 *
 * Usage:
 *   node project-boundary-contracts.js --graph=<GRAPH.json> --registry=<ALLOCATE-MANIFEST.json> [--mode=attach|verify] [--sidecar=<path>]
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const {
  boundaryClauseDigest,
  boundaryContractProjection,
  boundaryNoteForRows,
  boundarySidecarNote,
  carryingEdgeFor,
  combinedBoundaryDigest,
  parseBoundaryNoteRows,
  projectionMatches,
} = require('../sequences-slice/lib/boundary-contract.mjs');
const { collectViewUnits } = require('../sequences-slice/lib/distribution-map.mjs');
const { composeNote } = require('./lib/note-parts.mjs');

const EXIT_OK = 0;
const EXIT_FAILURE = 1;
const NOTE_LIMIT = 240;
/** A limit that never rejects, so a composition can be measured before the limit is applied. */
const MEASURE_ONLY_LIMIT = Number.MAX_SAFE_INTEGER;
const CONTRACT_ID_BASE = 900;
/** The id range for the second edge of a boundary a package holds on both sides. */
const REVERSE_CONTRACT_ID_BASE = 700;
/** The rows one hundred-wide range holds before the next range is used. */
const CONTRACT_ID_SLOTS = 100;
/**
 * The forward range for registry rows past the first hundred.
 *
 * The registry carries more than one hundred boundaries, and a four-digit id
 * violates the graph schema's C### contract id. The second hundred lands in
 * C800-C899, a range no other allocator uses.
 */
const HIGH_CONTRACT_ID_BASE = 800;
/** The reverse range for rows past the first hundred: C600-C699, disjoint from every other range. */
const HIGH_REVERSE_CONTRACT_ID_BASE = 600;
/** The rows the two hundred-wide forward and reverse spaces together can allocate. */
const MAX_BOUNDARY_ROWS = 200;
/** The three-digit contract id space: C001 through C999. */
const CONTRACT_ID_SLOT_COUNT = 999;

const MESSAGES = Object.freeze({
  MISSING_BOUNDARY_EDGE: 'MISSING_BOUNDARY_EDGE',
  AMBIGUOUS_BOUNDARY_EDGE: 'AMBIGUOUS_BOUNDARY_EDGE',
  CONTRACT_ID_COLLISION: 'CONTRACT_ID_COLLISION',
  BOUNDARY_NOTE_TOO_LONG: 'BOUNDARY_NOTE_TOO_LONG',
  MISSING_BOUNDARY_CONTRACT: 'MISSING_BOUNDARY_CONTRACT',
  BOUNDARY_CONTRACT_MISMATCH: 'BOUNDARY_CONTRACT_MISMATCH',
  BOUNDARY_DIRECTION_MISMATCH: 'BOUNDARY_DIRECTION_MISMATCH',
  MISSING_GRAPH: 'MISSING_GRAPH',
  MISSING_VIEW: 'MISSING_VIEW',
  MISSING_REGISTRY: 'MISSING_REGISTRY',
});

function finding(code, subject, message) {
  return { code, subject: subject ?? null, message };
}

function assertAllocatableRow(index) {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_BOUNDARY_ROWS) {
    const error = new Error(`${MESSAGES.CONTRACT_ID_COLLISION}: no range has a slot for registry row ${index}`);
    error.code = MESSAGES.CONTRACT_ID_COLLISION;
    throw error;
  }
}

/** The forward contract id of a registry row, kept three digits for every allocatable row. */
function contractIdFor(index) {
  assertAllocatableRow(index);
  const slot = index < CONTRACT_ID_SLOTS
    ? CONTRACT_ID_BASE + index
    : HIGH_CONTRACT_ID_BASE + (index - CONTRACT_ID_SLOTS);
  return `C${String(slot).padStart(3, '0')}`;
}

/** The contract id of the second direction edge, or a named refusal when the range is full. */
function reverseContractIdFor(index) {
  assertAllocatableRow(index);
  const slot = index < CONTRACT_ID_SLOTS
    ? REVERSE_CONTRACT_ID_BASE + index
    : HIGH_REVERSE_CONTRACT_ID_BASE + (index - CONTRACT_ID_SLOTS);
  return `C${String(slot).padStart(3, '0')}`;
}

/** The contract ids every edge in the graph already carries, with their use count. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function contractIdUsage(graph) {
  const usage = new Map();
  for (const edge of graph?.edges ?? []) {
    for (const contract of edge.contracts ?? []) {
      usage.set(contract.id, (usage.get(contract.id) ?? 0) + 1);
    }
  }
  return usage;
}

/**
 * The contract id a projected row may take without colliding with an authored contract.
 *
 * The registry-index id is the stable preferred id. An authored edge may already use it,
 * because step contracts and boundary projections share the three-digit space; taking the
 * next free id keeps both chains unique. A contract that already projects this row on the
 * target edge keeps its id, so a re-run is idempotent.
 */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function projectedContractId({ edge, row, preferred, usage }) {
  const existing = (edge.contracts ?? []).find((contract) => projectionMatches(contract, row));
  if (existing !== undefined && usage.get(existing.id) === 1) return existing.id;
  if (!usage.has(preferred)) return preferred;
  const start = Number(preferred.slice(1));
  for (let offset = 0; offset < CONTRACT_ID_SLOT_COUNT; offset += 1) {
    const slot = ((start - 1 + offset) % CONTRACT_ID_SLOT_COUNT) + 1;
    const candidate = `C${String(slot).padStart(3, '0')}`;
    if (!usage.has(candidate)) return candidate;
  }
  return preferred;
}

/** The boundaries whose ctr unit is carried by either endpoint of an edge. */
function rowsOfEdge(edge, graph, registry) {
  const endpointNodeIds = new Set([edge.from, edge.to]);
  return (registry ?? []).filter((row) => (graph.nodes ?? []).some((node) => endpointNodeIds.has(node.id)
    && (node.unitIds ?? []).includes(`ctr-${row.boundary_id}`)));
}

/**
 * The registry rows this package graph can carry.
 *
 * The workspace registry is shared by every package. A package graph carries only the ctr
 * units its own nodes hold, so a foreign row has no edge here and must be skipped rather
 * than projected or refused.
 */
function localRegistryRows(graph, registry) {
  return (registry ?? []).filter((row) => (graph?.nodes ?? []).some(
    (node) => (node.unitIds ?? []).includes(`ctr-${row.boundary_id}`),
  ));
}

/** The local rows with their global registry index, so a C9xx id is stable across packages. */
function indexedLocalRows(graph, registry) {
  const local = new Set(localRegistryRows(graph, registry));
  return (registry ?? [])
    .map((row, index) => ({ row, index }))
    .filter((entry) => local.has(entry.row));
}

/** Every direction a view declares for a ctr unit, deduplicated. */
function directionsForUnit(view, ctrUnit) {
  const records = collectViewUnits(view).get(ctrUnit)?.records ?? [];
  return [...new Set(records.map((record) => record.direction).filter((direction) => typeof direction === 'string'))];
}

/** The note that binds every boundary the edge carries. */
function noteForRows(rows) {
  return boundaryNoteForRows(rows);
}

/** The registry rows a parsed note resolves to, or null when one does not resolve. */
function rowsFromBoundaryNote(parsed, registry, sidecarPath, edgeKey = null) {
  if (parsed.sidecar === null) {
    const rows = parsed.ids.map((id) => (registry ?? []).find((row) => row.boundary_id === id));
    return rows.some((row) => row === undefined) ? null : rows;
  }
  const sidecar = readBoundarySidecar(sidecarPath ?? parsed.sidecar);
  if (sidecar === null || sidecar.boundaries === undefined) return null;
  const ids = sidecar.edges !== undefined && edgeKey !== null
    ? (sidecar.edges[edgeKey] ?? [])
    : Object.keys(sidecar.boundaries).sort();
  if (ids.length === 0) return null;
  const rows = ids.map((id) => (registry ?? []).find((row) => row.boundary_id === id));
  if (rows.some((row) => row === undefined)) return null;
  for (const row of rows) {
    const sidecarRow = sidecar.boundaries[row.boundary_id];
    if (sidecarRow === undefined
        || sidecarRow.clauseDigest !== boundaryClauseDigest(row)
        || JSON.stringify(sidecarRow.clauses) !== JSON.stringify(row.clauses)) {
      return null;
    }
  }
  return rows;
}

/** Write the full clause table that a too-long note can no longer carry inline. */
function writeBoundarySidecar(sidecarPath, indexedRows, rowsByEdge) {
  const boundaries = Object.fromEntries((indexedRows ?? []).map(({ row, index }) => [row.boundary_id, {
    contractId: contractIdFor(index),
    clauseDigest: boundaryClauseDigest(row),
    clauses: row.clauses,
  }]));
  const edges = Object.fromEntries([...rowsByEdge.entries()].map(([edgeKey, rows]) => [
    edgeKey,
    (rows ?? []).map((row) => row.boundary_id),
  ]));
  fs.writeFileSync(sidecarPath, `${JSON.stringify({ schemaVersion: 1, boundaries, edges }, null, 2)}\n`);
}

/**
 * Project the registry onto the graph without mutating the input.
 *
 * @param {{ graph: object, registry: Array<object>, sidecarPath?: string|null }} input
 * @returns {object} the projected graph
 */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function projectBoundaryContracts({ graph, registry = [], view = null, sidecarPath = null }) {
  const next = JSON.parse(JSON.stringify(graph));
  const indexedLocal = indexedLocalRows(next, registry);
  const localRows = indexedLocal.map((entry) => entry.row);
  const contractUsage = contractIdUsage(next);
  const rowsByEdge = new Map();
  for (const edge of next.edges ?? []) {
    rowsByEdge.set(`${edge.from}→${edge.to}(${edge.type})`, rowsOfEdge(edge, next, localRows));
  }

  for (const { row, index } of indexedLocal) {
    const ctrUnit = `ctr-${row.boundary_id}`;
    const ctrNodes = (next.nodes ?? []).filter((node) => (node.unitIds ?? []).includes(ctrUnit));
    const directions = directionsForUnit(view, ctrUnit);
    const targets = directions.length > 0 ? directions : [null];
    const projectedEdges = new Set();
    for (const direction of targets) {
      const edge = carryingEdgeFor(next, ctrNodes, row, { direction });
      if (edge === undefined) {
        const error = new Error(`${MESSAGES.MISSING_BOUNDARY_EDGE}: ${row.boundary_id} has no edge touching its ctr node`);
        error.code = MESSAGES.MISSING_BOUNDARY_EDGE;
        throw error;
      }
      if (edge === null) {
        const error = new Error(`${MESSAGES.AMBIGUOUS_BOUNDARY_EDGE}: ${row.boundary_id} has more than one candidate edge`);
        error.code = MESSAGES.AMBIGUOUS_BOUNDARY_EDGE;
        throw error;
      }
      const edgeKey = `${edge.from}→${edge.to}(${edge.type})`;
      if (projectedEdges.has(edgeKey)) continue;
      if (!Array.isArray(edge.contracts)) edge.contracts = [];
      const preferred = projectedEdges.size === 0 ? contractIdFor(index) : reverseContractIdFor(index);
      const contractId = projectedContractId({ edge, row, preferred, usage: contractUsage });
      const projected = boundaryContractProjection(row, contractId);
      const existing = edge.contracts.findIndex((contract) => contract.id === contractId);
      if (existing >= 0 && !projectionMatches(edge.contracts[existing], row)) {
        const error = new Error(`${MESSAGES.CONTRACT_ID_COLLISION}: ${contractId} is already used by a different contract`);
        error.code = MESSAGES.CONTRACT_ID_COLLISION;
        throw error;
      }
      if (existing >= 0) {
        edge.contracts[existing] = projected;
      } else {
        edge.contracts.push(projected);
        contractUsage.set(contractId, (contractUsage.get(contractId) ?? 0) + 1);
      }
      projectedEdges.add(edgeKey);
    }
  }

  for (const edge of next.edges ?? []) {
    const rows = rowsByEdge.get(`${edge.from}→${edge.to}(${edge.type})`) ?? [];
    if (rows.length === 0) continue;
    const note = noteForRows(rows);
    // The sidecar is chosen by the note the edge will actually carry. An edge may already
    // hold a descriptive part from another projection, so the registry list can fit on its
    // own while the composed note does not; measuring only the registry part would throw
    // here instead of writing the short sidecar reference.
    const inlineNote = composeNote(edge.attributes?.note, note, {
      limit: MEASURE_ONLY_LIMIT,
      replacePrefixes: ['registry:'],
    });
    if (inlineNote.length > NOTE_LIMIT) {
      if (sidecarPath === null) {
        const error = new Error(`${MESSAGES.BOUNDARY_NOTE_TOO_LONG}: ${edge.from}→${edge.to} carries ${rows.length} boundaries and no sidecar path was supplied`);
        error.code = MESSAGES.BOUNDARY_NOTE_TOO_LONG;
        throw error;
      }
      writeBoundarySidecar(sidecarPath, indexedLocal, rowsByEdge);
      edge.attributes = {
        ...(edge.attributes ?? {}),
        note: composeNote(edge.attributes?.note, boundarySidecarNote(path.basename(sidecarPath), rows), {
          limit: NOTE_LIMIT,
          replacePrefixes: ['registry:'],
        }),
      };
      continue;
    }
    edge.attributes = {
      ...(edge.attributes ?? {}),
      note: inlineNote,
    };
  }

  return next;
}

/** The sidecar document, or null when it is absent or unreadable. */
function readBoundarySidecar(sidecarPath) {
  if (sidecarPath === null || !fs.existsSync(sidecarPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Verify every registry boundary against the projected graph.
 *
 * @param {object} graph
 * @param {Array<object>} registry
 * @param {{ sidecarPath?: string|null }} [options]
 * @returns {Array<{ code: string, subject: string|null, message: string }>}
 */
function verifyBoundaryContracts(graph, registry = [], { sidecarPath = null, view = null } = {}) {
  const findings = [];
  for (const row of localRegistryRows(graph, registry)) {
    const ctrUnit = `ctr-${row.boundary_id}`;
    const ctrNodes = (graph?.nodes ?? []).filter((node) => (node.unitIds ?? []).includes(ctrUnit));
    if (ctrNodes.length === 0) {
      findings.push(finding(MESSAGES.MISSING_BOUNDARY_CONTRACT, ctrUnit, `registry boundary ${row.boundary_id} has no graph node`));
      continue;
    }
    const directions = directionsForUnit(view, ctrUnit);
    const targets = directions.length > 0 ? directions : [null];
    const checkedEdges = new Set();
    for (const direction of targets) {
      const edge = carryingEdgeFor(graph, ctrNodes, row, { direction });
      if (edge === undefined) {
        findings.push(finding(MESSAGES.MISSING_BOUNDARY_CONTRACT, ctrUnit, `registry boundary ${row.boundary_id} has no graph edge`));
        continue;
      }
      if (edge === null) {
        findings.push(finding(MESSAGES.AMBIGUOUS_BOUNDARY_EDGE, ctrUnit, `registry boundary ${row.boundary_id} has more than one candidate edge`));
        continue;
      }
      const ctrOnFrom = ctrNodes.some((node) => node.id === edge.from);
      if (direction === 'provides' && !ctrOnFrom) {
        findings.push(finding(MESSAGES.BOUNDARY_DIRECTION_MISMATCH, ctrUnit, `boundary ${row.boundary_id} is provided but the ctr node is not the edge source`));
      }
      if (direction === 'consumes' && ctrOnFrom) {
        findings.push(finding(MESSAGES.BOUNDARY_DIRECTION_MISMATCH, ctrUnit, `boundary ${row.boundary_id} is consumed but the ctr node is the edge source`));
      }
      const edgeKey = `${edge.from}→${edge.to}(${edge.type})`;
      if (checkedEdges.has(edgeKey)) continue;
      checkedEdges.add(edgeKey);
      const parsed = parseBoundaryNoteRows(edge.attributes?.note);
      const noteRows = parsed === null ? null : rowsFromBoundaryNote(parsed, registry, sidecarPath, edgeKey);
      if (noteRows === null || !noteRows.some((candidate) => candidate.boundary_id === row.boundary_id)) {
        findings.push(finding(MESSAGES.BOUNDARY_CONTRACT_MISMATCH, ctrUnit, `edge note does not name ${row.boundary_id}`));
        continue;
      }
      if (parsed.digest !== combinedBoundaryDigest(noteRows)) {
        findings.push(finding(MESSAGES.BOUNDARY_CONTRACT_MISMATCH, ctrUnit, `edge note digest does not match the named registry rows`));
      }
      if (!(edge.contracts ?? []).some((contract) => projectionMatches(contract, row))) {
        findings.push(finding(MESSAGES.BOUNDARY_CONTRACT_MISMATCH, ctrUnit, `edge has no contract matching the registry projection for ${row.boundary_id}`));
      }
    }
  }
  return findings;
}

/** Parse `--name=value` or `--name value`. */
function argumentFor(argv, name) {
  const inline = argv.find((entry) => entry.startsWith(`--${name}=`));
  if (inline !== undefined) return inline.slice(`--${name}=`.length);
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? null : argv[index + 1] ?? null;
}

/** Apply the projection through crud.js, one edge at a time. */
function attachThroughCrud(graphPath, graph, registry, sidecarPath = null, view = null) {
  const before = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
  const projected = projectBoundaryContracts({ graph: before, registry, view, sidecarPath });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'boundary-contracts-'));
  const crudPath = path.join(__dirname, 'crud.js');
  try {
    for (const edge of projected.edges ?? []) {
      const original = before.edges.find((candidate) => candidate.from === edge.from && candidate.to === edge.to && candidate.type === edge.type);
      if (JSON.stringify(original) === JSON.stringify(edge)) continue;
      const patch = `${directory}/edge-${edge.from}-${edge.to}.json`;
      fs.writeFileSync(patch, JSON.stringify({
        from: edge.from,
        to: edge.to,
        type: edge.type,
        attributes: edge.attributes,
        contracts: edge.contracts,
      }, null, 2));
      execFileSync(process.execPath, [crudPath, `--graph=${graphPath}`, 'update-edge', `--file=${patch}`], { stdio: 'pipe' });
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  return projected;
}

function refusal(error) {
  const code = error.code ?? 'BOUNDARY_PROJECTION_FAILED';
  console.error(`[ERROR] ${code}: ${error.message}`);
  console.error(`Cause: ${error.message}`);
  console.error('Action: repair the package graph, registry or view, then re-run this step');
  return EXIT_FAILURE;
}

function codedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function main(argv = process.argv.slice(2)) {
  const graphPath = argumentFor(argv, 'graph');
  const registryPath = argumentFor(argv, 'registry');
  const viewPath = argumentFor(argv, 'view');
  const mode = argumentFor(argv, 'mode') ?? 'attach';
  if (graphPath === null || graphPath === '' || registryPath === null || registryPath === '') {
    console.error('[ERROR] --graph=<GRAPH.json> and --registry=<ALLOCATE-MANIFEST.json> are required');
    console.error('Cause: missing argument');
    console.error('Action: supply both paths');
    return EXIT_FAILURE;
  }
  const sidecarPath = argumentFor(argv, 'sidecar') ?? path.join(path.dirname(graphPath), 'RFC-BOUNDARY-CONTRACTS.json');

  try {
    if (!fs.existsSync(graphPath)) throw codedError(MESSAGES.MISSING_GRAPH, `graph is not readable: ${graphPath}`);
    if (!fs.existsSync(registryPath)) throw codedError(MESSAGES.MISSING_REGISTRY, `registry is not readable: ${registryPath}`);
    let view = null;
    if (viewPath !== null && viewPath !== '') {
      if (!fs.existsSync(viewPath)) throw codedError(MESSAGES.MISSING_VIEW, `view is not readable: ${viewPath}`);
      view = JSON.parse(fs.readFileSync(viewPath, 'utf8'));
    }
    const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const registry = Array.isArray(manifest) ? manifest : manifest.contract_registry ?? [];

    if (mode === 'verify') {
      const findings = verifyBoundaryContracts(graph, registry, { sidecarPath, view });
      for (const entry of findings) console.error(`${entry.code}: ${entry.subject}: ${entry.message}`);
      process.stdout.write(`${JSON.stringify({ ok: findings.length === 0, findings })}\n`);
      return findings.length === 0 ? EXIT_OK : EXIT_FAILURE;
    }

    const projected = attachThroughCrud(graphPath, graph, registry, sidecarPath, view);
    const localCount = localRegistryRows(projected, registry).length;
    process.stdout.write(`${JSON.stringify({ ok: true, projectedEdges: (projected.edges ?? []).length, boundaries: localCount, sidecar: fs.existsSync(sidecarPath) ? sidecarPath : null })}\n`);
    return EXIT_OK;
  } catch (error) {
    return refusal(error);
  }
}

if (require.main === module) {
  process.exit(main());
}

module.exports = {
  projectBoundaryContracts,
  verifyBoundaryContracts,
  localRegistryRows,
  contractIdFor,
  reverseContractIdFor,
  noteForRows,
  rowsFromBoundaryNote,
  readBoundarySidecar,
};
