// [::TICKET::] PX-354 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-354 --for-spec --no-implementation-order`.
// PX-352 @verifies C001 @verifies C002 @verifies C003 @verifies C004 @verifies C005 @verifies C008 @verifies C010
// PX-495 @verifies C001 @verifies C002 @verifies C003
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  aggregateUsage,
  dailySeries,
  DEFAULT_PRICES,
} from '../../.claude/scripts/conver/progress-gif/usage.js';
import {
  buildFrames,
  displayDateKey,
  usageAtDate,
  formatUsageTitle,
  usageTitleSegments,
  contractsAt,
  ticketsAt,
  contractsValue,
  ticketsValue,
  costPerContractValue,
  ZERO_USAGE,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import { formatDate } from '../../.claude/scripts/conver/progress-gif/layout.js';
import { formatIcodMetrics } from '../../.claude/scripts/conver/progress-gif/icod.js';
import { selectTitle, selectTitleParts, fitTitleSize, fitTitleLayout } from '../../.claude/scripts/conver/progress-gif/engine.js';

const utcDateKey = (ms) => new Date(ms).toISOString().slice(0, 10);

// [::TICKET::] PX-352 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-352 --for-spec --no-implementation-order`.
// [::TICKET::] PX-376 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-376 --for-spec --no-implementation-order`.
function writeUsageFixture({ directory, records, projectKey = directory.replace(/[^a-zA-Z0-9]/g, '-') }) {
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-usage-config-'));
  const projectDir = path.join(configDir, 'projects', projectKey);
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'session.jsonl'), `${records.join('\n')}\n`);
  return { configDir, directory, projectDir };
}

// [::TICKET::] PX-352 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-352 --for-spec --no-implementation-order`.
function assistantRecord(options) {
  const {
    id,
    block = 'text',
    at,
    cwd = '/tmp/work',
    model = 'deepseek-flash',
    input = 0,
    cacheCreate = 0,
    cacheRead = 0,
    output = 0,
  } = options;
  return JSON.stringify({
    type: 'assistant',
    timestamp: at,
    cwd,
    message: {
      ...(id === undefined ? {} : { id }),
      model,
      usage: {
        input_tokens: input,
        cache_creation_input_tokens: cacheCreate,
        cache_read_input_tokens: cacheRead,
        output_tokens: output,
      },
      content: [{ type: block }],
    },
  });
}

// [::TICKET::] PX-352, PX-495 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-352|PX-495)' --for-spec --no-implementation-order`.
function usageGroup(date, tokenCounts = {}) {
  const {
    miss = 0, hit = 0, out = 0,
    peakMiss = 0, peakHit = 0, peakOut = 0,
    model = 'deepseek-flash',
  } = tokenCounts;
  const bucket = {
    records: 1,
    cache_miss_input_tokens: miss,
    cache_hit_input_tokens: hit,
    output_tokens: out,
  };
  const peakBucket = {
    records: peakMiss || peakHit || peakOut ? 1 : 0,
    cache_miss_input_tokens: peakMiss,
    cache_hit_input_tokens: peakHit,
    output_tokens: peakOut,
  };
  return {
    date,
    model,
    offpeak: { ...bucket },
    peak: peakBucket,
  };
}

// [::TICKET::] PX-352 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-352 --for-spec --no-implementation-order`.
// [::TICKET::] PX-401 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-401 --for-spec --no-implementation-order`.
function minimalModel({ usage, titleName }) {
  const first = Date.parse('2026-10-05T00:00:00.000Z');
  const second = Date.parse('2026-10-09T00:00:00.000Z');
  return {
    schema: 'conver-progress-model-v1',
    workspaceRoot: '/tmp/demo',
    titleName,
    initialT: first,
    packages: [
      {
        id: 'p1',
        name: 'p1',
        path: 'p1',
        obligations: { total: 1, reviewed: 0 },
        tickets: { total: 1 },
      },
    ],
    events: [
      { t: first, prec: 'ms', stage: 'make', packageId: 'p1', inc: 1 },
      { t: second, prec: 'ms', stage: 'review', packageId: 'p1', inc: 1 },
    ],
    growthEvents: [],
    usage,
    warnings: [],
    totals: { packages: 1, splitPackages: 1, obligations: 1, covered: 0, reviewed: 0 },
  };
}

test('aggregateUsage dedupes content-block records by message.id', async () => {
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({ id: 'msg-1', block: 'thinking', at: '2026-10-05T12:00:00.000Z', input: 10, cacheRead: 100, output: 0 }),
      assistantRecord({ id: 'msg-1', block: 'tool_use', at: '2026-10-05T12:00:01.000Z', input: 10, cacheRead: 100, output: 443 }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  assert.equal(result.groups.length, 1);
  const group = result.groups[0];
  // The merged record carries 100 cache reads against an input_tokens of
  // 10. That is the Anthropic-native shape (uncached input below the read),
  // so the 10 uncached tokens survive instead of being floored to zero.
  assert.equal(group.offpeak.cache_miss_input_tokens, 10);
  assert.equal(group.offpeak.cache_hit_input_tokens, 100);
  assert.equal(group.offpeak.output_tokens, 443);

  const series = dailySeries(result.groups, DEFAULT_PRICES);
  assert.equal(series.at(-1).cumulative.outputTokens, 443);
  assert.equal(series.at(-1).cumulative.cacheHitInputTokens, 100);
});

test('usageAtDate treats missing dates as zero and never decreases', () => {
  const series = dailySeries([
    usageGroup('2026-10-05', { miss: 10, hit: 100, out: 5 }),
    usageGroup('2026-10-08', { miss: 20, hit: 200, out: 10 }),
  ], DEFAULT_PRICES);

  assert.deepEqual(usageAtDate(series, '2026-10-04'), ZERO_USAGE);
  assert.equal(usageAtDate(series, '2026-10-06').cacheHitInputTokens, 100);
  assert.equal(
    usageAtDate(series, '2026-10-07').costUsd,
    usageAtDate(series, '2026-10-05').costUsd
  );
  assert.equal(usageAtDate(series, '2026-10-08').cacheHitInputTokens, 300);
  assert.equal(usageAtDate(series, '2026-12-31').cacheHitInputTokens, 300);
  assert.ok(series.every((entry, index) => (
    index === 0 || entry.cumulative.costUsd >= series[index - 1].cumulative.costUsd
  )));
});

test('daily cost applies peak and offpeak rates per record', async () => {
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({ id: 'peak', at: '2026-10-05T02:00:00.000Z', input: 1000000, cacheRead: 1000000, output: 1000000 }),
      assistantRecord({ id: 'offpeak', at: '2026-10-05T12:00:00.000Z', input: 1000000, cacheRead: 1000000, output: 1000000 }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });
  const group = result.groups[0];
  assert.equal(group.peak.records, 1);
  assert.equal(group.offpeak.records, 1);

  const series = dailySeries(result.groups, DEFAULT_PRICES);
  // deepseek-flash is a native Anthropic-shaped model, so its 1M input stays
  // uncached even though 1M tokens are also read from cache. Offpeak bills
  // 1M miss + 1M hit + 1M output; peak bills the same at double rates.
  // (1*0.15 + 1*0.003 + 1*0.6) + (1*0.3 + 1*0.006 + 1*1.2) = 2.259.
  assert.ok(Math.abs(series[0].dailyCostUsd - 2.259) < 1e-9);
});

test('aggregateUsage does not bill cache reads twice for a proxy-shaped log', async () => {
  // The meta proxy relays muse models through the Responses API, whose
  // input_tokens counts the cached subset, while Anthropic input_tokens
  // excludes cache reads. A relay record reporting 100000 input tokens with
  // 85300 cache reads therefore has only 14700 uncached tokens; counting the
  // raw input as miss double-counts every cached token.
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({
        id: 'msg_proxy_1', at: '2026-10-05T12:00:00.000Z', model: 'muse-ember-1.1',
        input: 100000, cacheRead: 85300, output: 200,
      }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  const group = result.groups[0];
  assert.equal(group.offpeak.cache_miss_input_tokens, 14700);
  assert.equal(group.offpeak.cache_hit_input_tokens, 85300);

  const series = dailySeries(result.groups);
  // dailySeries prices each group by its model: muse bills 14700 miss,
  // 85300 hits and 200 output at its flat table.
  const expectedUsd = (14700 / 1e6) * 0.07 + (85300 / 1e6) * 0.002 + (200 / 1e6) * 0.35;
  assert.ok(Math.abs(series[0].dailyCostUsd - expectedUsd) < 1e-9);
  assert.equal(series[0].cacheMissInputTokens, 14700);
  assert.equal(series[0].cacheHitInputTokens, 85300);
});

test('aggregateUsage keeps uncached input when a native record reads more cache than its prompt', async () => {
  // Anthropic-native deepseek shape: a tiny fresh prompt riding on a huge
  // cache read. Subtracting the read would erase the uncached tokens and
  // under-bill them, so the reported input must survive untouched.
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({ id: 'native-1', at: '2026-10-05T12:00:00.000Z', model: 'deepseek-flash', input: 134, cacheRead: 370816, output: 184 }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  const group = result.groups[0];
  assert.equal(group.offpeak.cache_miss_input_tokens, 134);
  assert.equal(group.offpeak.cache_hit_input_tokens, 370816);
});

test('aggregateUsage keeps native uncached input when the prompt exceeds the cache read', async () => {
  // A native Anthropic record can carry more uncached input than cache reads
  // (a large fresh prompt on a small cached prefix). That shape looks like
  // the relay's inclusive count but is not: subtracting would erase 5000 real
  // uncached tokens. Only relay models may be converted.
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({ id: 'native-2', at: '2026-10-05T12:00:00.000Z', model: 'deepseek-flash', input: 50000, cacheRead: 5000, output: 100 }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  const group = result.groups[0];
  assert.equal(group.offpeak.cache_miss_input_tokens, 50000);
  assert.equal(group.offpeak.cache_hit_input_tokens, 5000);
});

test('aggregateUsage counts the same provisional id from different sessions separately', async () => {
  // The proxy numbers provisional ids from one when a process starts, so two
  // unrelated sessions can both report msg_proxy_1 with different usage. A
  // message id alone is not a request identity: the timestamp separates them.
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({ id: 'msg_proxy_1', at: '2026-10-05T12:00:00.000Z', input: 100, output: 10 }),
    ],
  });
  fs.writeFileSync(
    path.join(fixture.projectDir, 'session-2.jsonl'),
    `${assistantRecord({ id: 'msg_proxy_1', at: '2026-10-05T13:00:00.000Z', input: 200, output: 20 })}\n`,
  );

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  const group = result.groups[0];
  assert.equal(group.offpeak.cache_miss_input_tokens, 300);
  assert.equal(group.offpeak.output_tokens, 30);
});

test('aggregateUsage counts a copied session file once', async () => {
  // A byte-identical copy of a session log is the same request seen twice,
  // not two requests: same id and same timestamp must collapse.
  const line = assistantRecord({ id: 'msg_shared', at: '2026-10-05T12:00:00.000Z', input: 100, output: 10 });
  const fixture = writeUsageFixture({ directory: '/tmp/work', records: [line] });
  fs.writeFileSync(path.join(fixture.projectDir, 'session-copy.jsonl'), `${line}\n`);

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  const group = result.groups[0];
  assert.equal(group.offpeak.cache_miss_input_tokens, 100);
  assert.equal(group.offpeak.output_tokens, 10);
});

test('usageTitleSegments puts four bracketed values after the bare name', () => {
  const cumulative = {
    cacheMissInputTokens: 100000,
    cacheHitInputTokens: 1000001,
    outputTokens: 0,
    costUsd: 0.2,
  };
  const parts = usageTitleSegments('demo v1.0.0', cumulative, '2/3', '1/2', '$0.004');
  assert.equal(parts.left, 'demo v1.0.0');
  assert.equal(
    parts.right,
    'TICKETS [1/2]　CONTRACTS [2/3]　CPC [$0.004]　ICOD [1M / 2M / 0M / $1]',
  );
  assert.equal(parts.text, `demo v1.0.0 | ${parts.right}`);
  assert.deepEqual(
    parts.rightParts.filter((run) => run.tone === 'value').map((run) => run.text),
    ['[1/2]', '[2/3]', '[$0.004]', '[1M / 2M / 0M / $1]'],
  );
  assert.equal(
    usageTitleSegments('demo', ZERO_USAGE).right,
    'TICKETS [0/?]　CONTRACTS [0/?]　CPC [$?]　ICOD [0M / 0M / 0M / $0]',
  );
  assert.equal(usageTitleSegments('demo', cumulative).right.split(' / ').length, 4);
  assert.doesNotMatch(usageTitleSegments('demo', cumulative).right, /NaN|-1/);
  assert.equal(formatUsageTitle('demo', cumulative), usageTitleSegments('demo', cumulative).text);
});

test('C011: ticket and contract totals become known when the split writes Tickets.json', () => {
  const model = minimalModel({ usage: [], titleName: 'demo' });
  const presentAt = Date.parse('2026-11-01T00:00:00Z');
  model.packages[0].contractLog = [
    { presentAt, reviewedAt: null, contractIds: ['C1', 'C2'] },
    { presentAt, reviewedAt: Date.parse('2026-11-03T00:00:00Z'), contractIds: ['C2', 'C3'] },
  ];

  assert.equal(contractsValue(contractsAt(model, Date.parse('2026-10-31T00:00:00Z'))), '0/?');
  assert.equal(contractsValue(contractsAt(model, Date.parse('2026-11-01T12:00:00Z'))), '0/3');
  assert.equal(contractsValue(contractsAt(model, Date.parse('2026-11-03T12:00:00Z'))), '2/3');
  assert.equal(ticketsValue(ticketsAt(model, Date.parse('2026-10-31T00:00:00Z'))), '0/?');
  assert.equal(ticketsValue(ticketsAt(model, Date.parse('2026-11-01T12:00:00Z'))), '0/2');
  assert.equal(ticketsValue(ticketsAt(model, Date.parse('2026-11-03T12:00:00Z'))), '1/2');
});

test('C012: cost per contract divides the ICOD dollar integer and rounds up one significant digit', () => {
  const known = (denominator) => ({ numerator: 0, denominator, unknown: false });
  assert.equal(costPerContractValue(0.2, known(250)), '$0.004');
  assert.equal(costPerContractValue(0.2, known(300)), '$0.004');
  assert.equal(costPerContractValue(8, known(5317)), '$0.002');
  assert.equal(costPerContractValue(0, known(5317)), '$0');
  assert.equal(costPerContractValue(1, known(1000)), '$0.001');
  assert.equal(costPerContractValue(100, known(8)), '$20');
  assert.equal(costPerContractValue(0.2, { numerator: 0, denominator: 0, unknown: true }), '$?');
  assert.equal(costPerContractValue(0.2, known(0)), '$?');
});

test('C011: a contract shared by two packages is owed once by each side', () => {
  const model = minimalModel({ usage: [], titleName: 'demo' });
  const presentAt = Date.parse('2026-11-01T00:00:00Z');
  model.packages.push({
    id: 'p2',
    name: 'p2',
    path: 'p2',
    obligations: { total: 1, reviewed: 0 },
    tickets: { total: 1 },
  });
  model.packages[0].contractLog = [{ presentAt, reviewedAt: null, contractIds: ['C1', 'C2'] }];
  model.packages[1].contractLog = [{ presentAt, reviewedAt: null, contractIds: ['C2', 'C3'] }];

  assert.equal(contractsValue(contractsAt(model, presentAt)), '0/4');
});

test('aggregateUsage returns an empty series and a warning when logs are unavailable', async () => {
  const result = await aggregateUsage({
    directory: '/nonexistent/work',
    configDir: '/nonexistent/claude',
  });

  assert.deepEqual(result.groups, []);
  assert.equal(result.warnings.length, 1);

  const model = minimalModel({
    usage: dailySeries(result.groups, DEFAULT_PRICES),
    titleName: 'demo',
  });
  const frames = buildFrames(model, { frames: 20 });
  assert.equal(frames[0].title, undefined);
  assert.equal(frames[0].titleParts, undefined);
  assert.equal(
    selectTitle(frames[0], { title: 'PROGRESS: demo' }, { title: 'PROGRESS: demo' }),
    'PROGRESS: demo'
  );
});

test('buildFrames shows zero usage when logs are available but empty and hides it when unavailable', () => {
  const available = minimalModel({ usage: [], titleName: 'demo' });
  available.usageAvailable = true;
  const availableFrames = buildFrames(available, { frames: 20 });
  assert.equal(availableFrames[0].titleParts.left, 'demo');
  assert.equal(
    availableFrames[0].titleParts.right,
    'TICKETS [0/?]　CONTRACTS [0/?]　CPC [$?]　ICOD [0M / 0M / 0M / $0]',
  );
  assert.equal(
    availableFrames[0].title,
    'demo | TICKETS [0/?]　CONTRACTS [0/?]　CPC [$?]　ICOD [0M / 0M / 0M / $0]',
  );
  assert.equal(availableFrames.at(-1).titleParts.right, 'TICKETS [0/?]　CONTRACTS [0/?]　CPC [$?]　ICOD [0M / 0M / 0M / $0]');
  assert.deepEqual(
    availableFrames[0].titleParts.rightParts.filter((run) => run.tone === 'value').map((run) => run.text),
    ['[0/?]', '[0/?]', '[$?]', '[0M / 0M / 0M / $0]'],
  );

  const unavailable = minimalModel({ usage: [], titleName: 'demo' });
  unavailable.usageAvailable = false;
  const unavailableFrames = buildFrames(unavailable, { frames: 20 });
  assert.equal(unavailableFrames[0].title, undefined);
  assert.equal(unavailableFrames[0].titleParts, undefined);
});

test('aggregateUsage skips malformed lines and counts them', async () => {
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      '{not json',
      assistantRecord({ id: 'm1', at: '2026-10-05T12:00:00.000Z', output: 5 }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  assert.equal(result.invalidJson, 1);
  assert.equal(result.groups.length, 1);
});

test('aggregateUsage counts records without an id individually', async () => {
  const fixture = writeUsageFixture({
    directory: '/tmp/work',
    records: [
      assistantRecord({ id: undefined, at: '2026-10-05T12:00:00.000Z', output: 5 }),
      assistantRecord({ id: undefined, at: '2026-10-05T12:00:01.000Z', output: 7 }),
    ],
  });

  const result = await aggregateUsage({
    directory: '/tmp/work',
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  assert.equal(result.groups[0].offpeak.output_tokens, 12);
});

test('buildFrames changes the cumulative title only at date boundaries', () => {
  const series = dailySeries([
    usageGroup('2026-10-05', { miss: 100000, hit: 400000, out: 100000 }),
    usageGroup('2026-10-09', { miss: 100000, hit: 1600000, out: 100000 }),
  ], DEFAULT_PRICES);
  const model = minimalModel({ usage: series, titleName: 'demo' });
  const frames = buildFrames(model, { frames: 200 });

  assert.equal(frames[0].title, formatUsageTitle('demo', series[0].cumulative, '0/?', '0/?', '$?'));
  assert.equal(frames.at(-1).title, formatUsageTitle('demo', series.at(-1).cumulative, '0/?', '0/?', '$?'));
  assert.equal(frames[0].titleParts.left, 'demo');
  assert.equal(
    frames[0].titleParts.right,
    usageTitleSegments('demo', series[0].cumulative, '0/?', '0/?', '$?').right,
  );
  const changes = frames.filter((frame, index) => (
    index > 0 && frame.title !== frames[index - 1].title
  ));
  assert.equal(changes.length, 1);
});

test('selectTitle prefers frame titles and fitTitleSize shrinks only over-width text', () => {
  const ctx = { font: '', measureText: (text) => ({ width: text.length * 7 }) };

  assert.equal(selectTitle({ title: 'frame' }, { title: 'options' }, { title: 'header' }), 'frame');
  assert.equal(selectTitle({}, { title: 'options' }, { title: 'header' }), 'options');
  assert.equal(selectTitle({}, {}, { title: 'header' }), 'header');
  assert.equal(fitTitleSize(ctx, 'short', 400, 14), 14);
  assert.ok(fitTitleSize(ctx, 'x'.repeat(200), 100, 14) < 14);
});

test('selectTitleParts returns segments and fitTitleLayout truncates only the name', () => {
  const ctx = { font: '', measureText: (text) => ({ width: text.length * 7 }) };
  const parts = { left: 'PROGRESS: demo', right: 'I/C/O/D = 1M / 2M / 0M / $1' };

  assert.deepEqual(selectTitleParts({ titleParts: parts }), parts);
  assert.equal(selectTitleParts({ title: 'legacy' }), null);
  assert.equal(fitTitleLayout(ctx, parts, { availableWidth: 772, baseSize: 14, minSize: 10, gap: 12 }).size, 14);

  const narrow = fitTitleLayout(ctx, { left: 'x'.repeat(200), right: parts.right }, {
    availableWidth: 400, baseSize: 14, minSize: 10, gap: 12,
  });
  assert.ok(narrow.left.endsWith('…'));
  assert.equal(narrow.right, parts.right);
  assert.ok(ctx.measureText(narrow.left).width + 12 + ctx.measureText(narrow.right).width <= 400);
});

test('displayDateKey uses the same date components as formatDate', () => {
  const timestamps = [
    Date.parse('2026-10-05T00:00:00.000Z'),
    Date.parse('2026-10-05T23:30:00.000Z'),
  ];
  for (const timestamp of timestamps) {
    for (const precision of ['ms', 'day']) {
      const displayed = formatDate(timestamp, precision).slice(0, 5).replace('/', '-');
      assert.equal(displayDateKey(timestamp, precision).slice(5), displayed);
    }
  }
});

test('aggregateUsage finds logs whose project directory uses a different encoding', async () => {
  const directory = '/tmp/work.space';
  // A slash-only encoder (the older CLI's rule) leaves the dot in the directory name,
  // so the name-first lookup finds nothing and discovery has to fall back to the cwd.
  const slashEncodedKey = directory.replace(/[\\/]/g, '-');
  const fixture = writeUsageFixture({
    directory,
    projectKey: slashEncodedKey,
    records: [
      assistantRecord({ id: 'legacy-key', at: '2026-10-05T12:00:00.000Z', cwd: directory, output: 9 }),
    ],
  });

  const result = await aggregateUsage({
    directory,
    configDir: fixture.configDir,
    dateKey: utcDateKey,
  });

  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].offpeak.output_tokens, 9);
});

test('the three script copies are identical', () => {
// [::TICKET::] PX-353 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-353 --for-spec --no-implementation-order`.
  const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
  const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
  const local = path.join(packageRoot, '.claude/scripts/conver');
  const root = path.join(repoRoot, '.claude/scripts/conver');
  const siprs = path.join(repoRoot, 'crates/siprs/.claude/scripts/conver');
  const files = [
    'claude-usage.js',
    'draw-progress-gif.js',
    'progress-gif/usage-cache.js',
    'progress-gif/usage-recovery.js',
    'progress-gif/usage.js',
    'recover-usage-cache.js',
    'progress-gif/loop.js',
    'progress-gif/engine.js',
    'progress-gif/layout.js',
  ];

  for (const file of files) {
    const expected = fs.readFileSync(path.join(local, file));
    assert.deepEqual(fs.readFileSync(path.join(root, file)), expected, `root copy: ${file}`);
    assert.deepEqual(fs.readFileSync(path.join(siprs, file)), expected, `siprs copy: ${file}`);
  }
});

// PX-495 @verifies C001 @verifies C002 @verifies C003
test('PX-495 C002: deepseek-flash keeps legacy peak/offpeak pricing when prices are omitted', () => {
  const group = usageGroup('2026-10-05', {
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const series = dailySeries([group]);
  const legacyExpectedUsd = (2 * 0.15 + 1 * 0.003 + 1 * 0.6) + (1 * 0.3 + 1 * 0.006 + 2 * 1.2);
  assert.equal(series.length, 1);
  assert.ok(Math.abs(series[0].dailyCostUsd - legacyExpectedUsd) < 1e-9);
  assert.ok(Math.abs(series[0].cumulative.costUsd - series[0].dailyCostUsd) < 1e-9);
  assert.equal(series[0].cacheMissInputTokens, 3_000_000);
  assert.equal(series[0].cacheHitInputTokens, 2_000_000);
  assert.equal(series[0].outputTokens, 3_000_000);
});

// PX-495 @verifies C001
test('PX-495 C001: muse-ember-1.1 uses the flat muse table in both peak and offpeak buckets', () => {
  const group = usageGroup('2026-10-05', {
    model: 'muse-ember-1.1',
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const series = dailySeries([group]);
  const museExpectedUsd = (2 * 0.07 + 1 * 0.002 + 1 * 0.35) + (1 * 0.07 + 1 * 0.002 + 2 * 0.35);
  assert.ok(Math.abs(series[0].dailyCostUsd - museExpectedUsd) < 1e-9);
  assert.equal(series[0].cacheMissInputTokens, 3_000_000);
  assert.equal(series[0].cacheHitInputTokens, 2_000_000);
  assert.equal(series[0].outputTokens, 3_000_000);
});

// PX-495 @verifies C003
test('PX-495 C003: mixed models merge into one combined daily and cumulative USD with unchanged entry keys', () => {
  const museGroup = usageGroup('2026-10-05', {
    model: 'muse-ember-1.1',
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const deepseekGroup = usageGroup('2026-10-05', {
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const series = dailySeries([museGroup, deepseekGroup]);
  const expectedCombinedUsd = 1.264 + 3.609;
  assert.equal(series.length, 1);
  assert.ok(Math.abs(series[0].dailyCostUsd - expectedCombinedUsd) < 1e-9);
  assert.ok(Math.abs(series[0].cumulative.costUsd - expectedCombinedUsd) < 1e-9);
  assert.equal(series[0].records, 4);
  assert.equal(series[0].cacheMissInputTokens, 6_000_000);
  assert.deepEqual(Object.keys(series[0]).sort(), [
    'cacheHitInputTokens', 'cacheMissInputTokens', 'cumulative', 'dailyCostUsd', 'date', 'outputTokens', 'records',
  ]);
});

// PX-495 @verifies C001
test('PX-495 C001: unregistered model falls back to the legacy DeepSeek table', () => {
  const group = usageGroup('2026-10-05', {
    model: 'unregistered-model',
    miss: 1_000_000, out: 1_000_000,
  });
  const series = dailySeries([group]);
  assert.ok(Math.abs(series[0].dailyCostUsd - (1 * 0.15 + 1 * 0.6)) < 1e-9);
});

// PX-495 @verifies C001
test('PX-495 C001: explicit prices argument overrides the per-model registry', () => {
  const group = usageGroup('2026-10-05', {
    model: 'muse-ember-1.1',
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const doubledPrices = {
    offpeak: { cache_miss_input: 0.3, cache_hit_input: 0.006, output: 1.2 },
    peak: { cache_miss_input: 0.6, cache_hit_input: 0.012, output: 2.4 },
  };
  const series = dailySeries([group], doubledPrices);
  const expectedUsd = (2 * 0.3 + 1 * 0.006 + 1 * 1.2) + (1 * 0.6 + 1 * 0.012 + 2 * 2.4);
  assert.ok(Math.abs(series[0].dailyCostUsd - expectedUsd) < 1e-9);
});

// PX-495 @verifies C003
test('PX-495 C003 IT: draw title shows one combined USD from the per-model priced cumulative', () => {
  const museGroup = usageGroup('2026-10-05', {
    model: 'muse-ember-1.1',
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const deepseekGroup = usageGroup('2026-10-05', {
    miss: 2_000_000, hit: 1_000_000, out: 1_000_000,
    peakMiss: 1_000_000, peakHit: 1_000_000, peakOut: 2_000_000,
  });
  const series = dailySeries([museGroup, deepseekGroup]);
  assert.equal(formatIcodMetrics(series[0].cumulative), '6M / 4M / 6M / $5');
});
