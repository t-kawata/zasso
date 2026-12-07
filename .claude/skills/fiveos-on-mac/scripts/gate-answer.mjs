// Verify one human answer for the active gate.
//
// Returns resume | reinstruct | fallback | block | none. The caller never trusts
// the human text; only the gate predicate decides.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSession, writeSessionAtomic } from './session.mjs';
import { renderGateCard, renderReinstruction } from './gate.mjs';
import { appendRunLog } from './run-log.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');
const stateDir = process.env.FIVEOS_AGENT_STATE || join(homedir(), '.fiveos', 'agent');
const sessionPath = process.env.FIVEOS_AGENT_SESSION || join(stateDir, 'session.json');

function emit(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function readRegistry() {
  return JSON.parse(readFileSync(join(assets, 'gates.json'), 'utf8'));
}

function block(id, reason, evidence) {
  const blocker = {
    schema: 'fiveos-blocker/v1',
    gate: id,
    evidence: `${reason}: ${evidence}`,
    resume: 'resolve the condition, then run /fiveos-on-mac up again',
    at: new Date().toISOString(),
  };
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(stateDir, 'blocker.json'), `${JSON.stringify(blocker, null, 2)}\n`, { mode: 0o600 });
  emit({ schema: 'fiveos-gate-answer/v1', action: 'block', gate: id, reason, evidence });
}

const session = readSession(sessionPath);
if (!session || !['GATE_CARD', 'REINSTRUCT'].includes(session.state) || !session.gate?.id) {
  emit({ schema: 'fiveos-gate-answer/v1', action: 'none' });
} else {
  const id = session.gate.id;
  const check = spawnSync('bash', [join(assets, '5os-up.sh'), '--gate-check', id, '--json'], {
    encoding: 'utf8',
    timeout: 600000,
    env: process.env,
  });
  const payload = (() => {
    try {
      return JSON.parse(check.stdout);
    } catch {
      return null;
    }
  })();
  appendRunLog({ mode: 'gate-answer', gate: id, status: `exit-${check.status}` });
  if (check.status === 0) {
    rmSync(sessionPath, { force: true });
    emit({ schema: 'fiveos-gate-answer/v1', action: 'resume', gate: id });
  } else if (check.status === 2) {
    block(id, 'GATE_DENIED', payload?.evidence ?? 'permission denied');
  } else if (check.status === 4) {
    block(id, 'GATE_UNKNOWN', 'the gate is absent from the registry');
  } else if (check.status === 5) {
    // Infrastructure repair: the human attempt counter is untouched.
    emit({
      schema: 'fiveos-gate-answer/v1',
      action: 'repair',
      gate: id,
      reason: 'INFRASTRUCTURE',
      evidence: payload?.evidence ?? 'the predicate reported an infrastructure failure',
    });
  } else {
    const gate = readRegistry().steps.find((step) => step.id === id);
    const locale = process.env.FIVEOS_LANG || 'en';
    const attempt = (session.gate.attempts ?? 0) + 1;
    const cause = locale === 'ja'
      ? '記録された操作では機械確認を満たしませんでした。'
      : 'The documented action did not satisfy the machine check.';
    const action = locale === 'ja'
      ? (gate?.actions?.[0]?.en ?? '記録された操作を正確に繰り返してください。')
      : (gate?.actions?.[0]?.en ?? 'Repeat the documented action exactly.');
    if (!gate) {
      block(id, 'GATE_MISSING', 'the registry has no such gate');
    } else if (attempt >= 3 && (gate.fallbacks ?? []).length > 0) {
      writeSessionAtomic(sessionPath, { ...session, state: 'REINSTRUCT', gate: { ...session.gate, attempts: attempt } });
      emit({ schema: 'fiveos-gate-answer/v1', action: 'fallback', gate: id, attempt, fallbacks: gate.fallbacks, card: renderGateCard({ gate, locale }) });
    } else {
      writeSessionAtomic(sessionPath, { ...session, state: 'REINSTRUCT', gate: { ...session.gate, attempts: attempt } });
      emit({
        schema: 'fiveos-gate-answer/v1',
        action: 'reinstruct',
        gate: id,
        attempt,
        evidence: payload?.evidence ?? 'the predicate is still pending',
        card: renderReinstruction({
          gate,
          attempt,
          evidence: payload?.evidence ?? 'the predicate is still pending',
          cause,
          action,
          locale,
        }),
      });
    }
  }
}
