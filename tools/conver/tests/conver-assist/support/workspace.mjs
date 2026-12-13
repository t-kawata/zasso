// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// PX-505 test support — synthetic conver workspaces with no project-specific data.

import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

/** Create a synthetic workspace root with a Tickets.json and optional artifacts. */
export function createWorkspace({ tickets = [], artifacts = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'conver-assist-'));
  const phases = [{
    id: 0,
    name: 'P0',
    tickets: tickets.map((ticket, index) => ({
      id: index + 1,
      phaseId: 0,
      status: 'todo',
      ...ticket,
    })),
  }];
  writeJson(root, 'Tickets.json', { title: 'fixture', phases });
  for (const [name, content] of Object.entries(artifacts)) {
    writeContent(root, name, content);
  }
  return root;
}

/** Write JSON with stable formatting. */
export function writeJson(root, name, value) {
  writeContent(root, name, `${JSON.stringify(value, null, 2)}\n`);
}

/** Write a text or JSON value, creating parent directories. */
export function writeContent(root, name, content) {
  const target = join(root, name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
}

/** SHA-256 of a file. */
export function digestFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** Every file under root, sorted, with its digest. */
export function digestTree(root) {
  const rows = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const target = join(directory, name);
      const stats = statSync(target);
      if (stats.isDirectory()) walk(target);
      else rows.push(`${relative(root, target)}:${digestFile(target)}`);
    }
  };
  walk(root);
  return rows;
}

/** Remove a temporary workspace. */
export function cleanup(root) {
  rmSync(root, { recursive: true, force: true });
}
