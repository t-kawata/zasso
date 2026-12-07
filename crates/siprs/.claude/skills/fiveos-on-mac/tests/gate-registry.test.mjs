// Gate registry contents required by the remediation order.
//
// The English registry owns machine fields. The Japanese catalog owns every
// human-facing string and must cover every gate id.
//
// `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-1 --for-spec --no-implementation-order`.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const english = JSON.parse(readFileSync(join(skillRoot, 'fiveos/gates.json'), 'utf8'));
const japanese = JSON.parse(readFileSync(join(skillRoot, 'fiveos/gates.ja.json'), 'utf8'));

function gate(id) {
  return english.steps.find((step) => step.id === id);
}

test('T05/T06/T07: keychain and console gates are first-class registry entries', () => {
  const keychain = gate('K01');
  assert.ok(keychain, 'K01 must exist');
  assert.equal(keychain.class, 'gui');
  assert.equal(keychain.requires_console, false);
  assert.equal(keychain.verify.name, 'manual_check_K01');
  assert.equal(keychain.timeout_seconds, 300);

  const consoleGate = gate('G01');
  assert.ok(consoleGate, 'G01 must exist');
  assert.equal(consoleGate.class, 'gui');
  assert.equal(consoleGate.requires_console, true);
  assert.equal(consoleGate.verify.name, 'manual_check_G01');
  assert.deepEqual(consoleGate.stages, ['S07', 'S09']);
});

test('T26/T27: xorriso has an automatic gate and a console fallback gate', () => {
  const xorriso = gate('X01');
  assert.ok(xorriso, 'X01 must exist');
  assert.equal(xorriso.class, 'auto');
  assert.equal(xorriso.verify.name, 'manual_check_X01');
  assert.deepEqual(xorriso.stages, ['S02', 'S05']);

  const prompt = gate('G02');
  assert.ok(prompt, 'G02 must exist');
  assert.equal(prompt.class, 'gui');
  assert.equal(prompt.requires_console, true);
  assert.equal(prompt.verify.name, 'manual_check_G02');
});

test('T31: the English registry contains no CJK and the Japanese catalog covers every id', () => {
  const englishText = readFileSync(join(skillRoot, 'fiveos/gates.json'), 'utf8');
  assert.equal(/[぀-ヿ一-鿿]/u.test(englishText), false);
  for (const step of english.steps) {
    const entry = japanese.gates[step.id];
    assert.ok(entry, `missing Japanese entry for ${step.id}`);
    assert.equal(typeof entry.title, 'string');
    assert.ok(entry.title.length > 0);
    assert.equal(typeof entry.why, 'string');
    assert.ok(Array.isArray(entry.actions));
    assert.ok(entry.actions.length > 0);
  }
});
