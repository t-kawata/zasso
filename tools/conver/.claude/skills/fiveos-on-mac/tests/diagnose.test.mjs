// @verifies C014

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));

test('diagnose reports the required fields and never prints a secret', () => {
  const home = mkdtempSync(join(tmpdir(), 'fiveos-diagnose-'));
  try {
    mkdirSync(join(home, 'state'), { recursive: true });
    mkdirSync(join(home, 'ssh'), { recursive: true });
    writeFileSync(join(home, 'ssh/known_hosts'), '');
    writeFileSync(join(home, 'state/manifest.json'), JSON.stringify({
      windows: { keychain_consent: 'pending', payload_server_pid: 999999, payload_server_port: 8080 },
      network: { host_ip: '192.0.2.1', private_subnet: '192.0.2.0/24', windows_ip: '192.0.2.10', ubuntu_ip: '192.0.2.11', nat_gateway: '192.0.2.2' },
    }));
    const output = execFileSync(process.execPath, [join(skillRoot, 'scripts/diagnose.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, FIVEOS_HOME: home, FIVEOS_VM_PASSWORD: 'super-secret' },
    });
    const report = JSON.parse(output);
    assert.equal(report.schema, 'fiveos-diagnose/v1');
    assert.equal(report.known_hosts_present, true);
    assert.equal(typeof report.keychain_readable, 'boolean');
    assert.equal(report.payload_listener.port, 8080);
    assert.equal(report.console_attach, 'unknown');
    assert.equal(report.network_valid, true);
    assert.equal(report.pending_gate, 'K01');
    assert.equal(report.targets.length, 5);
    assert.equal(output.includes('super-secret'), false);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
