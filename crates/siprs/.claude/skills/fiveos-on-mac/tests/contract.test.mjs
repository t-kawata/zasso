// @verifies C008
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = join(fileURLToPath(new URL('..', import.meta.url)));
const text = readFileSync(join(skillRoot, 'SKILL.md'), 'utf8');

test('the manual teaches the five modes and the human gate protocol', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  for (const section of ['Non-interactive', 'Human Gate Protocol', 'Modes', 'OKF', 'Execution Assets', 'Safety']) {
    assert.match(text, new RegExp(section, 'i'));
  }
  for (const mode of ['up', 'down', 'test', 'status', 'operate']) {
    assert.match(text, new RegExp(mode));
  }
});

test('the manual delegates facts to fiveos-on-mac-okf', () => {
  assert.match(text, /fiveos-on-mac-okf/);
  assert.match(text, /never read|must not read|do not read/i);
});

test('the manual contains no duplicated guide facts', () => {
  assert.doesNotMatch(text, /192\.168\./);
  assert.doesNotMatch(text, /\bM0[1-9]\b|\bM1[0-8]\b/);
  assert.doesNotMatch(text, /\bS\d{2}\b/);
  assert.doesNotMatch(text, /\bG\d{2}\b/);
  assert.doesNotMatch(text, /\|\s*0\s*\|/);
});

test('the manual forbids questions outside a gate', () => {
  assert.match(text, /outside (a )?gate|outside GATE/i);
  assert.match(text, /AskUserQuestion|do not ask|never ask/i);
});

test('the description names all five targets', () => {
  const description = text.split('\n').find((line) => line.startsWith('description:'));
  assert.ok(description);
  for (const target of ['macOS ARM64', 'Windows 11 ARM64', 'Windows AMD64', 'Ubuntu 26.04 ARM64', 'Ubuntu 26.04 AMD64']) {
    assert.match(description, new RegExp(target));
  }
});

test('the frontmatter publishes the mode argument hint', () => {
  const hint = text.split('\n').find((line) => line.startsWith('argument-hint:'));
  assert.ok(hint);
  for (const mode of ['up', 'down', 'test', 'status', 'operate']) {
    assert.match(hint, new RegExp(mode));
  }
});

test('the manual pins the exact gate and session commands', () => {
  for (const command of [
    'preflight.mjs', 'mode.mjs', 'verify.mjs', 'okf.mjs', 'session.mjs',
    'up-step.mjs', 'gate-answer.mjs', 'down-step.mjs', 'test.mjs', 'status.mjs', 'operate.mjs',
    '--gate-check', '--pending', '--resume', '--auto-step', '--noninteractive',
  ]) {
    assert.ok(text.includes(command), command);
  }
});
