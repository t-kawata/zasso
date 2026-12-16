// analyzers/brief.ts — advisory briefing for a ticket, package, file or symbol.
//
// Findings name what was observed within the analyzed scope and what cannot be
// determined. They never present advisor observations as confirmed facts.
import path from "node:path";

import { isPackageEndpoint } from "../../boundary-state.js";
import { ticketKeyOf } from "../../ticket-status.js";
import type { Ticket } from "../../tickets.js";
import { resolveCanonicalArtifacts } from "../canonical-artifacts.js";
import { packageForPath, relativePackagePath, selectPackages } from "../scope-closure.js";
import type { AnalyzerContext, Finding, IndexedPackage } from "../types.js";

const MAX_LISTED = 20;
const TICKET_KEY_PATTERN = /P(?:X|\d+)-\d+/;

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export interface ScopedTicket {
  readonly pkg: IndexedPackage;
  readonly phaseId: number;
  readonly ticket: Ticket;
  readonly key: string;
}

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export interface PrerequisiteObservation {
  readonly label: string;
  readonly status: string;
  readonly satisfied: boolean;
  readonly pointer: string;
}

/** One finding with the common shape. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  angle: Finding["angle"],
  severity: Finding["severity"],
  statement: string,
  detail: { readonly evidence: Finding["evidence"]; readonly obligations?: readonly string[] },
): Finding {
  return {
    id,
    angle,
    severity,
    statement,
    evidence: detail.evidence,
    obligations: [...(detail.obligations ?? [])],
  };
}

/** Read raw record fields that are not part of the minimal Ticket interface. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function rawTicket(ticket: Ticket): Record<string, unknown> {
  return ticket as unknown as Record<string, unknown>;
}

/** The focused ticket key in a question, or null. */
export function ticketKeyFromQuestion(question: string): string | null {
  const match = question.match(TICKET_KEY_PATTERN);
  return match === null ? null : match[0];
}

/** Find one ticket across the selected packages. */
export function findTicketInScope(context: AnalyzerContext, key: string): ScopedTicket | null {
  for (const pkg of selectPackages(context.index, context.request.scope)) {
    if (pkg.tickets === null) continue;
    for (const phase of pkg.tickets.phases) {
      for (const ticket of phase.tickets) {
        if (ticketKeyOf(phase.id, ticket.id) === key) {
          return { pkg, phaseId: phase.id, ticket, key };
        }
      }
    }
  }
  return null;
}

/** Find one ticket across the whole workspace. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function findAnyTicket(index: AnalyzerContext["index"], key: string): ScopedTicket | null {
  for (const pkg of index.packages) {
    if (pkg.tickets === null) continue;
    for (const phase of pkg.tickets.phases) {
      for (const ticket of phase.tickets) {
        if (ticketKeyOf(phase.id, ticket.id) === key) {
          return { pkg, phaseId: phase.id, ticket, key };
        }
      }
    }
  }
  return null;
}

/** Prerequisite statuses accepted by the implementation-order gate. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function isPrerequisiteSatisfied(status: string | undefined): boolean {
  return status === "done" || status === "reviewed" || /^R[1-9]\d*$/.test(status ?? "");
}

/** Evaluate ticket prerequisites without invoking writing gates. */
export function evaluateTicketPrerequisites(
  context: AnalyzerContext,
  scoped: ScopedTicket,
): PrerequisiteObservation[] {
  const raw = rawTicket(scoped.ticket);
  const prerequisites = Array.isArray(raw.prerequisites) ? raw.prerequisites : [];
  const observations: PrerequisiteObservation[] = [];
  for (let index = 0; index < prerequisites.length; index += 1) {
    const entry = prerequisites[index];
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const ticketKey = typeof record.ticket === "string" ? record.ticket : null;
    if (ticketKey !== null) {
      const provider = findAnyTicket(context.index, ticketKey);
      const status = provider?.ticket.status ?? "missing";
      observations.push({
        label: ticketKey,
        status,
        satisfied: isPrerequisiteSatisfied(status),
        pointer: `Tickets.json#${ticketKey}`,
      });
      continue;
    }
    const packageRef = typeof record.package === "string" ? record.package : null;
    if (packageRef !== null) {
      const pkg = context.index.packages.find(
        (candidate) => candidate.id === packageRef || candidate.name === packageRef,
      );
      const status = pkg === undefined ? "missing" : pkg.tickets === null ? "unreadable" : pkg.pending === 0 ? "no-pending-tickets" : `${pkg.pending} pending`;
      observations.push({
        label: `package:${packageRef}`,
        status,
        satisfied: pkg !== undefined && pkg.tickets !== null && pkg.pending === 0,
        pointer: `${packageRef}/Tickets.json`,
      });
      continue;
    }
    observations.push({
      label: `prerequisite[${index}]`,
      status: "not-determinable",
      satisfied: false,
      pointer: `Tickets.json#${scoped.key}.prerequisites[${index}]`,
    });
  }
  return observations;
}

/** First prose line of a background that is not a Markdown heading. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function backgroundSummary(background: string | undefined): string {
  if (background === undefined) return "";
  for (const line of background.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    return trimmed.slice(0, 240);
  }
  return "";
}

/** Join up to MAX_LISTED values into a readable list. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function listSummary(values: readonly string[]): string {
  const shown = values.slice(0, MAX_LISTED);
  return `${shown.join(", ")}${values.length > MAX_LISTED ? ", …" : ""}`;
}

/** Relative POSIX path from the workspace root. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function relativePath(root: string, absolute: string): string {
  return path.relative(root, absolute).split(path.sep).join("/");
}

/** Emit the focused-ticket briefing findings. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function briefTicket(context: AnalyzerContext, scoped: ScopedTicket): Finding[] {
  const { pkg, ticket, key } = scoped;
  const root = context.index.root;
  const pkgPos = context.index.packages.findIndex((candidate) => candidate.id === pkg.id) + 1;
  const contracts = context.index.contracts.filter(
    (contract) => contract.packageId === pkg.id && contract.ticketKey === key,
  );
  const planCovered = contracts.filter((contract) => contract.covered).length;
  const sourceCovered = contracts.filter((contract) => contract.sourceCovered).length;
  const raw = rawTicket(ticket);
  const scope = Array.isArray(raw.scope)
    ? raw.scope.filter((value): value is string => typeof value === "string")
    : [];
  const defaultFiles = Array.isArray(raw.default_files)
    ? raw.default_files.filter((value): value is string => typeof value === "string")
    : [];
  const findings: Finding[] = [
    createFinding(
      `brief-ticket-${key}`,
      "brief",
      "info",
      `${pkg.name}: observed ${key} status=${ticket.status} title="${ticket.title ?? ""}" position=${pkgPos}/${context.index.packages.length} default_files=${defaultFiles.length}`,
      {
        evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: key }],
      },
    ),
  ];
  const summary = backgroundSummary(ticket.background);
  if (summary !== "") {
    findings.push(
      createFinding(
        `brief-background-${key}`,
        "brief",
        "info",
        `${key}: observed background: ${summary}`,
        {
          evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.background` }],
        },
      ),
    );
  }
  if (scope.length > 0) {
    findings.push(
      createFinding(
        `brief-scope-${key}`,
        "brief",
        "info",
        `${key}: observed scope: ${listSummary(scope)}`,
        {
          evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.scope` }],
        },
      ),
    );
  }
  if (defaultFiles.length > 0) {
    findings.push(
      createFinding(
        `brief-files-${key}`,
        "brief",
        "info",
        `${key}: declared target files: ${listSummary(defaultFiles)}`,
        {
          evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.default_files` }],
        },
      ),
    );
  }
  if (contracts.length > 0) {
    const contractDetails = contracts
      .slice(0, MAX_LISTED)
      .map(
        (contract) =>
          `${contract.id} (pre=${contract.precondition}; post=${contract.postcondition}; inv=${contract.invariant}; plan=${contract.covered ? "covered" : "uncovered"}; source=${contract.sourceCovered ? "covered" : "uncovered"})`,
      )
      .join("; ");
    findings.push(
      createFinding(
        `brief-contracts-${key}`,
        "brief",
        planCovered === contracts.length && sourceCovered === contracts.length ? "info" : "warn",
        `${key}: contracts=${planCovered}/${contracts.length} plan-covered, source-verified ${sourceCovered}/${contracts.length}; observed ${contractDetails}`,
        {
          evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.contracts` }],
          obligations: contracts
            .filter((contract) => !contract.covered || !contract.sourceCovered)
            .map((contract) => `Verify test coverage and @verifies annotation for ${key}/${contract.id}`),
        },
      ),
    );
  }
  findings.push(
    createFinding(
      `brief-tests-${key}`,
      "brief",
      "info",
      `${key}: observed testUnit=${ticket.testUnit?.length ?? 0} testIntegration=${ticket.testIntegration?.length ?? 0} planTestCode=${Array.isArray(raw.planTestCode) ? raw.planTestCode.length : 0}`,
      {
        evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.testUnit` }],
      },
    ),
  );
  const prerequisites = evaluateTicketPrerequisites(context, scoped);
  if (prerequisites.length === 0) {
    findings.push(
      createFinding(
        `brief-prerequisites-${key}`,
        "brief",
        "info",
        `${key}: no implementation prerequisites observed`,
        {
          evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.prerequisites` }],
        },
      ),
    );
  } else {
    const unmet = prerequisites.filter((entry) => !entry.satisfied);
    findings.push(
      createFinding(
        `brief-prerequisites-${key}`,
        "brief",
        unmet.length > 0 ? "warn" : "info",
        `${key}: prerequisites ${prerequisites
          .map((entry) => `${entry.label}=${entry.status}${entry.satisfied ? " (satisfied)" : " (unmet)"}`)
          .join(", ")}`,
        {
          evidence: prerequisites.map((entry) => ({
            source: `${relativePackagePath(context.index, pkg)}/Tickets.json`,
            pointer: `${key}.prerequisites`,
            excerpt: entry.pointer,
          })),
          obligations: unmet.map((entry) => `Check prerequisite ${entry.label} status=${entry.status}`),
        },
      ),
    );
  }
  const artifacts = resolveCanonicalArtifacts(pkg.directory);
  const artifactEntries: string[] = [];
  const artifactEvidence: Finding["evidence"][number][] = [];
  for (const [label, value] of [
    ["RFC.md", artifacts.rfc],
    ["RFC-GRAPH.json", artifacts.graph],
    ["RFC-Dirs-Tree.json", artifacts.dirsTree],
    ["SEQUENCES.json", artifacts.sequences],
    ["README.md", artifacts.readme],
  ] as const) {
    if (value === null) {
      artifactEntries.push(`${label}=absent`);
      continue;
    }
    const relative = relativePath(root, value);
    artifactEntries.push(`${label}=present (${relative})`);
    artifactEvidence.push({ source: relative, pointer: label });
  }
  for (const ambiguity of artifacts.ambiguities) artifactEntries.push(`ambiguity: ${ambiguity}`);
  findings.push(
    createFinding(
      `brief-artifacts-${key}`,
      "brief",
      artifacts.ambiguities.length > 0 ? "warn" : "info",
      `${pkg.name}: observed canonical artifacts: ${artifactEntries.join(", ")}`,
      {
        evidence:
          artifactEvidence.length > 0
            ? artifactEvidence
            : [{ source: relativePackagePath(context.index, pkg), pointer: "canonical-artifacts" }],
      },
    ),
  );
  const distribution = raw.distribution;
  const units =
    distribution !== null && typeof distribution === "object" && !Array.isArray(distribution) &&
    Array.isArray((distribution as Record<string, unknown>).units)
      ? ((distribution as Record<string, unknown>).units as unknown[])
      : [];
  const formulas = Array.isArray(raw.formulaObligations) ? raw.formulaObligations : [];
  if (units.length > 0 || formulas.length > 0) {
    findings.push(
      createFinding(
        `brief-obligations-${key}`,
        "brief",
        "info",
        `${key}: observed distribution units=${units.length}, formula obligations=${formulas.length}`,
        {
          evidence: [
            { source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.distribution` },
            { source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${key}.formulaObligations` },
          ],
        },
      ),
    );
  }
  return findings;
}

/** Emit package-level briefing findings when no ticket key is requested. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function briefPackage(context: AnalyzerContext, pkg: IndexedPackage): Finding[] {
  const findings: Finding[] = [];
  const responsibilities = pkg.metadata?.responsibilities ?? [];
  const metadataParts = [
    pkg.metadata?.kind === undefined ? "" : `kind=${pkg.metadata.kind}`,
    pkg.metadata?.layer === undefined ? "" : `layer=${pkg.metadata.layer}`,
  ].filter((entry) => entry !== "");
  const responsibilityText = responsibilities.length > 0 ? ` responsibilities=${listSummary(responsibilities)}` : "";
  const endpoint = pkg.tickets !== null && isPackageEndpoint(pkg.tickets, pkg.boundary);
  findings.push(
    createFinding(
      `brief-package-${pkg.id}`,
      "brief",
      "info",
      `${pkg.name}: observed package endpoint=${endpoint}, pending=${pkg.pending}, reviewed=${pkg.reviewed}/${pkg.total}` +
        `${metadataParts.length > 0 ? `, ${metadataParts.join(", ")}` : ""}${responsibilityText}`,
      {
        evidence: [
          { source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: "phases" },
          { source: `${relativePackagePath(context.index, pkg)}/.conver-boundary.json`, pointer: "reviewedSinceResolve" },
        ],
      },
    ),
  );
  const artifacts = resolveCanonicalArtifacts(pkg.directory);
  const present = [
    artifacts.rfc,
    artifacts.graph,
    artifacts.dirsTree,
    artifacts.sequences,
    artifacts.readme,
  ]
    .filter((value): value is string => value !== null)
    .map((value) => relativePath(context.index.root, value));
  findings.push(
    createFinding(
      `brief-artifacts-${pkg.id}`,
      "brief",
      artifacts.ambiguities.length > 0 ? "warn" : "info",
      `${pkg.name}: observed artifacts ${present.length > 0 ? listSummary(present) : "(none)"}${
        artifacts.ambiguities.length > 0 ? `; ambiguities: ${listSummary(artifacts.ambiguities)}` : ""
      }`,
      {
        evidence:
          present.length > 0
            ? present.slice(0, 5).map((file) => ({ source: file, pointer: "canonical-artifact" }))
            : [{ source: relativePackagePath(context.index, pkg), pointer: "canonical-artifacts" }],
      },
    ),
  );
  return findings;
}

/** Emit a file-targeted briefing finding. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function briefFile(context: AnalyzerContext, relative: string): Finding[] {
  const absolute = path.resolve(context.index.root, relative);
  const pkg = packageForPath(context.index, absolute);
  if (pkg === null) {
    return [
      createFinding(
        "brief-file-unowned",
        "brief",
        "warn",
        `observed file ${relative} is not inside a declared package`,
        { evidence: [{ source: relative, pointer: "scope" }] },
      ),
    ];
  }
  const contracts = context.index.contracts.filter((contract) => contract.packageId === pkg.id);
  const formulas = context.index.formulas.filter((formula) => formula.packageId === pkg.id);
  return [
    createFinding(
      `brief-file-${pkg.id}`,
      "brief",
      "info",
      `observed file ${relative} belongs to package ${pkg.name}; related contracts=${contracts.length}, formulas=${formulas.length} (candidate links require verification)`,
      { evidence: [{ source: relative, pointer: "scope" }], obligations: ["Verify related contracts and tests before editing"] },
    ),
  ];
}

/** Build the advisory brief for the request's focused target. */
export function analyzeBrief(context: AnalyzerContext): Finding[] {
  const key = ticketKeyFromQuestion(context.question);
  if (key !== null) {
    const scoped = findTicketInScope(context, key);
    if (scoped === null) {
      return [
        createFinding(
          `brief-missing-${key}`,
          "brief",
          "warn",
          `${key} was not observed in scope ${context.request.scope.kind}; ticket facts are not determinable from the analyzed scope`,
          {
            evidence: [{ source: "Tickets.json", pointer: key }],
            obligations: [`Widen --scope or verify that ${key} exists in the target workspace`],
          },
        ),
      ];
    }
    return briefTicket(context, scoped);
  }
  if (context.request.scope.kind === "file") {
    return briefFile(context, context.request.scope.path);
  }
  const packages = selectPackages(context.index, context.request.scope);
  if (packages.length === 0) {
    return [
      createFinding(
        "brief-no-package",
        "brief",
        "info",
        `no package was selected by scope ${context.request.scope.kind}; only workspace evidence was readable`,
        { evidence: [{ source: "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" }] },
      ),
    ];
  }
  return packages.flatMap((pkg) => briefPackage(context, pkg));
}
