import assert from 'node:assert/strict';
import test from 'node:test';
import { probeService, startServices, stopServices } from '../scripts/services.mjs';
import { validManifest } from './support.mjs';

test('a service is ready only when its WAN namespace probe exits zero', () => {
  const service = validManifest().services[0];
  const ready = probeService({ service, runCommandOnWan: () => ({ exitCode: 0, stdout: '', stderr: '' }) });
  const notReady = probeService({ service, runCommandOnWan: () => ({ exitCode: 1, stdout: '', stderr: '' }) });
  assert.equal(ready, true);
  assert.equal(notReady, false);
});

test('start and stop address every declared service in the WAN namespace', () => {
  const manifest = validManifest();
  manifest.services[0].stop_command = ['/bin/true', 'stop'];
  const calls = [];
  const runCommandOnWan = (args) => {
    calls.push(args);
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  const started = startServices({ manifest, runCommandOnWan });
  const stopped = stopServices({ manifest, runCommandOnWan });
  assert.equal(started.length, 1);
  assert.equal(stopped.length, 1);
  assert.deepEqual(calls[0], ['ip', 'netns', 'exec', 'wan', '/bin/true']);
  assert.deepEqual(calls[1], ['ip', 'netns', 'exec', 'wan', '/bin/true', 'stop']);
});
