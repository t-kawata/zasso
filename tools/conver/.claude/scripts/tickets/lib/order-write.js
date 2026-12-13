'use strict';

/**
 * order-write — the writer-side transaction for canonical ticket order.
 *
 * Every writer calls prepareOrderedDocument before validation and write. The
 * pre-change bytes are archived only when the repair actually changes them, so a
 * canonical document leaves no archive beside it.
 */

const fs = require('node:fs');

const {
  ORDER_REPAIR_REQUIRED,
  repairTicketOrderDetailed,
} = require('./canonical-order.js');

/** The suffix of the archive written only when a repair changes bytes. */
const ORDER_REPAIR_ARCHIVE_SUFFIX = '.order-repair-';

/** Serialize a ticket document exactly as the writers write it. */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function serializeTicketDocument(document) {
  return `${JSON.stringify(document, null, 2)}\n`;
}

/** Write the pre-change bytes to an archive beside the target. */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function writeOrderRepairArchive(targetPath, originalBytes) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = `${targetPath}${ORDER_REPAIR_ARCHIVE_SUFFIX}${stamp}.bak`;
  fs.writeFileSync(archivePath, originalBytes, 'utf8');
  return archivePath;
}

/** Repair the document and compare it with the bytes already on disk. */
// [::TICKET::] PX-503, PX-504, PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504|PX-505|PX-506)' --for-spec --no-implementation-order`.
function repairAndCompare(document, targetPath) {
  const { document: repaired, keyMap, changed } = repairTicketOrderDetailed(document);
  const originalBytes = fs.readFileSync(targetPath, 'utf8');
  // The update itself changes bytes; only an order repair is an archive-worthy
  // change. A status-only update over a canonical document must be allowed.
  return { repaired, keyMap, changed, originalBytes };
}

/**
 * Repair the order and archive the pre-change bytes only when they differ.
 *
 * @returns {{ document: object, changed: boolean, archivePath: string | null }}
 */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function archiveBeforeOrderRepair(document, targetPath) {
  const { repaired, keyMap, changed, originalBytes } = repairAndCompare(document, targetPath);
  if (!changed) return { document: repaired, keyMap, changed: false, archivePath: null };
  const archivePath = writeOrderRepairArchive(targetPath, originalBytes);
  return { document: repaired, keyMap, changed: true, archivePath };
}

/**
 * Prepare one writer's document for validation and write.
 *
 * A status-only update must not silently move tickets; it is refused with
 * ORDER_REPAIR_REQUIRED and the caller repairs the order explicitly.
 *
 * @returns {{ document: object, changed: boolean, archivePath: string | null }}
 */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function prepareOrderedDocument(document, { targetPath, statusOnly = false } = {}) {
  if (typeof targetPath !== 'string' || targetPath.length === 0) {
    throw new TypeError('prepareOrderedDocument requires targetPath');
  }
  const { repaired, keyMap, changed, originalBytes } = repairAndCompare(document, targetPath);
  if (!changed) {
    return { document: repaired, keyMap, changed: false, archivePath: null };
  }
  if (statusOnly) {
    const error = new Error('the document needs an order repair; a status-only update cannot perform it');
    error.code = ORDER_REPAIR_REQUIRED;
    throw error;
  }
  const archivePath = writeOrderRepairArchive(targetPath, originalBytes);
  return { document: repaired, keyMap, changed: true, archivePath };
}

module.exports = {
  ORDER_REPAIR_ARCHIVE_SUFFIX,
  archiveBeforeOrderRepair,
  prepareOrderedDocument,
  serializeTicketDocument,
};
