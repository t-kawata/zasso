// @verifies C001 — atomic Tickets.json write: temp + fsync + rename, failure leaves target unchanged
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AtomicWriteIo } from "./atomic-write.js";
import { nodeAtomicWriteIo, writeFileAtomically } from "./atomic-write.js";

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function createTemporaryDirectory(): string {
  return mkdtempSync(join(tmpdir(), "atomic-write-"));
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function temporaryFilesIn(directory: string): string[] {
  return readdirSync(directory).filter((entry) => entry.includes(".tmp-"));
}

describe("writeFileAtomically", () => {
  it("replaces the target with complete content and removes temporary files", () => {
    const directory = createTemporaryDirectory();
    const target = join(directory, "Tickets.json");
    writeFileSync(target, '{"phases":[]}\n');

    writeFileAtomically(target, '{"phases":[{"id":0,"tickets":[]}]}\n');

    assert.deepEqual(JSON.parse(readFileSync(target, "utf8")), {
      phases: [{ id: 0, tickets: [] }],
    });
    assert.deepEqual(temporaryFilesIn(directory), []);
  });

  it("keeps the old target readable while the new bytes are staged", () => {
    const directory = createTemporaryDirectory();
    const target = join(directory, "Tickets.json");
    const original = '{"phases":[]}\n';
    writeFileSync(target, original);
    let contentDuringWrite = "";

    const observingIo: AtomicWriteIo = {
      ...nodeAtomicWriteIo,
      write: (descriptor, content) => {
        nodeAtomicWriteIo.write(descriptor, content);
        contentDuringWrite = readFileSync(target, "utf8");
      },
    };

    writeFileAtomically(target, '{"phases":[{"id":1,"tickets":[]}]}\n', observingIo);

    assert.equal(contentDuringWrite, original);
    assert.equal(JSON.parse(readFileSync(target, "utf8")).phases[0].id, 1);
  });

  it("leaves the original unchanged and removes the temporary file when each stage fails", () => {
    const directory = createTemporaryDirectory();
    const target = join(directory, "Tickets.json");
    const original = '{"phases":[]}\n';
    writeFileSync(target, original);

    const failures: Array<[string, Partial<AtomicWriteIo>]> = [
      ["write-failed", { write: () => { throw new Error("write-failed"); } }],
      ["fsync-failed", { fsyncFile: () => { throw new Error("fsync-failed"); } }],
      ["rename-failed", { rename: () => { throw new Error("rename-failed"); } }],
    ];

    for (const [message, override] of failures) {
      assert.throws(
        () => writeFileAtomically(target, '{"phases":[{"id":9,"tickets":[]}]}\n', {
          ...nodeAtomicWriteIo,
          ...override,
        }),
        new RegExp(message),
      );
      assert.equal(readFileSync(target, "utf8"), original);
      assert.deepEqual(temporaryFilesIn(directory), []);
    }
  });

  it("never exposes empty or truncated JSON across repeated replacements", () => {
    const directory = createTemporaryDirectory();
    const target = join(directory, "Tickets.json");
    writeFileSync(target, '{"phases":[]}\n');
    let observedInvalid = false;

    for (let index = 0; index < 50; index += 1) {
      writeFileAtomically(target, JSON.stringify({ phases: [{ id: index, tickets: [] }] }) + "\n");
      try {
        JSON.parse(readFileSync(target, "utf8"));
      } catch {
        observedInvalid = true;
      }
    }

    assert.equal(observedInvalid, false);
    assert.deepEqual(temporaryFilesIn(directory), []);
  });
});
