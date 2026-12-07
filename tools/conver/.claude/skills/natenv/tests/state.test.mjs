import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { acquireLock, readState, releaseLock, seedLabState, writeStateAtomic } from '../scripts/state.mjs';
import { tempDir, validState } from './support.mjs';

test('state is written atomically with mode 0600', () => {
  const home = tempDir('natenv-state-');
  const path = join(home, 'state', 'lab.json');
  writeStateAtomic(path, validState());
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.equal(readState(path).status, 'NOT_RUN');
});

test('one lock is held at a time and a second acquisition reports the owner', () => {
  const home = tempDir('natenv-lock-');
  const path = join(home, 'state', 'lock');
  const lock = acquireLock(path);
  assert.throws(() => acquireLock(path), /LOCK_HELD/);
  releaseLock(lock);
  const again = acquireLock(path);
  releaseLock(again);
  assert.equal(existsSync(path), false);
});

test('the seed is an honest NOT_RUN record and never overwrites an existing file', () => {
  const home = tempDir('natenv-seed-');
  const path = join(home, 'state', 'lab.json');
  seedLabState(path);
  const first = readState(path);
  assert.equal(first.status, 'NOT_RUN');
  assert.equal(first.wan_vm.running, false);
  writeStateAtomic(path, validState({ status: 'RUN_PASS' }));
  seedLabState(path);
  assert.equal(readState(path).status, 'RUN_PASS');
});
