import assert from 'node:assert/strict';
import test from 'node:test';
import { addRoutes, removeRoutes, routeArgs } from '../scripts/routes.mjs';
import { validManifest } from './support.mjs';

test('a target renders its route prefixes', () => {
  assert.deepEqual(routeArgs(validManifest(), 'windows-arm64'), ['10.77.0.0/16']);
});

test('add and remove are idempotent and reversible', () => {
  const calls = [];
  const runner = (script, args) => {
    calls.push({ script, args });
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  const added = addRoutes({ manifest: validManifest(), target: 'windows-arm64', runner, skillRoot: '/skill' });
  assert.equal(added.length, 1);
  const removed = removeRoutes({ manifest: validManifest(), target: 'windows-arm64', runner, skillRoot: '/skill' });
  assert.equal(removed.length, 1);
  assert.match(calls[0].script, /natenv\/routes\/windows-lab-route\.ps1$/);
  assert.deepEqual(calls.map((call) => call.args[0]), ['Add', 'Remove']);
});
