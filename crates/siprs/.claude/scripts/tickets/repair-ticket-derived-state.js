#!/usr/bin/env node
'use strict';

/**
 * repair-ticket-derived-state — preview or apply generic graph-derived ticket repair.
 *
 * Usage:
 *   node repair-ticket-derived-state.js --tickets=Tickets.json [--graph=...] [--apply] [--json]
 */

const fs = require('node:fs');
const path = require('node:path');

const { repairTicketDerivedState, DERIVED_REPAIR_CODES } = require('./lib/ticket-derived-repair.js');
const { writeTicketsJsonAtomically } = require('./lib/atomic-write.js');
const { findSingleSiblingPath } = require('../lib/package-artifacts.js');
const { emitDiagnostic } = require('../lib/diagnostic');

const ARCHIVE_PREFIX = 'Tickets.pre-derived-repair-';
const EXIT_SUCCESS = 0;
const EXIT_FAILURE = 1;
const EXIT_ARG_ERROR = 2;

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function argumentFor(argv, name) {
  const inline = argv.find((entry) => entry.startsWith(`--${name}=`));
  if (inline !== undefined) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? null : argv[index + 1] ?? null;
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function readJson(filePath) {
  if (filePath === null || !fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function archiveAndWrite(ticketsPath, document) {
  const directory = path.dirname(ticketsPath);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = path.join(directory, `${ARCHIVE_PREFIX}${stamp}.json`);
  fs.copyFileSync(ticketsPath, archivePath);
  writeTicketsJsonAtomically(ticketsPath, document);
  return archivePath;
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function main(argv = process.argv.slice(2)) {
  const ticketsPath = path.resolve(argumentFor(argv, 'tickets') ?? path.join(process.cwd(), 'Tickets.json'));
  if (!fs.existsSync(ticketsPath)) {
    process.stderr.write(`TICKETS_MISSING: ${ticketsPath}\n`);
    return EXIT_ARG_ERROR;
  }
  const directory = path.dirname(ticketsPath);
  const graphPath = argumentFor(argv, 'graph') ?? findSingleSiblingPath(directory, '-GRAPH.json');
  const graph = readJson(graphPath);
  const document = readJson(ticketsPath);
  const result = repairTicketDerivedState(document, { graph });
  if (!result.ok) {
    for (const finding of result.findings) {
      emitDiagnostic({
        code: finding.code ?? DERIVED_REPAIR_CODES.PHASE_NODE_UNOWNED,
        problem: finding.message ?? JSON.stringify(finding),
        cause: 'graph-derived ticket metadata disagrees with ownership',
        why: 'repair must fail closed instead of deleting or inventing records',
        remedy: 'resolve the named phase node or unit record; rerun repair-ticket-derived-state',
        recheck: 'repair-ticket-derived-state reports ok with zero findings',
      });
    }
    if (argv.includes('--json')) {
      process.stdout.write(`${JSON.stringify({ ok: result.ok, changed: result.changed, findings: result.findings, changes: result.changes })}\n`);
    }
    return EXIT_FAILURE;
  }
  let archivePath = null;
  if (result.changed && argv.includes('--apply')) {
    archivePath = archiveAndWrite(ticketsPath, result.document);
  }
  if (argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify({
      ok: result.ok,
      changed: result.changed,
      written: archivePath !== null,
      archivePath,
      findings: result.findings,
      changes: result.changes,
    })}\n`);
  } else {
    process.stdout.write(
      `derived-repair: ${result.changed ? 'changed' : 'NO_CHANGE'}${archivePath === null ? '' : ` archive=${path.basename(archivePath)}`}\n`,
    );
  }
  return EXIT_SUCCESS;
}

if (require.main === module) {
  process.exit(main());
}

module.exports = { main, ARCHIVE_PREFIX };
