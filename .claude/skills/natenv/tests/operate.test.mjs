import assert from 'node:assert/strict';
import test from 'node:test';
import { operateArgs, runOperate } from '../scripts/operate.mjs';

test('one operation is exec, copy, or admin', () => {
  assert.deepEqual(operateArgs({ alias: 'win-b', command: 'hostname' }), ['--alias', 'win-b', '--command', 'hostname']);
  assert.deepEqual(operateArgs({ alias: 'win-b', command: 'whoami', admin: true }), ['--alias', 'win-b', '--command', 'whoami', '--admin']);
  assert.deepEqual(operateArgs({ alias: 'mac-b', copy: '/a', dest: '/b' }), ['--alias', 'mac-b', '--copy', '/a', '--dest', '/b']);
});

test('an operation calls the fiveos operate script and preserves its exit code', () => {
  let seen = null;
  const exec = (command, args) => {
    seen = { command, args };
    return { exitCode: 0, stdout: '{"ok":true}', stderr: '' };
  };
  const result = runOperate({ fiveosPath: '/fiveos', operation: { alias: 'win-b', command: 'hostname' }, exec });
  assert.equal(result.exitCode, 0);
  assert.match(seen.args[0], /scripts\/operate\.mjs$/);
});
