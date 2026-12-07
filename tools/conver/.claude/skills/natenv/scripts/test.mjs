// Acceptance-matrix orchestration.
//
// A missing runner is NOT_RUN, never a silent pass. Any FAIL or NOT_RUN in a
// required entry fails the matrix.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function validateMatrix(matrix) {
  const errors = [];
  if (!matrix || matrix.schema !== 'natenv-fiveos-matrix/v1') errors.push('schema');
  if (!Array.isArray(matrix?.entries)) errors.push('entries');
  const required = (matrix?.entries ?? []).filter((entry) => entry.required);
  if (required.length === 0) errors.push('required');
  for (const entry of required) {
    for (const key of ['id', 'kind', 'clients', 'profile']) {
      if (!entry[key]) errors.push(`${entry.id ?? '?'}.${key}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function runMatrix(matrix, runner) {
  if (!runner) return { status: 'NOT_RUN', facility: 'runner' };
  const entries = [];
  for (const entry of matrix.entries ?? []) {
    if (!entry.required) continue;
    const result = runner(entry) ?? { status: 'NOT_RUN' };
    entries.push({ id: entry.id, status: result.status ?? 'NOT_RUN' });
  }
  const statuses = entries.map((entry) => entry.status);
  const status = statuses.includes('FAIL') ? 'FAIL' : statuses.includes('NOT_RUN') ? 'NOT_RUN' : 'PASS';
  return { status, entries };
}

function runnerFromEnvironment() {
  const runnerPath = process.env.NATENV_RUNNER;
  if (!runnerPath) return null;
  return (entry) => {
    const result = spawnSync(runnerPath, [], { input: JSON.stringify(entry), encoding: 'utf8' });
    try {
      return JSON.parse(result.stdout);
    } catch {
      return { status: 'FAIL', detail: result.stderr || 'runner did not return JSON' };
    }
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const matrixIndex = process.argv.indexOf('--matrix');
  const matrixPath = matrixIndex === -1 ? null : process.argv[matrixIndex + 1];
  if (!matrixPath) {
    process.stderr.write('usage: test.mjs --matrix FILE\n');
    process.exitCode = 2;
  } else {
    const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'));
    const validation = validateMatrix(matrix);
    if (!validation.ok) {
      process.stderr.write(`${JSON.stringify({ status: 'FAIL', errors: validation.errors })}\n`);
      process.exitCode = 6;
    } else {
      const result = runMatrix(matrix, runnerFromEnvironment());
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exitCode = result.status === 'PASS' ? 0 : result.status === 'FAIL' ? 1 : 4;
    }
  }
}
