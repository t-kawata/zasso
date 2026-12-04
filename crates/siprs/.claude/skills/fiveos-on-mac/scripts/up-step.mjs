// One skill-level provisioning step.
//
// Returns one action. The caller repeats this command for "continue"; a "gate"
// action ends the turn for a human message. No loop lives inside this process.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSession, writeSessionAtomic } from './session.mjs';
import { renderGateCard } from './gate.mjs';
import { appendRunLog } from './run-log.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');
const stateDir = process.env.FIVEOS_AGENT_STATE || join(homedir(), '.fiveos', 'agent');
const sessionPath = process.env.FIVEOS_AGENT_SESSION || join(stateDir, 'session.json');

function run(args, timeout = 7200000) {
  return spawnSync('bash', [join(assets, '5os-up.sh'), ...args], {
    encoding: 'utf8',
    timeout,
    env: process.env,
  });
}

function jsonFrom(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readRegistry() {
  return JSON.parse(readFileSync(join(assets, 'gates.json'), 'utf8'));
}

function gateDetails(id) {
  return readRegistry().steps.find((step) => step.id === id) ?? null;
}

function hydrateCommand(gate, stderr) {
  const url = String(stderr || '').match(/http:\/\/[^\s]+\/b/)?.[0];
  if (!url || !gate) return gate;
  return {
    ...gate,
    actions: gate.actions.map((action) => (
      action.command?.includes('<port>')
        ? { ...action, command: `iwr -UseBasicParsing ${url} | iex` }
        : action
    )),
  };
}

function emit(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function block(reason, evidence) {
  const blocker = {
    schema: 'fiveos-blocker/v1',
    gate: null,
    evidence: `${reason}: ${evidence}`,
    resume: 'resolve the condition, then run /fiveos-on-mac up again',
    at: new Date().toISOString(),
  };
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(stateDir, 'blocker.json'), `${JSON.stringify(blocker, null, 2)}\n`, { mode: 0o600 });
  emit({ schema: 'fiveos-up-step/v1', action: 'block', reason, evidence });
}

function clearSession() {
  rmSync(sessionPath, { force: true });
}

mkdirSync(stateDir, { recursive: true });
const readinessPath = join(process.env.FIVEOS_HOME || join(homedir(), '.fiveos'), 'state/readiness.json');
const earlyCheck = run(['--check']);
const earlyReadiness = existsSync(readinessPath) ? jsonFrom(readFileSync(readinessPath, 'utf8')) : null;
if (earlyCheck.status === 0 && earlyReadiness?.overall === 'ready') {
  clearSession();
  emit({ schema: 'fiveos-up-step/v1', action: 'done', readiness: earlyReadiness, plan: null });
  process.exit(0);
}
const plan = run(['--plan', '--json']);
const runResult = run(['--noninteractive']);
writeFileSync(join(stateDir, 'last-stderr.log'), runResult.stderr ?? '');
appendRunLog({ mode: 'up', status: `exit-${runResult.status}` });

if (runResult.status === 0) {
  const check = run(['--check']);
  const readiness = existsSync(readinessPath) ? jsonFrom(readFileSync(readinessPath, 'utf8')) : null;
  if (check.status === 0) {
    clearSession();
    emit({ schema: 'fiveos-up-step/v1', action: 'done', plan: jsonFrom(plan.stdout), readiness });
  } else {
    emit({ schema: 'fiveos-up-step/v1', action: 'repair', reason: 'NOT_READY', readiness, stderr: runResult.stderr.slice(-4000) });
  }
} else if (runResult.status === 3) {
  const pending = run(['--pending', '--json']);
  const pendingPayload = jsonFrom(pending.stdout);
  const id = pendingPayload?.pending?.[0]?.id;
  if (!id) {
    block('PENDING_UNCLASSIFIED', runResult.stderr.slice(-2000));
  } else {
    const check = run(['--gate-check', id, '--json']);
    const checkPayload = jsonFrom(check.stdout);
    if (check.status === 0) {
      emit({ schema: 'fiveos-up-step/v1', action: 'continue', gate: id });
    } else if (check.status === 2) {
      block('GATE_DENIED', id);
    } else if (check.status === 4) {
      block('GATE_UNKNOWN', id);
    } else {
      const gate = gateDetails(id);
      if (!gate) {
        block('GATE_MISSING', id);
      } else if (gate.class === 'auto') {
        const auto = run(['--auto-step', id, '--json']);
        if (auto.status === 0) {
          emit({ schema: 'fiveos-up-step/v1', action: 'continue', gate: id, auto: jsonFrom(auto.stdout) });
        } else {
          const shown = hydrateCommand(gate, runResult.stderr);
          appendRunLog({ mode: 'up', gate: id, status: 'gate' });
          writeSessionAtomic(sessionPath, createSession({ mode: 'up', gate: { id, class: gate.class, attempts: 0 } }));
          emit({ schema: 'fiveos-up-step/v1', action: 'gate', gate: shown, card: renderGateCard({ gate: shown }), check: checkPayload });
        }
      } else {
        const shown = hydrateCommand(gate, runResult.stderr);
        appendRunLog({ mode: 'up', gate: id, status: 'gate' });
          writeSessionAtomic(sessionPath, createSession({ mode: 'up', gate: { id, class: gate.class, attempts: 0 } }));
        emit({ schema: 'fiveos-up-step/v1', action: 'gate', gate: shown, card: renderGateCard({ gate: shown }), check: checkPayload });
      }
    }
  }
} else if (runResult.status === 7) {
  emit({ schema: 'fiveos-up-step/v1', action: 'wait', reason: 'LOCK', stderr: runResult.stderr.slice(-2000) });
} else if ([4, 5, 6].includes(runResult.status)) {
  emit({ schema: 'fiveos-up-step/v1', action: 'repair', reason: `LIFECYCLE_${runResult.status}`, stderr: runResult.stderr.slice(-4000) });
} else {
  block(`LIFECYCLE_${runResult.status}`, runResult.stderr.slice(-2000));
}
