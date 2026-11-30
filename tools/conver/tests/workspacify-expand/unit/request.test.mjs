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
      { anchor: '2. Interfaces', mode: 'append', content: 'B\n' },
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
