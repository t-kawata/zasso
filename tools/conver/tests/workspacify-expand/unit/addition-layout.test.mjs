// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
// @verifies C005
//
// An added package must join the directory family its peers already use. The
// rule is generic: the deepest existing sibling parent wins; a flat workspace
// stays flat.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveAdditionPath,
} from '../../../.claude/scripts/workspacify-expand/lib/addition-layout.mjs';

test('C005 a grouped interface workspace keeps new transports in the group', () => {
  const placement = resolveAdditionPath({
    packages: [
      { id: 'pkg-0001', name: 'gaia-rest', path: 'crates/interfaces/gaia-rest', layer: 'interfaces' },
      { id: 'pkg-0002', name: 'gaia-websocket', path: 'crates/interfaces/gaia-websocket', layer: 'interfaces' },
      { id: 'pkg-0003', name: 'gaia-cli', path: 'crates/interfaces/gaia-cli', layer: 'interfaces' },
      { id: 'pkg-0004', name: 'gaia-grpc', path: 'crates/gaia-grpc', layer: 'adapters' },
    ],
    family: 'transport',
  });
  assert.equal(placement.directory, 'crates/interfaces');
  assert.equal(placement.layer, 'interfaces');
});

test('C005 a transports workspace keeps new transports in transports', () => {
  const placement = resolveAdditionPath({
    packages: [
      { id: 'pkg-0001', name: 'crystal-rest', path: 'crates/transports/crystal-rest', layer: 'adapters' },
      { id: 'pkg-0002', name: 'crystal-grpc', path: 'crates/transports/crystal-grpc', layer: 'adapters' },
      { id: 'pkg-0003', name: 'crystal-mcp', path: 'crates/crystal-mcp', layer: 'adapters' },
    ],
    family: 'transport',
  });
  assert.equal(placement.directory, 'crates/transports');
  assert.equal(placement.layer, 'adapters');
});

test('C005 a flat workspace stays flat', () => {
  const placement = resolveAdditionPath({
    packages: [
      { id: 'pkg-0001', name: 'doors-rest', path: 'crates/doors-rest', layer: 'adapters' },
      { id: 'pkg-0002', name: 'doors-grpc', path: 'crates/doors-grpc', layer: 'adapters' },
    ],
    family: 'transport',
  });
  assert.equal(placement.directory, 'crates');
  assert.equal(placement.layer, 'adapters');
});

test('C005 persistence follows the existing backend family', () => {
  const placement = resolveAdditionPath({
    packages: [
      { id: 'pkg-0001', name: 'gaia-store-memory', path: 'crates/adapters/storage/gaia-store-memory', layer: 'adapters' },
    ],
    family: 'persistence',
  });
  assert.equal(placement.directory, 'crates/adapters/storage');
  assert.equal(placement.layer, 'adapters');
});

test('C005 persistence falls back to storage when an adapters directory exists', () => {
  const placement = resolveAdditionPath({
    packages: [
      { id: 'pkg-0001', name: 'crystal-adapter-clock', path: 'crates/adapters/crystal-adapter-clock', layer: 'adapters' },
    ],
    family: 'persistence',
  });
  assert.equal(placement.directory, 'crates/adapters/storage');
});

test('C005 persistence stays at the root without an adapters directory', () => {
  const placement = resolveAdditionPath({
    packages: [
      { id: 'pkg-0001', name: 'doors-core', path: 'crates/doors-core', layer: 'core' },
    ],
    family: 'persistence',
  });
  assert.equal(placement.directory, 'crates');
});
