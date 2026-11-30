/**
 * Placement of a package added by a self-heal or an extension.
 *
 * A workspace may group interface packages under a directory (crates/interfaces,
 * crates/transports) or keep them flat. A new package must join the deepest
 * existing sibling family instead of starting a second layout at the root. The
 * rule is directory-shape driven and never names a repository.
 */

import { dirname } from 'node:path';

export const DEFAULT_PACKAGE_ROOT = 'crates';
export const ADAPTERS_ROOT = 'crates/adapters';
export const STORAGE_GROUP = 'crates/adapters/storage';

const TRANSPORT_SUFFIXES = Object.freeze(['rest', 'websocket', 'cli', 'grpc', 'mcp', 'a2a']);
const PERSISTENCE_SUFFIXES = Object.freeze(['memory', 'sqlite', 'postgres', 'mysql']);
const ROLE_DEFAULT_LAYER = Object.freeze({
  core: 'core',
  operation: 'core',
  rest: 'adapters',
  websocket: 'adapters',
  cli: 'adapters',
  grpc: 'adapters',
  mcp: 'adapters',
  a2a: 'adapters',
  conformance: 'conformance',
  memory: 'adapters',
  sqlite: 'adapters',
  postgres: 'adapters',
  mysql: 'adapters',
});

/** Whether a package name belongs to the transport interface family. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function endsWithAny(name, suffixes) {
  return suffixes.some((suffix) => String(name).endsWith(`-${suffix}`));
}

/** The packages a new addition should sit beside. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function selectSiblings(packages, family) {
  if (family === 'transport') {
    return packages.filter((pkg) => endsWithAny(pkg.name, TRANSPORT_SUFFIXES));
  }
  if (family === 'persistence') {
    return packages.filter((pkg) => endsWithAny(pkg.name, PERSISTENCE_SUFFIXES));
  }
  return packages.filter((pkg) => String(pkg.name).endsWith(`-${family}`));
}

/** The deepest parent among the sibling directories; lexicographic tie-break. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function findDeepestParent(directories) {
  return [...directories]
    .sort((left, right) => {
      const leftDepth = left.split('/').length;
      const rightDepth = right.split('/').length;
      return rightDepth === leftDepth ? left.localeCompare(right) : rightDepth - leftDepth;
    })[0] ?? null;
}

/** Whether any package already uses an adapters directory. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function hasAdaptersDirectory(packages) {
  return packages.some((pkg) => String(pkg.path).startsWith(`${ADAPTERS_ROOT}/`));
}

/** The directory used when no sibling establishes the layout. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function resolveDefaultDirectory(family, packages, defaultRoot) {
  if (family === 'persistence' && hasAdaptersDirectory(packages)) return STORAGE_GROUP;
  return defaultRoot;
}

/** The layer shared by the siblings that already live in the chosen directory. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function findLayerAt(siblings, directory) {
  const layers = new Set(
    siblings
      .filter((pkg) => dirname(pkg.path) === directory)
      .map((pkg) => pkg.layer)
      .filter((layer) => typeof layer === 'string' && layer.length > 0),
  );
  return layers.size === 1 ? [...layers][0] : null;
}

/**
 * Resolve the directory and layer for one addition.
 *
 * @param {{ packages?: Array<object>, family: string, defaultRoot?: string }} input
 * @returns {{ directory: string, layer: string }}
 */
export function resolveAdditionPath({ packages = [], family, defaultRoot = DEFAULT_PACKAGE_ROOT } = {}) {
  const siblings = selectSiblings(packages, family);
  const directory = siblings.length > 0
    ? findDeepestParent(siblings.map((pkg) => dirname(pkg.path)))
    : resolveDefaultDirectory(family, packages, defaultRoot);
  const layer = findLayerAt(siblings, directory) ?? ROLE_DEFAULT_LAYER[family] ?? 'adapters';
  return { directory, layer };
}
