#!/usr/bin/env node
// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
/**
 * /workspacify-expand — safe design extension.
 *
 * status:   report the subject, drift and the last readiness receipt.
 * plan:     validate the request, edit the specification, derive packages and
 *           prove the downstream chain without writing.
 * apply:    the same, then commit the specification, manifest, decisions,
 *           extension plan and readiness receipt through one transaction.
 * preflight: prove the downstream chain for the current workspace and exit.
 * material: resolve supplied material files/directories and hash them; read-only.
 *
 * The request file and every artifact name are fixed. Material arguments are
 * evidence for the authored request, never a selector for the subject.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizeTextBytes } from '../workspacify-tree/lib/normalization.mjs';
import { buildDerivedExtensionPlan } from './lib/package-derivation.mjs';
import { createReadinessSandbox, proveDownstreamReadiness, renderReadinessReport } from './lib/downstream-readiness.mjs';
import { resolveMaterials } from './lib/material.mjs';
import { checkNewPackagePaths } from './lib/package-paths.mjs';
import { relinkExtendedManifest } from './lib/relink.mjs';
import { REQUEST_FILE, requestDigest, validateRequest } from './lib/request.mjs';
import { planSpecEdits, verifyEditedSpec } from './lib/spec-editor.mjs';
import { ensureSeedDecisions } from './lib/stage-two-adapter.mjs';
import { mergeTreeExtensionDecisions } from './lib/stage-one-adapter.mjs';
import { inferProjectPrefix } from './lib/policy.mjs';
import { checkDrift, findWorkspaceRoot } from './lib/subject.mjs';
import { acquireWorkspaceLock, readJournal, releaseWorkspaceLock, startExtensionTransaction } from './lib/transaction.mjs';

const MANIFEST_FILE = 'WORKSPACIFY-TREE-MANIFEST.json';
const SYSTEM_DESIGN_FILE = 'SYSTEM-DESIGN.md';
const ALLOCATE_DECISIONS_FILE = 'workspacify/allocate/DECISIONS.json';
const TREE_DECISIONS_FILE = 'workspacify/tree/DECISIONS.json';
const EXTENSION_PLAN_FILE = 'workspacify/expand/EXTENSION-PLAN.json';
const READINESS_FILE = 'workspacify/expand/READINESS.json';

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function refusal({ code, file = null, cause, fix, findings = [] }) {
  return { ok: false, status: 'REFUSED', code, file, cause, fix, findings };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function loadJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function loadDecisions(root) {
  const decisionsPath = join(root, ALLOCATE_DECISIONS_FILE);
  if (!existsSync(decisionsPath)) return { seeds: [], semantic_review: {} };
  return loadJson(decisionsPath);
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function previouslyApplied(manifest, requestId) {
  return (manifest.extension_provenance?.applied_requests ?? [])
    .find((entry) => entry.request_id === requestId) ?? null;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function writePlanSummary({ request, digest, derived, specEdit }) {
  return {
    request_id: request.request_id,
    request_digest: digest,
    spec_edits: specEdit.edits.map((edit) => ({
      anchor: edit.anchor,
      mode: edit.mode,
      startOffset: edit.startOffset,
      endOffset: edit.endOffset,
      insertedCharacters: edit.insertedText.length,
    })),
    new_package_ids: derived.newPackageIds,
    boundaries: derived.derivedBoundaries,
  };
}

/**
 * Run one expansion mode.
 *
 * @param {{ workspaceRoot?: string, mode?: 'status'|'plan'|'apply'|'preflight',
 *   probes?: object, maxIterations?: number, failAt?: number }} [options]
 */
export function applyExpansion(options = {}) {
  const {
    workspaceRoot = process.cwd(),
    mode = 'apply',
    probes = null,
    readinessProbes = null,
    maxIterations = 3,
    failAt = -1,
  } = options;
  const activeProbes = probes ?? readinessProbes;
  const root = findWorkspaceRoot(workspaceRoot);
  const manifestPath = join(root, MANIFEST_FILE);
  const manifest = loadJson(manifestPath);
  const drift = checkDrift({ manifest });
  if (!drift.ok) {
    return refusal({
      code: 'DRIFT_REFUSED',
      file: manifestPath,
      cause: JSON.stringify(drift.findings),
      fix: 'repair the manifest self-hash or the chain before expanding',
    });
  }
  const requestPath = join(root, REQUEST_FILE);
  if (!existsSync(requestPath)) {
    return refusal({
      code: 'REQUEST_MISSING',
      file: requestPath,
      cause: 'workspacify/expand/REQUEST.json is absent',
      fix: 'author the expansion request at the fixed path',
    });
  }
  const rawRequest = loadJson(requestPath);
  const rawDigest = requestDigest(rawRequest);
  if (typeof rawRequest.request_id === 'string') {
    const applied = previouslyApplied(manifest, rawRequest.request_id);
    if (applied && applied.digest === rawDigest) {
      return {
        ok: true,
        status: 'PASS_NOOP',
        request: rawRequest,
        requestDigest: rawDigest,
        newPackageIds: [],
        readiness: null,
      };
    }
    if (applied) {
      return refusal({
        code: 'REQUEST_ID_REUSED',
        file: requestPath,
        cause: `request_id ${rawRequest.request_id} was already applied with different content`,
        fix: 'use a new request_id for a different request',
      });
    }
  }
  const validated = validateRequest(rawRequest, {
    knownPackages: (manifest.workspace?.packages ?? []).map((pkg) => pkg.name),
  });
  if (!validated.ok) {
    return { ok: false, status: 'REFUSED', code: 'REQUEST_INVALID', findings: validated.findings };
  }
  const request = validated.request;
  const digest = rawDigest;
  const specPath = join(root, SYSTEM_DESIGN_FILE);
  const specEdit = planSpecEdits({ sourceText: readFileSync(specPath, 'utf8'), designChanges: request.design_changes });
  if (!specEdit.ok) {
    return { ok: false, status: 'REFUSED', code: specEdit.findings[0]?.code ?? 'SPEC_EDIT_FAILED', findings: specEdit.findings };
  }
  const verified = verifyEditedSpec({
    originalText: readFileSync(specPath, 'utf8'),
    editedText: specEdit.editedText,
    edits: specEdit.edits,
  });
  if (!verified.ok) {
    return { ok: false, status: 'REFUSED', code: 'EDIT_RECONSTRUCTION_MISMATCH', findings: verified.findings };
  }

  const prefix = inferProjectPrefix(manifest.workspace?.packages ?? []);
  const derived = buildDerivedExtensionPlan({ manifest, request, prefix });
  if (!derived.ok) {
    return { ok: false, status: 'REFUSED', code: derived.findings[0]?.code ?? 'DERIVATION_FAILED', findings: derived.findings };
  }
  const livePaths = checkNewPackagePaths({ root, packages: derived.additions ?? [] });
  if (!livePaths.ok) {
    return { ok: false, status: 'REFUSED', code: livePaths.findings[0]?.code ?? 'PACKAGE_PATH_INVALID', findings: livePaths.findings };
  }

  const decisions = loadDecisions(root);
  ensureSeedDecisions({ manifest: derived.manifest, decisions, prefix });
  decisions.semantic_review = {
    ...(decisions.semantic_review ?? {}),
    status: 'APPROVED',
    statement: 'expansion request applied; seeds and contracts generated; downstream readiness proven',
    approver: 'ai-session',
  };
  const treeDecisionsPath = join(root, TREE_DECISIONS_FILE);
  const treeDecisions = existsSync(treeDecisionsPath) ? loadJson(treeDecisionsPath) : null;
  if (treeDecisions) mergeTreeExtensionDecisions({ decisions: treeDecisions, plan: derived });

  const editedBytes = normalizeTextBytes(Buffer.from(specEdit.editedText)).bytes;
  let relinked;
  try {
    relinked = relinkExtendedManifest({
      manifest: derived.manifest,
      specBytes: editedBytes,
      previousManifestHash: manifest.integrity?.manifest_hash,
      changed: true,
      appliedRequest: { request_id: request.request_id, digest },
    });
  } catch (error) {
    return refusal({
      code: 'LINEAGE_MISSING',
      file: manifestPath,
      cause: error instanceof Error ? error.message : String(error),
      fix: 'restore integrity.manifest_hash before expanding',
    });
  }

  const existingPackagePaths = (manifest.workspace?.packages ?? [])
    .map((pkg) => pkg.path)
    .filter((packagePath) => (
      typeof packagePath === 'string'
      && packagePath !== ''
      && packagePath !== '.'
      && existsSync(join(root, packagePath))
    ));
  const sandbox = activeProbes
    ? null
    : createReadinessSandbox({
      specText: specEdit.editedText,
      manifest: relinked.manifest,
      decisions,
      existingPackagePaths,
      treeDecisions,
    });
  let readiness;
  let seedWrites = [];
  let sandboxPackageIds = null;
  try {
    readiness = proveDownstreamReadiness({
      workspaceRoot: root,
      manifest: relinked.manifest,
      request,
      probes: activeProbes,
      maxIterations,
      sandbox,
    });
    if (sandbox?.ok) {
      const sandboxManifest = JSON.parse(readFileSync(join(sandbox.root, MANIFEST_FILE), 'utf8'));
      sandboxPackageIds = (sandboxManifest.workspace?.packages ?? []).map((pkg) => pkg.id).sort();
      seedWrites = sandbox.seeds.map((seedPath) => ({
        path: relative(sandbox.root, seedPath),
        content: readFileSync(seedPath, 'utf8'),
      }));
      const allocateManifest = join(sandbox.root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json');
      if (existsSync(allocateManifest)) {
        seedWrites.push({
          path: 'WORKSPACIFY-ALLOCATE-MANIFEST.json',
          content: readFileSync(allocateManifest, 'utf8'),
        });
      }
    }
  } finally {
    sandbox?.cleanup();
  }
  if (!readiness.ok) {
    return { ok: false, status: 'READINESS_BLOCKED', readiness, rows: readiness.rows };
  }
  if (sandboxPackageIds) {
    const liveIds = (relinked.manifest.workspace?.packages ?? []).map((pkg) => pkg.id).sort();
    if (sandboxPackageIds.length !== liveIds.length || sandboxPackageIds.some((id, index) => id !== liveIds[index])) {
      return refusal({
        code: 'SANDBOX_SELF_HEAL_DIVERGED',
        file: manifestPath,
        cause: 'the allocate sandbox added packages the manifest does not carry',
        fix: 'run /workspacify-tree and /workspacify-allocate until the mandatory roles are complete, then rerun expand',
      });
    }
  }
  if (mode === 'plan' || mode === 'preflight') {
    return {
      ok: true,
      mode,
      status: 'READY',
      request,
      requestDigest: digest,
      specEdit,
      derived,
      manifest: relinked.manifest,
      readiness,
    };
  }

  const writes = [
    { path: SYSTEM_DESIGN_FILE, content: specEdit.editedText },
    { path: MANIFEST_FILE, content: `${JSON.stringify(relinked.manifest, null, 2)}\n` },
    { path: ALLOCATE_DECISIONS_FILE, content: `${JSON.stringify(decisions, null, 2)}\n` },
    ...(treeDecisions ? [{ path: TREE_DECISIONS_FILE, content: `${JSON.stringify(treeDecisions, null, 2)}\n` }] : []),
    ...seedWrites,
    { path: EXTENSION_PLAN_FILE, content: `${JSON.stringify(writePlanSummary({ request, digest, derived, specEdit }), null, 2)}\n` },
    { path: READINESS_FILE, content: `${JSON.stringify({ ok: readiness.ok, rows: readiness.rows, selfHealIterations: readiness.selfHealIterations }, null, 2)}\n` },
  ];
  const lock = acquireWorkspaceLock(root, digest);
  try {
    const transaction = startExtensionTransaction({ workspaceRoot: root, plan: { planHash: digest, writes } });
    transaction.apply({ failAt });
  } finally {
    releaseWorkspaceLock(root, lock);
  }

  return {
    ok: true,
    status: 'APPLIED',
    request,
    requestDigest: digest,
    specEdit,
    derived,
    manifest: relinked.manifest,
    readiness,
    seedWriteCount: seedWrites.length,
    journal: readJournal(root),
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function buildMaterialBases(invocationDir) {
  const bases = [{ name: 'invocation', dir: invocationDir }];
  try {
    bases.push({ name: 'subject', dir: findWorkspaceRoot(invocationDir) });
  } catch {
    // No subject root above the invocation: the material set is still readable.
  }
  const git = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: invocationDir, encoding: 'utf8' });
  if (git.status === 0 && git.stdout.trim() !== '') {
    bases.push({ name: 'repo', dir: git.stdout.trim() });
  }
  return bases.filter((base, index) => (
    bases.findIndex((other) => resolve(other.dir) === resolve(base.dir)) === index
  ));
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function commandMaterial() {
  const result = resolveMaterials({
    materialArgs: process.argv.slice(3),
    bases: buildMaterialBases(process.cwd()),
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exit(1);
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function commandStatus() {
  const root = findWorkspaceRoot(process.cwd());
  const manifestPath = join(root, MANIFEST_FILE);
  const manifest = loadJson(manifestPath);
  const readinessPath = join(root, READINESS_FILE);
  const summary = {
    workspaceRoot: root,
    manifestHash: manifest.integrity?.manifest_hash ?? null,
    packageCount: (manifest.workspace?.packages ?? []).length,
    appliedRequests: manifest.extension_provenance?.applied_requests ?? [],
    readiness: existsSync(readinessPath) ? loadJson(readinessPath) : null,
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function commandPreflight() {
  const result = applyExpansion({ mode: 'preflight' });
  process.stdout.write(renderReadinessReport(result.readiness ?? { rows: result.rows ?? [] }));
  if (!result.ok) {
    process.stderr.write(`${JSON.stringify({ ok: false, status: result.status, rows: result.rows ?? result.readiness?.rows ?? [] }, null, 2)}\n`);
    process.exit(1);
  }
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function main() {
  const subcommand = process.argv[2];
  if (subcommand !== 'material' && process.argv.length > 3) {
    process.stderr.write('only the material subcommand accepts arguments\n');
    process.exit(2);
  }
  if (subcommand === 'status') return commandStatus();
  if (subcommand === 'material') return commandMaterial();
  if (subcommand === 'preflight') return commandPreflight();
  if (subcommand === 'plan' || subcommand === 'apply') {
    const result = applyExpansion({ mode: subcommand });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (!result.ok) process.exit(1);
    return;
  }
  process.stderr.write('usage: run.mjs <status|plan|apply|preflight|material> [material paths...]\n');
  process.exit(2);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
