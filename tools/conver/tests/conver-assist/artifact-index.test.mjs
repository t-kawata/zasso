// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// PX-505 @verifies C006 C010
//
// Artifact discovery is generic and digest checks are read-only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  checkArtifactLinks,
  findWorkspaceRoot,
  inventoryArtifacts,
} from '../../.claude/scripts/conver/assist/lib/artifact-index.mjs';
import { cleanup, createWorkspace, digestFile, writeContent, writeJson } from './support/workspace.mjs';

test('C006: a fresh artifact link reports no stale link', () => {
  const root = createWorkspace({ artifacts: { 'RFC.md': 'rfc', 'RFC-GRAPH.json': '{"nodes":[]}' } });
  try {
    writeJson(root, 'ASSIST-ARTIFACT-LINKS.json', {
      links: [{
        from: 'RFC.md',
        to: 'RFC-GRAPH.json',
        expectedDigest: digestFile(join(root, 'RFC-GRAPH.json')),
        fix: 'graphify-rfc',
      }],
    });
    const result = checkArtifactLinks(root);
    assert.equal(result.stale.length, 0);
  } finally {
    cleanup(root);
  }
});

test('C006: a changed digest reports one stale link and its fix', () => {
  const root = createWorkspace({ artifacts: { 'RFC.md': 'rfc', 'RFC-GRAPH.json': '{"nodes":[]}' } });
  try {
    writeJson(root, 'ASSIST-ARTIFACT-LINKS.json', {
      links: [{
        from: 'RFC.md',
        to: 'RFC-GRAPH.json',
        expectedDigest: digestFile(join(root, 'RFC-GRAPH.json')),
        fix: 'graphify-rfc',
      }],
    });
    writeContent(root, 'RFC-GRAPH.json', '{"nodes":[{"id":"N1"}]}');
    const result = checkArtifactLinks(root);
    assert.equal(result.stale.length, 1);
    assert.match(result.stale[0].fix, /graphify-rfc/);
    assert.ok(result.stale[0].expected.length > 0);
    assert.notEqual(result.stale[0].expected, result.stale[0].actual);
  } finally {
    cleanup(root);
  }
});

test('C006: no link manifest is advisory and missing targets are named', () => {
  const root = createWorkspace({ artifacts: { 'RFC.md': 'rfc' } });
  try {
    const noManifest = checkArtifactLinks(root);
    assert.equal(noManifest.status, 'no-link-manifest');
    assert.equal(noManifest.stale.length, 0);

    writeJson(root, 'ASSIST-ARTIFACT-LINKS.json', {
      links: [{ from: 'RFC.md', to: 'RFC-GRAPH.json', expectedDigest: '0'.repeat(64), fix: 'graphify-rfc' }],
    });
    const missing = checkArtifactLinks(root);
    assert.equal(missing.missing.length, 1);
    assert.equal(missing.missing[0].to, 'RFC-GRAPH.json');
  } finally {
    cleanup(root);
  }
});

test('C010: workspace discovery and inventory use conventional names only', () => {
  const root = createWorkspace({ artifacts: { 'RFC.md': 'rfc' } });
  try {
    const nested = join(root, 'a', 'b');
    mkdirSync(nested, { recursive: true });
    assert.equal(findWorkspaceRoot(nested), root);
    const inventory = inventoryArtifacts(root);
    assert.ok(inventory.some((entry) => entry.name === 'Tickets.json' && entry.exists));
    assert.ok(inventory.some((entry) => entry.name === 'RFC-GRAPH.json' && entry.exists === false));
  } finally {
    cleanup(root);
  }
});

test('boundary: a malformed link manifest produces a finding, not a crash', () => {
  const root = createWorkspace({ artifacts: { 'RFC.md': 'rfc' } });
  try {
    writeContent(root, 'ASSIST-ARTIFACT-LINKS.json', '{not json');
    const result = checkArtifactLinks(root);
    assert.equal(result.status, 'unreadable-link-manifest');
    assert.ok(result.findings.length > 0);
  } finally {
    cleanup(root);
  }
});
