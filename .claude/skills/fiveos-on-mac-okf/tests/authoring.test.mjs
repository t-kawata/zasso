import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('rebuild is byte-identical to the committed index and log', () => {
  const result = spawnSync(process.execPath, [join(SKILL, 'scripts/cli.mjs'), 'rebuild'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('rebuild reports the two reserved files it checked', () => {
  const result = spawnSync(process.execPath, [join(SKILL, 'scripts/cli.mjs'), 'rebuild', '--format', 'json'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).rebuilt, ['index.md', 'log.md']);
});

test('the log keeps dated headings in descending order', async () => {
  const { readFileSync } = await import('node:fs');
  const log = readFileSync(join(SKILL, 'okf/log.md'), 'utf8');
  const dates = [...log.matchAll(/^## (\d{4}-\d{2}-\d{2})$/gm)].map((match) => match[1]);
  assert.ok(dates.length > 0);
  assert.deepEqual(dates, dates.slice().sort().reverse());
});
