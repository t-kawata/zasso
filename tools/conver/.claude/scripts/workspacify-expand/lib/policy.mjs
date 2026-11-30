/**
 * Mandatory interface-role policy.
 *
 * The nine role suffixes are the law's minimum crate roles (ARC-09, §3.1).
 * Detection is deterministic: profile evidence, unit-role evidence, or an
 * existing interface-suffixed package enables the gate. A non-interface
 * workspace never enables it, so legacy runs keep their previous behavior.
 */

export const ROLE_SUFFIXES = Object.freeze([
  'core',
  'operation',
  'rest',
  'websocket',
  'cli',
  'grpc',
  'mcp',
  'a2a',
  'conformance',
]);

const INTERFACE_ROLES = new Set(['rest', 'websocket', 'cli', 'grpc', 'mcp', 'a2a']);

const ROLE_LAYER = Object.freeze({
  core: 'core',
  operation: 'core',
  rest: 'adapters',
  websocket: 'adapters',
  cli: 'adapters',
  grpc: 'adapters',
  mcp: 'adapters',
  a2a: 'adapters',
  conformance: 'conformance',
});

const ROLE_KIND = Object.freeze({
  core: 'production-library',
  operation: 'production-library',
  rest: 'adapter',
  websocket: 'adapter',
  cli: 'adapter',
  grpc: 'adapter',
  mcp: 'adapter',
  a2a: 'adapter',
  conformance: 'conformance',
});

/** The role suffix of a name that starts with the project prefix and ends with a role. */
export function roleSuffixOf(name, prefix) {
  if (typeof name !== 'string' || typeof prefix !== 'string' || prefix.length === 0) return null;
  const expectedPrefix = `${prefix}-`;
  if (!name.startsWith(expectedPrefix)) return null;
  const suffix = name.slice(expectedPrefix.length);
  return ROLE_SUFFIXES.includes(suffix) ? suffix : null;
}

/** The role suffix of a name, ignoring the project prefix. */
export function classifyPackageRole(name) {
  if (typeof name !== 'string') return null;
  for (const role of ROLE_SUFFIXES) {
    if (name.endsWith(`-${role}`)) return role;
  }
  return null;
}

/** The layer and kind a newly added role package must carry. */
export function roleShape(role) {
  return { layer: ROLE_LAYER[role], kind: ROLE_KIND[role] };
}

/** Detect whether the mandatory-role policy applies to this subject. */
export function detectMandatoryRolePolicy({ profile = null, units = [], packages = [] } = {}) {
  const evidence = [];
  if (profile && profile.rust === true) evidence.push('profile:rust=true');
  if (Array.isArray(units) && units.some((unit) => INTERFACE_ROLES.has(unit?.role))) evidence.push('unit:interface-role');
  if (Array.isArray(packages) && packages.some((pkg) => classifyPackageRole(pkg?.name) !== null)) evidence.push('package:interface-suffix');
  return {
    enabled: evidence.length > 0,
    evidence,
    requiredRoles: [...ROLE_SUFFIXES],
  };
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function edgeEndpoints(edge) {
  return {
    from: edge?.from ?? edge?.consumer_package ?? edge?.consumer,
    to: edge?.to ?? edge?.provider_package ?? edge?.provider,
  };
}

/** Evaluate the nine roles over a package catalog and its dependency edges. */
export function evaluateMandatoryRoles({ packages = [], prefix = null, edges = [] } = {}) {
  const applied = Array.isArray(packages)
    && packages.some((pkg) => (prefix ? roleSuffixOf(pkg?.name, prefix) !== null : classifyPackageRole(pkg?.name) !== null));

  const byRole = new Map();
  for (const pkg of packages ?? []) {
    const role = prefix ? roleSuffixOf(pkg?.name, prefix) : classifyPackageRole(pkg?.name);
    if (role === null) continue;
    if (!byRole.has(role)) byRole.set(role, []);
    byRole.get(role).push(pkg);
  }

  const present = applied ? ROLE_SUFFIXES.filter((role) => byRole.has(role)) : [];
  const missing = applied ? ROLE_SUFFIXES.filter((role) => !byRole.has(role)) : [];
  const duplicates = [];
  for (const [suffix, list] of byRole) {
    if (list.length > 1) {
      duplicates.push({
        suffix,
        packageIds: list.map((pkg) => pkg.id),
        paths: list.map((pkg) => pkg.path),
      });
    }
  }

  const conformancePackages = byRole.get('conformance') ?? [];
  const invalidConformance = conformancePackages
    .filter((pkg) => pkg.kind !== 'conformance' || pkg.layer !== 'conformance')
    .map((pkg) => ({ packageId: pkg.id, kind: pkg.kind, layer: pkg.layer }));

  const conformanceIds = new Set(conformancePackages.map((pkg) => pkg.id));
  const runtimeConformanceEdges = (edges ?? [])
    .map(edgeEndpoints)
    .filter(({ from, to }) => conformanceIds.has(to) && !conformanceIds.has(from))
    .map(({ from, to }) => ({ from, to }));

  return {
    applied,
    ok: missing.length === 0 && duplicates.length === 0 && invalidConformance.length === 0 && runtimeConformanceEdges.length === 0,
    present,
    missing,
    duplicates,
    invalidConformance,
    runtimeConformanceEdges,
    requiredRoles: [...ROLE_SUFFIXES],
  };
}

/** The project prefix inferred from the most common package-name root. */
export function inferProjectPrefix(packages = []) {
  for (const pkg of packages) {
    const role = classifyPackageRole(pkg?.name);
    if (role !== null) return String(pkg.name).slice(0, -(role.length + 1));
  }
  return null;
}
