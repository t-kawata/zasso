// Append one JSONL run record. No secret material.

import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVATE_FILE_MODE, ensureDir, nowIso, stateDir } from './lib/core.mjs';

export function appendRunLog(entry, directory = stateDir()) {
  ensureDir(directory);
  const record = {
    at: nowIso(),
    mode: entry.mode ?? null,
    gate: entry.gate ?? null,
    status: entry.status ?? null,
    attempt: entry.attempt ?? 0,
  };
  appendFileSync(join(directory, 'run.jsonl'), `${JSON.stringify(record)}\n`, { mode: PRIVATE_FILE_MODE });
  return record;
}
