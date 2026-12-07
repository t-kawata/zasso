// natenv CLI entry point.
//
// The CLI is the shell face of the control skill. It routes one mode, prints
// one JSON object (or the status text), and exits with the fixed map.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXIT, SKILL_ROOT, readJson, runCommand, statePath } from './lib/core.mjs';
import { buildStatus, renderJson, renderText } from './status.mjs';
import { readInstallRecord, readState, seedLabState, writeStateAtomic } from './state.mjs';
import { applyUpStep, runUpStep } from './up-step.mjs';
import { applyDownStep, runDownStep } from './down-step.mjs';
import { validateMatrix, runMatrix } from './test.mjs';
import { operateArgs, runOperate } from './operate.mjs';
import { buildTarget } from './build.mjs';
import { qualifyProfile } from './qualify.mjs';
import { installSkill } from './install.mjs';
import { runSelfCheck } from './verify.mjs';
import { diagnoseState } from './diagnose.mjs';
import { validateManifest } from './manifest.mjs';
import { callTargetStates, resolveFiveos } from './fiveos.mjs';
import { runEntry } from './runner.mjs';
import { collectHostFacts, evaluateHost } from './preflight.mjs';
import { probeWanVm, remoteRunner, startWanVm, vmRunning, wanCommandRunner } from './wan-vm.mjs';
import { createRouteRunner } from './target-routes.mjs';

function option(args, name) {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1];
}

function emit(payload, code = EXIT.OK) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  return code;
}

function readLabState() {
  const path = statePath('lab.json');
  if (!existsSync(path)) return null;
  return readState(path);
}

function statusMode(args) {
  let fiveosTargets = null;
  try {
    const fiveos = resolveFiveos({ skillRoot: SKILL_ROOT, installRecord: readInstallRecord() });
    fiveosTargets = callTargetStates({ fiveosPath: fiveos.path, exec: runCommand }).targets ?? null;
  } catch {
    fiveosTargets = null;
  }
  const status = buildStatus({ state: readLabState(), fiveosTargets });
  process.stdout.write(args.includes('--json') ? `${JSON.stringify(renderJson(status))}\n` : renderText(status));
  return EXIT.OK;
}

function installMode(args) {
  const repoRoot = option(args, '--repo') ?? process.cwd();
  const verdict = installSkill({
    skillRoot: SKILL_ROOT,
    targetHome: option(args, '--home') ?? process.env.HOME,
    sources: {
      repoRoot,
      okfSource: option(args, '--okf') ?? join(repoRoot, '.claude', 'skills', 'natenv-okf'),
      fiveosSource: option(args, '--fiveos') ?? join(repoRoot, '.claude', 'skills', 'fiveos-on-mac'),
    },
    install: { prefix: option(args, '--prefix'), force: args.includes('--force') },
  });
  return emit(verdict, verdict.ok ? EXIT.OK : EXIT.PREREQUISITE);
}

function testMode(args) {
  const matrixPath = option(args, '--matrix');
  if (!matrixPath || !existsSync(matrixPath)) {
    return emit({ schema: 'natenv-test/v1', status: 'NOT_RUN', facility: 'matrix' }, EXIT.PREREQUISITE);
  }
  const matrix = readJson(matrixPath);
  const validation = validateMatrix(matrix);
  if (!validation.ok) return emit({ schema: 'natenv-test/v1', status: 'FAIL', errors: validation.errors }, EXIT.VALIDATION);
  const result = runMatrix(matrix, (entry) => runEntry({ entry, adapter: null }));
  return emit({ schema: 'natenv-test/v1', ...result }, result.status === 'PASS' ? EXIT.OK : EXIT.PREREQUISITE);
}

function operateMode(args) {
  const alias = option(args, '--alias');
  const command = option(args, '--command');
  const copy = option(args, '--copy');
  if (!alias || (!command && !copy)) return emit({ error: 'USAGE' }, EXIT.USAGE);
  const fiveos = resolveFiveos({ skillRoot: SKILL_ROOT, installRecord: readInstallRecord() });
  const result = runOperate({
    fiveosPath: fiveos.path,
    operation: {
      alias,
      command,
      copy,
      dest: option(args, '--dest'),
      admin: args.includes('--admin'),
    },
  });
  return emit({ schema: 'natenv-operate/v1', ...result }, result.exitCode);
}

function buildMode(args) {
  const targetId = option(args, '--target');
  const product = option(args, '--product');
  if (!targetId || !product) return emit({ error: 'USAGE' }, EXIT.USAGE);
  const state = readLabState();
  const target = (state?.targets ?? []).find((entry) => entry.id === targetId) ?? { id: targetId, running: false };
  const configured = process.env.NATENV_BUILD_COMMAND;
  const runner = configured
    ? (script, buildArguments) => runCommand(configured, [...buildArguments, script])
    : () => ({ exitCode: EXIT.PREREQUISITE, stdout: '', stderr: 'NOT_RUN: NATENV_BUILD_COMMAND' });
  const result = buildTarget({ target, product, revision: option(args, '--revision') ?? 'HEAD', runner });
  const code = result.action === 'block' ? EXIT.PREREQUISITE : result.result?.exitCode === 0 ? EXIT.OK : EXIT.PREREQUISITE;
  return emit({ schema: 'natenv-build/v1', ...result }, code);
}

function qualifyMode(args) {
  const profile = option(args, '--profile');
  if (!profile) return emit({ error: 'USAGE' }, EXIT.USAGE);
  return emit(qualifyProfile({ profile }));
}

function verifyMode() {
  const verdict = runSelfCheck();
  return emit(verdict, verdict.ok ? EXIT.OK : EXIT.VALIDATION);
}

function diagnoseMode() {
  return emit({ schema: 'natenv-diagnose/v1', checks: diagnoseState(readLabState()) });
}

function manifestFrom(args) {
  const manifestPath = option(args, '--manifest');
  return manifestPath ? readJson(manifestPath) : null;
}

function fiveosPath() {
  const record = readInstallRecord();
  return resolveFiveos({ skillRoot: SKILL_ROOT, installRecord: record }).path;
}

function liveDeps(manifest) {
  if (!manifest) return {};
  const sshTarget = manifest.wan_vm.ssh_target ?? manifest.wan_vm.oob_address;
  return {
    manifest,
    sshTarget,
    wanRunner: remoteRunner({
      target: sshTarget,
      remoteRoot: manifest.wan_vm.remote_root ?? '/opt/natenv',
      skillRoot: SKILL_ROOT,
    }),
    wanCommandRunner: wanCommandRunner({ target: sshTarget }),
    routeRunnerFor: (target) => createRouteRunner({ target, fiveosPath: fiveosPath() }),
  };
}

function ensureWanVm(manifest, state) {
  const sshTarget = manifest.wan_vm.ssh_target ?? manifest.wan_vm.oob_address;
  const probe = probeWanVm({ target: sshTarget });
  if (probe.adminSsh === 'answered') {
    if (state) {
      state.wan_vm = {
        name: manifest.wan_vm.name,
        address: manifest.wan_vm.oob_address,
        running: true,
        admin_ssh: 'answered',
      };
    }
    return { action: 'continue' };
  }
  const vmxPath = manifest.wan_vm.vmx_path?.replace(/^~/, process.env.HOME ?? '');
  if (vmxPath && !vmRunning({ vmxPath })) {
    startWanVm({ vmxPath });
    return { action: 'wait', reason: 'WAN_VM_STARTING' };
  }
  if (vmxPath && vmRunning({ vmxPath })) {
    return { action: 'wait', reason: 'WAN_VM_SSH_PENDING' };
  }
  return { action: 'gate', gate: { id: 'wan-vm-boot', class: 'consent' }, reason: 'WAN_VM_NOT_READY' };
}

function upMode(args) {
  const manifest = manifestFrom(args);
  if (manifest) {
    const validation = validateManifest(manifest);
    if (!validation.ok) return emit({ action: 'block', reason: 'MANIFEST_INVALID', errors: validation.errors }, EXIT.VALIDATION);
  }
  let state = readLabState();
  if (!state) state = seedLabState(statePath('lab.json'));
  if (manifest) {
    const ensured = ensureWanVm(manifest, state);
    writeStateAtomic(statePath('lab.json'), state);
    if (ensured.action !== 'continue') {
      const codes = { wait: EXIT.LOCK, gate: EXIT.HUMAN, block: EXIT.PREREQUISITE };
      return emit(ensured, codes[ensured.action] ?? EXIT.INTERNAL);
    }
  }
  const step = runUpStep({
    state,
    deps: {
      installed: existsSync(statePath('install.json')),
      preflightOk: true,
      skillRoot: SKILL_ROOT,
      ...liveDeps(manifest),
    },
  });
  if (manifest && state) writeStateAtomic(statePath('lab.json'), applyUpStep(state, step, manifest));
  const codes = { done: EXIT.OK, continue: EXIT.OK, gate: EXIT.HUMAN, repair: EXIT.VALIDATION, wait: EXIT.LOCK, block: EXIT.PREREQUISITE };
  return emit(step, codes[step.action] ?? EXIT.INTERNAL);
}

function downMode(args) {
  const manifest = manifestFrom(args);
  const state = readLabState();
  const step = runDownStep({
    state,
    deps: { skillRoot: SKILL_ROOT, ...liveDeps(manifest) },
  });
  if (manifest && state) writeStateAtomic(statePath('lab.json'), applyDownStep(state, step));
  const codes = { done: EXIT.OK, continue: EXIT.OK, wait: EXIT.LOCK, incomplete: EXIT.SHUTDOWN };
  return emit(step, codes[step.action] ?? EXIT.INTERNAL);
}

const [mode = 'status', ...args] = process.argv.slice(2);
const preflight = evaluateHost(collectHostFacts());
const requiringPreflight = new Set(['up', 'down', 'test', 'operate', 'build', 'qualify']);
const handlers = {
  status: () => statusMode(args),
  up: () => upMode(args),
  down: () => downMode(args),
  test: () => testMode(args),
  operate: () => operateMode(args),
  build: () => buildMode(args),
  qualify: () => qualifyMode(args),
  install: () => installMode(args),
  verify: () => verifyMode(),
  diagnose: () => diagnoseMode(),
};

if (!Object.hasOwn(handlers, mode)) {
  process.stderr.write(`unknown mode: ${mode}\n`);
  process.exitCode = EXIT.USAGE;
} else if (requiringPreflight.has(mode) && !preflight.ok) {
  process.stderr.write(`${JSON.stringify(preflight)}\n`);
  process.exitCode = EXIT.PREREQUISITE;
} else {
  try {
    process.exitCode = handlers[mode]();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = EXIT.PREREQUISITE;
  }
}
