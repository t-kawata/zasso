import assert from 'node:assert/strict';
import test from 'node:test';
import { collectCapture, startCapture, stopCapture } from '../scripts/capture.mjs';

test('capture starts and stops the WAN VM script', () => {
  const calls = [];
  const runner = (script, args) => {
    calls.push({ script, args });
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  const started = startCapture({ runner, skillRoot: '/skill' });
  const stopped = stopCapture({ runner, skillRoot: '/skill' });
  assert.equal(started.remotePath, '/out/packets.pcap0');
  assert.equal(stopped.exitCode, 0);
  assert.deepEqual(calls[0].args, ['start']);
  assert.deepEqual(calls[1].args, ['stop']);
  assert.match(calls[0].script, /natenv\/scripts\/capture\.sh$/);
});

test('collection names the scp and pcap0 path', () => {
  const command = collectCapture({ runDir: '/run', sshTarget: 'natenv-wan' });
  assert.equal(command.program, 'scp');
  assert.match(command.args[0], /packets\.pcap0$/);
  assert.match(command.args[1], /pcap0\.pcap$/);
});
