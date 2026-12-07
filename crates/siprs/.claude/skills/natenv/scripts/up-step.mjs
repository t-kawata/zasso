// One orchestration step. The caller repeats on "continue"; no loop here.

import { readState } from './state.mjs';
import { createClientRouter } from './netns.mjs';
import { addRoutes } from './routes.mjs';
import { startServices } from './services.mjs';
import { startCapture } from './capture.mjs';

export function runUpStep({ state, deps = {} }) {
  if (!deps.installed) return { action: 'repair', reason: 'NOT_INSTALLED' };
  if (deps.preflightOk === false) return { action: 'block', reason: 'PREREQUISITE' };
  if (!state?.wan_vm?.running) {
    return {
      action: 'gate',
      gate: { id: 'wan-vm-boot', class: 'consent' },
      reason: 'WAN_VM_NOT_RUNNING',
    };
  }
  if (deps.labReady === true) return { action: 'done' };
  if (!deps.manifest) return { action: 'repair', reason: 'MANIFEST_REQUIRED' };
  const wanRunner = deps.wanRunner ?? deps.runner;
  if (!wanRunner || !deps.skillRoot) return { action: 'repair', reason: 'RUNNER_REQUIRED' };

  const labNetworks = state.lab_networks ?? [];
  if (labNetworks.length < (deps.manifest.clients ?? []).length) {
    const client = deps.manifest.clients[labNetworks.length];
    const result = createClientRouter({
      manifest: deps.manifest,
      clientId: client.id,
      runner: wanRunner,
      skillRoot: deps.skillRoot,
    });
    if (result.exitCode !== 0) return { action: 'block', reason: 'NETNS_FAILED', evidence: result.stderr };
    return { action: 'continue', phase: 'lab-up', step: 'netns', client: client.id, result };
  }

  const routes = state.routes ?? [];
  if (routes.length < (deps.manifest.clients ?? []).length) {
    const client = deps.manifest.clients[routes.length];
    const routeRunner = deps.routeRunnerFor ? deps.routeRunnerFor(client.target) : deps.routeRunner;
    if (!routeRunner) return { action: 'repair', reason: 'ROUTE_RUNNER_REQUIRED' };
    const results = addRoutes({
      manifest: deps.manifest,
      target: client.target,
      runner: routeRunner,
      skillRoot: deps.skillRoot,
    });
    if (results.some((result) => result.exitCode !== 0)) return { action: 'block', reason: 'ROUTES_FAILED' };
    return { action: 'continue', phase: 'lab-up', step: 'routes', target: client.target, results };
  }

  const services = state.services ?? [];
  if (services.length < (deps.manifest.services ?? []).length) {
    if (!deps.wanCommandRunner) return { action: 'repair', reason: 'SERVICE_RUNNER_REQUIRED' };
    const results = startServices({
      manifest: deps.manifest,
      runCommandOnWan: deps.wanCommandRunner,
    });
    if (results.some((result) => result.exitCode !== 0)) return { action: 'block', reason: 'SERVICES_FAILED' };
    return { action: 'continue', phase: 'lab-up', step: 'services', results };
  }

  if (!state.capture?.active) {
    const result = startCapture({
      runner: wanRunner,
      skillRoot: deps.skillRoot,
    });
    if (result.exitCode !== 0) return { action: 'block', reason: 'CAPTURE_FAILED', evidence: result.stderr };
    return { action: 'continue', phase: 'lab-up', step: 'capture', result };
  }

  return { action: 'done' };
}

export function applyUpStep(state, step, manifest) {
  if (!state) return state;
  const next = structuredClone(state);
  next.lab_networks = next.lab_networks ?? [];
  next.routes = next.routes ?? [];
  next.services = next.services ?? [];
  if (step.step === 'netns') {
    const client = (manifest.clients ?? []).find((entry) => entry.id === step.client);
    if (client) next.lab_networks.push({ id: client.namespace, client: client.id, profile: client.profile, present: true });
  } else if (step.step === 'routes') {
    for (const client of (manifest.clients ?? []).filter((entry) => entry.target === step.target)) {
      next.routes.push({ target: client.target, prefix: client.route, present: true });
    }
  } else if (step.step === 'services') {
    next.services = (manifest.services ?? []).map((service) => ({ id: service.id, namespace: service.namespace, ready: true }));
  } else if (step.step === 'capture') {
    next.capture = { active: true, last_path: step.result?.remotePath ?? null };
  }
  if (step.action === 'done') next.status = 'RUN_PASS';
  next.generated_at = new Date().toISOString();
  return next;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const args = process.argv.slice(2);
  const statePath = args.find((arg) => arg.startsWith('--state='))?.slice('--state='.length);
  const state = statePath ? readState(statePath) : null;
  process.stdout.write(`${JSON.stringify(runUpStep({ state, deps: { installed: true, preflightOk: true } }))}\n`);
}
