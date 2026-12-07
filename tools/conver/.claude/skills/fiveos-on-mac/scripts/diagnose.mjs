// Read-only diagnosis bundle for one failed lifecycle step.
//
// Diagnostics report existence and state, never a secret value. The Keychain is
// represented by a boolean consent flag; the payload listener by pid and port.
//

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const home = process.env.FIVEOS_HOME || join(homedir(), '.fiveos');

const FIVE_TARGETS = [
  'macOS ARM64',
  'Windows 11 ARM64',
  'Windows AMD64',
  'Ubuntu 26.04 ARM64',
  'Ubuntu 26.04 AMD64',
];

function readJson(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function readReadiness() {
  return readJson(join(home, 'state/readiness.json'));
}

function readManifest() {
  return readJson(join(home, 'state/manifest.json')) ?? {};
}

function tailLogs(limit = 50) {
  const directory = join(home, 'logs');
  if (!existsSync(directory)) return [];
  const lines = [];
  for (const name of readdirSync(directory).filter((entry) => entry.endsWith('.log')).sort()) {
    const text = readFileSync(join(directory, name), 'utf8').split('\n').filter(Boolean);
    lines.push(...text.slice(-limit).map((line) => `${name}: ${line}`));
  }
  return lines.slice(-limit);
}

function payloadListener(manifest) {
  const pid = manifest?.windows?.payload_server_pid;
  const port = manifest?.windows?.payload_server_port;
  let running = false;
  if (Number.isInteger(pid)) {
    try {
      process.kill(pid, 0);
      running = true;
    } catch {
      running = false;
    }
  }
  return { pid: pid ?? null, port: port ?? null, running };
}

function pendingGate(manifest) {
  if (manifest?.windows?.keychain_consent === 'pending') return 'K01';
  if (manifest?.windows?.console_required === 'pending') return 'G01';
  const file = join(home, 'state/pending_steps');
  if (!existsSync(file)) return null;
  const first = readFileSync(file, 'utf8').split('\n').map((line) => line.trim()).find(Boolean);
  return first ?? null;
}

function networkValid(manifest) {
  const network = manifest?.network ?? {};
  const subnet = network.private_subnet ?? network.vmnet1_subnet;
  return Boolean(network.host_ip && subnet && network.windows_ip && network.ubuntu_ip && network.nat_gateway);
}

function readProgress() {
  return readJson(join(home, 'state/progress.json'))
    ?? readJson(join(home, 'agent/progress.json'));
}

const manifest = readManifest();
const okf = spawnSync(process.execPath, [join(skillRoot, 'scripts/okf.mjs'), 'query', 'expand', 'pages/fiveos-readme/troubleshooting'], {
  encoding: 'utf8',
  timeout: 120000,
  env: process.env,
});

process.stdout.write(`${JSON.stringify({
  schema: 'fiveos-diagnose/v1',
  readiness: readReadiness(),
  known_hosts_present: existsSync(join(home, 'ssh/known_hosts')),
  keychain_readable: Boolean(process.env.FIVEOS_VM_PASSWORD)
    || manifest?.windows?.keychain_consent === 'granted',
  payload_listener: payloadListener(manifest),
  console_attach: manifest?.windows?.console_required ?? 'unknown',
  network_valid: networkValid(manifest),
  pending_gate: pendingGate(manifest),
  progress: readProgress(),
  targets: FIVE_TARGETS.map((name) => ({ name, running: null })),
  logs: tailLogs(),
  troubleshooting: (okf.stdout ?? '').slice(0, 8000),
  troubleshootingExit: okf.status,
})}\n`);
