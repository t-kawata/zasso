// Shared fixtures for the natenv control-skill tests.
//
// A fixture names only temporary or relative paths, so the tests stay portable
// across machines and the home-path guard stays meaningful.

import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_ROOT = fileURLToPath(new URL('..', import.meta.url));

export function readSkillFile(relative) {
  return readFileSync(join(SKILL_ROOT, relative), 'utf8');
}

export function tempDir(prefix = 'natenv-test-') {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function writeFiles(root, files) {
  for (const [relative, content] of Object.entries(files)) {
    const path = join(root, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
}

export function validManifest(overrides = {}) {
  return {
    schema: 'natenv-lab-manifest/v1',
    run: { profile: 'distributed-fiveos', seed: null },
    fiveos: { inventory: 'inventory.json', required: ['macos-arm64'] },
    wan_vm: {
      name: 'wan-lab',
      oob_address: '192.168.83.20',
      autoinstall: 'wan-vm/autoinstall.yaml',
      netplan: 'wan-vm/netplan.yaml',
      bootstrap: 'wan-vm/bootstrap.sh',
      ssh_target: 'natenv-wan',
      remote_root: '/opt/natenv',
    },
    clients: [
      {
        id: 'A',
        target: 'windows-arm64',
        source: '192.168.83.10',
        tunnel: '10.78.1.0/24',
        namespace: 'ns-a',
        profile: 'single-basic',
        route: '10.77.0.0/16',
        wan_ip: '10.77.0.2',
        wan_peer: '10.77.0.100',
      },
      {
        id: 'B',
        target: 'windows-amd64',
        source: '192.168.83.12',
        tunnel: '10.78.2.0/24',
        namespace: 'ns-b',
        profile: 'single-basic',
        route: '10.77.0.0/16',
        wan_ip: '10.77.0.3',
        wan_peer: '10.77.0.101',
      },
    ],
    services: [
      {
        id: 'p2p',
        namespace: 'wan',
        address: '10.77.0.50',
        ports: [6881],
        command: ['/bin/true'],
        probe: { command: ['/bin/true'] },
      },
    ],
    acceptance: { matrix: 'tests/matrix.json' },
    thresholds: { loss: 0.001 },
    redaction: { exclude: ['private/'] },
    ...overrides,
  };
}

export function validState(overrides = {}) {
  return {
    schema: 'natenv-state/v1',
    generated_at: '2026-12-05T00:00:00.000Z',
    status: 'NOT_RUN',
    wan_vm: {
      name: 'wan-lab',
      address: '192.168.83.20',
      running: false,
      admin_ssh: 'unknown',
    },
    targets: [
      { id: 'macos-arm64', running: true, emulation: 'none' },
      { id: 'windows-arm64', running: false, emulation: 'none' },
      { id: 'windows-amd64', running: false, emulation: 'windows-x64' },
      { id: 'ubuntu-arm64', running: false, emulation: 'none' },
      { id: 'ubuntu-amd64', running: false, emulation: 'qemu-user' },
    ],
    lab_networks: [],
    routes: [],
    services: [],
    capture: { active: false, last_path: null },
    last_run: { run_id: null, status: 'NOT_RUN' },
    ...overrides,
  };
}

export function validMatrix() {
  return {
    schema: 'natenv-fiveos-matrix/v1',
    entries: [
      {
        id: 'p2p-macos-winarm64',
        kind: 'p2p',
        clients: ['macos-arm64', 'windows-arm64'],
        profile: 'single-basic',
        required: true,
      },
    ],
  };
}
