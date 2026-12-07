import assert from 'node:assert/strict';
import test from 'node:test';
import { bootstrapCommand, provisionWanVm, remoteRunner, wanCommandRunner, wanVmStatus } from '../scripts/wan-vm.mjs';
import { validState } from './support.mjs';

test('the WAN VM status comes from observed state', () => {
  assert.deepEqual(wanVmStatus(validState()), { running: false, adminSsh: 'unknown' });
});

test('a missing media or account is a portal gate, never a download', () => {
  const gate = provisionWanVm({ media: null });
  assert.equal(gate.action, 'gate');
  assert.equal(gate.gate.id, 'wan-vm-media');
});

test('the remote runner uses admin SSH and sudo', () => {
  let seen = null;
  const exec = (program, args) => {
    seen = { program, args };
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  remoteRunner({ target: 'natenv-wan', exec })('/skill/natenv/netns/create-client-router.sh', ['--client', 'a']);
  assert.equal(seen.program, 'ssh');
  assert.match(seen.args.join(' '), /sudo/);
  assert.match(seen.args.join(' '), /natenv-wan/);
});

test('the command runner quotes one remote command string', () => {
  let seen = null;
  const exec = (program, args) => {
    seen = { program, args };
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  wanCommandRunner({ target: 'natenv-wan', exec })(['ip', 'netns', 'exec', 'wan', 'sh', '-c', 'echo a; echo b']);
  assert.equal(seen.program, 'ssh');
  assert.match(seen.args.at(-1), /'sh' '-c' 'echo a; echo b'/);
});

test('bootstrap runs the snapshot script as root over admin SSH', () => {
  const command = bootstrapCommand({ address: '192.168.83.20', skillRoot: '/skill' });
  assert.equal(command.program, 'ssh');
  assert.match(command.args.join(' '), /192\.168\.83\.20/);
  assert.match(command.args.join(' '), /natenv\/wan-vm\/bootstrap\.sh/);
  assert.match(command.args.join(' '), /sudo/);
});
