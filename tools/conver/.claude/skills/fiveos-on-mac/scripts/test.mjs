// Local suite, readiness, and audio in one step.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');
const home = process.env.FIVEOS_HOME || join(homedir(), '.fiveos');

function run(program, args, cwd) {
  const result = spawnSync(program, args, { encoding: 'utf8', timeout: 7200000, cwd, env: process.env });
  return { status: result.status, stdout: result.stdout ?? '', stderr: (result.stderr ?? '').slice(-4000) };
}

function json(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const suite = run('/bin/bash', ['./tests/run-tests.sh'], assets);
const check = run('bash', [join(assets, '5os-up.sh'), '--check'], assets);
const readinessPath = join(home, 'state/readiness.json');
const readiness = existsSync(readinessPath) ? json(readFileSync(readinessPath, 'utf8')) : null;
const ready = check.status === 0 && readiness?.overall === 'ready';
const audio = ready ? run('bash', [join(assets, '5os-audio-test.sh')], assets) : null;

process.stdout.write(`${JSON.stringify({
  schema: 'fiveos-test/v1',
  action: suite.status === 0 && ready && (!audio || audio.status === 0) ? 'done' : 'failed',
  suite,
  check,
  readiness,
  audio,
})}\n`);
