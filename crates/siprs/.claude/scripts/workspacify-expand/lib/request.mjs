/**
 * Expansion request validation.
 *
 * The request is the only authored input of /workspacify-expand. Every field is
 * checked before any file is read for editing, and an unknown field is refused
 * rather than ignored: a silently dropped design instruction would look exactly
 * like an instruction that was applied.
 */

import { sha256Hex } from '../../workspacify-tree/lib/hash.mjs';
import { CONNECTION_KINDS } from '../../workspacify-tree/lib/contract-clauses.mjs';
import { LAYERS, PACKAGE_KINDS } from '../../workspacify-tree/lib/workspace-model.mjs';
import { classifyUnsafePath } from '../../workspacify-allocate/lib/path-safety.mjs';

export const REQUEST_FILE = 'workspacify/expand/REQUEST.json';
export const REQUEST_SCHEMA_VERSION = 1;
export const REQUEST_TOP_LEVEL_KEYS = Object.freeze([
  'schema_version',
  'request_id',
  'design_changes',
  'packages',
  'boundaries',
  'provenance',
]);
export const EDIT_MODES = Object.freeze(['append', 'insert_after', 'replace_section', 'create_section']);
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function finding({ code, field, cause, fix }) {
  return { code, field, cause, fix, rerun: 'node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-expand/run.mjs plan' };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function sortedCanonical(value) {
  if (Array.isArray(value)) return value.map(sortedCanonical);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, sortedCanonical(value[key])]),
  );
}

/** A stable digest over the request, independent of object key order. */
export function requestDigest(request) {
  return sha256Hex(JSON.stringify(sortedCanonical(request)));
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function anchorSortKey(anchor) {
  return String(anchor).split('.').map((part) => {
    const numeric = Number.parseInt(part, 10);
    return Number.isNaN(numeric) ? part : numeric;
  });
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function compareAnchors(left, right) {
  const leftParts = anchorSortKey(left.anchor);
  const rightParts = anchorSortKey(right.anchor);
  for (let index = 0; index < Math.min(leftParts.length, rightParts.length); index += 1) {
    if (leftParts[index] === rightParts[index]) continue;
    if (typeof leftParts[index] === 'number' && typeof rightParts[index] === 'number') {
      return leftParts[index] - rightParts[index];
    }
    return String(leftParts[index]).localeCompare(String(rightParts[index]));
  }
  return leftParts.length - rightParts.length;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function packagePathReasons(path) {
  const reasons = classifyUnsafePath(path);
  if (path === '.' || path === './') reasons.push('path names the workspace root');
  if (path.split('/').some((segment) => segment.length === 0)) {
    reasons.push('path contains an empty segment');
  }
  return reasons;
}

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function validateDesignChange(change, index, findings) {
  const field = `design_changes[${index}]`;
  if (!isPlainObject(change)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field, cause: 'design change must be an object', fix: 'use { anchor, mode, content }' }));
    return null;
  }
  const anchor = typeof change.anchor === 'string' ? change.anchor.trim() : '';
  if (anchor === '') {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.anchor`, cause: 'anchor is empty', fix: 'name an existing heading path' }));
  }
  const mode = change.mode;
  if (!EDIT_MODES.includes(mode)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.mode`, cause: `unsupported mode ${String(mode)}`, fix: `use one of ${EDIT_MODES.join(', ')}` }));
  }
  if (typeof change.content !== 'string') {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.content`, cause: 'content is not a string', fix: 'supply the markdown body as a string' }));
  } else if (change.content.trim() === '') {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.content`, cause: 'content is empty', fix: 'supply non-empty design prose' }));
  }
  if (change.packages !== undefined) {
    const refs = Array.isArray(change.packages) ? change.packages : null;
    if (!refs || refs.some((entry) => typeof entry !== 'string' || entry.trim() === '')) {
      findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.packages`, cause: 'packages must be non-empty strings', fix: 'name the packages this design change requires' }));
    }
  }
  if (mode === 'create_section') {
    const heading = typeof change.heading === 'string' ? change.heading.trim() : '';
    if (heading === '' || /[\r\n]/.test(heading)) {
      findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.heading`, cause: 'heading is empty or contains a newline', fix: 'supply the new heading text without # or newlines' }));
    }
    if (change.level !== undefined && (!Number.isInteger(change.level) || change.level < 1 || change.level > 6)) {
      findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.level`, cause: 'level must be an integer from 1 to 6', fix: 'set level to the ATX depth of the new heading' }));
    }
  }
  if (mode === 'replace_section' && !SHA256_PATTERN.test(String(change.expected_section_sha256 ?? ''))) {
    findings.push(finding({
      code: 'REQUEST_INVALID',
      field: `${field}.expected_section_sha256`,
      cause: 'replace_section requires the current section body hash',
      fix: 'set expected_section_sha256 to the current body hash',
    }));
  }
  return {
    anchor,
    mode,
    content: change.content,
    ...(typeof change.heading === 'string' ? { heading: change.heading.trim() } : {}),
    ...(mode === 'create_section' ? { level: change.level ?? 2 } : {}),
    ...(Array.isArray(change.packages) ? { packages: change.packages.map((entry) => entry.trim()) } : {}),
    ...(change.expected_section_sha256 ? { expected_section_sha256: change.expected_section_sha256 } : {}),
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function validatePackage(pkg, index, findings, names, paths) {
  const field = `packages[${index}]`;
  if (!isPlainObject(pkg)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field, cause: 'package must be an object', fix: 'use { name, path }' }));
    return null;
  }
  const name = typeof pkg.name === 'string' ? pkg.name.trim() : '';
  const path = typeof pkg.path === 'string' ? pkg.path.trim() : '';
  if (name === '' || path === '') {
    findings.push(finding({ code: 'REQUEST_INVALID', field, cause: 'package name and path are required', fix: 'supply both name and path' }));
    return null;
  }
  if (name.includes('/') || name.includes('\\')) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.name`, cause: 'package name contains a path separator', fix: 'use a single package name without / or \\' }));
  }
  const pathReasons = packagePathReasons(path);
  if (pathReasons.length > 0) {
    findings.push(finding({
      code: 'PACKAGE_PATH_UNSAFE',
      field: `${field}.path`,
      cause: pathReasons.join('; '),
      fix: 'use a workspace-relative path with no .., absolute prefix, backslash or empty segment',
    }));
  }
  if (pkg.layer !== undefined && !LAYERS.includes(pkg.layer)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.layer`, cause: `unknown layer ${String(pkg.layer)}`, fix: `use one of ${LAYERS.join(', ')}` }));
  }
  if (pkg.kind !== undefined && !PACKAGE_KINDS.includes(pkg.kind)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.kind`, cause: `unknown kind ${String(pkg.kind)}`, fix: `use one of ${PACKAGE_KINDS.join(', ')}` }));
  }
  if (pkg.responsibilities !== undefined) {
    const responsibilities = Array.isArray(pkg.responsibilities) ? pkg.responsibilities : null;
    if (!responsibilities || responsibilities.some((entry) => typeof entry !== 'string' || entry.trim() === '')) {
      findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.responsibilities`, cause: 'responsibilities must be non-empty strings', fix: 'supply at least one non-empty responsibility' }));
    }
  }
  if (pkg.consumes !== undefined && !Array.isArray(pkg.consumes)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.consumes`, cause: 'consumes must be an array', fix: 'supply an array of { to, connection_kind, reason_code }' }));
  } else {
    (pkg.consumes ?? []).forEach((dependency, offset) => {
      if (!isPlainObject(dependency) || typeof dependency.to !== 'string' || dependency.to.trim() === '') {
        findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.consumes[${offset}]`, cause: 'dependency must name a target package', fix: 'supply { to, connection_kind, reason_code }' }));
        return;
      }
      if (dependency.connection_kind !== undefined && !CONNECTION_KINDS.includes(dependency.connection_kind)) {
        findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.consumes[${offset}].connection_kind`, cause: `unknown connection kind ${String(dependency.connection_kind)}`, fix: `use one of ${CONNECTION_KINDS.join(', ')}` }));
      }
    });
  }
  if (names.has(name) || paths.has(path)) {
    findings.push(finding({
      code: 'PACKAGE_REFERENCE_INVALID',
      field,
      cause: `${name} or ${path} already exists in the request or the manifest`,
      fix: 'rename or add the missing package',
    }));
  }
  names.add(name);
  paths.add(path);
  return { ...pkg, name, path };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function validateReferences(packages, boundaries, findings, knownNames) {
  const universe = new Set([...knownNames, ...packages.map((pkg) => pkg.name)]);
  packages.forEach((pkg, index) => {
    for (const [offset, dependency] of (pkg.consumes ?? []).entries()) {
      if (!universe.has(dependency?.to)) {
        findings.push(finding({
          code: 'PACKAGE_REFERENCE_INVALID',
          field: `packages[${index}].consumes[${offset}].to`,
          cause: `${String(dependency?.to)} is not an existing or requested package`,
          fix: 'name an existing or requested package',
        }));
      }
    }
  });
  boundaries.forEach((boundary, index) => {
    for (const role of ['consumer', 'provider']) {
      if (!universe.has(boundary?.[role])) {
        findings.push(finding({
          code: 'PACKAGE_REFERENCE_INVALID',
          field: `boundaries[${index}].${role}`,
          cause: `${String(boundary?.[role])} is not an existing or requested package`,
          fix: 'name an existing or requested package',
        }));
      }
    }
  });
}

/**
 * Validate and normalize a request.
 *
 * @param {object} raw - parsed REQUEST.json
 * @param {{ knownPackages?: string[] }} [options]
 * @returns {{ ok: boolean, request: object|null, findings: object[] }}
 */
export function validateRequest(raw, { knownPackages = [] } = {}) {
  const findings = [];
  if (!isPlainObject(raw)) {
    return { ok: false, request: null, findings: [finding({ code: 'REQUEST_INVALID', field: '$', cause: 'request must be an object', fix: 'supply a JSON object' })] };
  }
  for (const key of Object.keys(raw)) {
    if (!REQUEST_TOP_LEVEL_KEYS.includes(key)) {
      findings.push(finding({ code: 'REQUEST_INVALID', field: key, cause: 'unknown top-level field', fix: 'remove the field or extend the schema' }));
    }
  }
  if (raw.schema_version !== REQUEST_SCHEMA_VERSION) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: 'schema_version', cause: `expected ${REQUEST_SCHEMA_VERSION}`, fix: `set schema_version to ${REQUEST_SCHEMA_VERSION}` }));
  }
  if (typeof raw.request_id !== 'string' || raw.request_id.trim() === '') {
    findings.push(finding({ code: 'REQUEST_INVALID', field: 'request_id', cause: 'request_id is empty', fix: 'supply a stable request_id' }));
  }
  if (!Array.isArray(raw.design_changes)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: 'design_changes', cause: 'design_changes must be an array', fix: 'supply an array of design changes' }));
  }
  if (!Array.isArray(raw.packages)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: 'packages', cause: 'packages must be an array', fix: 'supply an array of packages' }));
  }
  if (raw.boundaries !== undefined && !Array.isArray(raw.boundaries)) {
    findings.push(finding({ code: 'REQUEST_INVALID', field: 'boundaries', cause: 'boundaries must be an array', fix: 'supply an array of boundaries' }));
  }
  if (findings.length > 0) return { ok: false, request: null, findings };

  const designChanges = raw.design_changes
    .map((change, index) => validateDesignChange(change, index, findings))
    .filter(Boolean)
    .sort(compareAnchors);

  const names = new Set(knownPackages);
  const paths = new Set();
  const packages = raw.packages
    .map((pkg, index) => validatePackage(pkg, index, findings, names, paths))
    .filter(Boolean)
    .sort((left, right) => left.name.localeCompare(right.name));

  if (packages.length > 0 && designChanges.length === 0) {
    findings.push(finding({
      code: 'PACKAGE_NOT_JUSTIFIED',
      field: 'packages',
      cause: 'packages are requested without a design change that requires them',
      fix: 'add the design change that requires these packages',
    }));
  }
  const knownNames = new Set([...knownPackages, ...packages.map((pkg) => pkg.name)]);
  const justified = new Set(designChanges.flatMap((change) => change.packages ?? []));
  designChanges.forEach((change, index) => {
    (change.packages ?? []).forEach((name, offset) => {
      if (!knownNames.has(name)) {
        findings.push(finding({
          code: 'PACKAGE_REFERENCE_INVALID',
          field: `design_changes[${index}].packages[${offset}]`,
          cause: `${name} is not an existing or requested package`,
          fix: 'name an existing or requested package',
        }));
      }
    });
  });
  packages.forEach((pkg, index) => {
    if (designChanges.length > 0 && !justified.has(pkg.name)) {
      findings.push(finding({
        code: 'PACKAGE_NOT_JUSTIFIED',
        field: `packages[${index}]`,
        cause: `${pkg.name} is not named by any design change`,
        fix: 'add the package name to the design change that requires it',
      }));
    }
  });

  const boundaries = [];
  (raw.boundaries ?? []).forEach((boundary, index) => {
    const field = `boundaries[${index}]`;
    if (!isPlainObject(boundary)) {
      findings.push(finding({ code: 'REQUEST_INVALID', field, cause: 'boundary must be an object', fix: 'use { consumer, provider, connection_kind }' }));
      return;
    }
    if (typeof boundary.consumer !== 'string' || typeof boundary.provider !== 'string') {
      findings.push(finding({ code: 'REQUEST_INVALID', field, cause: 'consumer and provider are required', fix: 'name both packages' }));
    }
    if (boundary.connection_kind !== undefined && !CONNECTION_KINDS.includes(boundary.connection_kind)) {
      findings.push(finding({ code: 'REQUEST_INVALID', field: `${field}.connection_kind`, cause: `unknown connection kind ${String(boundary.connection_kind)}`, fix: `use one of ${CONNECTION_KINDS.join(', ')}` }));
    }
    if (boundary.consumer !== undefined && boundary.consumer === boundary.provider) {
      findings.push(finding({ code: 'REQUEST_INVALID', field, cause: 'a boundary cannot connect a package to itself', fix: 'name a different provider package' }));
    }
    boundaries.push(boundary);
  });
  boundaries.sort((left, right) => (
    String(left.consumer).localeCompare(String(right.consumer))
    || String(left.provider).localeCompare(String(right.provider))
  ));
  validateReferences(packages, boundaries, findings, knownPackages);

  if (findings.length > 0) return { ok: false, request: null, findings };

  return {
    ok: true,
    findings: [],
    request: {
      schema_version: REQUEST_SCHEMA_VERSION,
      request_id: raw.request_id.trim(),
      design_changes: designChanges,
      packages,
      boundaries,
      provenance: raw.provenance ?? {},
    },
  };
}
