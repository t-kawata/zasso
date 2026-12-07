import assert from 'node:assert/strict';
import test from 'node:test';
import { runMatrix, validateMatrix } from '../scripts/test.mjs';
import { validMatrix } from './support.mjs';

test('a valid matrix has at least one required entry', () => {
  assert.equal(validateMatrix(validMatrix()).ok, true);
});

test('a matrix without a required entry or a runner is refused', () => {
  const empty = validMatrix();
  empty.entries = [];
  assert.equal(validateMatrix(empty).ok, false);
  assert.equal(validateMatrix({ ...validMatrix(), schema: 'wrong' }).ok, false);
});

test('no runner is NOT_RUN, never a silent pass', () => {
  const result = runMatrix(validMatrix(), null);
  assert.equal(result.status, 'NOT_RUN');
  assert.match(result.facility, /runner/i);
});

test('a runner result of FAIL or NOT_RUN fails the matrix', () => {
  const failed = runMatrix(validMatrix(), () => ({ status: 'FAIL' }));
  assert.equal(failed.status, 'FAIL');
  const notRun = runMatrix(validMatrix(), () => ({ status: 'NOT_RUN' }));
  assert.equal(notRun.status, 'NOT_RUN');
  const passed = runMatrix(validMatrix(), () => ({ status: 'PASS' }));
  assert.equal(passed.status, 'PASS');
});

// @verifies C987
test('a NOT_RUN lab result keeps the ticket blocked and never marks it done', () => {
  const result = runMatrix(validMatrix(), () => ({ status: 'NOT_RUN' }));
  assert.equal(result.status, 'NOT_RUN');
  assert.notEqual(result.status, 'PASS');
});
