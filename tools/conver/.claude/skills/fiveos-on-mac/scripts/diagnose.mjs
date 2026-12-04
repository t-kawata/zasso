// Read-only diagnosis bundle for one failed lifecycle step.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const home = process.env.FIVEOS_HOME || join(homedir(), '.fiveos');

function readReadiness() {
  const path = join(home, 'state/readiness.json');
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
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

const okf = spawnSync(process.execPath, [join(skillRoot, 'scripts/okf.mjs'), 'query', 'expand', 'pages/fiveos-readme/troubleshooting'], {
  encoding: 'utf8',
  timeout: 120000,
  env: process.env,
});

process.stdout.write(`${JSON.stringify({
  schema: 'fiveos-diagnose/v1',
  readiness: readReadiness(),
  logs: tailLogs(),
  troubleshooting: (okf.stdout ?? '').slice(0, 8000),
  troubleshootingExit: okf.status,
})}\n`);
