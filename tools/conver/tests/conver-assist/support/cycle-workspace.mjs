// PX-506 test support — a synthetic multi-package workspace with ticket prerequisites.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { createWorkspace } from './workspace.mjs';

/** Write a ticket document for one package. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function writePackageTickets(root, packagePath, tickets) {
  const target = join(root, packagePath, 'Tickets.json');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify({
    title: packagePath,
    phases: [{ id: 0, name: 'P0', tickets }],
  }, null, 2)}\n`, 'utf8');
}

/** Create a workspace with a tree manifest and package ticket documents. */
export function createCycleWorkspace({ packages }) {
  const root = createWorkspace();
  const manifest = {
    status: 'COMPLETE',
    workspace: {
      packages: packages.map((entry) => ({
        id: entry.id,
        name: entry.id,
        path: entry.path,
      })),
    },
  };
  writeFileSync(join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  for (const entry of packages) {
    writePackageTickets(root, entry.path, entry.tickets.map((ticket, index) => ({
      id: index + 1,
      phaseId: 0,
      status: 'todo',
      ...ticket,
    })));
  }
  return root;
}

/** A workspace whose two packages wait on each other. */
export function crossPackageCycleWorkspace() {
  return createCycleWorkspace({
    packages: [
      {
        id: 'pkg-1',
        path: 'packages/a',
        tickets: [{
          title: 'A',
          prerequisites: [{ ticket: 'P0-1', package: 'pkg-2', kind: 'implementation' }],
        }],
      },
      {
        id: 'pkg-2',
        path: 'packages/b',
        tickets: [{
          title: 'B',
          prerequisites: [{ ticket: 'P0-1', package: 'pkg-1', kind: 'implementation' }],
        }],
      },
    ],
  });
}
