'use strict';

/**
 * Reset must remove the transient files the verdict named.
 *
 * The report carries its working directory in home-relative form for display. Handing
 * that display form to the remover resolves it under the current directory, so every
 * removal targets a path that cannot exist and the resume instruction is a no-op.
 *
 * @verifies C014
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const DETECT = path.resolve(__dirname, '../../scripts/tickets/detect-unfinished-find.js');
const TRANSIENT = '_tmp-omissions-20260101000000.json';

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('detect-unfinished-find reset', () => {
  test('removes the transient file through the real working directory', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'unfinished-'));
    try {
      const transient = path.join(directory, TRANSIENT);
      fs.writeFileSync(transient, '[]\n');
      fs.writeFileSync(
        path.join(directory, 'Tickets.json'),
        JSON.stringify({ phases: [{ id: -1, tickets: [] }] }, null, 2),
      );

      const run = spawnSync(
        process.execPath,
        [DETECT, '--cwd=' + directory, '--reset', '--format=json'],
        { encoding: 'utf8' },
      );

      // The verdict is still UNFINISHED: the reset reports the pre-reset evidence.
      assert.equal(run.status, 10, run.stderr);
      assert.equal(fs.existsSync(transient), false, 'the transient file was not removed');
      assert.match(run.stdout, new RegExp(TRANSIENT.replace('.', '\\.')));
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
