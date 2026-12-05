import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle, getOutgoing } from '../okf-core/index.mjs';
import { makeTree, removeTree, pageText, INDEX_TEXT, LOG_TEXT } from './helpers/tree.mjs';

test('a fenced link is not a graph edge', async () => {
  const root = makeTree({
    'index.md': INDEX_TEXT,
    'log.md': LOG_TEXT,
    'pages/one/index.md': '# one\n\n- [A](./a.md)\n- [B](./b.md)\n',
    'pages/one/a.md': pageText({
      title: 'A',
      body: '# A\n\n`[B](./b.md)` is text.\n\n```sh\n# [B](./b.md)\n```\n',
    }),
    'pages/one/b.md': pageText({ title: 'B', body: '# B\n' }),
  });
  try {
    const bundle = await loadBundle(root);
    const resolved = getOutgoing(bundle, 'pages/one/a').filter((edge) => edge.state === 'resolved');
    assert.deepEqual(resolved, []);
  } finally {
    removeTree(root);
  }
});

test('an asset page links to its governing section as a resolved edge', async () => {
  const bundle = await loadBundle(new URL('../okf', import.meta.url).pathname);
  const asset = bundle.concepts.find((concept) => concept.id.startsWith('pages/assets/'));
  assert.ok(asset);
  const targets = getOutgoing(bundle, asset.id).filter((edge) => edge.state === 'resolved');
  assert.ok(targets.length > 0);
  assert.ok(targets.some((edge) => edge.to.startsWith('pages/fiveos-readme/')));
});
