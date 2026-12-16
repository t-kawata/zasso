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

/**
 * Write bytes to a temporary file beside the target, then rename it into place.
 *
 * @param {string} targetPath — the file to replace
 * @param {string|Buffer} bytes — the complete new content
 * @param {typeof nodeAtomicWriteIo} io — file operations; tests inject failures
 */
// [::TICKET::] PX-397, PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-397|PX-518)' --for-spec --no-implementation-order`.
function writeTemporaryThenRename(targetPath, bytes, io = nodeAtomicWriteIo) {
  const resolvedTarget = path.resolve(targetPath);
  const directory = path.dirname(resolvedTarget);
  const temporaryPath = path.join(
    directory,
    '.' + path.basename(resolvedTarget) + '.tmp-' + process.pid + '-' + temporaryCounter,
  );
  temporaryCounter += 1;

  let descriptor = null;
  try {
    descriptor = io.openExclusive(temporaryPath);
    io.write(descriptor, bytes);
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

module.exports = { writeTemporaryThenRename, nodeAtomicWriteIo };
