'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  NOTICE_TEXT,
  findLicenseRoot,
  stampLicenseOnReadme,
  upsertLicenseHeader,
  updateWorkspaceReadmes,
} = require('../../.claude/scripts/conver/gen-license.cjs');

const MINIMAL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64',
);

function writeLicenseAssets(root) {
  fs.writeFileSync(path.join(root, 'LICENSE.gif'), MINIMAL_GIF);
  fs.writeFileSync(path.join(root, 'LICENSE.txt'), `${NOTICE_TEXT}\n`);
}

const GIF_ALT = 'PROPRIETARY & CONFIDENTIAL — ALL RIGHTS RESERVED';

function rootHeader(gifHref = './LICENSE.gif', txtHref = './LICENSE.txt') {
  return [
    `![${GIF_ALT}](${gifHref})`,
    '',
    `[LICENSE.txt](${txtHref})`,
  ].join('\n');
}

function makeWorkspace(packages, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-license-'));
  const tree = {
    status: 'COMPLETE',
    workspace: { packages },
  };
  fs.writeFileSync(
    path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'),
    `${JSON.stringify(tree, null, 2)}\n`,
  );
  fs.writeFileSync(path.join(root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json'), '{"status":"COMPLETE"}\n');
  fs.writeFileSync(path.join(root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json'), '{"implementationOrder":{"levels":[]}}\n');
  for (const [relativePath, content] of Object.entries(files)) {
    const file = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  }
  return root;
}

describe('upsertLicenseHeader', () => {
  it('prepends the banner and link above existing content', () => {
    const input = '# Title\n\nBody text.\n';
    const { content, changed } = upsertLicenseHeader(input, {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    assert.equal(changed, true);
    assert.equal(content, `${rootHeader()}\n\n# Title\n\nBody text.\n`);
  });

  it('uses the supplied relative links for package READMEs', () => {
    const { content } = upsertLicenseHeader('# Package\n', {
      gifHref: '../../../LICENSE.gif',
      txtHref: '../../../LICENSE.txt',
    });
    assert.equal(
      content,
      `${rootHeader('../../../LICENSE.gif', '../../../LICENSE.txt')}\n\n# Package\n`,
    );
  });

  it('is idempotent when the expected header is already at the top', () => {
    const first = upsertLicenseHeader('# Title\n', {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    const second = upsertLicenseHeader(first.content, {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    assert.equal(second.changed, false);
    assert.equal(second.content, first.content);
  });

  it('replaces a stale header with different relative links', () => {
    const stale = `${rootHeader()}\n\n# Package\n\nBody.\n`;
    const { content, changed } = upsertLicenseHeader(stale, {
      gifHref: '../LICENSE.gif',
      txtHref: '../LICENSE.txt',
    });
    assert.equal(changed, true);
    assert.equal(
      content,
      `${rootHeader('../LICENSE.gif', '../LICENSE.txt')}\n\n# Package\n\nBody.\n`,
    );
  });

  it('removes a partial header and inserts the full pair once', () => {
    const partial = `![${GIF_ALT}](./LICENSE.gif)\n\n# Title\n`;
    const { content } = upsertLicenseHeader(partial, {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    assert.equal(content, `${rootHeader()}\n\n# Title\n`);
  });

  it('normalizes a reversed header into image then link order', () => {
    const reversed = `[LICENSE.txt](./LICENSE.txt)\n\n![${GIF_ALT}](./LICENSE.gif)\n\n# Title\n`;
    const { content } = upsertLicenseHeader(reversed, {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    assert.equal(content, `${rootHeader()}\n\n# Title\n`);
  });

  it('preserves BOM and CRLF line endings', () => {
    const input = '﻿# Title\r\n\r\nBody.\r\n';
    const { content } = upsertLicenseHeader(input, {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    assert.ok(content.startsWith('﻿'));
    assert.equal(
      content,
      `﻿${rootHeader().replace(/\n/g, '\r\n')}\r\n\r\n# Title\r\n\r\nBody.\r\n`,
    );
  });

  it('creates the header when the existing file is empty', () => {
    const { content } = upsertLicenseHeader('', {
      gifHref: './LICENSE.gif',
      txtHref: './LICENSE.txt',
    });
    assert.equal(content, `${rootHeader()}\n`);
  });
});

describe('findLicenseRoot', () => {
  it('finds the conver workspace root from a nested package directory', () => {
    const root = makeWorkspace(
      [{ id: 'pkg-0001', name: 'alpha', path: 'packages/alpha' }],
      { 'packages/alpha/README.md': '# Alpha\n' },
    );
    try {
      assert.equal(findLicenseRoot(path.join(root, 'packages/alpha')), root);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('falls back to a directory carrying the conver harness', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-license-harness-'));
    try {
      const nested = path.join(root, 'packages/alpha');
      fs.mkdirSync(path.join(root, '.claude/scripts/conver'), { recursive: true });
      fs.mkdirSync(nested, { recursive: true });
      fs.writeFileSync(path.join(root, '.claude/scripts/conver/gen-license.cjs'), '');
      assert.equal(findLicenseRoot(nested), root);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('returns null when no conver root exists above the directory', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-license-none-'));
    try {
      assert.equal(findLicenseRoot(root), null);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('stampLicenseOnReadme', () => {
  it('places the relative license header at the top without regenerating current assets', () => {
    const root = makeWorkspace(
      [{ id: 'pkg-0001', name: 'alpha', path: 'packages/alpha' }],
      { 'packages/alpha/README.md': '# Alpha\n\nBody.\n' },
    );
    try {
      writeLicenseAssets(root);
      const readmePath = path.join(root, 'packages/alpha/README.md');
      const before = fs.statSync(path.join(root, 'LICENSE.gif')).mtimeMs;
      const stamped = stampLicenseOnReadme(readmePath, '# Alpha\n\nBody.\n');
      assert.equal(
        stamped,
        `${rootHeader('../../LICENSE.gif', '../../LICENSE.txt')}\n\n# Alpha\n\nBody.\n`,
      );
      assert.equal(fs.statSync(path.join(root, 'LICENSE.gif')).mtimeMs, before);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('generates the license assets when they are missing', () => {
    const root = makeWorkspace(
      [{ id: 'pkg-0001', name: 'alpha', path: 'alpha' }],
      { 'alpha/README.md': '# Alpha\n' },
    );
    try {
      const readmePath = path.join(root, 'alpha/README.md');
      const stamped = stampLicenseOnReadme(readmePath, '# Alpha\n');
      assert.equal(
        stamped,
        `${rootHeader('../LICENSE.gif', '../LICENSE.txt')}\n\n# Alpha\n`,
      );
      assert.ok(fs.statSync(path.join(root, 'LICENSE.gif')).size > 0);
      assert.equal(
        fs.readFileSync(path.join(root, 'LICENSE.txt'), 'utf8'),
        `${NOTICE_TEXT}\n`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails closed when no conver root can be found for the README', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-license-noroot-'));
    try {
      const readmePath = path.join(dir, 'README.md');
      assert.throws(
        () => stampLicenseOnReadme(readmePath, '# No root\n'),
        /Cannot determine license root/,
      );
      assert.equal(fs.existsSync(readmePath), false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('repairs a stale header rather than deleting or duplicating it', () => {
    const root = makeWorkspace(
      [{ id: 'pkg-0001', name: 'alpha', path: 'alpha' }],
      { 'alpha/README.md': '# Alpha\n' },
    );
    try {
      writeLicenseAssets(root);
      const stale = `${rootHeader()}\n\n# Alpha\n`;
      const stamped = stampLicenseOnReadme(path.join(root, 'alpha/README.md'), stale);
      assert.equal(
        stamped,
        `${rootHeader('../LICENSE.gif', '../LICENSE.txt')}\n\n# Alpha\n`,
      );
      assert.equal(stamped.split(`![${GIF_ALT}]`).length - 1, 1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('updateWorkspaceReadmes', () => {
  it('updates workspace root and every package README with correct relative links', () => {
    const root = makeWorkspace(
      [
        { id: 'pkg-0000', name: 'root', path: '.' },
        { id: 'pkg-0001', name: 'alpha', path: 'packages/alpha' },
        { id: 'pkg-0002', name: 'beta', path: 'nested/deep/beta' },
      ],
      {
        'README.md': '# Workspace\n\nBody.\n',
        'packages/alpha/README.md': '# Alpha\n\nBody.\n',
      },
    );
    try {
      fs.mkdirSync(path.join(root, 'nested/deep/beta'), { recursive: true });
      updateWorkspaceReadmes(root);

      const workspaceReadme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
      assert.equal(workspaceReadme, `${rootHeader()}\n\n# Workspace\n\nBody.\n`);
      assert.equal(workspaceReadme.split(`![${GIF_ALT}]`).length - 1, 1);

      const alphaReadme = fs.readFileSync(path.join(root, 'packages/alpha/README.md'), 'utf8');
      assert.equal(
        alphaReadme,
        `${rootHeader('../../LICENSE.gif', '../../LICENSE.txt')}\n\n# Alpha\n\nBody.\n`,
      );

      const betaReadme = fs.readFileSync(path.join(root, 'nested/deep/beta/README.md'), 'utf8');
      assert.equal(
        betaReadme,
        `${rootHeader('../../../LICENSE.gif', '../../../LICENSE.txt')}\n`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('recognizes a conver workspace before the implementation order is published', () => {
    const root = makeWorkspace(
      [{ id: 'pkg-0001', name: 'alpha', path: 'alpha' }],
      { 'alpha/README.md': '# Alpha\n' },
    );
    try {
      fs.rmSync(path.join(root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json'));
      updateWorkspaceReadmes(root);

      assert.equal(
        fs.readFileSync(path.join(root, 'alpha/README.md'), 'utf8'),
        `${rootHeader('../LICENSE.gif', '../LICENSE.txt')}\n\n# Alpha\n`,
      );
      assert.equal(fs.existsSync(path.join(root, 'README.md')), true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('leaves package READMEs untouched outside a conver workspace', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-license-plain-'));
    try {
      const packageReadme = path.join(root, 'packages/alpha/README.md');
      fs.mkdirSync(path.dirname(packageReadme), { recursive: true });
      fs.writeFileSync(path.join(root, 'README.md'), '# Root\n', 'utf8');
      fs.writeFileSync(packageReadme, '# Alpha\n', 'utf8');

      updateWorkspaceReadmes(root);

      assert.equal(
        fs.readFileSync(path.join(root, 'README.md'), 'utf8'),
        `${rootHeader()}\n\n# Root\n`,
      );
      assert.equal(fs.readFileSync(packageReadme, 'utf8'), '# Alpha\n');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('is idempotent across repeated workspace updates', () => {
    const root = makeWorkspace(
      [{ id: 'pkg-0001', name: 'alpha', path: 'alpha' }],
      {
        'README.md': '# Workspace\n',
        'alpha/README.md': '# Alpha\n',
      },
    );
    try {
      updateWorkspaceReadmes(root);
      const rootBefore = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
      const pkgBefore = fs.readFileSync(path.join(root, 'alpha/README.md'), 'utf8');

      updateWorkspaceReadmes(root);

      assert.equal(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), rootBefore);
      assert.equal(fs.readFileSync(path.join(root, 'alpha/README.md'), 'utf8'), pkgBefore);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('refuses package paths escaping the workspace and skips missing directories', () => {
    const root = makeWorkspace(
      [
        { id: 'pkg-0001', name: 'escape', path: '../outside' },
        { id: 'pkg-0002', name: 'missing', path: 'missing-package' },
      ],
      { 'README.md': '# Workspace\n' },
    );
    const outside = path.join(root, '..', 'outside');
    try {
      updateWorkspaceReadmes(root);

      assert.equal(fs.existsSync(path.join(outside, 'README.md')), false);
      assert.equal(fs.existsSync(path.join(root, 'missing-package')), false);
      assert.equal(
        fs.readFileSync(path.join(root, 'README.md'), 'utf8'),
        `${rootHeader()}\n\n# Workspace\n`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails clearly when a conver workspace has a malformed tree manifest', () => {
    const root = makeWorkspace([], { 'README.md': '# Workspace\n' });
    try {
      fs.writeFileSync(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), '{ broken json', 'utf8');
      assert.throws(
        () => updateWorkspaceReadmes(root),
        /WORKSPACIFY-TREE-MANIFEST\.json/,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('license notice sidecar', () => {
  it('keeps the full notice out of gen-license.cjs and loads it from a sidecar file', () => {
    const scriptPath = path.join(
      __dirname,
      '..',
      '..',
      '.claude',
      'scripts',
      'conver',
      'gen-license.cjs',
    );
    const sidecarPath = path.join(path.dirname(scriptPath), 'gen-license-notice.txt');
    const script = fs.readFileSync(scriptPath, 'utf8');

    assert.equal(fs.existsSync(sidecarPath), true, 'sidecar notice file must exist');
    const sidecar = fs.readFileSync(sidecarPath, 'utf8').replace(/\r?\n$/, '');
    assert.equal(sidecar, NOTICE_TEXT);
    assert.equal(script.includes('NOT OPEN SOURCE SOFTWARE / NO AI TRAINING'), false);
  });
});
