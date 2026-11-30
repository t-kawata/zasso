import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const PREFIX = 'doors';
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.

export function makePackage(id, name, overrides = {}) {
  return {
    id,
    name,
    path: overrides.path ?? `crates/${name}`,
    layer: overrides.layer ?? 'adapters',
    kind: overrides.kind ?? 'adapter',
    responsibilities: overrides.responsibilities ?? [`own the ${name} interface behavior`],
    seed_required: overrides.seed_required ?? true,
    owns: overrides.owns ?? {},
  };
}

export function makeManifest(packages = []) {
  return {
    artifact_kind: 'workspacify-tree-manifest',
    schema_version: '1.0.0',
    status: 'COMPLETE',
    input: { source_hash: 'a'.repeat(64), spec_path: 'SYSTEM-DESIGN.md' },
    workspace: {
      packages,
      tree: [{
        name: 'crates',
        path: 'crates',
        kind: 'dir',
        children: packages.map((pkg) => ({ name: pkg.name, path: pkg.path, kind: 'dir', children: [] })),
      }],
      ownership: { entries: [] },
    },
    dependencies: {
      boundaries: [],
      dag: {
        implementation_order: {
          serial: packages.map((pkg) => pkg.id),
          levels: [packages.map((pkg) => pkg.id)],
        },
      },
    },
    integrity: { manifest_hash: '' },
  };
}

export function makeWorkspace({ packages = [], prefix = PREFIX } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-'));
  mkdirSync(join(root, 'crates'), { recursive: true });
  for (const pkg of packages) {
    mkdirSync(join(root, pkg.path), { recursive: true });
  }
  const manifest = makeManifest(packages);
  writeFileSync(join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(root, 'SYSTEM-DESIGN.md'), '# Spec\n\n## Interfaces\n\nInterface requirements.\n');
  return { root, manifest, prefix };
}

/** A small ATX specification with unique, numbered heading paths. */
export function makeSpec() {
  return [
    '# Demo System',
    '',
    '## 1. Overview',
    '',
    'Initial overview.',
    '',
    '## 2. Interfaces',
    '',
    'Interface requirements.',
    '',
    '### 2.1 Transport',
    '',
    'Transport text.',
    '',
    '## 3. Data',
    '',
    'Data text.',
    '',
  ].join('\n');
}

/** A valid expansion request used by unit and integration tests. */
export function makeRequest(overrides = {}) {
  return {
    schema_version: 1,
    request_id: overrides.request_id ?? 'req-test-001',
    design_changes: overrides.design_changes ?? [
      { anchor: '2. Interfaces', mode: 'append', content: 'New interface requirement.\n' },
    ],
    packages: overrides.packages ?? [
      { name: 'demo-observer', path: 'crates/demo-observer', kind: 'adapter', layer: 'adapters' },
    ],
    boundaries: overrides.boundaries ?? [],
    provenance: overrides.provenance ?? { ticket: 'PX-463', source: 'test' },
  };
}

/** Probe map that reports every downstream command ready. */
export function readyProbes() {
  const ready = (command) => () => ({ ok: true, exitCode: 0, evidence: `${command}:stub` });
  return {
    allocate: ready('allocate'),
    educeSequences: ready('educe-sequences'),
    explainSeed: ready('explain-seed'),
    grill: ready('grill-me-for-rfc'),
    smooth: ready('smooth-sequences'),
    graphify: ready('graphify-rfc'),
    boundify: ready('boundify-graph'),
    split: ready('split-to-tickets'),
  };
}

export function completePackages(prefix = PREFIX) {
  return ['core', 'operation', 'rest', 'websocket', 'cli', 'grpc', 'mcp', 'a2a', 'conformance']
    .map((role, index) => makePackage(
      `pkg-${String(index + 1).padStart(4, '0')}`,
      `${prefix}-${role}`,
      role === 'core' || role === 'operation'
        ? { layer: 'core', kind: 'production-library' }
        : role === 'conformance'
          ? { layer: 'conformance', kind: 'conformance' }
          : { layer: 'adapters', kind: 'adapter' },
    ));
}
