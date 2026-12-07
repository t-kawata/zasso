// Read-only status report.
//
// The fixed order and the two compatibility lines are the external gate's
// contract. A false state is reported stopped, never dropped.

import { statePath } from './lib/core.mjs';
import { readState } from './state.mjs';

export const STATUS_TARGETS = Object.freeze([
  { id: 'macos-arm64', name: 'macOS ARM64', kind: 'host' },
  { id: 'windows-arm64', name: 'Windows 11 ARM64', kind: 'vm' },
  { id: 'windows-amd64', name: 'Windows AMD64', kind: 'vm-userland' },
  { id: 'ubuntu-arm64', name: 'Ubuntu 26.04 ARM64', kind: 'vm' },
  { id: 'ubuntu-amd64', name: 'Ubuntu 26.04 AMD64', kind: 'container' },
]);

export function buildStatus({ state, fiveosTargets = null }) {
  const observed = new Map((state?.targets ?? []).map((target) => [target.id, target]));
  const targets = STATUS_TARGETS.map((target) => {
    const fromState = observed.get(target.id);
    const fromFiveos = (fiveosTargets ?? []).find((entry) => entry.id === target.id);
    return {
      ...target,
      running: Boolean(fromState?.running ?? fromFiveos?.running ?? false),
      emulation: fromState?.emulation ?? fromFiveos?.emulation ?? 'unknown',
    };
  });
  return {
    schema: 'natenv-status/v1',
    generatedAt: new Date().toISOString(),
    status: state?.status ?? 'NOT_RUN',
    targets,
    wanVm: {
      running: Boolean(state?.wan_vm?.running),
      adminSsh: state?.wan_vm?.admin_ssh ?? 'unknown',
    },
    labNetworks: state?.lab_networks ?? [],
    routes: state?.routes ?? [],
    services: state?.services ?? [],
    capture: state?.capture ?? { active: false, last_path: null },
    lastRun: state?.last_run ?? { run_id: null, status: 'NOT_RUN' },
  };
}

export function renderText(status) {
  const lines = ['natenv status', `status: ${status.status}`, 'targets:'];
  for (const target of status.targets) {
    lines.push(`- ${target.name}: ${target.running ? 'running' : 'stopped'}`);
  }
  lines.push(`WAN VM: ${status.wanVm.running ? 'running' : 'stopped'}`);
  lines.push(`admin SSH: ${status.wanVm.adminSsh === 'answered' ? 'answered' : 'unreachable'}`);
  lines.push(`lab networks: ${status.labNetworks.length}`);
  lines.push(`routes: ${status.routes.length}`);
  lines.push(`services: ${status.services.length}`);
  lines.push(`capture: ${status.capture.active ? 'active' : 'inactive'}`);
  lines.push(`last run: ${status.lastRun.status ?? 'NOT_RUN'}`);
  return `${lines.join('\n')}\n`;
}

export function renderJson(status) {
  return status;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const asJson = process.argv.includes('--json');
  let state = null;
  try {
    state = readState(statePath('lab.json'));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 4;
  }
  if (process.exitCode === undefined) {
    const status = buildStatus({ state });
    process.stdout.write(asJson ? `${JSON.stringify(status)}\n` : renderText(status));
  }
}
