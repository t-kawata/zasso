/**
 * Live-workspace checks for derived package paths.
 *
 * The readiness sandbox is a fresh directory, so it cannot see a file, a
 * non-empty directory or a symlink that already sits at the planned path in the
 * real workspace. This check reads the live ancestors and refuses a path the
 * expansion would otherwise have to overwrite.
 */

import { lstatSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { classifyUnsafePath, isPathContained } from '../../workspacify-allocate/lib/path-safety.mjs';

const RERUN = 'node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-expand/run.mjs plan';

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function finding(input) {
  return { ...input, rerun: RERUN };
}

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function inspectExistingAncestors({ root, relativePath, pkg, field }) {
  const segments = relativePath.split('/').filter((segment) => segment.length > 0);
  let cursor = root;
  for (let index = 0; index < segments.length; index += 1) {
    cursor = join(cursor, segments[index]);
    let stat;
    try {
      stat = lstatSync(cursor);
    } catch {
      return null; // The rest of the path is absent and safe to create.
    }
    if (stat.isSymbolicLink()) {
      return finding({
        code: 'PACKAGE_PATH_SYMLINK',
        field,
        packageId: pkg.id ?? null,
        path: relativePath,
        cause: `an ancestor is a symbolic link: ${segments.slice(0, index + 1).join('/')}`,
        fix: 'replace the symlink ancestor with a real directory or choose another path',
      });
    }
    if (!stat.isDirectory()) {
      return finding({
        code: 'PACKAGE_PATH_OCCUPIED',
        field,
        packageId: pkg.id ?? null,
        path: relativePath,
        cause: `an ancestor is not a directory: ${segments.slice(0, index + 1).join('/')}`,
        fix: 'choose a path that does not contain an existing file',
      });
    }
    if (index === segments.length - 1 && readdirSync(cursor).length > 0) {
      return finding({
        code: 'PACKAGE_PATH_OCCUPIED',
        field,
        packageId: pkg.id ?? null,
        path: relativePath,
        cause: 'the package directory already contains files',
        fix: 'choose a new path or remove the content outside this command',
      });
    }
  }
  return null;
}

/**
 * Refuse a derived path that would overwrite live content or escape the root.
 *
 * @param {{ root: string, packages?: object[] }} input
 * @returns {{ ok: boolean, findings: object[] }}
 */
export function checkNewPackagePaths(input = {}) {
  const { root, packages = [] } = input;
  const findings = [];
  packages.forEach((pkg, index) => {
    const field = `packages[${index}].path`;
    const relativePath = String(pkg.path ?? '');
    const unsafe = classifyUnsafePath(relativePath);
    if (unsafe.length > 0) {
      findings.push(finding({
        code: 'PACKAGE_PATH_UNSAFE',
        field,
        packageId: pkg.id ?? null,
        path: relativePath,
        cause: unsafe.join('; '),
        fix: 'use a workspace-relative path with no .., absolute prefix or backslash',
      }));
      return;
    }
    const absolute = resolve(root, relativePath);
    if (!isPathContained(root, absolute)) {
      findings.push(finding({
        code: 'PACKAGE_PATH_UNSAFE',
        field,
        packageId: pkg.id ?? null,
        path: relativePath,
        cause: 'the path resolves outside the workspace root',
        fix: 'use a path inside the workspace root',
      }));
      return;
    }
    const occupied = inspectExistingAncestors({ root, relativePath, pkg, field });
    if (occupied) findings.push(occupied);
  });
  return { ok: findings.length === 0, findings };
}
