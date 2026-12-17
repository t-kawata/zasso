// residue-resolution-writer.test.cjs — new residue tickets require structured resolution metadata.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const ADD = path.join(ROOT, '.claude/scripts/tickets/add-ticket.js');
const UPDATE = path.join(ROOT, '.claude/scripts/tickets/update-ticket.js');

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function makeTicketsFile(phases = [{ id: -1, name: 'PX', tickets: [] }]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-residue-writer-'));
  const file = path.join(dir, 'Tickets.json');
  fs.writeFileSync(file, JSON.stringify({
    title: 'fixture',
    round: 1,
    metadata: { source: 'fixture', generatedAt: '2026-01-01' },
    phases,
  }, null, 2));
  return { dir, file };
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function runAdd(file, ticket) {
  return spawnSync(process.execPath, [ADD, file, 'PX'], {
    input: JSON.stringify(ticket),
    encoding: 'utf8',
  });
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function runUpdate(file, key, updates, extraArgs = []) {
  return spawnSync(process.execPath, [UPDATE, file, key, ...extraArgs], {
    input: JSON.stringify(updates),
    encoding: 'utf8',
  });
}

// @verifies C002
test('add-ticket rejects a carrier ticket without residueResolution and leaves the file unchanged', () => {
  const { dir, file } = makeTicketsFile();
  try {
    const before = fs.readFileSync(file, 'utf8');
    const result = runAdd(file, {
      title: 'residue carrier',
      residueIds: ['RSD-2dcc52583d7b'],
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /residueResolution/);
    assert.equal(fs.readFileSync(file, 'utf8'), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('add-ticket accepts structured remove and retire resolutions', () => {
  const { dir, file } = makeTicketsFile();
  try {
    const remove = runAdd(file, {
      title: 'remove residue',
      residueIds: ['RSD-2dcc52583d7b'],
      residueResolution: { mode: 'remove', residueIds: ['RSD-2dcc52583d7b'] },
    });
    assert.equal(remove.status, 0, remove.stdout + remove.stderr);
    const retire = runAdd(file, {
      title: 'retire requirement',
      residueIds: ['RSD-2dcc52583d7b'],
      residueResolution: {
        mode: 'retire',
        residueIds: ['RSD-2dcc52583d7b'],
        retirementRef: 'RET-2dcc52583d7b',
      },
    });
    assert.equal(retire.status, 0, retire.stdout + retire.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('update-ticket rejects adding residueIds without resolution and keeps legacy status updates readable', () => {
  const { dir, file } = makeTicketsFile([
    { id: -1, name: 'PX', tickets: [] },
    {
      id: 0,
      name: 'P0',
      tickets: [
        { id: 1, phaseId: 0, status: 'todo', title: 'plain' },
        {
          id: 2,
          phaseId: 0,
          status: 'planned',
          title: 'legacy carrier',
          residueIds: ['RSD-2dcc52583d7b'],
        },
      ],
    },
  ]);
  try {
    const before = fs.readFileSync(file, 'utf8');
    const rejected = runUpdate(file, 'P0-1', {
      residueIds: ['RSD-2dcc52583d7b'],
    });
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stdout + rejected.stderr, /residueResolution/);
    assert.equal(fs.readFileSync(file, 'utf8'), before);

    const legacyStatus = runUpdate(file, 'P0-2', { status: 'done' });
    assert.equal(legacyStatus.status, 0, legacyStatus.stdout + legacyStatus.stderr);

    const accepted = runUpdate(file, 'P0-1', {
      residueIds: ['RSD-2dcc52583d7b'],
      residueResolution: { mode: 'remove', residueIds: ['RSD-2dcc52583d7b'] },
    });
    assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
