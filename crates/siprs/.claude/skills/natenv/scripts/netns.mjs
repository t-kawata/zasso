// Namespace router lifecycle. Arguments come from the validated manifest.

import { join } from 'node:path';
import { renderNamespaceArgs } from './manifest.mjs';

const TABLES = Object.freeze({ a: 101, b: 102, c: 103, d: 104, e: 105 });

export function createClientRouterArgs(manifest, clientId) {
  return renderNamespaceArgs(manifest, clientId);
}

export function destroyClientRouterArgs(manifest, clientId) {
  const client = manifest.clients.find(
    (entry) => entry.id === clientId || entry.id.toLowerCase() === String(clientId).toLowerCase(),
  );
  if (!client) throw new Error(`unknown client: ${clientId}`);
  const table = TABLES[client.id.toLowerCase()];
  if (!table) throw new Error(`unknown client table: ${client.id}`);
  return ['--client', client.id.toLowerCase(), '--source', client.source, '--table', String(table)];
}

export function createClientRouter({ manifest, clientId, runner, skillRoot }) {
  const script = join(skillRoot, 'natenv', 'netns', 'create-client-router.sh');
  return runner(script, createClientRouterArgs(manifest, clientId));
}

export function destroyClientRouter({ manifest, clientId, runner, skillRoot }) {
  const script = join(skillRoot, 'natenv', 'netns', 'destroy-client-router.sh');
  return runner(script, destroyClientRouterArgs(manifest, clientId));
}
