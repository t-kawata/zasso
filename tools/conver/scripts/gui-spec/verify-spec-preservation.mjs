import { FINDING_CODES, DISPOSITION_VALUES } from './lib/finding-codes.mjs';
import {
  finding,
  parseDirectives,
  parseFences,
  parseHeadings,
  parseKeyTerms,
  parseStackPins,
  readJson,
  readMarkdown,
  renderFinding,
  resolveInputPath,
  sha256,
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

export function verifyPreservation({
  docPath,
  baselinePath,
  inventoryPath,
  manifestPath,
}) {
  const documentText = readMarkdown(resolveInputPath(docPath));
  const baselineText = readMarkdown(resolveInputPath(baselinePath));
  const inventory = readJson(resolveInputPath(inventoryPath));
  const manifest = readJson(resolveInputPath(manifestPath));
  const findings = [];

  const baselineHash = sha256(baselineText);
  if (baselineHash !== inventory.baseline.sha256) {
    findings.push(
      finding(
        FINDING_CODES.BASELINE_HASH_MISMATCH,
        baselinePath,
        inventory.baseline.sha256,
        baselineHash,
        0,
        'Restore the baseline copy from the recorded original; do not edit the baseline.',
      ),
    );
  }

  const headingTexts = new Set(parseHeadings(documentText).map((heading) => heading.text));
  const fenceHashes = new Set(parseFences(documentText).map((fence) => fence.normalizedHash));
  const directives = new Map(parseDirectives(baselineText).map((directive) => [directive.id, directive]));
  const stackPins = new Map(parseStackPins(baselineText).map((pin) => [pin.id, pin]));
  const keyTerms = new Map(
    parseKeyTerms(baselineText, KEY_TERMS).map((term) => [term.term, term]),
  );
  const inventoryIds = new Set([
    ...inventory.headings.map((heading) => heading.id),
    ...inventory.fences.map((fence) => fence.id),
    ...inventory.directives.map((directive) => directive.id),
    ...inventory.stackPins.map((pin) => pin.id),
    ...inventory.keyTerms.map((term) => term.term.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase()).map((id) => `T-${id}`),
  ]);
  const seen = new Set();

  for (const asset of manifest.assets) {
    if (seen.has(asset.assetId)) {
      findings.push(
        finding(
          FINDING_CODES.REGISTRY_DUPLICATE,
          asset.assetId,
          'one manifest row per inventory asset',
          'duplicate manifest row',
          0,
          'Remove the duplicate row and keep one disposition.',
        ),
      );
      continue;
    }
    seen.add(asset.assetId);

    if (!DISPOSITION_VALUES.includes(asset.disposition)) {
      findings.push(
        finding(
          FINDING_CODES.PRESERVATION_DISPOSITION_INVALID,
          asset.assetId,
          DISPOSITION_VALUES.join(' | '),
          String(asset.disposition),
          0,
          'Use preserve, merge or replace.',
        ),
      );
      continue;
    }

    if (!documentText.includes(asset.target)) {
      findings.push(
        finding(
          FINDING_CODES.PRESERVATION_TARGET_MISSING,
          asset.assetId,
          `target section "${asset.target}" is present`,
          'target section not found in the revised document',
          0,
          `Add the target section "${asset.target}" or correct the manifest target.`,
        ),
      );
    }

    if (asset.disposition === 'replace' && !String(asset.rationale ?? '').trim()) {
      findings.push(
        finding(
          FINDING_CODES.PRESERVATION_DISPOSITION_INVALID,
          asset.assetId,
          'replace carries a rationale',
          'missing rationale',
          0,
          'Explain why the asset is superseded and where it is retained.',
        ),
      );
    }

    if (asset.disposition === 'replace') continue;

    let present = false;
    if (asset.assetKind === 'heading') {
      const original = inventory.headings.find((heading) => heading.id === asset.assetId);
      present = Boolean(original && headingTexts.has(original.text));
    } else if (asset.assetKind === 'fence') {
      const original = inventory.fences.find((fence) => fence.id === asset.assetId);
      present = Boolean(original && fenceHashes.has(original.normalizedHash));
    } else if (asset.assetKind === 'directive') {
      const original = directives.get(asset.assetId);
      present = Boolean(original && documentText.includes(original.title));
    } else if (asset.assetKind === 'stackPin') {
      const original = stackPins.get(asset.assetId);
      present = Boolean(original && documentText.includes(original.technology));
    } else if (asset.assetKind === 'keyTerm') {
      const termName = asset.term ?? asset.assetId.slice(2).replace(/-/g, ' ');
      const original =
        keyTerms.get(termName) ??
        [...keyTerms.values()].find(
          (candidate) => candidate.term.toLowerCase() === termName.toLowerCase(),
        );
      present = Boolean(original && documentText.includes(original.term));
    }

    if (!present) {
      findings.push(
        finding(
          FINDING_CODES.PRESERVATION_ASSET_MISSING,
          asset.assetId,
          'the original asset content is present in the revised document',
          'content not found by heading, hash, title, technology or term',
          0,
          'Restore the original asset in Appendix E or update the disposition with a retaining target.',
        ),
      );
    }
  }

  for (const assetId of inventoryIds) {
    if (!seen.has(assetId)) {
      findings.push(
        finding(
          FINDING_CODES.PRESERVATION_ASSET_MISSING,
          assetId,
          'inventory asset has a manifest row',
          'no manifest row found',
          0,
          'Add the missing manifest row.',
        ),
      );
    }
  }

  return findings;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function main() {
  const args = Object.fromEntries(
    process.argv.slice(2).map((argument) => {
      const [key, value] = argument.replace(/^--/, '').split('=');
      return [key, value];
    }),
  );
  if (!args.doc || !args.baseline || !args.inventory || !args.manifest) {
    console.error(
      'usage: verify-spec-preservation.mjs --doc=<path> --baseline=<path> --inventory=<path> --manifest=<path>',
    );
    process.exit(2);
  }
  const findings = verifyPreservation({
    docPath: args.doc,
    baselinePath: args.baseline,
    inventoryPath: args.inventory,
    manifestPath: args.manifest,
  });
  for (const item of findings) console.error(renderFinding(item));
  printLine(JSON.stringify({ gate: 'preservation', findings: findings.length }));
  process.exit(findings.length === 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
