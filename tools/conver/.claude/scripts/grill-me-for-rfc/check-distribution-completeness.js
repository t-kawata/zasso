#!/usr/bin/env node
// [::TICKET::] PX-504 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
// [::TICKET::] PX-503 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-503 --for-spec --no-implementation-order`.
// [::TICKET::] PX-372 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-372 --for-spec --no-implementation-order`.
/**
 * One verdict for the whole criterion, clause by clause.
 *
 * The two gates answer halves of the question and the rail answers a third, so a reader asking
 * whether a distribution is complete had to hold three answers in mind and decide for themselves
 * whether together they were enough. That is the reading this command replaces: it evaluates the
 * criterion in one pass and prints one line per clause, so a short clause is named with the check
 * that measured it and the boundary of what a satisfied run means is printed rather than inferred.
 *
 * It measures nothing itself. Every clause is answered by the check the clause names, read through
 * the same readers the gates use, so this command cannot disagree with the gate a reader would
 * otherwise run — and the closure clause is evaluated over this command's own sibling sources,
 * which is what makes a claim printed without a measurement behind it fail here.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { CRITERION_BOUNDARY, criterionFindings } from '../sequences-slice/lib/distribution-criterion.mjs';
import { DEMAND_AXES, measureCoverage, measureDischarge } from '../sequences-slice/lib/obligation-coverage.mjs';
import { collectUnitIds } from '../sequences-slice/lib/material.mjs';
import { obligationSourceOf } from '../sequences-slice/lib/view.mjs';
import { resolveGround, sectionIdentifiersOf } from '../sequences-slice/lib/obligation-ground.mjs';
import { toHomeRelative } from '../lib/path-utils.js';
import repairFinding from '../lib/repair-finding.js';

import { findPackageDirectories, readLedgers } from './check-ledger-discharge.js';
import { findArtifact, readJsonOrNull, readViews } from './check-obligation-coverage.js';

const { createFinding, renderFindings } = repairFinding;

const EXIT_OK = 0;
const EXIT_FAILED = 1;

const USAGE = 'usage: check-distribution-completeness.js <WORKSPACE_ROOT>';
const ALLOCATE_MANIFEST_FILENAME = 'WORKSPACIFY-ALLOCATE-MANIFEST.json';
const TREE_MANIFEST_FILENAME = 'WORKSPACIFY-TREE-MANIFEST.json';

/** The sources whose claims the closure clause reads: this gate's siblings. */
// [::TICKET::] PX-263 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-263 --for-spec --no-implementation-order`.
function siblingSourceTexts(directory = import.meta.dirname) {
  return fs.readdirSync(directory)
    .filter((name) => name.startsWith('check-') && name.endsWith('.js'))
    .sort()
    .map((name) => fs.readFileSync(path.join(directory, name), 'utf8'))
    .join('\n');
}

/** The document a ledger lives in, as the resolver reads one: its own line count and its labels. */
// [::TICKET::] PX-263 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-263 --for-spec --no-implementation-order`.
function documentViewOf(rfcText) {
  return { spec: { lines: String(rfcText).split('\n').length }, sections: [], operations: [], sequences: [] };
}

/** The ledger locations that cite something and contradict the document they cite. */
// [::TICKET::] PX-263 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-263 --for-spec --no-implementation-order`.
function unresolvedLocations(ledgerRows) {
  const unresolved = [];
  for (const [packageId, entry] of ledgerRows) {
    const labels = sectionIdentifiersOf(entry.rfcText);
    for (const row of entry.rows) {
      const { unresolved: references } = resolveGround(row.location, documentViewOf(entry.rfcText), { sections: labels });
      if (references.length > 0) unresolved.push({ packageId, location: String(row.location) });
    }
  }
  return { unresolved };
}

/**
 * The packages the allocation names, and the packages a view reached.
 *
 * Two answers rather than one, because a view is a file and a carriage is a distribution: a
 * projection written before the obligation relations existed exists, parses and holds nothing, so
 * counting it as reached is how a workspace came to be reported complete while the distribution had
 * visited almost none of it. They are reported apart for the same reason the gate already reports a
 * declaration that did not bind apart from an unserved column — the two call for different repairs.
 */
// [::TICKET::] PX-263, PX-270 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-263|PX-270) --for-spec --no-implementation-order`.
function packageCoverage(allocateManifest, views) {
  const named = new Set();
  for (const contract of allocateManifest?.contract_registry ?? []) {
    if (contract?.provider_package) named.add(String(contract.provider_package));
    if (contract?.consumer_package) named.add(String(contract.consumer_package));
  }
  const namedPackages = [...named].sort();
  const withView = new Set(views.map((view) => String(view.packageId)));
  const carried = new Set(
    views.filter((view) => obligationSourceOf(view) !== 'absent').map((view) => String(view.packageId)),
  );
  return {
    named: namedPackages,
    withView: [...withView].sort(),
    carried: [...carried].sort(),
    untransported: namedPackages.filter((packageId) => !carried.has(packageId)),
  };
}

/**
 * One line per clause, then the boundary.
 *
 * The clause id leads so a reader can scan the list, and the check that measured it is printed
 * beside the state so a short clause names where to look rather than only that something is short.
 */
// [::TICKET::] PX-263, PX-270 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-263|PX-270) --for-spec --no-implementation-order`.
function renderCriterionLines(findings) {
  return findings.flatMap((finding) => {
    const state = finding.holds ? 'holds' : 'not established';
    const line = `${finding.id} ${state} — ${finding.claim} (measured by ${finding.measuredBy})`;
    return finding.detail === null ? [line] : [line, `  ${finding.detail}`];
  });
}

/** The root artifact a repair record names, or the allocation manifest when none is visible. */
function workspaceArtifactPath(root) {
  const name = fs.existsSync(root)
    ? fs.readdirSync(root).find((entry) => entry.endsWith('-sequences.json'))
    : undefined;
  return path.join(root, name ?? ALLOCATE_MANIFEST_FILENAME);
}

/** The route and command that repair each clause. */
const CLAUSE_REPAIRS = Object.freeze({
  K1: { route: 'upstream', action: (root) => `run /educe-sequences <spec-path>: place the census document in educe-sequences/supplied/ (the directory is empty when no census was supplied), declare sourceEnumerations in educe-sequences/declaration.json with its file, shape, parameter and role, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/educe-sequences/rail/phase.mjs" through <spec-path>, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
  K2: { route: 'in-drill', action: (root) => `assign the unassigned demand in the artifact or record a grounded exemption, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
  K3: { route: 'in-drill', action: (root) => `cite a section or ledger row the workspace holds, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
  K4: { route: 'in-drill', action: (root) => `place the exempted demand in a package instead of parking it, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
  K5: { route: 'in-drill', action: (root) => `add the missing row to the package RFC Distribution ledger, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
  K6: { route: 'in-drill', action: (root) => `cite a section the RFC carries, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
  K7: { route: 'in-drill', action: () => 'edit .claude/scripts/sequences-slice/lib/distribution-criterion.mjs CLAIM_CLAUSES so the claim has a measured clause, or remove the claim from the gate source' },
  K8: { route: 'upstream', action: (root) => `run node "$(git rev-parse --show-toplevel)/.claude/scripts/sequences-slice/run.mjs" to project every package the allocation names, then run node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}` },
});

// [::TICKET::] PX-371 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-371 --for-spec --no-implementation-order`.
function buildCriterionFindings(findings, root, artifactPath) {
  const verify = `node "$(git rev-parse --show-toplevel)/.claude/scripts/grill-me-for-rfc/check-distribution-completeness.js" ${root}`;
  return findings.filter((finding) => !finding.holds).map((finding) => {
    const repair = CLAUSE_REPAIRS[finding.id];
    const artifact = finding.id === 'K7'
      ? path.join(import.meta.dirname, '..', 'sequences-slice', 'lib', 'distribution-criterion.mjs')
      : artifactPath;
    return createFinding({
      severity: 'blocking',
      code: finding.id,
      layer: 'grill',
      artifact,
      field: finding.measuredBy,
      cause: `${finding.id} not established — ${finding.claim}${finding.detail === null ? '' : `; ${finding.detail}`}`,
      action: repair.action(root),
      verify,
      route: repair.route,
    });
  });
}

/** Measure the criterion over one workspace and print it. */
// [::TICKET::] PX-263 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-263 --for-spec --no-implementation-order`.
export function main(argv = process.argv.slice(2)) {
  const [rootArgument] = argv.filter((argument) => !argument.startsWith('--'));
  if (rootArgument === undefined) {
    process.stderr.write(`${USAGE}\n`);
    return EXIT_FAILED;
  }
  const root = path.resolve(rootArgument);

  const artifact = findArtifact(root);
  const allocateManifest = readJsonOrNull(path.join(root, ALLOCATE_MANIFEST_FILENAME));
  if (artifact === null || allocateManifest === null) {
    process.stderr.write(`refused: ${toHomeRelative(root)} does not hold both an artifact and an ${ALLOCATE_MANIFEST_FILENAME}\n`);
    return EXIT_FAILED;
  }

  const views = readViews(root);
  const { ledgers, ledgerRows, malformed } = readLedgers(findPackageDirectories(root));
  const coverage = measureCoverage({
    artifact,
    allocateManifest,
    views,
    exemptions: (artifact.exemptions ?? []).filter((row) => typeof row?.why === 'string' && row.why.trim().length > 0),
    treeManifest: readJsonOrNull(path.join(root, TREE_MANIFEST_FILENAME)),
  });
  const discharge = measureDischarge({ views, ledgersByPackage: ledgers });
  const refused = new Set(malformed.map((entry) => entry.packageId));

  const findings = criterionFindings({
    coverage,
    discharge: { ...discharge, withoutLedger: discharge.withoutLedger.filter((packageId) => !refused.has(packageId)), malformed },
    locations: unresolvedLocations(ledgerRows),
    packages: packageCoverage(allocateManifest, views),
    gateSource: siblingSourceTexts(),
  });

  const lines = [
    `distribution: ${DEMAND_AXES.reduce((total, axis) => total + coverage.axes[axis].unassigned.length, 0)} demand(s) unassigned, ${discharge.unaccounted.length} package(s) unaccounted for`,
    ...renderCriterionLines(findings),
    `does not guarantee: ${CRITERION_BOUNDARY}`,
  ];
  const records = buildCriterionFindings(findings, root, workspaceArtifactPath(root));
  if (records.length > 0) lines.push('', renderFindings(records, { cap: records.length }));
  process.stdout.write(`${lines.join('\n')}\n`);
  return findings.every((finding) => finding.holds) ? EXIT_OK : EXIT_FAILED;
}

// The gate is spawned as a program by the grill and by its tests, so the entry point is explicit.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  process.exit(main());
}

export { packageCoverage, renderCriterionLines, siblingSourceTexts, unresolvedLocations };
