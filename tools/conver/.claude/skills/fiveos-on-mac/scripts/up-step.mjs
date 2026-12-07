// One skill-level provisioning step.
//
// Returns one action. The caller repeats this command for "continue"; a "gate"
// action ends the turn for a human message. No loop lives inside this process.
//

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSession, writeSessionAtomic } from './session.mjs';
import { renderGateCard } from './gate.mjs';
import { appendRunLog } from './run-log.mjs';
import { hydrateCommand } from './bootstrap-url.mjs';
import {
  findFirstIncompleteStage,
  resolvePendingGateId,
  resolveStageGate,
  listStageCandidateGates,
} from './gate-state.mjs';
import { filterEvidence } from './evidence.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');
const agentStateDir = process.env.FIVEOS_AGENT_STATE || join(homedir(), '.fiveos', 'agent');
const sessionPath = process.env.FIVEOS_AGENT_SESSION || join(agentStateDir, 'session.json');
const runtimeHome = process.env.FIVEOS_HOME || join(homedir(), '.fiveos');
const progressPath = process.env.FIVEOS_STEP_PROGRESS || join(agentStateDir, 'progress.json');
const DEFAULT_STEP_MAX_SECONDS = 240;
const STAGE_BUDGET_SECONDS = Object.freeze({ S11: 7200, S12: 1800, S13: 1800 });
const PROCESS_GROUP_KILL_GRACE_MS = 2000;
const STDERR_TAIL_CHARS = 2000;
const REPAIR_STDERR_TAIL_CHARS = 4000;
const STEP_ENV_OVERRIDE = process.env.FIVEOS_STEP_MAX_SECONDS
  ? Number(process.env.FIVEOS_STEP_MAX_SECONDS)
  : null;

// Long stages carry their own budget so an interactive toolchain install is
// not killed mid-stage. An explicit environment override always wins.
function resolveStepBudget(planPayload) {
  if (STEP_ENV_OVERRIDE !== null && Number.isFinite(STEP_ENV_OVERRIDE)) {
    return STEP_ENV_OVERRIDE;
  }
  const stage = planPayload?.resume?.stage ?? planPayload?.stage ?? null;
  return STAGE_BUDGET_SECONDS[stage] ?? DEFAULT_STEP_MAX_SECONDS;
}

function killProcessGroup(pid, signal) {
  if (!pid) return;
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      // The process already exited.
    }
  }
}

// A step must never leave an orphan provisioning process behind. spawnSync
// kills only its direct child, so the lifecycle runs in its own process group
// and the whole group is terminated on the deadline.
function run(args, timeoutSeconds = null) {
  const timeout = timeoutSeconds === null ? 7200000 : Math.max(1000, Math.round(timeoutSeconds * 1000));
  return new Promise((resolve) => {
    const child = spawn('bash', [join(assets, '5os-up.sh'), ...args], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const settle = (payload) => {
      if (settled) return;
      settled = true;
      resolve(payload);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killProcessGroup(child.pid, 'SIGTERM');
      setTimeout(() => killProcessGroup(child.pid, 'SIGKILL'), PROCESS_GROUP_KILL_GRACE_MS);
    }, timeout);
    child.on('error', (error) => {
      clearTimeout(timer);
      settle({ status: null, stdout, stderr, error });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      settle({
        status: timedOut ? null : code,
        signal,
        stdout,
        stderr,
        error: timedOut ? { code: 'ETIMEDOUT' } : null,
      });
    });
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

function readState() {
  const path = join(runtimeHome, 'state/manifest.json');
  if (!existsSync(path)) return {};
  return jsonFrom(readFileSync(path, 'utf8')) ?? {};
}

function readProgress() {
  if (!existsSync(progressPath)) return null;
  return jsonFrom(readFileSync(progressPath, 'utf8'));
}

function emit(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function block(reason, evidence) {
  const blocker = {
    schema: 'fiveos-blocker/v1',
    gate: null,
    evidence: filterEvidence(`${reason}: ${evidence ?? ''}`),
    resume: 'resolve the condition, then run /fiveos-on-mac up again',
    at: new Date().toISOString(),
    evidence_path: join(agentStateDir, 'last-stderr.log'),
  };
  mkdirSync(agentStateDir, { recursive: true });
  writeFileSync(join(agentStateDir, 'blocker.json'), `${JSON.stringify(blocker, null, 2)}\n`, { mode: 0o600 });
  emit({ schema: 'fiveos-up-step/v1', action: 'block', reason, evidence });
}

function clearSession() {
  rmSync(sessionPath, { force: true });
}

function emitGate(id, checkPayload) {
  const gate = gateDetails(id);
  if (!gate) {
    block('GATE_MISSING', id);
    return;
  }
  const locale = process.env.FIVEOS_LANG || 'en';
  let shown;
  try {
    shown = hydrateCommand(gate, '', readState());
  } catch (error) {
    block(String(error?.message ?? error), 'state does not carry a bootstrap URL');
    return;
  }
  appendRunLog({ mode: 'up', gate: id, status: 'gate' });
  writeSessionAtomic(sessionPath, createSession({ mode: 'up', gate: { id, class: gate.class, attempts: 0 } }));
  emit({ schema: 'fiveos-up-step/v1', action: 'gate', gate: shown, card: renderGateCard({ gate: shown, locale }), check: checkPayload });
}

mkdirSync(agentStateDir, { recursive: true });
const readinessPath = join(runtimeHome, 'state/readiness.json');
const earlyCheck = await run(['--check']);
const earlyReadiness = existsSync(readinessPath) ? jsonFrom(readFileSync(readinessPath, 'utf8')) : null;
if (earlyCheck.status === 0 && earlyReadiness?.overall === 'ready') {
  clearSession();
  emit({ schema: 'fiveos-up-step/v1', action: 'done', readiness: earlyReadiness, plan: null });
  process.exit(0);
}
const plan = await run(['--plan', '--json']);
const planPayload = jsonFrom(plan.stdout);
const maxSeconds = resolveStepBudget(planPayload);
const runResult = await run(['--noninteractive', '--max-seconds', String(maxSeconds), '--progress-json', progressPath], maxSeconds);
writeFileSync(join(agentStateDir, 'last-stderr.log'), runResult.stderr ?? '');
appendRunLog({ mode: 'up', status: runResult.status === null ? 'timeout' : `exit-${runResult.status}` });

if (runResult.status === null || runResult.error?.code === 'ETIMEDOUT') {
  const progress = readProgress();
  emit({
    schema: 'fiveos-up-step/v1',
    action: 'wait',
    reason: 'STEP_BUDGET',
    progress,
    stderr: (runResult.stderr ?? '').slice(-STDERR_TAIL_CHARS),
  });
} else if (runResult.status === 0) {
  const check = await run(['--check']);
  const readiness = existsSync(readinessPath) ? jsonFrom(readFileSync(readinessPath, 'utf8')) : null;
  if (check.status === 0) {
    clearSession();
    emit({ schema: 'fiveos-up-step/v1', action: 'done', plan: jsonFrom(plan.stdout), readiness });
  } else {
    emit({ schema: 'fiveos-up-step/v1', action: 'repair', reason: 'NOT_READY', readiness, stderr: runResult.stderr.slice(-REPAIR_STDERR_TAIL_CHARS) });
  }
} else if (runResult.status === 3) {
  const pending = await run(['--pending', '--json']);
  const pendingPayload = jsonFrom(pending.stdout);
  const id = pendingPayload?.pending?.[0]?.id;
  if (!id) {
    const state = readState();
    const flag = resolvePendingGateId(state);
    const stage = findFirstIncompleteStage(state);
    const stageGate = flag ? null : resolveStageGate(state, readRegistry(), stage);
    if (flag) {
      emitGate(flag, null);
    } else if (stageGate) {
      process.stderr.write(
        `[fiveos-up-step] WARN stage ${stage} returned 3 without a pending gate; using ${stageGate}\n`,
      );
      emitGate(stageGate, null);
    } else {
      const candidates = listStageCandidateGates(readRegistry(), stage);
      block(
        'PENDING_UNCLASSIFIED',
        `${runResult.stderr.slice(-STDERR_TAIL_CHARS)}\nstage=${stage ?? 'unknown'} candidates=${candidates.join(',')}`,
      );
    }
  } else {
    const check = await run(['--gate-check', id, '--json']);
    const checkPayload = jsonFrom(check.stdout);
    if (check.status === 0) {
      emit({ schema: 'fiveos-up-step/v1', action: 'continue', gate: id });
    } else if (check.status === 2) {
      block('GATE_DENIED', id);
    } else if (check.status === 4) {
      block('GATE_UNKNOWN', id);
    } else if (check.status === 5) {
      emit({ schema: 'fiveos-up-step/v1', action: 'repair', reason: 'INFRASTRUCTURE', gate: id, check: checkPayload });
    } else {
      const gate = gateDetails(id);
      if (!gate) {
        block('GATE_MISSING', id);
      } else if (gate.class === 'auto') {
        const auto = await run(['--auto-step', id, '--json']);
        if (auto.status === 0) {
          emit({ schema: 'fiveos-up-step/v1', action: 'continue', gate: id, auto: jsonFrom(auto.stdout) });
        } else {
          emitGate(id, checkPayload);
        }
      } else {
        emitGate(id, checkPayload);
      }
    }
  }
} else if (runResult.status === 7) {
  emit({ schema: 'fiveos-up-step/v1', action: 'wait', reason: 'LOCK', stderr: runResult.stderr.slice(-STDERR_TAIL_CHARS) });
} else if (runResult.status === 124) {
  emit({ schema: 'fiveos-up-step/v1', action: 'wait', reason: 'STEP_BUDGET', progress: readProgress(), stderr: runResult.stderr.slice(-STDERR_TAIL_CHARS) });
} else if ([4, 5, 6].includes(runResult.status)) {
  emit({ schema: 'fiveos-up-step/v1', action: 'repair', reason: `LIFECYCLE_${runResult.status}`, stderr: runResult.stderr.slice(-REPAIR_STDERR_TAIL_CHARS) });
} else {
  block(`LIFECYCLE_${runResult.status}`, runResult.stderr.slice(-STDERR_TAIL_CHARS));
}
