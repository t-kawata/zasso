// @verifies C001
// @verifies C001/precondition
// @verifies C001/postcondition
// @verifies C001/invariant
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { requestDigest, validateRequest } from '../../../.claude/scripts/workspacify-expand/lib/request.mjs';
import { makeRequest } from '../helpers/fixtures.mjs';

test('C001 accepts a valid request and sorts design changes and packages deterministically', () => {
  const request = makeRequest({
    design_changes: [
      { anchor: '2. Interfaces', mode: 'append', content: 'B\n', packages: ['demo-alpha', 'demo-zeta'] },
      { anchor: '1. Overview', mode: 'insert_after', content: 'A\n' },
    ],
    packages: [
      { name: 'demo-zeta', path: 'crates/demo-zeta' },
      { name: 'demo-alpha', path: 'crates/demo-alpha' },
    ],
  });
  const result = validateRequest(request);
  assert.equal(result.ok, true);
  assert.deepEqual(result.request.design_changes.map((change) => change.anchor), ['1. Overview', '2. Interfaces']);
  assert.deepEqual(result.request.packages.map((pkg) => pkg.name), ['demo-alpha', 'demo-zeta']);
});

test('C001 refuses an unknown top-level field with a field-level fix', () => {
  const result = validateRequest({ ...makeRequest(), colour: 'red' });
  assert.equal(result.ok, false);
  const finding = result.findings.find((entry) => entry.field === 'colour');
  assert.equal(finding.code, 'REQUEST_INVALID');
  assert.match(finding.fix, /remove the field or extend the schema/);
});

test('C001 reports a dangling package reference instead of ignoring it', () => {
  const result = validateRequest(makeRequest({
    boundaries: [{
      consumer: 'demo-observer',
      provider: 'demo-missing',
      connection_kind: 'typed_protocol_input',
      reason_code: 'operation-envelope',
    }],
  }));
  assert.equal(result.ok, false);
  const finding = result.findings.find((entry) => entry.field === 'boundaries[0].provider');
  assert.equal(finding.code, 'PACKAGE_REFERENCE_INVALID');
  assert.match(finding.fix, /name an existing or requested package/);
});

test('C001 refuses duplicate package names and paths', () => {
  const result = validateRequest(makeRequest({
    packages: [
      { name: 'demo-observer', path: 'crates/demo-observer' },
      { name: 'demo-observer', path: 'crates/demo-other' },
    ],
  }));
  assert.equal(result.ok, false);
  assert.equal(result.findings[0].code, 'PACKAGE_REFERENCE_INVALID');
  assert.match(result.findings[0].fix, /rename or add the missing package/);
});

test('C001 replace_section requires an expected section hash', () => {
  const result = validateRequest(makeRequest({
    design_changes: [{ anchor: '2. Interfaces', mode: 'replace_section', content: 'Replacement\n' }],
  }));
  assert.equal(result.ok, false);
  assert.equal(result.findings[0].code, 'REQUEST_INVALID');
  assert.equal(result.findings[0].field, 'design_changes[0].expected_section_sha256');
  assert.match(result.findings[0].fix, /set expected_section_sha256/);
});

test('C001 requestDigest is stable across object key order', () => {
  const first = { schema_version: 1, request_id: 'r1', design_changes: [], packages: [], provenance: { ticket: 'PX-463' } };
  const second = { provenance: { ticket: 'PX-463' }, packages: [], design_changes: [], request_id: 'r1', schema_version: 1 };
  assert.equal(requestDigest(first), requestDigest(second));
});

test('C001 refuses an unsafe or root package path with the exact field', () => {
  for (const path of ['../escape', '/abs/path', 'crates\\demo', 'crates//demo', '.']) {
    const result = validateRequest(makeRequest({
      packages: [{ name: 'demo-observer', path }],
    }));
    assert.equal(result.ok, false, path);
    const finding = result.findings.find((entry) => entry.field === 'packages[0].path');
    assert.equal(finding.code, 'PACKAGE_PATH_UNSAFE', path);
    assert.match(finding.fix, /workspace-relative/, path);
  }
});

test('C001 refuses an unknown layer or kind', () => {
  const layer = validateRequest(makeRequest({
    packages: [{ name: 'demo-observer', path: 'crates/demo-observer', layer: 'nowhere' }],
  }));
  assert.equal(layer.ok, false);
  assert.equal(layer.findings[0].code, 'REQUEST_INVALID');
  assert.equal(layer.findings[0].field, 'packages[0].layer');

  const kind = validateRequest(makeRequest({
    packages: [{ name: 'demo-observer', path: 'crates/demo-observer', kind: 'service' }],
  }));
  assert.equal(kind.ok, false);
  assert.equal(kind.findings[0].field, 'packages[0].kind');
});

test('C001 refuses an unknown connection kind and a self boundary', () => {
  const connection = validateRequest(makeRequest({
    packages: [{
      name: 'demo-observer',
      path: 'crates/demo-observer',
      consumes: [{ to: 'demo-core', connection_kind: 'telepathy', reason_code: 'operation-envelope' }],
    }],
  }));
  assert.equal(connection.ok, false);
  assert.equal(connection.findings[0].field, 'packages[0].consumes[0].connection_kind');

  const self = validateRequest(makeRequest({
    boundaries: [{
      consumer: 'demo-observer',
      provider: 'demo-observer',
      connection_kind: 'typed_protocol_input',
      reason_code: 'operation-envelope',
    }],
  }));
  assert.equal(self.ok, false);
  assert.equal(self.findings[0].code, 'REQUEST_INVALID');
  assert.equal(self.findings[0].field, 'boundaries[0]');
});

test('C001 refuses empty design content and packages without a design change', () => {
  const empty = validateRequest(makeRequest({
    design_changes: [{ anchor: '2. Interfaces', mode: 'append', content: '   \n', packages: ['demo-observer'] }],
  }));
  assert.equal(empty.ok, false);
  assert.equal(empty.findings[0].field, 'design_changes[0].content');

  const unjustified = validateRequest(makeRequest({
    design_changes: [],
    packages: [{ name: 'demo-observer', path: 'crates/demo-observer' }],
  }));
  assert.equal(unjustified.ok, false);
  assert.equal(unjustified.findings[0].code, 'PACKAGE_NOT_JUSTIFIED');
  assert.equal(unjustified.findings[0].field, 'packages');
});

test('C001 create_section requires a heading and a level in range', () => {
  const missing = validateRequest(makeRequest({
    design_changes: [{ anchor: '2. Interfaces', mode: 'create_section', content: 'body\n', packages: ['demo-observer'] }],
  }));
  assert.equal(missing.ok, false);
  assert.equal(missing.findings[0].field, 'design_changes[0].heading');

  const level = validateRequest(makeRequest({
    design_changes: [{ anchor: '2. Interfaces', mode: 'create_section', heading: '2.2 X', level: 9, content: 'body\n', packages: ['demo-observer'] }],
  }));
  assert.equal(level.ok, false);
  assert.equal(level.findings[0].field, 'design_changes[0].level');

  const ok = validateRequest(makeRequest({
    design_changes: [{ anchor: '2. Interfaces', mode: 'create_section', heading: '2.2 X', level: 3, content: 'body\n', packages: ['demo-observer'] }],
  }));
  assert.equal(ok.ok, true);
  assert.equal(ok.request.design_changes[0].heading, '2.2 X');
  assert.equal(ok.request.design_changes[0].level, 3);
});

test('C001 every requested package must be named by a design change', () => {
  const result = validateRequest(makeRequest({
    design_changes: [{ anchor: '2. Interfaces', mode: 'append', content: 'Observer only.\n', packages: ['demo-observer'] }],
    packages: [
      { name: 'demo-observer', path: 'crates/demo-observer' },
      { name: 'demo-extra', path: 'crates/demo-extra' },
    ],
  }));
  assert.equal(result.ok, false);
  const finding = result.findings.find((entry) => entry.code === 'PACKAGE_NOT_JUSTIFIED' && entry.cause.includes('demo-extra'));
  assert.equal(finding.field, 'packages[0]');
  assert.match(finding.fix, /design change that requires it/);
});
