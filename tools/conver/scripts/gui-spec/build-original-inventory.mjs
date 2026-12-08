import { writeFileSync } from 'node:fs';
import {
  buildInventory,
  readMarkdown,
  resolveInputPath,
} from './lib/spec-io.mjs';
import { printLine } from './lib/spec-io.mjs';

const KEY_TERMS = [
  'Liquid Glass',
  'SeaORM',
  'tauri-specta',
  'i18next',
  'Playwright',
  'axe-core',
  'BigIntExportBehavior',
  '16 Ironclad',
  'glass-panel',
  'verify-all.mjs',
  'capabilities',
  'WCAG',
];

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function parseArgs(argv) {
  let baselinePath = '';
  let outPath = '';
  for (const argument of argv) {
    if (argument.startsWith('--baseline=')) baselinePath = argument.slice('--baseline='.length);
    if (argument.startsWith('--out=')) outPath = argument.slice('--out='.length);
  }
  return { baselinePath, outPath };
}

const { baselinePath, outPath } = parseArgs(process.argv.slice(2));
if (!baselinePath || !outPath) {
  console.error('usage: build-original-inventory.mjs --baseline=<path> --out=<path>');
  process.exit(2);
}

const baselineText = readMarkdown(resolveInputPath(baselinePath));
const inventory = buildInventory(baselineText, KEY_TERMS);
writeFileSync(resolveInputPath(outPath), `${JSON.stringify(inventory, null, 2)}\n`, 'utf8');

printLine(
  JSON.stringify({
    ok: true,
    out: outPath,
    sha256: inventory.baseline.sha256,
    headings: inventory.headings.length,
    fences: inventory.fences.length,
    directives: inventory.directives.length,
    stackPins: inventory.stackPins.length,
    keyTerms: inventory.keyTerms.length,
  }),
);
