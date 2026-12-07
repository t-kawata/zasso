'use strict';


const fs = require('node:fs');
const path = require('node:path');
const { requireSupportedVersion } = require('./versioned-json.js');

const OMISSION_TICKET_NOTES_FILE_NAME = 'OMISSION-TICKET-NOTES.json';
const SUPPORTED_NOTE_VERSIONS = Object.freeze([1]);
const INVALID_NOTES_CODE = 'OMISSION_TICKET_NOTES_INVALID';

/** Whether a contract carries every field a ticket contract needs. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function isTicketContract(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.id === 'string'
    && value.id.trim().length > 0;
}

/**
 * Read the package-owned note and contracts appended to every generated omission ticket.
 *
 * The document is a package artifact, never a conver artifact: distribution
 * replaces .claude, so a project clause stored there would be lost. The text is
 * returned verbatim and is never interpreted by conver. The contract list is
 * the project's mandatory ticket contract (for example the NOT_RUN laboratory
 * contract), so a generated ticket satisfies the same corpus predicate as the
 * hand-authored ones.
 *
 * @param {string} projectDir — package directory that owns the ticket set
 * @returns {{notes: string, contracts: object[]}}
 * @throws {Error} UNSUPPORTED_VERSION or OMISSION_TICKET_NOTES_INVALID
 */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function loadProjectTicketDocument(projectDir) {
  const filePath = path.join(projectDir, OMISSION_TICKET_NOTES_FILE_NAME);
  if (!fs.existsSync(filePath)) return { notes: '', contracts: [] };

  const document = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  requireSupportedVersion(document, SUPPORTED_NOTE_VERSIONS, filePath);

  if (typeof document.notes !== 'string' || document.notes.trim().length === 0) {
    const error = new Error(
      INVALID_NOTES_CODE + ': ' + filePath + ' must carry a non-empty notes string',
    );
    error.code = INVALID_NOTES_CODE;
    throw error;
  }
  const contracts = document.contracts ?? [];
  if (!Array.isArray(contracts) || !contracts.every(isTicketContract)) {
    const error = new Error(
      INVALID_NOTES_CODE + ': ' + filePath + ' contracts must be a list of id-bearing objects',
    );
    error.code = INVALID_NOTES_CODE;
    throw error;
  }

  return { notes: document.notes.trim(), contracts };
}

/**
 * Read the package-owned note appended to every generated omission ticket.
 *
 * @param {string} projectDir — package directory that owns the ticket set
 * @returns {string} the trimmed note, or '' when the file is absent
 */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function loadProjectTicketNotes(projectDir) {
  return loadProjectTicketDocument(projectDir).notes;
}

module.exports = {
  OMISSION_TICKET_NOTES_FILE_NAME,
  loadProjectTicketDocument,
  loadProjectTicketNotes,
};
