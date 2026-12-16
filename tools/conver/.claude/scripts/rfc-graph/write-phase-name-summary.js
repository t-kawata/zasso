#!/usr/bin/env node

/**
 * write-phase-name-summary.js — Writes the name/summary of a phase
 *
 * Used in split-to-tickets.md Step 4.2. Writes name and summary to the
 * specified phase in Tickets.json. name/summary are received as JSON from stdin.
 *
 * Usage:
 *   echo '{"name":"認証基盤","summary":"認証トークン生成・検証・Session管理"}' | \
 *     node write-phase-name-summary.js <Tickets.json> <phaseId>
 *
 * Exit codes:
 *   0 = success
 *   1 = data error
 *   2 = argument error
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { writeTicketsJsonAtomically } = require('../tickets/lib/atomic-write.js');
const {
  resolveTicketsPath,
  reportResolvedPath,
} = require('../lib/package-artifacts');

/**
 * Main entry point.
 */
// [::TICKET::] PX-334, PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-334|PX-521)' --for-spec --no-implementation-order`.
function main() {
  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.error('[ERROR] Usage: echo \'{"name":"...","summary":"..."}\' | node write-phase-name-summary.js [Tickets.json] <phaseId>');
    process.exit(2);
  }

  let ticketsPath;
  let phaseId;
  if (args.length === 1) {
    ticketsPath = resolveTicketsPath({ cwd: process.cwd() });
    reportResolvedPath('tickets', ticketsPath);
    phaseId = args[0];
  } else {
    ticketsPath = path.resolve(process.cwd(), args[0]);
    phaseId = args[1];
  }

  // Read JSON from stdin
  let inputData = '';
  const stdin = process.stdin;
  stdin.setEncoding('utf8');
  stdin.on('data', function(chunk) { inputData += chunk; });
  stdin.on('end', function() {
    if (!inputData.trim()) {
      console.error('[ERROR] No data received from stdin. Pass name/summary as JSON.');
      process.exit(1);
    }

    let data;
    try {
      data = JSON.parse(inputData);
    } catch (e) {
      console.error('[ERROR] JSON parse error: ' + e.message);
      process.exit(1);
    }

    const name = data.name;
    const summary = data.summary;
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      console.error('[ERROR] name is empty or not a string.');
      process.exit(1);
    }
    if (!summary || typeof summary !== 'string' || summary.trim().length === 0) {
      console.error('[ERROR] summary is empty or not a string.');
      process.exit(1);
    }

    // Read Tickets.json
    let ticketsData;
    try {
      ticketsData = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    } catch (e) {
      console.error('[ERROR] Tickets.json failed to load: ' + e.message);
      process.exit(1);
    }

    const phases = ticketsData.phases || [];
    const phaseIndex = phases.findIndex(function(p) {
      return p.name === phaseId || 'P' + p.id === phaseId || String(p.id) === phaseId.replace('P', '');
    });

    if (phaseIndex === -1) {
      console.error('[ERROR] Phase not found: ' + phaseId);
      process.exit(1);
    }

    // Write back
    phases[phaseIndex].name = name.trim();
    phases[phaseIndex].summary = summary.trim();

    writeTicketsJsonAtomically(ticketsPath, ticketsData);
    process.stdout.write(`${JSON.stringify({ success: true, phaseId: phaseId, name: name.trim() })}\n`);
  });
}

if (require.main === module) {
  main();
}

module.exports = {};
