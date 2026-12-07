// One stop step. State is preserved; residual is reported truthfully.

import { stopCapture } from './capture.mjs';
import { stopServices } from './services.mjs';
import { removeRoutes } from './routes.mjs';
import { destroyClientRouter } from './netns.mjs';

export function runDownStep({ state = null, deps = {} }) {
  if (deps.lockHeld) return { action: 'wait', reason: 'LOCK' };
  const residual = deps.residual ?? [];
  if (residual.length > 0) return { action: 'incomplete', residual };
  const wanRunner = deps.wanRunner ?? deps.runner;
  if (!deps.manifest || !wanRunner || !deps.skillRoot) {
    return { action: 'done', residual: [], verification: 'not-run' };
  }

  if (state?.capture?.active) {
    stopCapture({ runner: wanRunner, skillRoot: deps.skillRoot });
    return { action: 'continue', phase: 'cleanup', step: 'capture' };
  }
  if ((state?.services ?? []).length > 0) {
    if (!deps.wanCommandRunner) return { action: 'incomplete', residual: ['SERVICE_RUNNER_REQUIRED'] };
    stopServices({ manifest: deps.manifest, runCommandOnWan: deps.wanCommandRunner });
    return { action: 'continue', phase: 'cleanup', step: 'services' };
  }
  if ((state?.routes ?? []).length > 0) {
    for (const client of deps.manifest.clients ?? []) {
      const routeRunner = deps.routeRunnerFor ? deps.routeRunnerFor(client.target) : deps.routeRunner;
      if (!routeRunner) return { action: 'incomplete', residual: ['ROUTE_RUNNER_REQUIRED'] };
      removeRoutes({ manifest: deps.manifest, target: client.target, runner: routeRunner, skillRoot: deps.skillRoot });
    }
    return { action: 'continue', phase: 'cleanup', step: 'routes' };
  }
  for (const client of [...(deps.manifest.clients ?? [])].reverse()) {
    destroyClientRouter({ manifest: deps.manifest, clientId: client.id, runner: wanRunner, skillRoot: deps.skillRoot });
  }
  return { action: 'done', residual: [], verification: 'observed' };
}

export function applyDownStep(state, step) {
  if (!state) return state;
  const next = structuredClone(state);
  if (step.step === 'capture') next.capture = { active: false, last_path: next.capture?.last_path ?? null };
  if (step.step === 'services') next.services = [];
  if (step.step === 'routes') next.routes = [];
  if (step.action === 'done') {
    next.lab_networks = [];
    next.status = 'NOT_RUN';
  }
  next.generated_at = new Date().toISOString();
  return next;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.stdout.write(`${JSON.stringify(runDownStep({ deps: { verification: 'not-run' } }))}\n`);
}
