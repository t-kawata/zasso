// Core remediation behavior: exit classes, Japanese rendering, bootstrap URL,
// pending-gate classification, and the progress wait action.
//
// @verifies C003
// @verifies C004
// @verifies C005
// @verifies C006
// @verifies C008
// @verifies C010

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  classifyGateExit,
  formatVerificationStatus,
  onHumanMessage,
  renderGateCard,
  renderReinstruction,
} from '../scripts/gate.mjs';
import { hydrateCommand, resolveShortUrl } from '../scripts/bootstrap-url.mjs';
import { resolvePendingGateId } from '../scripts/gate-state.mjs';
import { filterEvidence } from '../scripts/evidence.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const registry = JSON.parse(readFileSync(join(skillRoot, 'fiveos/gates.json'), 'utf8'));

function gate(id) {
  return registry.steps.find((step) => step.id === id);
}

test('C005: exit class 5 is infrastructure, not a human failure', async () => {
  assert.equal(classifyGateExit(0), 'pass');
  assert.equal(classifyGateExit(2), 'denied');
  assert.equal(classifyGateExit(3), 'pending');
  assert.equal(classifyGateExit(4), 'unknown');
  assert.equal(classifyGateExit(5), 'infrastructure');
  const session = { state: 'GATE_CARD', gate: { id: 'M11', class: 'consent', attempts: 1 } };
  const next = await onHumanMessage(session, 'done', { verify: async () => 5 });
  assert.equal(next.state, 'REPAIR');
  assert.equal(next.gate.attempts, 1);
  assert.equal(formatVerificationStatus(5), 'infrastructure');
  assert.equal(formatVerificationStatus(5, 'ja'), '環境エラー');
});

test('C008: a Japanese card renders no English heading and fails closed', () => {
  const card = renderGateCard({ gate: gate('M11'), locale: 'ja' });
  assert.match(card, /人手ステップ M11/);
  assert.doesNotMatch(card, /## Human step|\*\*WHY\*\*|\*\*DO THIS\*\*|\*\*I WILL CHECK\*\*/);
  assert.match(card, /理由/);
  const missing = { ...gate('M11'), id: 'ZZZ' };
  assert.throws(() => renderGateCard({ gate: missing, locale: 'ja' }), /LOCALE_MISSING/);
  const reinstruct = renderReinstruction({
    gate: gate('M11'),
    attempt: 2,
    evidence: 'pending',
    cause: 'not yet',
    action: 'retry',
    locale: 'ja',
  });
  assert.match(reinstruct, /未確認（M11、試行 2 回目）/);
  assert.doesNotMatch(reinstruct, /Still not verified/);
});

test('C006: the bootstrap short URL comes from state, never a placeholder', () => {
  const state = { windows: { short_url: 'http://192.0.2.10:8080/b' } };
  assert.equal(resolveShortUrl(state), 'http://192.0.2.10:8080/b');
  const hydrated = hydrateCommand(gate('M11'), '', state);
  const command = hydrated.actions.map((action) => action.command).find(Boolean);
  assert.equal(command, 'iwr -UseBasicParsing http://192.0.2.10:8080/b | iex');
  assert.equal(command.includes('<port>'), false);
  assert.equal(command.includes('192.168.83.1'), false);
  assert.throws(() => resolveShortUrl({ windows: {}, network: {} }), /BOOTSTRAP_URL_UNRESOLVED/);
  assert.throws(() => hydrateCommand(gate('M11'), '', { windows: {}, network: {} }), /BOOTSTRAP_URL_UNRESOLVED/);
});

test('C003: state flags classify an otherwise empty pending list', () => {
  assert.equal(resolvePendingGateId({ windows: { keychain_consent: 'pending' } }), 'K01');
  assert.equal(resolvePendingGateId({ windows: { console_required: 'pending' } }), 'G01');
  assert.equal(resolvePendingGateId({ windows: { keychain_consent: 'granted' } }), null);
  assert.equal(resolvePendingGateId({}), null);
});

test('C011: evidence filters progress bars and caps the excerpt', () => {
  const text = `10.7M 5% Transfer\r\nError: boom\r\n${'detail line\n'.repeat(60)}`;
  const clean = filterEvidence(text);
  assert.doesNotMatch(clean, /10\\.7M/);
  assert.match(clean, /Error: boom/);
  assert.ok(clean.split('\\n').length <= 40);
});

test('C010: a step over budget returns wait with the progress record', () => {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-progress-'));
  try {
    const assets = join(root, 'fiveos');
    const state = join(root, 'state');
    mkdirSync(assets, { recursive: true });
    mkdirSync(state, { recursive: true });
    writeFileSync(join(assets, 'gates.json'), readFileSync(join(skillRoot, 'fiveos/gates.json')));
    const progress = join(state, 'progress.json');
    writeFileSync(progress, JSON.stringify({ schema: 'fiveos-progress/v1', stage: 'S10', step: 3, elapsed: 1 }));
    const script = join(assets, '5os-up.sh');
    writeFileSync(script, `#!/bin/sh
case "$1" in
  --plan) echo '{"schema":"fiveos-plan/v1"}'; exit 0 ;;
  --noninteractive) sleep 5; exit 0 ;;
  *) exit 0 ;;
esac
`);
    chmodSync(script, 0o755);
    const payload = JSON.parse(execFileSync(process.execPath, [join(skillRoot, 'scripts/up-step.mjs')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        FIVEOS_ASSETS: assets,
        FIVEOS_AGENT_STATE: state,
        FIVEOS_AGENT_SESSION: join(state, 'session.json'),
        FIVEOS_STEP_MAX_SECONDS: '1',
        FIVEOS_STEP_PROGRESS: progress,
      },
    }));
    assert.equal(payload.action, 'wait');
    assert.equal(payload.progress.schema, 'fiveos-progress/v1');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
