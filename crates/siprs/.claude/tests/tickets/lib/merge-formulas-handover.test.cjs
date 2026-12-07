#!/usr/bin/env node
// @verifies C010
'use strict';


/**
 * Tests for the formula handover in the condense projection.
 *
 * The omission merge moves a source ticket's files and nodes to the clone that
 * re-implements them. The formula projection must then leave exactly one owner:
 * the clone that carries the implementation file. Before the handover, the source
 * kept its obligation and the clone received a second one, so verify-chain
 * reported FORMULA_DUPLICATE_TICKET. These tests pin the single-owner result.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CLAUDE_DIR = path.resolve(__dirname, '../../..');
const MERGE_MODULE = path.join(CLAUDE_DIR, 'scripts/tickets/merge-formulas-to-tickets.js');
const { mergeFormulasToTickets } = require(MERGE_MODULE);

const FORMULA_ID = 'fx-test';

/** Write one JSON fixture and return its path. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function writeJson(directory, name, value) {
  const filePath = path.join(directory, name);
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
  return filePath;
}

/** The three files the projection reads plus a specification line. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function buildFixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'formula-handover-'));
  const specText = 'the formula specification line\n';
  const specPath = path.join(directory, 'SYSTEM-DESIGN.md');
  fs.writeFileSync(specPath, specText);
  const sidecarPath = writeJson(directory, 'RFC-FORMULAS.json', {
    specPath: 'SYSTEM-DESIGN.md',
    specDigest: createHash('sha256').update(specText).digest('hex'),
    formulas: [
      {
        id: FORMULA_ID,
        digest: 'digest-of-test',
        body: '\\to',
        specLocation: { lineStart: 1 },
        implementation: { class: 'notation', design: 'the test formula' },
        theory: { symbols: [], normative: [] },
        tests: ['a_named_test'],
      },
    ],
  });
  const dirsTreePath = writeJson(directory, 'RFC-Dirs-Tree.json', {
    distribution: {
      formulas: {
        [FORMULA_ID]: {
          nodeIds: ['N0001'],
          filePaths: ['src/a.rs'],
          symbols: ['src/a.rs#the_symbol'],
        },
      },
    },
  });
  return { directory, specPath, sidecarPath, dirsTreePath };
}

describe('formula ownership handover', () => {
  test('the projection leaves the formula only on the ticket that carries its file', () => {
    const fixture = buildFixture();
    try {
      const documents = {
        phases: [
          {
            id: 0,
            tickets: [
              {
                id: 1,
                phaseId: 0,
                status: 'R1',
                nodeIds: [],
                default_files: [],
                formulaObligations: [{ id: FORMULA_ID, stale: true }],
              },
            ],
          },
          {
            id: 1,
            tickets: [
              {
                id: 1,
                phaseId: 1,
                status: 'todo',
                nodeIds: ['N0001'],
                default_files: ['src/a.rs'],
                formulaObligations: [],
              },
            ],
          },
        ],
      };

      const result = mergeFormulasToTickets({
        cwd: fixture.directory,
        ticketsDocument: documents,
        dirsTreePath: fixture.dirsTreePath,
        sidecarPath: fixture.sidecarPath,
        specPath: fixture.specPath,
        treeManifestPath: null,
      });

      assert.strictEqual(result.ok, true, JSON.stringify(result.findings));
      const source = documents.phases[0].tickets[0];
      const clone = documents.phases[1].tickets[0];
      assert.deepStrictEqual(source.formulaObligations, [], 'the source released the formula it no longer implements');
      assert.deepStrictEqual(clone.formulaObligations.map((entry) => entry.id), [FORMULA_ID], 'the clone carries the single obligation');
    } finally {
      fs.rmSync(fixture.directory, { recursive: true, force: true });
    }
  });
});
