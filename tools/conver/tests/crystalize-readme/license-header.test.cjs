'use strict';

/**
 * License header invariant for every /crystalize-readme README write.
 *
 * The workspace root owns LICENSE.gif and LICENSE.txt. Every README the command
 * creates or updates must carry the image banner and license link at its top,
 * with paths relative to that README, and the header must survive repeated
 * updates or be restored when absent.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const EMIT = path.join(ROOT, '.claude/scripts/crystalize-readme/emit-readme-skeleton.js');
const LOOP = path.join(ROOT, '.claude/scripts/crystalize-readme/loop-drive-readme.js');
const WORKSPACE = path.join(ROOT, '.claude/scripts/crystalize-readme/workspace-readme.js');
const BACKFILL = path.join(ROOT, '.claude/scripts/crystalize-readme/backfill-confirmed-content.js');
const ALT = 'PROPRIETARY & CONFIDENTIAL — ALL RIGHTS RESERVED';

function header(gifHref, txtHref) {
  return [
    `![${ALT}](${gifHref})`,
    '',
    `[LICENSE.txt](${txtHref})`,
  ].join('\n');
}

function makeWorkspaceRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crystalize-license-'));
  fs.writeFileSync(
    path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'),
    `${JSON.stringify({ status: 'COMPLETE', workspace: { packages: [] } }, null, 2)}\n`,
  );
  return root;
}

function makePackageRun(root, options = {}) {
  const dir = path.join(root, options.dirName || 'pkg');
  fs.mkdirSync(dir, { recursive: true });
  const sourceFile = path.join(dir, 'RFC-ROOT.md');
  fs.writeFileSync(sourceFile, '# RFC Root\n', 'utf8');
  const graphPath = path.join(dir, 'RFC-ROOT-GRAPH.json');
  fs.writeFileSync(
    graphPath,
    JSON.stringify({ sourceFile, mainLanguage: 'rust', nodes: [], edges: [] }),
    'utf8',
  );
  const statusPath = path.join(dir, 'CRYSTALIZE-Status.json');
  fs.writeFileSync(
    statusPath,
    JSON.stringify({
      sourceFile,
      graphFile: graphPath,
      currentStep: 2,
      steps: {},
      grill: {
        tocApproved: true,
        examplesApproved: false,
        toc: {
          nodes: [
            { id: 'H1', heading: 'Usage', level: 2, confirmedContent: 'x', status: 'confirmed' },
          ],
        },
        sections: [],
      },
    }, null, 2),
    'utf8',
  );
  const readmePath = path.join(dir, 'README.md');
  if (options.readme !== undefined) {
    fs.writeFileSync(readmePath, options.readme, 'utf8');
  }
  return { dir, sourceFile, graphPath, statusPath, readmePath };
}

describe('crystalize-readme license header invariant', () => {
  it('generate and insert on skeleton creation through gen-license.cjs', () => {
    const root = makeWorkspaceRoot();
    try {
      const fx = makePackageRun(root);
      const result = spawnSync('node', [EMIT, `--graph=${fx.graphPath}`], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      const readme = fs.readFileSync(fx.readmePath, 'utf8');
      assert.ok(readme.startsWith(`${header('../LICENSE.gif', '../LICENSE.txt')}\n\n# RFC-ROOT`));
      assert.ok(fs.statSync(path.join(root, 'LICENSE.gif')).size > 0);
      assert.ok(fs.readFileSync(path.join(root, 'LICENSE.txt'), 'utf8').length > 0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('preserves the header through section and examples updates without duplication', () => {
    const root = makeWorkspaceRoot();
    try {
      const fx = makePackageRun(root, {
        readme: `${header('../LICENSE.gif', '../LICENSE.txt')}\n\n# RFC-ROOT\n\n## Usage\n\n<::TEMPLATE-README::>\n\n## Examples (implementation samples) spec and design\n\n<::TEMPLATE-EXAMPLES::>\n`,
      });
      const resolve = spawnSync(
        'node',
        [LOOP, `--graph=${fx.graphPath}`, 'resolve-section'],
        {
          input: JSON.stringify({ id: 'H1', heading: 'Usage', content: 'Complete usage.' }),
          encoding: 'utf8',
        },
      );
      assert.equal(resolve.status, 0, resolve.stderr);
      const resolved = fs.readFileSync(fx.readmePath, 'utf8');
      assert.equal(resolved.split(`![${ALT}]`).length - 1, 1);
      assert.ok(resolved.startsWith(`${header('../LICENSE.gif', '../LICENSE.txt')}\n\n`));

      const examples = spawnSync(
        'node',
        [LOOP, `--graph=${fx.graphPath}`, 'resolve-examples'],
        {
          input: JSON.stringify({ content: 'Complete examples.' }),
          encoding: 'utf8',
        },
      );
      assert.equal(examples.status, 0, examples.stderr);
      const finalReadme = fs.readFileSync(fx.readmePath, 'utf8');
      assert.equal(finalReadme.split(`![${ALT}]`).length - 1, 1);
      assert.ok(finalReadme.startsWith(`${header('../LICENSE.gif', '../LICENSE.txt')}\n\n`));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('restores the header when a section update starts from a README that lost it', () => {
    const root = makeWorkspaceRoot();
    try {
      assert.ok(fs.existsSync(root));
      fs.writeFileSync(path.join(root, 'LICENSE.gif'), Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'));
      const { NOTICE_TEXT } = require(path.join(ROOT, '.claude/scripts/conver/gen-license.cjs'));
      fs.writeFileSync(path.join(root, 'LICENSE.txt'), `${NOTICE_TEXT}\n`, 'utf8');
      const fx = makePackageRun(root, {
        readme: '# RFC-ROOT\n\n## Usage\n\n<::TEMPLATE-README::>\n\n## Examples (implementation samples) spec and design\n\nSample.\n',
      });
      const result = spawnSync(
        'node',
        [LOOP, `--graph=${fx.graphPath}`, 'resolve-section'],
        {
          input: JSON.stringify({ id: 'H1', heading: 'Usage', content: 'Complete usage.' }),
          encoding: 'utf8',
        },
      );
      assert.equal(result.status, 0, result.stderr);
      const readme = fs.readFileSync(fx.readmePath, 'utf8');
      assert.ok(readme.startsWith(`${header('../LICENSE.gif', '../LICENSE.txt')}\n\n# RFC-ROOT`));
      assert.equal(readme.split(`![${ALT}]`).length - 1, 1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails the convergence check when a README loses its license header', () => {
    const root = makeWorkspaceRoot();
    try {
      const fx = makePackageRun(root, {
        readme: '# RFC-ROOT\n\n## Usage\n\nComplete usage.\n\n## Examples (implementation samples) spec and design\n\nComplete examples.\n',
      });
      const result = spawnSync('node', [LOOP, '--check', `--graph=${fx.graphPath}`], { encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /license header violation/i);
      const verdict = JSON.parse(result.stdout);
      assert.equal(verdict.ready, false);
      assert.equal(verdict.license.ok, false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('stamps the workspace README on --update', () => {
    const root = makeWorkspaceRoot();
    try {
      const readmePath = path.join(root, 'README.md');
      fs.writeFileSync(readmePath, '# Human workspace notes\n\nKeep this.\n', 'utf8');
      const payload = JSON.stringify({
        unitId: 'pkg-a',
        packageBlock: 'Package A',
        workspaceBlock: 'Workspace',
      });
      const result = spawnSync(
        'node',
        [WORKSPACE, `--file=${readmePath}`, '--update', '--english-only'],
        { input: payload, encoding: 'utf8' },
      );
      assert.equal(result.status, 0, result.stderr);
      const readme = fs.readFileSync(readmePath, 'utf8');
      assert.ok(readme.startsWith(`${header('./LICENSE.gif', './LICENSE.txt')}\n\n# Human workspace notes`));
      assert.ok(readme.includes('Package A'));
      assert.ok(fs.existsSync(path.join(root, 'LICENSE.gif')));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('stamps the README written by backfill-confirmed-content', () => {
    const root = makeWorkspaceRoot();
    try {
      const fx = makePackageRun(root, {
        readme: '# クイックスタート\n\n<::README-RESIDUE::>\n## RESIDUE\n\nevidence\n',
      });
      const status = JSON.parse(fs.readFileSync(fx.statusPath, 'utf8'));
      status.grill.toc.nodes = [
        { id: 'H1', heading: 'クイックスタート', confirmedContent: 'lead-A', status: 'confirmed' },
      ];
      status.grill.sections = [{ id: 'H1', heading: 'クイックスタート', state: 'residue' }];
      fs.writeFileSync(fx.statusPath, JSON.stringify(status, null, 2), 'utf8');

      const result = spawnSync('node', [BACKFILL, `--status=${fx.statusPath}`], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      const readme = fs.readFileSync(fx.readmePath, 'utf8');
      assert.ok(readme.startsWith(`${header('../LICENSE.gif', '../LICENSE.txt')}\n\n# クイックスタート`));
      assert.ok(readme.includes('lead-A'));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails closed without writing when no conver license root can be found', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crystalize-license-none-'));
    try {
      const sourceFile = path.join(dir, 'RFC-ROOT.md');
      fs.writeFileSync(sourceFile, '# RFC Root\n', 'utf8');
      const graphPath = path.join(dir, 'RFC-ROOT-GRAPH.json');
      fs.writeFileSync(graphPath, JSON.stringify({ sourceFile, mainLanguage: 'rust', nodes: [], edges: [] }));
      const statusPath = path.join(dir, 'CRYSTALIZE-Status.json');
      fs.writeFileSync(statusPath, JSON.stringify({
        sourceFile,
        graphFile: graphPath,
        currentStep: 2,
        steps: {},
        grill: { tocApproved: true, examplesApproved: false, toc: { nodes: [] }, sections: [] },
      }));
      const readmePath = path.join(dir, 'README.md');
      fs.writeFileSync(readmePath, '# Untouched\n', 'utf8');
      const result = spawnSync('node', [EMIT, `--graph=${graphPath}`], { encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.equal(fs.readFileSync(readmePath, 'utf8'), '# Untouched\n');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
