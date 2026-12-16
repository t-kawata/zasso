// @verifies C001 — JS atomic Tickets.json writer: temp + fsync + rename, failure leaves target untouched
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { writeTemporaryThenRename, nodeAtomicWriteIo } = require('../lib/atomic-write.js');

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function createDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'atomic-write-js-'));
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function temporaryFilesIn(directory) {
  return fs.readdirSync(directory).filter((name) => name.includes('.tmp-'));
}

describe('writeTemporaryThenRename', () => {
  it('writes complete content through a temporary file and removes it', () => {
    const directory = createDirectory();
    const target = path.join(directory, 'Tickets.json');
    fs.writeFileSync(target, '{"phases":[]}\n', 'utf8');

    writeTemporaryThenRename(target, '{"phases":[{"id":0,"tickets":[]}]}\n');

    assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), {
      phases: [{ id: 0, tickets: [] }],
    });
    assert.deepEqual(temporaryFilesIn(directory), []);
  });

  it('keeps the old target readable while new bytes are staged', () => {
    const directory = createDirectory();
    const target = path.join(directory, 'Tickets.json');
    const original = '{"phases":[]}\n';
    fs.writeFileSync(target, original, 'utf8');
    let contentDuringWrite = '';
    const observingIo = {
      ...nodeAtomicWriteIo,
      write: (descriptor, bytes) => {
        nodeAtomicWriteIo.write(descriptor, bytes);
        contentDuringWrite = fs.readFileSync(target, 'utf8');
      },
    };

    writeTemporaryThenRename(target, '{"phases":[{"id":1,"tickets":[]}]}\n', observingIo);

    assert.equal(contentDuringWrite, original);
    assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).phases[0].id, 1);
  });

  it('leaves the original unchanged and removes temporary files on stage failure', () => {
    const directory = createDirectory();
    const target = path.join(directory, 'Tickets.json');
    const original = '{"phases":[]}\n';
    fs.writeFileSync(target, original, 'utf8');
    const failingIo = {
      ...nodeAtomicWriteIo,
      rename: () => {
        throw new Error('rename-failed');
      },
    };

    assert.throws(
      () => writeTemporaryThenRename(target, '{"phases":[{"id":9,"tickets":[]}]}\n', failingIo),
      /rename-failed/,
    );
    assert.equal(fs.readFileSync(target, 'utf8'), original);
    assert.deepEqual(temporaryFilesIn(directory), []);
  });
});
