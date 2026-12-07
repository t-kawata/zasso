// Client route lifecycle. Installation is idempotent and removal is exact.

import { join } from 'node:path';
import { renderRouteArgs } from './manifest.mjs';

export function routeArgs(manifest, target) {
  return renderRouteArgs(manifest, target);
}

function routeScript(target) {
  if (target.startsWith('windows')) return 'windows-lab-route.ps1';
  if (target.startsWith('macos')) return 'macos-lab-route.sh';
  if (target === 'ubuntu-amd64') return 'container-lab-route.sh';
  return 'ubuntu-lab-route.sh';
}

function apply(manifest, target, action, runner, skillRoot) {
  const script = join(skillRoot, 'natenv', 'routes', routeScript(target));
  if (target.startsWith('windows')) {
    const clients = (manifest.clients ?? []).filter((client) => client.target === target);
    const secondAlias = clients.find((client) => client.source?.endsWith('.12'))?.source;
    const args = [action, '-Gateway', manifest.wan_vm.oob_address];
    if (action === 'Add' && secondAlias) args.push('-Alias', '-AliasAddress', secondAlias);
    return [runner(script, args)];
  }
  return [runner(script, [action === 'Add' ? 'add' : 'remove'])];
}

export function addRoutes({ manifest, target, runner, skillRoot }) {
  return apply(manifest, target, 'Add', runner, skillRoot);
}

export function removeRoutes({ manifest, target, runner, skillRoot }) {
  return apply(manifest, target, 'Remove', runner, skillRoot);
}
