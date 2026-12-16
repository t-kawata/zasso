'use strict';

/**
 * atomic-write.js — write a complete file or leave the target untouched.
 *
 * A repair tool that half-writes Tickets.json or a test file is worse than a
 * tool that refuses. Every writer stages the bytes beside the target, fsyncs
 * them, and renames them into place, so a validation failure or interruption
 * before the rename cannot leave a partial file behind.
 */

const fs = require('node:fs');
const path = require('node:path');

let temporaryCounter = 0;

const TICKETS_FILE_NAME = 'Tickets.json';
const TRAILING_NEWLINE = '\n';
const JSON_INDENT = 2;

/** Production file operations; tests supply a failing variant per stage. */
const nodeAtomicWriteIo = {
  openExclusive: (filePath) => fs.openSync(filePath, 'wx', 0o644),
  write: (descriptor, bytes) => fs.writeFileSync(descriptor, bytes),
  fsync: (descriptor) => fs.fsyncSync(descriptor),
  close: (descriptor) => fs.closeSync(descriptor),
  rename: (from, to) => fs.renameSync(from, to),
  remove: (filePath) => fs.rmSync(filePath, { force: true }),
  fsyncDirectory: (directory) => {
    let descriptor = null;
    try {
      descriptor = fs.openSync(directory, 'r');
      fs.fsyncSync(descriptor);
    } catch {
      // Directory fsync is best effort: the rename already made the file complete.
    } finally {
      if (descriptor !== null) {
        try {
          fs.closeSync(descriptor);
        } catch {
          // Closing the directory must not hide the completed write.
        }
      }
    }
  },
};

/** Serialize a ticket document exactly as the CLI writers expect it. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function serializeTicketsDocument(document) {
  return `${JSON.stringify(document, null, JSON_INDENT)}${TRAILING_NEWLINE}`;
}

/** Validate content for a Tickets.json target before any byte reaches the disk. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function validateTicketsJsonBytes(contentOrDocument) {
  if (contentOrDocument === null || contentOrDocument === undefined) {
    throw new TypeError('Tickets.json content is required');
  }
  const contentBytes = typeof contentOrDocument === 'string' || Buffer.isBuffer(contentOrDocument)
    ? contentOrDocument
    : serializeTicketsDocument(contentOrDocument);
  const contentText = Buffer.isBuffer(contentBytes) ? contentBytes.toString('utf8') : String(contentBytes);
  if (contentText.trim().length === 0) {
    throw new SyntaxError('Tickets.json content must not be empty');
  }
  JSON.parse(contentText);
  return contentBytes;
}

/** Stage complete bytes beside the resolved target, then rename into place. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function writeStagedFile(resolvedTarget, contentBytes, io = nodeAtomicWriteIo) {
  const directory = path.dirname(resolvedTarget);
  const temporaryPath = path.join(
    directory,
    '.' + path.basename(resolvedTarget) + '.tmp-' + process.pid + '-' + temporaryCounter,
  );
  temporaryCounter += 1;

  let descriptor = null;
  try {
    descriptor = io.openExclusive(temporaryPath);
    io.write(descriptor, contentBytes);
    io.fsync(descriptor);
    io.close(descriptor);
    descriptor = null;
    io.rename(temporaryPath, resolvedTarget);
    try {
      io.fsyncDirectory(directory);
    } catch {
      // Directory fsync is best effort: the target is already complete.
    }
  } catch (error) {
    if (descriptor !== null) {
      try {
        io.close(descriptor);
      } catch {
        // Cleanup must not hide the write failure that brought us here.
      }
    }
    try {
      io.remove(temporaryPath);
    } catch {
      // Cleanup must not hide the write failure that brought us here.
    }
    throw error;
  }
}

/**
 * Write a Tickets.json target atomically after validating non-empty JSON.
 *
 * @param {string} targetPath — the Tickets.json path to replace
 * @param {object|string|Buffer} contentOrDocument — document or serialized JSON
 * @param {{ io?: typeof nodeAtomicWriteIo }} [options] — injected file operations
 */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function writeTicketsJsonAtomically(targetPath, contentOrDocument, options = {}) {
  const contentBytes = validateTicketsJsonBytes(contentOrDocument);
  writeStagedFile(path.resolve(targetPath), contentBytes, options.io ?? nodeAtomicWriteIo);
}

/**
 * Write bytes to a temporary file beside the target, then rename it into place.
 *
 * A Tickets.json target is routed through writeTicketsJsonAtomically so every
 * caller receives the same JSON validation and temp-file boundary.
 *
 * @param {string} targetPath — the file to replace
 * @param {string|Buffer} bytes — the complete new content
 * @param {typeof nodeAtomicWriteIo} io — file operations; tests inject failures
 */
// [::TICKET::] PX-397, PX-518, PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-397|PX-518|PX-521)' --for-spec --no-implementation-order`.
function writeTemporaryThenRename(targetPath, bytes, io = nodeAtomicWriteIo) {
  const resolvedTarget = path.resolve(targetPath);
  if (path.basename(resolvedTarget) === TICKETS_FILE_NAME) {
    writeTicketsJsonAtomically(resolvedTarget, bytes, { io });
    return;
  }
  writeStagedFile(resolvedTarget, bytes, io);
}

module.exports = {
  nodeAtomicWriteIo,
  writeTemporaryThenRename,
  writeTicketsJsonAtomically,
};
