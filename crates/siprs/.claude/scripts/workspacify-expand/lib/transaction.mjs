/**
 * Additive extension transaction.
 *
 * The lock is exclusive; the journal records prepare, committed or rolledback;
 * a failure restores every snapshot byte-for-byte and removes only the files
 * this run created. No rename of an existing top-level entry occurs.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const RESERVED_DIRECTORY = 'workspacify/expand';
const LOCK_FILE = '.lock';
const JOURNAL_FILE = 'JOURNAL.json';

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function reservedDirectory(workspaceRoot) {
  return join(resolve(workspaceRoot), ...RESERVED_DIRECTORY.split('/'));
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function journalPath(workspaceRoot) {
  return join(reservedDirectory(workspaceRoot), JOURNAL_FILE);
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function writeAtomic(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(temporary, content);
  renameSync(temporary, filePath);
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function writeJournal(workspaceRoot, entry) {
  writeAtomic(journalPath(workspaceRoot), `${JSON.stringify(entry, null, 2)}\n`);
}

/** Acquire the exclusive workspace lock or name its holder. */
export function acquireWorkspaceLock(workspaceRoot, planHash) {
  const directory = reservedDirectory(workspaceRoot);
  mkdirSync(directory, { recursive: true });
  const lockPath = join(directory, LOCK_FILE);
  const holder = { pid: process.pid, planHash, acquiredAt: new Date().toISOString() };
  try {
    writeFileSync(lockPath, `${JSON.stringify(holder)}\n`, { flag: 'wx' });
    return { path: lockPath, ...holder };
  } catch (error) {
    if (error && error.code === 'EEXIST') {
      let current = null;
      try {
        current = JSON.parse(readFileSync(lockPath, 'utf8'));
      } catch {
        current = null;
      }
      throw new Error(`WORKSPACE_LOCKED: holder pid=${current?.pid ?? 'unknown'} plan=${current?.planHash ?? 'unknown'}`);
    }
    throw error;
  }
}

/** Release the lock held by this run. */
export function releaseWorkspaceLock(workspaceRoot, lock = null) {
  const lockPath = lock?.path ?? join(reservedDirectory(workspaceRoot), LOCK_FILE);
  rmSync(lockPath, { force: true });
}

/** Read the journal, or null when the run never started one. */
export function readJournal(workspaceRoot) {
  const path = journalPath(workspaceRoot);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function snapshot(writes) {
  return writes.map((write) => {
    const absolute = resolve(write.path);
    const existed = existsSync(absolute);
    return {
      absolute,
      existed,
      bytes: existed ? readFileSync(absolute) : null,
    };
  });
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function removeEmptyParents(filePath, workspaceRoot) {
  let cursor = dirname(resolve(filePath));
  const stop = resolve(workspaceRoot);
  while (cursor.startsWith(stop) && cursor !== stop) {
    try {
      rmdirSync(cursor);
    } catch {
      return;
    }
    cursor = dirname(cursor);
  }
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function rollback(snapshots, workspaceRoot) {
  for (const entry of snapshots) {
    if (entry.existed) {
      writeAtomic(entry.absolute, entry.bytes);
    } else {
      rmSync(entry.absolute, { force: true });
      removeEmptyParents(entry.absolute, workspaceRoot);
    }
  }
}

/** Start a transaction over the plan's writes. */
export function startExtensionTransaction({ workspaceRoot, plan }) {
  const writes = (plan.writes ?? []).map((write) => ({ ...write, path: resolve(workspaceRoot, write.path) }));
  const snapshots = snapshot(writes);

  return {
// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
    apply({ failAt = -1 } = {}) {
      writeJournal(workspaceRoot, {
        state: 'prepare',
        planHash: plan.planHash ?? null,
        writes: writes.map((write) => write.path),
      });
      try {
        writes.forEach((write, index) => {
          if (index === failAt) throw new Error(`INJECTED_WRITE_FAILURE: write ${index}`);
          writeAtomic(write.path, write.content);
        });
        writeJournal(workspaceRoot, {
          state: 'committed',
          planHash: plan.planHash ?? null,
          writes: writes.map((write) => write.path),
        });
        return { state: 'committed' };
      } catch (error) {
        rollback(snapshots, workspaceRoot);
        writeJournal(workspaceRoot, {
          state: 'rolledback',
          planHash: plan.planHash ?? null,
          reason: error.message,
          writes: writes.map((write) => write.path),
        });
        throw error;
      }
    },
// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
    recover() {
      const journal = readJournal(workspaceRoot);
      if (journal?.state === 'prepare') {
        rollback(snapshots, workspaceRoot);
        writeJournal(workspaceRoot, { ...journal, state: 'rolledback', reason: 'recovered' });
        return { state: 'rolledback' };
      }
      return { state: journal?.state ?? 'absent' };
    },
    snapshots,
  };
}
