'use strict';

/**
 * Minimal conver-workspace fixture for crystalize-readme tests.
 *
 * The scripts stamp every README they write through gen-license.cjs, which
 * requires a license root and valid license artifacts. Current assets keep the
 * fixture fast by avoiding a canvas render on every test file.
 */

const fs = require('node:fs');
const path = require('node:path');

const { NOTICE_TEXT } = require('../../../.claude/scripts/conver/gen-license.cjs');

const MINIMAL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64',
);

function writeLicenseRootFixture(root) {
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(
    path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'),
    `${JSON.stringify({ status: 'COMPLETE', workspace: { packages: [] } }, null, 2)}\n`,
    'utf8',
  );
  fs.writeFileSync(path.join(root, 'LICENSE.gif'), MINIMAL_GIF);
  fs.writeFileSync(path.join(root, 'LICENSE.txt'), `${NOTICE_TEXT}\n`, 'utf8');
}

module.exports = { MINIMAL_GIF, writeLicenseRootFixture };
