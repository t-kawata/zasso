// Evidence index, schema check, and report aggregation.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureDir, listFiles } from './lib/core.mjs';

const STATUSES = new Set(['PASS', 'FAIL', 'NOT_RUN']);

export function validateEvidence(evidence) {
  const errors = [];
  for (const key of ['run_id', 'scenario', 'targets', 'status', 'assertions']) {
    if (!(key in (evidence ?? {}))) errors.push(key);
  }
  if (!STATUSES.has(evidence?.status)) errors.push('status.enum');
  if (!Array.isArray(evidence?.targets) || evidence.targets.length === 0) errors.push('targets');
  for (const target of evidence?.targets ?? []) {
    for (const key of ['id', 'rust_triple', 'pjsip_triple', 'emulation']) {
      if (!target[key]) errors.push(`target.${key}`);
    }
  }
  if (!Array.isArray(evidence?.assertions) || evidence.assertions.length === 0) errors.push('assertions');
  for (const assertion of evidence?.assertions ?? []) {
    for (const key of ['name', 'status', 'expected', 'observed']) {
      if (!(key in assertion)) errors.push(`assertion.${key}`);
    }
    if (!STATUSES.has(assertion.status)) errors.push('assertion.status.enum');
  }
  return { ok: errors.length === 0, errors };
}

export function reportEvidence(evidence) {
  const assertions = evidence.assertions ?? [];
  const failures = assertions.filter((assertion) => assertion.status !== 'PASS');
  return {
    run_id: evidence.run_id ?? null,
    scenario: evidence.scenario ?? null,
    assertions: assertions.length,
    failures,
    status: assertions.length > 0 && failures.length === 0 ? 'PASS' : 'FAIL',
  };
}

export function writeEvidenceIndex({ root, out, exclude = [] }) {
  const files = listFiles(root)
    .filter((path) => !exclude.some((prefix) => path.startsWith(prefix)))
    .map((path) => {
      const content = readFileSync(join(root, path));
      return { path, bytes: content.length, sha256: createHash('sha256').update(content).digest('hex') };
    });
  const index = { schema: 'natenv-evidence-index/v1', root, files };
  ensureDir(join(out, '..'));
  writeFileSync(out, `${JSON.stringify(index, null, 2)}\n`);
  return index;
}

