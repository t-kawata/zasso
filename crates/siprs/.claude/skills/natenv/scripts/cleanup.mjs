// Exact cleanup plan and residual detection.

export const CLEANUP_ORDER = Object.freeze([
  'stop-products',
  'stop-capture',
  'hash-archive',
  'disable-tunnels',
  'lab-down',
  'stop-run-vms',
  'remove-exact-rules',
  'confirm-no-residual',
]);

export function cleanupPlan({ runStatus = null } = {}) {
  const steps = [...CLEANUP_ORDER];
  if (runStatus === 'FAIL') steps.push('preserve-failed-run');
  return steps;
}

export function detectResidual({ processes = [], listeners = [], interfaces = [], routes = [] }) {
  return [
    ...processes.map((item) => `process:${item}`),
    ...listeners.map((item) => `listener:${item}`),
    ...interfaces.map((item) => `interface:${item}`),
    ...routes.map((item) => `route:${item}`),
  ];
}
