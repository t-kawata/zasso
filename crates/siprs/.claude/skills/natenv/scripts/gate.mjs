// Gate registry and card renderer.
//
// A gate is the only legal interruption. Every gate carries a machine
// predicate; a gate whose completion cannot be checked is refused.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL_ROOT, SkillError } from './lib/core.mjs';

export const GATE_STATES = Object.freeze(['AUTO', 'GATE_CARD', 'VERIFY', 'REINSTRUCT', 'RESUME', 'BLOCKED']);

const SECONDS_PER_MINUTE = 60;

export function loadGateRegistry(registry) {
  if (!registry || registry.schema !== 'natenv-gate-registry/v1' || !Array.isArray(registry.steps)) {
    throw new SkillError('GATE_REGISTRY_INVALID', 'schema or steps missing');
  }
  for (const step of registry.steps) {
    if (!step?.verify || !step.verify.kind || !step.verify.name) {
      throw new SkillError('GATE_PREDICATE_MISSING', step?.id ?? 'unknown');
    }
  }
  return registry;
}

export function selectPendingGate(pendingIds, registry) {
  for (const id of pendingIds) {
    const gate = registry.steps.find((step) => step.id === id);
    if (gate) return gate;
  }
  return null;
}

export function selectGateAction(gate) {
  if (!gate) return 'refused';
  return gate.class === 'auto' ? 'auto' : 'card';
}

export function formatVerificationStatus(code) {
  if (code === 0) return 'passed';
  if (code === 2) return 'denied';
  if (code === 3) return 'pending';
  if (code === 4) return 'unknown';
  return 'error';
}

function formatMinutes(seconds) {
  const value = Math.max(1, Math.round(Number(seconds) / SECONDS_PER_MINUTE));
  return `${value} minute${value === 1 ? '' : 's'}`;
}

function renderActions(actions = []) {
  return actions.map((action, index) => {
    const lines = [`${index + 1}. ${action.en}`];
    if (action.command) lines.push(`   \`${action.command}\``);
    if (action.expected) lines.push(`   Expected: ${action.expected}`);
    return lines.join('\n');
  }).join('\n');
}

export function renderGateCard({ gate }) {
  const fallbacks = (gate.fallbacks ?? []).length > 0
    ? `\n**FALLBACK**\nIf this does not work, the skill can use: ${gate.fallbacks.join(', ')}.\n`
    : '';
  const safety = (gate.safety ?? []).length > 0
    ? `\n**SAFETY**\n${gate.safety.map((item) => `- ${item}`).join('\n')}\n`
    : '';
  return [
    `## Human step ${gate.id}: ${gate.title.en}`,
    '',
    '**WHY**',
    gate.why.en,
    '',
    '**DO THIS**',
    renderActions(gate.actions),
    '',
    '**I WILL CHECK**',
    `After you tell me it is done, I will run ${gate.verify.name} and trust only its result.`,
    '',
    `**TIME** About ${formatMinutes(gate.timeout_seconds)} for the human action.`,
    safety,
    fallbacks,
    '**DONE** When it is done, send "done". If it fails, send the error text.',
    '',
  ].join('\n');
}

export function renderReinstruction({ gate, attempt, evidence, cause, action }) {
  return [
    `## Still not verified (${gate.id}, attempt ${attempt})`,
    '',
    '**WHAT I CHECKED**',
    evidence,
    '',
    '**LIKELY CAUSE**',
    cause,
    '',
    '**DO THIS NEXT**',
    action,
    '',
    '**I WILL CHECK**',
    `I will run ${gate.verify.name} again. Only a pass resumes the autonomous run.`,
    '**DONE** When it is done, send "done". If it fails again, send the error text.',
    '',
  ].join('\n');
}

function readFacts(state) {
  return {
    wanVmRunning: state?.wan_vm?.running === true,
    wanVmMedia: Boolean(state?.wan_vm?.name),
    adminSshAnswered: state?.wan_vm?.admin_ssh === 'answered',
    windowsAlias: state?.aliases?.windows === true,
    macosRoute: (state?.routes ?? []).some((route) => route.target === 'macos-arm64'),
    residual: state?.residual ?? [],
    preflightOk: state?.preflightOk === true,
    fiveosStatusOk: state?.fiveosStatusOk === true,
  };
}

export function evaluatePredicate(gate, facts) {
  const key = `${gate.verify.kind}:${gate.verify.name}`;
  const table = {
    'state:wan_vm_running': () => facts.wanVmRunning === true,
    'state:wan_vm_media': () => facts.wanVmMedia === true,
    'state:admin_ssh': () => facts.adminSshAnswered === true,
    'state:windows_alias': () => facts.windowsAlias === true,
    'state:macos_route': () => facts.macosRoute === true,
    'state:residual_clean': () => (facts.residual ?? []).length === 0,
    'internal:preflight': () => facts.preflightOk === true,
    'fiveos:status': () => facts.fiveosStatusOk === true,
  };
  const predicate = table[key];
  if (!predicate) throw new SkillError('GATE_PREDICATE_UNKNOWN', key);
  return predicate();
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [command, id, ...rest] = process.argv.slice(2);
  if (command !== 'evaluate' || !id) {
    process.stderr.write('usage: gate.mjs evaluate <id> [--state FILE]\n');
    process.exitCode = 2;
  } else {
    const stateIndex = rest.indexOf('--state');
    const statePath = stateIndex === -1 ? null : rest[stateIndex + 1];
    const registry = loadGateRegistry(JSON.parse(readFileSync(join(SKILL_ROOT, 'gates.json'), 'utf8')));
    const gate = registry.steps.find((step) => step.id === id);
    if (!gate) {
      process.stderr.write(`unknown gate: ${id}\n`);
      process.exitCode = 4;
    } else {
      const state = statePath ? JSON.parse(readFileSync(statePath, 'utf8')) : null;
      const passed = evaluatePredicate(gate, readFacts(state));
      process.stdout.write(`${JSON.stringify({ gate: id, passed })}\n`);
      process.exitCode = passed ? 0 : 3;
    }
  }
}
