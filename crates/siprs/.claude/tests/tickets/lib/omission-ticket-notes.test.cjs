// @verifies C007
'use strict';

/**
 * A package's mandatory omission-ticket note and contract travel together.
 *
 * The measured-coverage flow generates tickets without a project clause. The
 * package supplies that clause in OMISSION-TICKET-NOTES.json; the same file
 * must be able to carry the mandatory project contract the corpus predicate
 * requires on every generated ticket.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CLAUDE_DIR = path.resolve(__dirname, '../../..');
const NOTES_MODULE = path.join(CLAUDE_DIR, 'scripts/tickets/lib/project-ticket-notes.js');
const FINDINGS_MODULE = path.join(CLAUDE_DIR, 'scripts/tickets/apply-omission-findings.js');

const PROJECT_CONTRACT = {
  id: 'contract-project-example',
  sourceEdge: 'N0001→N0002',
  precondition: 'The ticket implementation and the project artifact names are known before the run.',
  postcondition: 'Every project test executed in the project environment and wrote an evidence record.',
  invariant: 'A result outside the project environment is NOT_RUN and never satisfies this ticket.',
};

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function writeNotesFile(document) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'omission-notes-'));
  fs.writeFileSync(path.join(directory, 'OMISSION-TICKET-NOTES.json'), JSON.stringify(document));
  return directory;
}

describe('project omission ticket notes', () => {
  test('the document carries the note and the mandatory contract', () => {
    const { loadProjectTicketDocument } = require(NOTES_MODULE);
    const directory = writeNotesFile({
      version: 1,
      notes: 'This ticket MUST run inside the project environment.',
      contracts: [PROJECT_CONTRACT],
    });
    try {
      const document = loadProjectTicketDocument(directory);
      assert.strictEqual(document.notes, 'This ticket MUST run inside the project environment.');
      assert.deepStrictEqual(document.contracts, [PROJECT_CONTRACT]);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test('an absent file yields an empty note and no contract', () => {
    const { loadProjectTicketDocument } = require(NOTES_MODULE);
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'omission-notes-empty-'));
    try {
      assert.deepStrictEqual(loadProjectTicketDocument(directory), { notes: '', contracts: [] });
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test('the generated ticket carries the package prerequisites and contracts', () => {
    const { materializeOmissionTicket } = require(FINDINGS_MODULE);
    const prerequisites = [
      { package: 'pkg-0008', kind: 'implementation', source: 'boundary:boundary-001', boundary: 'boundary-001' },
      { package: 'pkg-0008', kind: 'implementation', source: 'build:pkg-0001->pkg-0008' },
    ];
    const ticket = materializeOmissionTicket({
      atoms: [
        {
          group: 'pkg-alpha|C070',
          contractId: 'C070',
          owner: 'P0-1',
          blockingClass: 'test-missing',
          contract: {
            id: 'C070',
            sourceEdge: 'N0039→N0026',
            precondition: 'p',
            postcondition: 'q',
            invariant: 'r',
          },
          plannedTest: { id: 'omission-test:C070', kind: 'unit' },
        },
      ],
      unitKey: 'omission-unit:test',
      phaseId: 4,
      id: 1,
      ticketNotes: 'note',
      projectContracts: [PROJECT_CONTRACT],
      prerequisites,
    });

    assert.deepStrictEqual(ticket.prerequisites, prerequisites);
    assert.deepStrictEqual(
      ticket.contracts.map((contract) => contract.id).sort(),
      ['C070', 'contract-project-example'],
    );
  });

  test('the generated contract list merges the package contract without dropping atoms', () => {
    const { mergeContractList } = require(FINDINGS_MODULE);
    const atomContract = {
      id: 'C070',
      sourceEdge: 'N0039→N0026',
      precondition: 'p',
      postcondition: 'q',
      invariant: 'r',
    };
    const merged = mergeContractList(
      [{ contract: atomContract }],
      [PROJECT_CONTRACT],
    );
    assert.deepStrictEqual(merged.map((contract) => contract.id).sort(), ['C070', 'contract-project-example']);
  });
});
