// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
// PX-480 @verifies C001 @verifies C002 @verifies C003 @verifies C004
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  derivePackageState,
  buildTimeline,
  createFrameState,
  frameFromState,
  buildFrames,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import {
  crystalBadgeBox,
  CRYSTAL_BADGE_WIDTH_RATIO,
  CRYSTAL_BADGE_ASPECT_RATIO,
} from '../../.claude/scripts/conver/progress-gif/layout.js';
import { renderHtml } from '../../.claude/scripts/conver/progress-gif/html.js';
import { loadCrystalImage } from '../../.claude/scripts/conver/progress-gif/viewer.js';
import {
  formatMarkdownReport,
  readCrystalImageSource,
} from '../../.claude/scripts/conver/draw-progress-gif.js';
import { INITIAL_TIME, makeModel, packageModel, stageEvent } from './models.mjs';
import { writeCrystalPackage } from '../workspacify-order/helpers/crystal-package.mjs';

const PACKAGE = { id: 'pkg-1', name: 'pkg-1', path: 'pkg-1' };
const WORKSPACE = { initialT: INITIAL_TIME };
const COMPLETED_AT = '2026-12-02T17:01:39.726Z';

/** Materialize one package directory with the supplied files. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function packageDirectory(files) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-badge-'));
  for (const [name, value] of Object.entries(files)) {
    fs.writeFileSync(path.join(directory, name), typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  }
  return directory;
}

/** Minimal artifact bag whose only evidence is the crystalize status. */
// [::TICKET::] PX-480, PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-480|PX-489)' --for-spec --no-implementation-order`.
function makeArtifacts(crystalize, directory = '/tmp/pkg-1') {
  return {
    info: null,
    explain: null,
    designTree: null,
    designTreePath: null,
    status: null,
    graphPath: null,
    graph: null,
    graphStatus: null,
    dirsPath: null,
    dirs: null,
    boundifyStatus: null,
    ticketsPath: null,
    tickets: null,
    splitStatus: null,
    malfeasance: null,
    crystalize,
    crystalizePath: path.join(directory, 'CRYSTALIZE-Status.json'),
    drillStatus: null,
    drillTree: null,
    drillRounds: [],
    ticketSnapshots: [],
    omissions: [],
    manifests: [],
    historyPath: path.join(directory, '.conver-history.jsonl'),
    historyRecords: [],
  };
}

/** A completed crystalize status carrying the supplied residue list. */
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
function statusWithResidues(residues) {
  return {
    steps: { 0: 'done', 1: 'done', 2: 'done', 3: 'done' },
    grill: {
      toc: { nodes: [{ status: 'confirmed' }] },
      sections: [{ state: 'complete' }],
      residues,
    },
    completed_at: COMPLETED_AT,
  };
}

test('C001 the shared token decides the badge: resolved residues with a clean README are complete', () => {
  const directory = packageDirectory({});
  const status = statusWithResidues([{ id: 'H1', state: 'resolved' }]);
  writeCrystalPackage(directory, {
    readme: '# package\n',
    completedAt: COMPLETED_AT,
    statusExtras: { grill: status.grill },
  });
  const pkg = derivePackageState(
    { ...PACKAGE, dir: directory },
    makeArtifacts(status, directory),
    WORKSPACE,
    [],
    [],
  ).packageModel;

  assert.equal(pkg.crystalizedAt, Date.parse(COMPLETED_AT));
});

test('C001 a README residue or template marker withholds the badge', () => {
  const residueDirectory = packageDirectory({
    'CRYSTALIZE-Status.json': statusWithResidues([{ id: 'H1' }]),
    'README.md': '# package\n<::README-RESIDUE::>\n',
  });
  const templateDirectory = packageDirectory({
    'CRYSTALIZE-Status.json': statusWithResidues([]),
    'README.md': '# package\n<::TEMPLATE-README::>\n',
  });

  for (const directory of [residueDirectory, templateDirectory]) {
    const pkg = derivePackageState(
      { ...PACKAGE, dir: directory },
      makeArtifacts(statusWithResidues([]), directory),
      WORKSPACE,
      [],
      [],
    ).packageModel;
    assert.equal(pkg.crystalizedAt, undefined);
  }
});

test('C006 amend-added non-terminal tickets and stale inputs withhold the badge', () => {
  for (const options of [
    { ticketStatus: 'todo' },
    { staleAfterDigest: true },
    { writeBoundary: false },
  ]) {
    const directory = packageDirectory({});
    writeCrystalPackage(directory, {
      readme: '# package\n',
      completedAt: COMPLETED_AT,
      ...options,
    });
    const pkg = derivePackageState(
      { ...PACKAGE, dir: directory },
      makeArtifacts(statusWithResidues([]), directory),
      WORKSPACE,
      [],
      [],
    ).packageModel;
    assert.equal(pkg.crystalizedAt, undefined);
  }
});

test('C001 crystalizedAt does not change obligations or stage progress', () => {
  const completeDirectory = packageDirectory({});
  writeCrystalPackage(completeDirectory, {
    readme: '# package\n',
    completedAt: COMPLETED_AT,
    statusExtras: { grill: statusWithResidues([]).grill },
  });
  const residueDirectory = packageDirectory({
    'CRYSTALIZE-Status.json': statusWithResidues([{ id: 'H1' }]),
    'README.md': '# package\n<::README-RESIDUE::>\n',
  });
  const complete = derivePackageState(
    { ...PACKAGE, dir: completeDirectory },
    makeArtifacts(statusWithResidues([]), completeDirectory),
    WORKSPACE,
    [],
    [],
  ).packageModel;
  const residue = derivePackageState(
    { ...PACKAGE, dir: residueDirectory },
    makeArtifacts(statusWithResidues([{ id: 'H1' }]), residueDirectory),
    WORKSPACE,
    [],
    [],
  ).packageModel;

  assert.equal(complete.crystalizedAt, Date.parse(COMPLETED_AT));
  assert.equal(residue.crystalizedAt, undefined);
  assert.deepEqual(complete.obligations, residue.obligations);
  assert.deepEqual(complete.stages, residue.stages);
});

test('C002 crystalized appears at the completion instant and stays true', () => {
  const model = makeModel({
    packages: [{ ...packageModel({ id: 'pkg-1' }), crystalizedAt: INITIAL_TIME + 1000 }],
  });
  const state = createFrameState(model, buildTimeline(model));

  state.lastT = INITIAL_TIME + 500;
  assert.equal('crystalized' in frameFromState(state, model, 0).packages[0], false);

  state.lastT = INITIAL_TIME + 1000;
  assert.equal(frameFromState(state, model, 1).packages[0].crystalized, true);

  state.lastT = INITIAL_TIME + 5000;
  assert.equal(frameFromState(state, model, 2).packages[0].crystalized, true);
});

test('C002 a package without crystalizedAt keeps the legacy key set', () => {
  const model = makeModel({ packages: [packageModel({ id: 'pkg-1' })] });
  const frame = frameFromState(createFrameState(model, buildTimeline(model)), model, 0);
  assert.deepEqual(
    Object.keys(frame.packages[0]).sort(),
    ['density', 'id', 'name', 'path', 'reviewedRatio', 'total'],
  );
});

test('C002 a completion instant after the last event still shows the badge by the final frame', () => {
  const pkg = packageModel({ id: 'pkg-1' });
  const model = makeModel({
    packages: [{ ...pkg, crystalizedAt: INITIAL_TIME + 5000 }],
    events: [stageEvent('educe', INITIAL_TIME, pkg.id, 0.1)],
    analysisTime: INITIAL_TIME + 10000,
  });
  const frames = buildFrames(model, { frames: 40 });
  assert.equal(frames.at(-1).packages[0].crystalized, true);
});

test('C003 crystalBadgeBox is three fifths wide and right-bottom aligned', () => {
  const cell = { left: 12, top: 72, cellWidth: 72 };
  const box = crystalBadgeBox(cell, CRYSTAL_BADGE_ASPECT_RATIO);
  const width = cell.cellWidth * CRYSTAL_BADGE_WIDTH_RATIO;

  assert.equal(box.width, width);
  assert.equal(box.height, width * CRYSTAL_BADGE_ASPECT_RATIO);
  assert.equal(box.x + box.width, cell.left + cell.cellWidth);
  assert.equal(box.y + box.height, cell.top + cell.cellWidth);
});

test('C003 the badge rectangle intersects the circle at both radius extremes', () => {
  const cell = { left: 12, top: 72, cellWidth: 72 };
  const box = crystalBadgeBox(cell, CRYSTAL_BADGE_ASPECT_RATIO);

  for (const ratio of [0.26, 0.40]) {
    const centerX = cell.left + cell.cellWidth / 2;
    const centerY = cell.top + cell.cellWidth / 2;
    const nearestX = Math.max(box.x, Math.min(centerX, box.x + box.width));
    const nearestY = Math.max(box.y, Math.min(centerY, box.y + box.height));
    const radius = cell.cellWidth * ratio;
    assert.ok(Math.hypot(nearestX - centerX, nearestY - centerY) < radius);
  }
});

test('C004 renderHtml embeds the badge as a data URI and passes it to the viewer', () => {
  const model = makeModel({ packages: [] });
  const html = renderHtml({
    model,
    options: { frames: 20, title: 'PROGRESS', stamp: 'test' },
    engineSource: '',
    layoutSource: '',
    loopSource: '',
    viewerSource: 'export function startViewer(){ return undefined; }',
    crystalImageDataUrl: 'data:image/png;base64,AAAA',
  });

  assert.match(html, /const CRYSTAL_IMAGE_SRC = "data:image\/png;base64,AAAA"/);
  assert.match(html, /OPTIONS\.crystalImageSrc = CRYSTAL_IMAGE_SRC/);
  assert.doesNotMatch(html, /https?:\/\/[^"' ]*crystal/);
});

test('C004 the report counts crystalized packages and a missing asset warns', () => {
  const model = { ...makeModel({ packages: [] }), crystalizedCount: 1 };
  const frame = { density: 0, overallProgress: 0, t: INITIAL_TIME, packages: [] };
  const report = formatMarkdownReport(model, {
    options: { frames: 20 },
    output: null,
    layout: { width: 724, height: 384 },
    frames: [frame],
    violations: [],
  });

  assert.match(report, /- crystal badges: 1/);
  const missing = readCrystalImageSource('/tmp/px480-missing-crystal.png');
  assert.equal(missing.dataUrl, '');
  assert.ok(missing.warnings.some((warning) => warning.includes('[asset] crystal.png missing')));
});

test('C004 loadCrystalImage resolves a loaded image and null on error', async () => {
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
  class FakeImage {
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
    set src(value) {
      this._src = value;
      this.naturalWidth = 80;
      this.naturalHeight = 60;
      this.onload();
    }
  }
  const loaded = await loadCrystalImage('data:image/png;base64,AAAA', FakeImage);
  assert.equal(loaded.naturalWidth, 80);

// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
  class BrokenImage {
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
    set src(value) {
      this.onerror();
    }
  }
  assert.equal(await loadCrystalImage('data:image/png;base64,AAAA', BrokenImage), null);
  assert.equal(await loadCrystalImage('', FakeImage), null);
});
