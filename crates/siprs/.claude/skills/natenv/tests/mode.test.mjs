import assert from 'node:assert/strict';
import test from 'node:test';
import { MODES, parseInvocation } from '../scripts/mode.mjs';

test('the ten modes are fixed', () => {
  assert.deepEqual(MODES, ['status', 'up', 'down', 'test', 'operate', 'build', 'qualify', 'install', 'verify', 'diagnose']);
});

test('an empty line defaults to status', () => {
  assert.deepEqual(parseInvocation(''), { mode: 'status', request: '' });
});

test('one token selects a mode and the rest is request text', () => {
  assert.deepEqual(parseInvocation('up\nbring the lab up'), { mode: 'up', request: 'bring the lab up' });
});

test('an unknown or extra token is USAGE', () => {
  assert.equal(parseInvocation('explode').error, 'USAGE');
  assert.equal(parseInvocation('up now').error, 'USAGE');
});
