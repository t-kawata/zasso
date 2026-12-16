// @verifies C001 — atomic ticket write integrity
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  nodeAtomicWriteIo,
  writeTicketsJsonAtomically,
} = require('../../.claude/scripts/tickets/lib/atomic-write.js');

// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tickets-atomic-write-'));
  const target = path.join(directory, 'Tickets.json');
  fs.writeFileSync(target, '{"phases":[{"id":0,"tickets":[]}]}\n', 'utf8');
  return { directory, target };
}

test('PX-521 C001: serializes an object as pretty JSON with trailing newline and leaves no temp files', () => {
  const { directory, target } = fixture();
  try {
    writeTicketsJsonAtomically(target, { phases: [{ id: 0, tickets: [] }] });
    const content = fs.readFileSync(target, 'utf8');
    assert.deepEqual(JSON.parse(content), { phases: [{ id: 0, tickets: [] }] });
    assert.equal(content.endsWith('\n'), true);
    assert.equal(fs.readdirSync(directory).some((name) => name.includes('.tmp-')), false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('PX-521 C001: rejects empty or malformed JSON and keeps the previous target byte-identical', () => {
  const { directory, target } = fixture();
  try {
    const before = fs.readFileSync(target, 'utf8');
    for (const payload of ['', '   ', '{bad json', undefined]) {
      assert.throws(() => writeTicketsJsonAtomically(target, payload), /JSON|empty|required/i);
      assert.equal(fs.readFileSync(target, 'utf8'), before);
      assert.equal(fs.readdirSync(directory).some((name) => name.includes('.tmp-')), false);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('PX-521 C001: accepts serialized JSON bytes and validates them the same way', () => {
  const { directory, target } = fixture();
  try {
    const bytes = Buffer.from('{"phases":[]}\n', 'utf8');
    writeTicketsJsonAtomically(target, bytes);
    assert.equal(fs.readFileSync(target, 'utf8'), '{"phases":[]}\n');
    const before = fs.readFileSync(target, 'utf8');
    assert.throws(() => writeTicketsJsonAtomically(target, Buffer.from('', 'utf8')), /empty|JSON/i);
    assert.equal(fs.readFileSync(target, 'utf8'), before);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

for (const stage of ['openExclusive', 'write', 'fsync', 'close', 'rename']) {
  test(`PX-521 C001: injected ${stage} failure leaves target intact and removes temp file`, () => {
    const { directory, target } = fixture();
    try {
      const before = fs.readFileSync(target, 'utf8');
      const io = {
        ...nodeAtomicWriteIo,
        [stage]: () => {
          throw new Error(`${stage}-boom`);
        },
      };
      assert.throws(
        () => writeTicketsJsonAtomically(target, { phases: [] }, { io }),
        new RegExp(`${stage}-boom`),
      );
      assert.equal(fs.readFileSync(target, 'utf8'), before);
      assert.equal(fs.readdirSync(directory).some((name) => name.includes('.tmp-')), false);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}

test('PX-521 C001: writeTemporaryThenRename validates Tickets.json content through the same boundary', () => {
  const { directory, target } = fixture();
  try {
    const before = fs.readFileSync(target, 'utf8');
    const { writeTemporaryThenRename } = require('../../.claude/scripts/tickets/lib/atomic-write.js');
    assert.throws(() => writeTemporaryThenRename(target, ''), /empty|JSON/i);
    assert.equal(fs.readFileSync(target, 'utf8'), before);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
