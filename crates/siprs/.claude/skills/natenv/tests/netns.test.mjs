import assert from 'node:assert/strict';
import test from 'node:test';
import { createClientRouter, createClientRouterArgs, destroyClientRouterArgs } from '../scripts/netns.mjs';
import { validManifest } from './support.mjs';

test('one client renders the create-router arguments from the manifest', () => {
  assert.deepEqual(createClientRouterArgs(validManifest(), 'A'), [
    '--client', 'a', '--source', '192.168.83.10', '--tunnel', '10.78.1.0/24',
    '--wan-ip', '10.77.0.2', '--wan-peer', '10.77.0.100', '--profile', 'single',
  ]);
});

test('destroy is the reverse and is idempotent by construction', () => {
  const args = destroyClientRouterArgs(validManifest(), 'A');
  assert.deepEqual(args, ['--client', 'a', '--source', '192.168.83.10', '--table', '101']);
});

test('create calls the snapshot script through the runner', () => {
  const calls = [];
  const runner = (script, args) => {
    calls.push({ script, args });
    return { exitCode: 0, stdout: '{}', stderr: '' };
  };
  const result = createClientRouter({ manifest: validManifest(), clientId: 'A', runner, skillRoot: '/skill' });
  assert.equal(result.exitCode, 0);
  assert.match(calls[0].script, /natenv\/netns\/create-client-router\.sh$/);
  assert.deepEqual(calls[0].args, createClientRouterArgs(validManifest(), 'A'));
});
