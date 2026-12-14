// [::TICKET::] PX-351 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-351 --for-spec --no-implementation-order`.
// [::TICKET::] PX-350 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-350 --for-spec --no-implementation-order`.
// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
// PX-349 @verifies C001 @verifies C002 @verifies C003 @verifies C004 @verifies C005 @verifies C006
// PX-380 @verifies C005 @verifies C006
// PX-511 @verifies C001 @verifies C002
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  renderHtml,
  extractInlineScript,
  serializeForScript,
} from '../../.claude/scripts/conver/progress-gif/html.js';
import {
  collectUsedText,
  selectSubsets,
} from '../../.claude/scripts/conver/progress-gif/fonts.js';
import {
  MILLION as icodMillion,
  formatDollars,
  formatIcodMetrics,
  formatMillions,
  formatMonthlyIcodTable,
} from '../../.claude/scripts/conver/progress-gif/icod.js';
import {
  costPerContractValue,
  STAGE_ORDER,
  usageTitleSegments,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import { STAGE_CAPTIONS } from '../../.claude/scripts/conver/progress-gif/layout.js';
import { MILLION as usageMillion } from '../../.claude/scripts/conver/progress-gif/usage.js';
import { INITIAL_TIME, makeModel, packageModel } from './models.mjs';

const model = {
  schema: 'conver-progress-model-v1',
  workspaceRoot: '/tmp/one',
  generatedAt: '2026-11-03T00:00:00.000Z',
  packages: [{ id: 'pkg-1', name: 'one', path: 'one' }],
  events: [],
  growthEvents: [],
  totals: { packages: 1, splitPackages: 0, obligations: 0, covered: 0, reviewed: 0 },
  warnings: [],
};

test('serializeForScript escapes a closing script tag', () => {
  const text = serializeForScript({ value: '</script><script>alert(1)</script>' });
  assert.doesNotMatch(text, /<\/script>/i);
  assert.match(text, /\\u003c/);
});

test('renderHtml is self-contained and exposes a download button', () => {
  const html = renderHtml({
    model,
    options: { fps: 10, scale: 1, title: 'PROGRESS: one' },
    engineSource: 'export function makeEngine(){ return { draw(){} }; }',
    layoutSource: 'export function computeLayout(){ return {}; }',
    loopSource: 'export function buildFrames(){ return []; }',
    viewerSource: 'export function startViewer(){ return undefined; }',
    fontCss: "@font-face{font-family:'ConverNoto';src:url(data:font/woff2;base64,AAAA) format('woff2')}",
  });
  assert.match(html, /data:font\/woff2;base64,/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /fetch\(/);
  assert.match(html, /id="download"/);
  assert.match(html, /id="tip"/);
  assert.match(html, /PROGRESS: one/);
  const framesTag = /<input[^>]*id="frames"[^>]*>/.exec(html);
  assert.ok(framesTag, 'missing frame control');
  assert.match(framesTag[0], /type="number"/);
  assert.match(framesTag[0], /min="20"/);
  assert.match(framesTag[0], /max="600"/);
  assert.match(framesTag[0], /step="1"/);
  assert.match(framesTag[0], /value="200"/);
  const speedTag = /<input[^>]*id="speed"[^>]*>/.exec(html);
  assert.ok(speedTag, 'missing speed control');
  assert.match(speedTag[0], /type="number"/);
  assert.match(speedTag[0], /min="20"/);
  assert.match(speedTag[0], /max="400"/);
  assert.match(speedTag[0], /step="10"/);
  assert.match(speedTag[0], /value="150"/);
  assert.doesNotMatch(html, /ms\/frame/);
  const columnsTag = /<input[^>]*id="columns"[^>]*>/.exec(html);
  assert.ok(columnsTag, 'missing column control');
  assert.match(columnsTag[0], /type="number"/);
  assert.match(columnsTag[0], /min="4"/);
  assert.match(columnsTag[0], /max="10"/);
  assert.match(columnsTag[0], /step="1"/);
  assert.match(columnsTag[0], /value="8"/);
  const seekTag = /<input[^>]*id="seek"[^>]*>/.exec(html);
  assert.ok(seekTag, 'missing seek control');
  assert.match(seekTag[0], /type="range"/);
  assert.ok(html.indexOf('id="frames"') < html.indexOf('id="speed"'));
  assert.ok(html.indexOf('id="speed"') < html.indexOf('id="columns"'));
  assert.ok(html.indexOf('id="columns"') < html.indexOf('id="seek"'));
  const script = extractInlineScript(html);
  assert.ok(script.length > 0);
  assert.doesNotThrow(() => new Function(script));
});

test('the numeric inputs render at half their former width', () => {
  const html = renderHtml({
    model,
    options: { fps: 10, scale: 1, title: 'PROGRESS: one' },
    engineSource: '',
    layoutSource: '',
    loopSource: '',
    viewerSource: '',
    fontCss: '',
  });
  assert.match(html, /#controls input\[type="number"\] \{ width: 36px; \}/);
});

test('the controls expose an unchecked loop switch by default', () => {
  const html = renderHtml({
    model,
    options: { fps: 10, scale: 1, title: 'PROGRESS: one' },
    engineSource: '',
    layoutSource: '',
    loopSource: '',
    viewerSource: '',
    fontCss: '',
  });
  const loopTag = /<input[^>]*id="loop"[^>]*>/.exec(html);
  assert.ok(loopTag, 'missing loop control');
  assert.match(loopTag[0], /type="checkbox"/);
  assert.doesNotMatch(loopTag[0], /checked/);
  assert.match(html, /<label[^>]*>Loop <input[^>]*id="loop"/);
  assert.ok(html.indexOf('id="columns"') < html.indexOf('id="loop"'));
  assert.ok(html.indexOf('id="loop"') < html.indexOf('id="seek"'));
});

// [::TICKET::] PX-380 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-380 --for-spec --no-implementation-order`.
test('the controls expose an unchecked en language switch', () => {
  const html = renderHtml({
    model,
    options: { fps: 10, scale: 1, title: 'PROGRESS: one' },
    engineSource: '',
    layoutSource: '',
    loopSource: '',
    viewerSource: '',
    fontCss: '',
  });
  const languageTag = /<input[^>]*id="language"[^>]*>/.exec(html);
  assert.ok(languageTag, 'missing language control');
  assert.match(languageTag[0], /type="checkbox"/);
  assert.doesNotMatch(languageTag[0], /checked/);
  assert.match(html, /<label[^>]*>en <input[^>]*id="language"/);
  assert.ok(html.indexOf('id="loop"') < html.indexOf('id="language"'));
  assert.ok(html.indexOf('id="language"') < html.indexOf('id="seek"'));
});

// [::TICKET::] PX-380 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-380 --for-spec --no-implementation-order`.
test('collectUsedText includes every caption in both languages', () => {
  const text = collectUsedText(model, { title: 'PROGRESS: one' });
  for (const table of Object.values(STAGE_CAPTIONS)) {
    for (const description of Object.values(table)) {
      assert.ok(text.includes(description), `missing caption ${description}`);
    }
  }
});

test('collectUsedText includes title, package names, stage names and the percent glyphs', () => {
  const text = collectUsedText(model, { title: 'PROGRESS: one' });
  assert.match(text, /PROGRESS: one/);
  assert.match(text, /one/);
  assert.match(text, /%/);
  assert.match(text, /TICKETS CONTRACTS CPC ICOD \[\]\$\?/);
  assert.doesNotMatch(text, /REVIEWED/);
  assert.doesNotMatch(text, /SPLIT/);
  for (const stage of STAGE_ORDER) assert.match(text, new RegExp(stage));
});

test('selectSubsets picks only the subsets whose ranges cover used code points', () => {
  const manifest = {
    subsets: [
      { file: 'latin.woff2', ranges: [[0x0000, 0x007f]] },
      { file: 'kana.woff2', ranges: [[0x3040, 0x30ff]] },
      { file: 'kanji.woff2', ranges: [[0x4e00, 0x9fff]] },
    ],
  };
  const selected = selectSubsets('PROGRESS: あ', manifest);
  assert.deepEqual(selected.map((entry) => entry.file).sort(), ['kana.woff2', 'latin.woff2']);
});

// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
test('renderHtml embeds the crystal badge data URI and passes it to the viewer', () => {
  const html = renderHtml({
    model,
    options: { fps: 10, scale: 1, title: 'PROGRESS: one' },
    engineSource: '',
    layoutSource: '',
    loopSource: '',
    viewerSource: '',
    fontCss: '',
    crystalImageDataUrl: 'data:image/png;base64,AAAA',
  });

  assert.match(html, /const CRYSTAL_IMAGE_SRC = "data:image\/png;base64,AAAA"/);
  assert.match(html, /OPTIONS\.crystalImageSrc = CRYSTAL_IMAGE_SRC/);
  assert.doesNotMatch(html, /https?:\/\//);
});

const PROGRESS_GIF_DIR = new URL('../../.claude/scripts/conver/progress-gif/', import.meta.url);
const readProgressGifSource = (name) => fs.readFileSync(new URL(name, PROGRESS_GIF_DIR), 'utf8');

/**
 * The viewer bundle is concatenated from real source files. A model with an
 * unknown contract denominator exercises the formatIcodMetrics path; a model
 * with a known denominator also exercises formatDollars through CPC.
 */
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
function buildFrameModel({ knownContracts }) {
  const pkg = packageModel({ id: 'pkg-1', name: 'demo', total: knownContracts ? 1 : 0 });
  pkg.contractLog = knownContracts
    ? [{ presentAt: INITIAL_TIME, reviewedAt: null, contractIds: ['C001'] }]
    : [];
  return makeModel({
    packages: [pkg],
    titleName: 'PROGRESS',
    usageAvailable: true,
    usage: [{
      date: '2026-01-01',
      cumulative: {
        cacheMissInputTokens: 3000000,
        cacheHitInputTokens: 41000000,
        outputTokens: 7000000,
        costUsd: 123.4,
      },
    }],
  });
}

// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
function buildBundleInput(overrides = {}) {
  return {
    model: buildFrameModel({ knownContracts: false }),
    options: { frames: 20, stamp: 'test', title: 'PROGRESS' },
    icodSource: readProgressGifSource('icod.js'),
    loopSource: readProgressGifSource('loop.js'),
    layoutSource: readProgressGifSource('layout.js'),
    engineSource: readProgressGifSource('engine.js'),
    viewerSource: readProgressGifSource('viewer.js'),
    fontCss: '',
    ...overrides,
  };
}

/**
 * A DOM and canvas stand-in for the browser viewer. The markup hides #error and
 * #tip, so the sandbox starts both hidden: only showError may reveal the error.
 */
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
function createBrowserSandbox() {
  const drawnText = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalCompositeOperation: 'source-over',
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    fillRect() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    beginPath() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    arc() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    fill() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    stroke() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    setLineDash() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    save() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    restore() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    drawImage() {},
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    fillText(text) { drawnText.push(String(text)); },
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    measureText(text) { return { width: String(text).length * 6 }; },
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    createRadialGradient() { return { addColorStop() {} }; },
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    getImageData() { return { data: new Uint8ClampedArray(4) }; },
  };
  const elements = new Map();
  const getElementStub = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        hidden: id === 'error' || id === 'tip',
        textContent: '',
        value: '',
        max: '0',
        checked: false,
        style: {},
        width: 0,
        height: 0,
        getContext: () => ctx,
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
        addEventListener() {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      });
    }
    return elements.get(id);
  };
  return {
    document: {
      getElementById: getElementStub,
      createElement: () => element('created'),
      fonts: { ready: Promise.resolve() },
    },
    location: { hash: '' },
// [::TICKET::] PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-511 --for-spec --no-implementation-order`.
    requestAnimationFrame() {},
    __drawnText: drawnText,
  };
}

test('the real-source bundle builds frames for unknown and known contract denominators', async () => {
  for (const knownContracts of [false, true]) {
    const html = renderHtml(buildBundleInput({ model: buildFrameModel({ knownContracts }) }));
    const sandbox = createBrowserSandbox();
    vm.createContext(sandbox);
    vm.runInContext(extractInlineScript(html), sandbox);
    await new Promise((resolve) => setImmediate(resolve));
    const error = sandbox.document.getElementById('error');
    assert.equal(error.hidden, true, `viewer error: ${error.textContent}`);
    assert.ok(sandbox.__drawnText.some((text) => text.includes('[3M / 41M / 7M / $124]')));
    const frames = vm.runInContext('buildFrames(MODEL, { frames: 20 })', sandbox);
    assert.equal(frames.length, 20);
  }
});

test('the inline script declares the ICOD formatters once, before their callers', () => {
  const script = extractInlineScript(renderHtml(buildBundleInput()));
  for (const name of ['formatMillions', 'formatDollars', 'formatIcodMetrics']) {
    assert.equal((script.match(new RegExp(`function ${name}\\b`, 'g')) || []).length, 1, name);
  }
  assert.ok(script.indexOf('function formatIcodMetrics') < script.indexOf('function usageTitleSegments'));
  assert.ok(script.indexOf('function formatDollars') < script.indexOf('function costPerContractValue'));
});

test('MILLION and the display helpers stay shared between icod.js and usage.js', () => {
  assert.equal(icodMillion, 1e6);
  assert.equal(usageMillion, 1e6);
  assert.equal(formatMillions(icodMillion), 1);
  assert.equal(formatMillions(icodMillion + 1), 2);
  assert.equal(formatMillions(0), 0);
  assert.equal(formatDollars(0.5), 1);
  assert.equal(formatIcodMetrics({
    cacheMissInputTokens: 3000000,
    cacheHitInputTokens: 41000000,
    outputTokens: 7000000,
    costUsd: 123.4,
  }), '3M / 41M / 7M / $124');
  assert.equal(formatIcodMetrics({}), '0M / 0M / 0M / $0');
});

test('display rounding has exactly one definition and loop.js does not redeclare it', () => {
  const icodSource = readProgressGifSource('icod.js');
  const loopSource = readProgressGifSource('loop.js');
  assert.equal((icodSource.match(/function formatMillions\b/g) || []).length, 1);
  assert.equal((icodSource.match(/function formatDollars\b/g) || []).length, 1);
  assert.doesNotMatch(loopSource, /function formatMillions\b/);
  assert.doesNotMatch(loopSource, /function formatDollars\b/);
});

test('both costPerContractValue denominator kinds resolve their formatter', () => {
  assert.equal(costPerContractValue(4, { unknown: false, denominator: 8 }), '$0.5');
  assert.equal(costPerContractValue(4, { unknown: true, denominator: 0 }), '$?');
  assert.ok(usageTitleSegments('demo', {
    cacheMissInputTokens: 0,
    cacheHitInputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
  }).right.includes('[0M / 0M / 0M / $0]'));
});

test('the monthly ICOD table keeps its golden shape', () => {
  const table = formatMonthlyIcodTable([{
    month: '2026-11',
    cacheMissInputTokens: 3000000,
    cacheHitInputTokens: 41000000,
    outputTokens: 7000000,
    costUsd: 123.4,
  }], { target: 'demo', range: { from: '2026-11', to: '2026-11' } });
  assert.ok(table.includes('ICOD'));
  assert.ok(table.includes('$124'));
  assert.ok(table.includes('2026-11'));
});

const INSTALLED_CONVER_ROOTS = [
  new URL('../../.claude/scripts/conver/', import.meta.url),
  new URL('../../../../.claude/scripts/conver/', import.meta.url),
  new URL('../../../../crates/siprs/.claude/scripts/conver/', import.meta.url),
];

test('the source and both repository copies carry identical viewer files', () => {
  const files = ['progress-gif/icod.js', 'progress-gif/loop.js', 'progress-gif/html.js', 'draw-progress-gif.js'];
  for (const root of INSTALLED_CONVER_ROOTS) {
    assert.ok(fs.existsSync(root), `missing installed copy ${root.pathname}`);
  }
  for (const file of files) {
    const reference = fs.readFileSync(new URL(file, INSTALLED_CONVER_ROOTS[0]));
    for (const root of INSTALLED_CONVER_ROOTS.slice(1)) {
      assert.ok(
        fs.readFileSync(new URL(file, root)).equals(reference),
        `${root.pathname}${file} differs from the source copy`,
      );
    }
  }
});
