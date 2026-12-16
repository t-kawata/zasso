// atomic-write.ts — write complete bytes beside the target and rename them into place.
//
// Tickets.json is a committed artifact read by the watcher on every tick. A direct
// truncating write can leave a 0-byte file when a writer is interrupted, so every
// write stages the complete content, fsyncs it, and replaces the target atomically.
import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** File operations used by writeFileAtomically; tests inject failures per stage. */
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
export interface AtomicWriteIo {
  openExclusive(filePath: string): number;
  write(descriptor: number, content: string): void;
  fsyncFile(descriptor: number): void;
  close(descriptor: number): void;
  rename(from: string, to: string): void;
  remove(filePath: string): void;
  fsyncDirectory(directory: string): void;
}

export const nodeAtomicWriteIo: AtomicWriteIo = {
  openExclusive: (filePath) => openSync(filePath, "wx", 0o644),
  write: (descriptor, content) => writeFileSync(descriptor, content, "utf-8"),
  fsyncFile: (descriptor) => fsyncSync(descriptor),
  close: (descriptor) => closeSync(descriptor),
  rename: (from, to) => renameSync(from, to),
  remove: (filePath) => rmSync(filePath, { force: true }),
  fsyncDirectory: (directory) => {
    let descriptor: number | null = null;
    try {
      descriptor = openSync(directory, "r");
      fsyncSync(descriptor);
    } catch {
      // Directory fsync is best effort: the rename already made the target complete.
    } finally {
      if (descriptor !== null) {
        try {
          closeSync(descriptor);
        } catch {
          // Closing the directory must not hide the completed write.
        }
      }
    }
  },
};

let temporaryCounter = 0;

/** Replace a file with complete content through temp write + fsync + rename. */
export function writeFileAtomically(
  targetPath: string,
  content: string,
  io: AtomicWriteIo = nodeAtomicWriteIo,
): void {
  const resolvedTarget = path.resolve(targetPath);
  const directory = path.dirname(resolvedTarget);
  const temporaryPath = path.join(
    directory,
    `.${path.basename(resolvedTarget)}.tmp-${process.pid}-${temporaryCounter}`,
  );
  temporaryCounter += 1;

  let descriptor: number | null = null;
  try {
    descriptor = io.openExclusive(temporaryPath);
    io.write(descriptor, content);
    io.fsyncFile(descriptor);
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
