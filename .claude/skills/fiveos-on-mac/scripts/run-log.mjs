// Append one JSONL run record. No secret material.

import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function appendRunLog(entry, stateDir = process.env.FIVEOS_AGENT_STATE || join(homedir(), '.fiveos', 'agent')) {
  mkdirSync(stateDir, { recursive: true });
  const record = {
    at: new Date().toISOString(),
    mode: entry.mode ?? null,
    gate: entry.gate ?? null,
    status: entry.status ?? null,
    attempt: entry.attempt ?? 0,
  };
  appendFileSync(join(stateDir, 'run.jsonl'), `${JSON.stringify(record)}\n`, { mode: 0o600 });
  return record;
}
