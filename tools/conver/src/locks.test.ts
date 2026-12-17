// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
// locks.test.ts — session and workspace locks with stale reclamation.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_LOCK_STALE_MS,
  LockError,
  acquireLock,
  acquireLockWithRetry,
  acquireSessionLock,
  acquireWorkspaceLock,
  releaseLock,
  retryLockOperation,
  sessionLockPath,
  touchLock,
  workspaceLockPath,
} from "./locks.js";
import type { LockIo } from "./locks.js";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface MemoryLockIo extends LockIo {
  readonly files: Map<string, string>;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function memoryIo(): MemoryLockIo {
  const files = new Map<string, string>();
  return {
    files,
    openExclusive: (file, content) => {
      if (files.has(file)) {
        const error = new Error(`EEXIST: ${file}`) as NodeJS.ErrnoException;
        error.code = "EEXIST";
        throw error;
      }
      files.set(file, content);
    },
    readFile: (file) => {
      const value = files.get(file);
      if (value === undefined) {
        const error = new Error(`ENOENT: ${file}`) as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      return value;
    },
    writeFile: (file, content) => {
      files.set(file, content);
    },
    unlink: (file) => {
      files.delete(file);
    },
    exists: (file) => files.has(file),
  };
}

const NOW = new Date("2026-12-02T00:00:00.000Z");

describe("acquireLock", () => {
  it("acquires an absent lock and writes pid and heartbeat", () => {
    const io = memoryIo();
    const handle = acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 100,
      now: () => NOW,
      isAlive: () => true,
      io,
    });
    assert.equal(handle.acquired, true);
    const written = JSON.parse(io.files.get(handle.file) ?? "{}");
    assert.equal(written.pid, 100);
    assert.equal(written.heartbeatAt, NOW.toISOString());
  });

  it("rejects a live holder with SESSION_LOCKED", () => {
    const io = memoryIo();
    acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 100,
      now: () => NOW,
      isAlive: (pid) => pid === 100,
      io,
    });
    assert.throws(
      () =>
        acquireLock("/ws/.conver/sessions/s-0001.lock", {
          pid: 101,
          now: () => NOW,
          isAlive: (pid) => pid === 100,
          io,
        }),
      (error: unknown) => (error as { code?: string }).code === "SESSION_LOCKED",
    );
  });

  it("reclaims a dead pid and a stale heartbeat", () => {
    const deadIo = memoryIo();
    acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 100,
      now: () => NOW,
      isAlive: () => true,
      io: deadIo,
    });
    const reclaimed = acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 101,
      now: () => NOW,
      isAlive: () => false,
      io: deadIo,
    });
    assert.equal(reclaimed.acquired, true);

    const staleIo = memoryIo();
    const stale = new Date(NOW.getTime() - DEFAULT_LOCK_STALE_MS - 1);
    acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 100,
      now: () => stale,
      isAlive: () => true,
      io: staleIo,
    });
    const fresh = acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 101,
      now: () => NOW,
      isAlive: () => true,
      io: staleIo,
    });
    assert.equal(fresh.acquired, true);
  });

  it("releases only the lock it owns", () => {
    const io = memoryIo();
    const handle = acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 100,
      now: () => NOW,
      isAlive: () => true,
      io,
    });
    releaseLock(handle, io);
    assert.equal(io.files.has(handle.file), false);
  });
});

describe("lock paths", () => {
  it("places the session and workspace locks under .conver", () => {
    assert.equal(sessionLockPath("/ws", "s-0001"), "/ws/.conver/sessions/s-0001.lock");
    assert.equal(workspaceLockPath("/ws"), "/ws/.conver/workspace.lock");
  });

  it("acquires a workspace lock through the same primitive", () => {
    const io = memoryIo();
    const handle = acquireWorkspaceLock("/ws", {
      pid: 100,
      now: () => NOW,
      isAlive: () => true,
      io,
    });
    assert.equal(handle.acquired, true);
    const session = acquireSessionLock("/ws", "s-0001", {
      pid: 100,
      now: () => NOW,
      isAlive: () => true,
      io,
    });
    assert.equal(session.acquired, true);
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("touchLock", () => {
  it("refreshes the heartbeat of the lock this handle owns", () => {
    const io = memoryIo();
    const handle = acquireLock("/ws/.conver/sessions/s-0001.lock", {
      pid: 100,
      now: () => NOW,
      isAlive: () => true,
      io,
    });
    touchLock(handle, {
      pid: 100,
      now: () => new Date(NOW.getTime() + 60_000),
      isAlive: () => true,
      io,
    });
    const written = JSON.parse(io.files.get(handle.file) ?? "{}");
    assert.equal(written.heartbeatAt, new Date(NOW.getTime() + 60_000).toISOString());
    assert.equal(written.pid, 100);
  });
});

// @verifies C003
describe("acquireLockWithRetry", () => {
  it("C003 retries a live lock with bounded backoff and never deletes it", async () => {
    const io = memoryIo();
    const file = "/ws/.conver/sessions/live.lock";
    const record = JSON.stringify({
      pid: 999,
      startedAt: NOW.toISOString(),
      heartbeatAt: NOW.toISOString(),
    });
    io.files.set(file, record);
    let sleeps = 0;
    await assert.rejects(
      () => acquireLockWithRetry(
        file,
        { pid: 100, now: () => NOW, isAlive: () => true, io },
        { maxAttempts: 2, baseDelayMs: 0, sleep: async () => { sleeps += 1; } },
      ),
      (error: unknown) => (error as { code?: string }).code === "SESSION_LOCKED",
    );
    assert.equal(sleeps, 1);
    assert.equal(io.files.get(file), record);
  });
});

describe("retryLockOperation", () => {
  it("retries only lock errors with the shared bounded backoff", async () => {
    let lockAttempts = 0;
    let sleeps = 0;
    const result = await retryLockOperation(
      () => {
        lockAttempts += 1;
        if (lockAttempts < 2) throw new LockError("SESSION_LOCKED", "held");
        return "acquired";
      },
      { maxAttempts: 3, baseDelayMs: 0, sleep: async () => { sleeps += 1; } },
    );
    assert.equal(result, "acquired");
    assert.equal(lockAttempts, 2);
    assert.equal(sleeps, 1);

    let nonLockAttempts = 0;
    await assert.rejects(
      () => retryLockOperation(
        () => {
          nonLockAttempts += 1;
          throw new Error("unexpected");
        },
        { maxAttempts: 3, baseDelayMs: 0, sleep: async () => {} },
      ),
      /unexpected/,
    );
    assert.equal(nonLockAttempts, 1);
  });
});
