import assert from 'node:assert/strict';
import test from 'node:test';
import { applyFixture, qualifyProfile, resetFixture } from '../scripts/qualify.mjs';

test('qualification records each axis separately', () => {
  const result = qualifyProfile({ profile: 'single-eim-apdm', observations: { mapping: 'EIM', filtering: 'APDM' } });
  assert.equal(result.schema, 'natenv-qualify/v1');
  assert.equal(result.axes.mapping, 'EIM');
  assert.equal(result.axes.filtering, 'APDM');
  assert.equal(result.axes.lifetime, null);
});

test('a fixture applies and resets through the snapshot script', () => {
  const calls = [];
  const runner = (script, args) => {
    calls.push({ script, args });
    return { exitCode: 0, stdout: '{}', stderr: '' };
  };
  applyFixture({
    runner,
    skillRoot: '/skill',
    fixture: { namespace: 'ns-a', file: 'eim.nft', source: '10.0.0.0/8', wanIp: '10.77.0.2' },
  });
  resetFixture({ runner, skillRoot: '/skill', namespace: 'ns-a' });
  assert.equal(calls.length, 2);
  assert.match(calls[0].script, /natenv\/tests\/nat-qualification\.sh$/);
  assert.equal(calls[1].args.includes('reset'), true);
});
