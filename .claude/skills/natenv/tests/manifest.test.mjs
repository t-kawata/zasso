import assert from 'node:assert/strict';
import test from 'node:test';
import {
  renderAutoinstall,
  renderMatrix,
  renderNamespaceArgs,
  renderNetplan,
  renderRouteArgs,
  renderServiceConfig,
  validateManifest,
} from '../scripts/manifest.mjs';
import { validManifest } from './support.mjs';

test('a valid manifest passes validation', () => {
  assert.equal(validateManifest(validManifest()).ok, true);
});

test('duplicate aliases and overlapping tunnels are refused', () => {
  const duplicate = validManifest();
  duplicate.clients[1].source = duplicate.clients[0].source;
  assert.equal(validateManifest(duplicate).ok, false);

  const overlap = validManifest();
  overlap.clients[1].tunnel = overlap.clients[0].tunnel;
  assert.equal(validateManifest(overlap).ok, false);
});

test('OOB experimental use is refused', () => {
  const manifest = validManifest();
  manifest.clients[0].route = '192.168.83.0/24';
  assert.equal(validateManifest(manifest).ok, false);
});

test('a client without a route, namespace, or service address is refused', () => {
  const noRoute = validManifest();
  delete noRoute.clients[0].route;
  assert.equal(validateManifest(noRoute).ok, false);

  const noNamespace = validManifest();
  delete noNamespace.clients[0].namespace;
  assert.equal(validateManifest(noNamespace).ok, false);

  const noAddress = validManifest();
  delete noAddress.services[0].address;
  assert.equal(validateManifest(noAddress).ok, false);
});

test('a matrix without a runner is refused', () => {
  const manifest = validManifest();
  manifest.acceptance = {};
  assert.equal(validateManifest(manifest).ok, false);
});

test('rendering is deterministic and carries the manifest facts', () => {
  const manifest = validManifest();
  assert.equal(renderAutoinstall(manifest), renderAutoinstall(manifest));
  assert.match(renderAutoinstall(manifest), /192\.168\.83\.20/);
  assert.match(renderNetplan(manifest), /192\.168\.83\.20/);
  assert.deepEqual(renderNamespaceArgs(manifest, 'A'), [
    '--client', 'a', '--source', '192.168.83.10', '--tunnel', '10.78.1.0/24',
    '--wan-ip', '10.77.0.2', '--wan-peer', '10.77.0.100', '--profile', 'single',
  ]);
  assert.deepEqual(renderRouteArgs(manifest, 'windows-arm64'), ['10.77.0.0/16']);
  assert.match(renderServiceConfig(manifest, 'p2p'), /10\.77\.0\.50/);
  assert.equal(renderMatrix(manifest), renderMatrix(manifest));
});
