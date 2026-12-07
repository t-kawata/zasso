import assert from 'node:assert/strict';
import test from 'node:test';
import { readSkillFile } from './support.mjs';

const manual = readSkillFile('SKILL.md');

test('the manual teaches every mode and the gate protocol', () => {
  for (const mode of ['status', 'up', 'down', 'test', 'operate', 'build', 'qualify', 'install', 'verify', 'diagnose']) {
    assert.match(manual, new RegExp(mode));
  }
  for (const section of ['Non-interactive', 'Human Gate Protocol', 'OKF', 'Execution Assets', 'Safety', 'Limits']) {
    assert.match(manual, new RegExp(section, 'i'));
  }
});

test('the manual delegates facts to natenv-okf and targets to fiveos-on-mac', () => {
  assert.match(manual, /natenv-okf/);
  assert.match(manual, /fiveos-on-mac/);
  assert.match(manual, /never read|must not read|do not read/i);
});

test('the manual pins the four external gate facts', () => {
  for (const fact of [
    '~/.claude/skills/natenv/SKILL.md',
    '~/.claude/skills/natenv/natenv',
    '~/.natenv/state/lab.json',
    'command -v natenv',
  ]) {
    assert.ok(manual.includes(fact), fact);
  }
});

test('the manual carries no duplicated guide facts', () => {
  assert.doesNotMatch(manual, /192\.168\./);
  assert.doesNotMatch(manual, /\b10\.7[789]\./);
  assert.doesNotMatch(manual, /\b(single-basic|double-basic|single-eim-apdm)\b/);
});

test('the manual forbids questions outside a gate and secret output', () => {
  assert.match(manual, /outside (a )?gate|outside GATE/i);
  assert.match(manual, /never ask|do not ask|AskUserQuestion/i);
  assert.match(manual, /secret/i);
});
