import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { callStatus, callTargetStates, resolveFiveos } from '../scripts/fiveos.mjs';
import { tempDir } from './support.mjs';

function fixture() {
  const root = tempDir('natenv-fiveos-');
  const fiveos = join(root, 'fiveos-on-mac');
  mkdirSync(join(fiveos, 'scripts'), { recursive: true });
  writeFileSync(join(fiveos, 'scripts/status.mjs'), 'export {};\n');
  return { root, fiveos };
}

test('fiveos resolves through env, the install record, and the sibling', () => {
  const { root, fiveos } = fixture();
  assert.equal(resolveFiveos({ env: { NATENV_FIVEOS_SKILL: fiveos }, skillRoot: root }).path, fiveos);
  assert.equal(resolveFiveos({ env: {}, skillRoot: root, installRecord: { fiveos_source: fiveos } }).path, fiveos);
  assert.equal(resolveFiveos({ env: {}, skillRoot: root, installRecord: null }).path, join(root, 'fiveos-on-mac'));
});

test('an absent fiveos is NOT_RUN with the facility named', () => {
  const root = tempDir('natenv-fiveos-none-');
  assert.throws(() => resolveFiveos({ env: {}, skillRoot: root, installRecord: null }), /NOT_RUN: fiveos-on-mac/);
});

test('target states come from the fast fiveos status source', () => {
  const { fiveos } = fixture();
  const exec = () => ({
    exitCode: 0,
    stdout: 'Windows VM:   running\nUbuntu VM:    running\nContainer:    fiveos-amd64-dev running\n',
    stderr: '',
  });
  const states = callTargetStates({ fiveosPath: fiveos, exec }).targets;
  assert.equal(states.find((target) => target.id === 'windows-amd64').running, true);
  assert.equal(states.find((target) => target.id === 'ubuntu-amd64').running, true);
});

test('status calls the public status script and parses JSON', () => {
  const { fiveos } = fixture();
  let seen = null;
  const exec = (command, args) => {
    seen = { command, args };
    return { exitCode: 0, stdout: '{"targets":[{"id":"macos-arm64","running":true}]}', stderr: '' };
  };
  const result = callStatus({ fiveosPath: fiveos, exec });
  assert.equal(result.targets[0].id, 'macos-arm64');
  assert.equal(seen.command, process.execPath);
  assert.match(seen.args[0], /scripts\/status\.mjs$/);
});
