/**
 * Expansion request validation.
 *
 * The request is the only authored input of /workspacify-expand. Every field is
 * checked before any file is read for editing, and an unknown field is refused
 * rather than ignored: a silently dropped design instruction would look exactly
 * like an instruction that was applied.
 */

import { sha256Hex } from '../../workspacify-tree/lib/hash.mjs';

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
export const EDIT_MODES = Object.freeze(['append', 'insert_after', 'replace_section']);
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function finding({ code, field, cause, fix }) {
  return { code, field, cause, fix, rerun: 'node .claude/scripts/workspacify-expand/run.mjs plan' };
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
  }
  if (mode === 'replace_section' && !SHA256_PATTERN.test(String(change.expected_section_sha256 ?? ''))) {
    findings.push(finding({
      code: 'REQUEST_INVALID',
      field: `${field}.expected_section_sha256`,
      cause: 'replace_section requires the current section body hash',
      fix: 'set expected_section_sha256 to the current body hash',
    }));
  }
  return { anchor, mode, content: change.content, ...(change.expected_section_sha256 ? { expected_section_sha256: change.expected_section_sha256 } : {}) };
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

  const boundaries = [...(raw.boundaries ?? [])].sort((left, right) => (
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
