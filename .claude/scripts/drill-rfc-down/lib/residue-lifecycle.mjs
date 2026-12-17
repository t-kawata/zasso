/**
 * residue-lifecycle.mjs — shared, read-only RESIDUE lifecycle policy.
 *
 * The README markers are the sole source of active residue identity. A status
 * file may carry stale registry entries, so it is read only for retirement
 * metadata and never for deciding which residues are active.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

export const RESIDUE_STATES = Object.freeze({
  OPEN_WORK: "OPEN_WORK",
  ATTEMPTED_UNRESOLVED: "ATTEMPTED_UNRESOLVED",
  RETIREMENT_REQUIRED: "RETIREMENT_REQUIRED",
  RESOLVED: "RESOLVED",
});

export const RESOLUTION_MODES = Object.freeze({
  REMOVE: "remove",
  RETIRE: "retire",
});

export const RESIDUE_FINDING_CODES = Object.freeze({
  UNCOVERED: "RESIDUE_UNCOVERED",
  UNSTRUCTURED: "RESIDUE_UNSTRUCTURED",
  RESOLUTION_REQUIRED: "RESIDUE_RESOLUTION_REQUIRED",
  RESOLUTION_INVALID: "RESIDUE_RESOLUTION_INVALID",
  RETIREMENT_PENDING: "RESIDUE_RETIREMENT_PENDING",
  RETIREMENT_INVALID: "RESIDUE_RETIREMENT_INVALID",
  RETIREMENT_STALE: "RESIDUE_RETIREMENT_STALE",
});

export const README_RESIDUE_MARKER = "<::README-RESIDUE::>";
export const EXAMPLES_RESIDUE_MARKER = "<::EXAMPLES-RESIDUE::>";
const RESIDUE_COMMENT = /<!--\s*crystalize-residue:\s*id=(RSD-[0-9a-f]{12})\s+level=(\S+)\s+layer=(\S+)\s+element=(\S+)\s*-->/;
const HEADING = /^(#+)\s+(\S.*)$/;
const ROUND_STATUS_PATTERN = /^R[1-9]\d*$/;
const RESIDUE_ID_PATTERN = /^RSD-[0-9a-f]{12}$/;
const RETIREMENT_REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const ALLOWED_RESOLUTION_KEYS = new Set(["mode", "residueIds", "retirementRef"]);
const CONDITION_KINDS = new Set(["file-text"]);

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function splitSections(text) {
  const sections = [];
  let current = null;
  for (const line of String(text || "").split("\n")) {
    const match = line.match(HEADING);
    if (match) {
      if (current !== null) sections.push(current);
      current = { heading: match[2], body: [] };
    } else if (current !== null) {
      current.body.push(line);
    }
  }
  if (current !== null) sections.push(current);
  return sections.map((section) => ({
    heading: section.heading,
    body: section.body.join("\n"),
  }));
}

export function parseResidueRecords(text, source) {
  const records = [];
  const seen = new Set();
  for (const section of splitSections(text)) {
    if (
      !section.body.includes(README_RESIDUE_MARKER)
      && !section.body.includes(EXAMPLES_RESIDUE_MARKER)
    ) continue;
    const comment = section.body.match(RESIDUE_COMMENT);
    const record = comment
      ? {
        id: comment[1],
        section: section.heading,
        level: comment[2],
        layer: comment[3],
        element: comment[4],
        structured: true,
        source,
      }
      : {
        id: null,
        section: section.heading,
        level: "",
        layer: "",
        element: "",
        structured: false,
        source,
      };
    const key = record.id === null ? `${source}:${record.section}` : record.id;
    if (seen.has(key)) continue;
    seen.add(key);
    records.push(record);
  }
  return records;
}

export function parseActiveResidues({
  readmeText = "",
  workspaceReadmeText = "",
} = {}) {
  return [
    ...parseResidueRecords(readmeText, "package"),
    ...parseResidueRecords(workspaceReadmeText, "workspace"),
  ];
}

export function isTerminalTicketStatus(status) {
  return status === "reviewed"
    || (typeof status === "string" && ROUND_STATUS_PATTERN.test(status));
}

export function ticketKeyOfTicket(ticket) {
  if (typeof ticket?.id === "string") return ticket.id;
  if (ticket?.phaseId === -1) return `PX-${ticket.id}`;
  return `P${ticket.phaseId}-${ticket.id}`;
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function sameStringSet(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  if (left.length !== right.length) return false;
  const normalize = (values) => [...new Set(values.map((value) => String(value)))].sort();
  const normalizedLeft = normalize(left);
  const normalizedRight = normalize(right);
  return normalizedLeft.length === normalizedRight.length
    && normalizedLeft.every((value, index) => value === normalizedRight[index]);
}

export function validateResidueResolution(ticket) {
  const residueIds = Array.isArray(ticket?.residueIds) ? ticket.residueIds : [];
  if (residueIds.length === 0) {
    return { ok: true, legacy: false, errors: [], mode: null };
  }
  const resolution = ticket?.residueResolution;
  if (resolution === undefined || resolution === null) {
    return {
      ok: false,
      legacy: true,
      errors: ["residueResolution is required when residueIds is non-empty"],
      mode: null,
    };
  }
  if (typeof resolution !== "object" || Array.isArray(resolution)) {
    return {
      ok: false,
      legacy: false,
      errors: ["residueResolution must be an object"],
      mode: null,
    };
  }
  const errors = [];
  for (const key of Object.keys(resolution)) {
    if (!ALLOWED_RESOLUTION_KEYS.has(key)) {
      errors.push(`residueResolution has unknown field ${key}`);
    }
  }
  const mode = resolution.mode;
  if (mode !== RESOLUTION_MODES.REMOVE && mode !== RESOLUTION_MODES.RETIRE) {
    errors.push("residueResolution.mode must be remove or retire");
  }
  if (!sameStringSet(resolution.residueIds, residueIds)) {
    errors.push("residueResolution.residueIds must match ticket residueIds");
  }
  if (mode === RESOLUTION_MODES.RETIRE) {
    if (
      typeof resolution.retirementRef !== "string"
      || !RETIREMENT_REF_PATTERN.test(resolution.retirementRef)
    ) {
      errors.push("residueResolution.retirementRef is required for retire mode");
    }
  }
  return {
    ok: errors.length === 0,
    legacy: false,
    errors,
    mode: errors.length === 0 ? mode : null,
  };
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function isSafeRelativePath(value) {
  if (typeof value !== "string" || value.length === 0) return false;
  if (path.isAbsolute(value)) return false;
  const parts = value.split(/[\\/]+/);
  return parts.every((part) => part.length > 0 && part !== "." && part !== "..");
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function validateCondition(condition) {
  const errors = [];
  if (!condition || typeof condition !== "object" || Array.isArray(condition)) {
    errors.push("condition is required");
    return errors;
  }
  if (!CONDITION_KINDS.has(condition.kind)) {
    errors.push(`condition.kind is unsupported: ${String(condition.kind)}`);
  }
  if (!isSafeRelativePath(condition.path)) {
    errors.push("condition.path must be a safe relative path");
  }
  if (typeof condition.pattern !== "string" || condition.pattern.length === 0) {
    errors.push("condition.pattern must be a non-empty string");
  } else {
    try {
      new RegExp(condition.pattern, "m");
    } catch (error) {
      errors.push(`condition.pattern is not a valid regular expression: ${error.message}`);
    }
  }
  if (condition.expected !== undefined && typeof condition.expected !== "boolean") {
    errors.push("condition.expected must be boolean when present");
  }
  return errors;
}

export function evaluateFileTextCondition(condition, readText) {
  if (typeof readText !== "function") {
    throw new Error("readText function is required");
  }
  const text = readText(condition.path);
  if (typeof text !== "string") return false;
  const matched = new RegExp(condition.pattern, "m").test(text);
  return condition.expected === undefined ? matched : matched === condition.expected;
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function validateGraphSupersession(record, graph) {
  const errors = [];
  if (!graph || typeof graph !== "object" || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    errors.push("graph is required with nodes and edges");
    return errors;
  }
  const nodeIds = new Set(graph.nodes.map((node) => node?.id).filter((id) => typeof id === "string"));
  for (const id of record.requirementNodeIds) {
    if (!nodeIds.has(id)) errors.push(`requirement node ${id} is absent from graph`);
  }
  for (const id of record.supersededByNodeIds) {
    if (!nodeIds.has(id)) errors.push(`superseding node ${id} is absent from graph`);
  }
  const superseding = new Set(record.supersededByNodeIds);
  const retired = new Set(record.requirementNodeIds);
  const linked = graph.edges.some((edge) =>
    edge?.type === "supersedes"
    && superseding.has(edge.from)
    && retired.has(edge.to));
  if (!linked) {
    errors.push("graph has no supersedes edge from supersededByNodeIds to requirementNodeIds");
  }
  return errors;
}

export function validateRequirementRetirement(record, options = {}) {
  const errors = [];
  const reopened = [];
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { ok: false, errors: ["retirement record must be an object"], reopened: false };
  }
  if (typeof record.residueId !== "string" || !RESIDUE_ID_PATTERN.test(record.residueId)) {
    errors.push("residueId must match RSD-<12 hex>");
  }
  for (const field of ["requirementNodeIds", "contractIds", "supersededByNodeIds", "retainedInvariantTests"]) {
    if (
      !Array.isArray(record[field])
      || record[field].length === 0
      || record[field].some((entry) => typeof entry !== "string" || entry.length === 0)
    ) {
      errors.push(`${field} must be a non-empty array of non-empty strings`);
    }
  }
  if (typeof record.amendmentId !== "string" || record.amendmentId.length === 0) {
    errors.push("amendmentId is required");
  }
  if (!isSafeRelativePath(record.amendmentPath)) {
    errors.push("amendmentPath must be a safe relative path");
  }
  if (record.amendmentDigest !== undefined
    && (typeof record.amendmentDigest !== "string" || !/^[0-9a-f]{64}$/i.test(record.amendmentDigest))) {
    errors.push("amendmentDigest must be a 64-character hex digest when present");
  }
  const conditionErrors = validateCondition(record.condition);
  errors.push(...conditionErrors);
  if (conditionErrors.length === 0) {
    if (typeof options.evaluatePredicate !== "function") {
      errors.push("evaluatePredicate is required to evaluate retirement condition");
    } else {
      try {
        const holds = options.evaluatePredicate(record.condition) === true;
        if (!holds) {
          errors.push("condition does not hold; retirement is stale");
          reopened.push("condition");
        }
      } catch (error) {
        errors.push(`condition evaluation failed: ${error.message}`);
      }
    }
  }
  errors.push(...validateGraphSupersession(record, options.graph));
  return {
    ok: errors.length === 0,
    errors,
    reopened: reopened.length > 0,
  };
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function retirementRecordsFromInput(status, explicit) {
  const records = [];
  if (Array.isArray(explicit)) records.push(...explicit);
  const fromStatus = status?.grill?.requirementRetirements;
  if (Array.isArray(fromStatus)) records.push(...fromStatus);
  return records;
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function fingerprintOf(activeIds, states, covered, findings, retirementIds) {
  const payload = {
    activeIds: [...activeIds].sort(),
    states: Object.fromEntries([...states.entries()].sort(([leftState], [rightState]) => leftState.localeCompare(rightState))),
    covered: [...covered].map((entry) => ({
      id: entry.id,
      ticketIds: [...(entry.ticketIds || [])].sort(),
      retirementId: entry.retirementId ?? null,
    })).sort((leftEntry, rightEntry) => leftEntry.id.localeCompare(rightEntry.id)),
    findings: findings.map((finding) => finding.code).sort(),
    retirementIds: [...retirementIds].sort(),
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function classifyResidueLifecycle(input = {}) {
  const {
    readmeText = "",
    workspaceReadmeText = "",
    tickets = null,
    status = null,
    retirementRecords = [],
    graph = undefined,
    evaluatePredicate = undefined,
  } = input;
  const activeRecords = parseActiveResidues({ readmeText, workspaceReadmeText });
  const unstructured = [];
  const findings = [];
  const findingsByResidue = new Map();
  const addFinding = (code, id, fields = {}) => {
    const finding = { code, ...(id === null ? {} : { id }), ...fields };
    findings.push(finding);
    if (id !== null) {
      const list = findingsByResidue.get(id) || [];
      list.push(finding);
      findingsByResidue.set(id, list);
    }
  };
  const structuredById = new Map();
  for (const record of activeRecords) {
    if (!record.structured) {
      unstructured.push(record.section);
      addFinding(RESIDUE_FINDING_CODES.UNSTRUCTURED, null, {
        layer: "semantic",
        message: `residue section "${record.section}" (${record.source}) has no crystalize-residue id comment`,
      });
      continue;
    }
    if (!structuredById.has(record.id)) structuredById.set(record.id, record);
  }

  const openByResidue = new Map();
  const closedByResidue = new Map();
  const invalidByResidue = new Map();
  const phases = tickets && Array.isArray(tickets.phases) ? tickets.phases : [];
  for (const phase of phases) {
    for (const ticket of phase.tickets || []) {
      const ids = Array.isArray(ticket?.residueIds) ? ticket.residueIds : [];
      if (ids.length === 0) continue;
      const validation = validateResidueResolution(ticket);
      const key = ticketKeyOfTicket(ticket);
      const terminal = isTerminalTicketStatus(ticket.status);
      for (const id of ids) {
        if (validation.legacy) {
          const target = terminal ? closedByResidue : openByResidue;
          const list = target.get(id) || [];
          list.push({ key, mode: null, legacy: true, ticket });
          target.set(id, list);
          continue;
        }
        if (!validation.ok) {
          const list = invalidByResidue.get(id) || [];
          list.push({ key, errors: validation.errors });
          invalidByResidue.set(id, list);
          continue;
        }
        const target = terminal ? closedByResidue : openByResidue;
        const list = target.get(id) || [];
        list.push({ key, mode: validation.mode, legacy: false, ticket });
        target.set(id, list);
      }
    }
  }

  const retirements = retirementRecordsFromInput(status, retirementRecords);
  const byId = new Map();
  const activeIds = [...structuredById.keys()].sort();
  const covered = [];
  const uncovered = [];
  const states = new Map();
  const usedRetirementIds = [];

  for (const id of activeIds) {
    for (const invalid of invalidByResidue.get(id) || []) {
      addFinding(RESIDUE_FINDING_CODES.RESOLUTION_INVALID, id, {
        ticketKey: invalid.key,
        message: `residue ${id} ticket ${invalid.key} has invalid residueResolution: ${invalid.errors.join("; ")}`,
      });
    }
    const open = (openByResidue.get(id) || []).filter((entry) => entry.legacy || entry.mode === RESOLUTION_MODES.REMOVE || entry.mode === RESOLUTION_MODES.RETIRE);
    if (open.length > 0) {
      const ticketIds = open.map((entry) => entry.key).sort();
      states.set(id, RESIDUE_STATES.OPEN_WORK);
      covered.push({ id, ticketIds });
      byId.set(id, {
        id,
        state: RESIDUE_STATES.OPEN_WORK,
        covered: true,
        ticketIds,
        retirementPending: false,
        nextAction: "implement",
      });
      continue;
    }

    const matchingRetirements = retirements.filter((record) => record?.residueId === id);
    let pendingRetirement = null;
    let invalidRetirement = null;
    for (const record of matchingRetirements) {
      const validation = validateRequirementRetirement(record, { graph, evaluatePredicate });
      if (validation.ok) {
        pendingRetirement = record;
        usedRetirementIds.push(record.amendmentId ?? "unknown");
      } else {
        invalidRetirement = { record, validation };
      }
    }
    if (pendingRetirement !== null) {
      states.set(id, RESIDUE_STATES.RETIREMENT_REQUIRED);
      covered.push({ id, ticketIds: [], retirementId: pendingRetirement.amendmentId });
      addFinding(RESIDUE_FINDING_CODES.RETIREMENT_PENDING, id, {
        amendmentId: pendingRetirement.amendmentId,
        message: `residue ${id} has a valid retirement record; rerun the readme build to clear the marker`,
      });
      byId.set(id, {
        id,
        state: RESIDUE_STATES.RETIREMENT_REQUIRED,
        covered: true,
        ticketIds: [],
        retirementPending: true,
        retirementId: pendingRetirement.amendmentId,
        nextAction: "rewrite-readme",
      });
      continue;
    }
    if (invalidRetirement !== null) {
      const stale = invalidRetirement.validation.reopened;
      const code = stale
        ? RESIDUE_FINDING_CODES.RETIREMENT_STALE
        : RESIDUE_FINDING_CODES.RETIREMENT_INVALID;
      addFinding(code, id, {
        amendmentId: invalidRetirement.record?.amendmentId ?? null,
        message: `residue ${id} retirement is ${stale ? "stale" : "invalid"}: ${invalidRetirement.validation.errors.join("; ")}`,
      });
    }

    uncovered.push(id);
    states.set(id, RESIDUE_STATES.ATTEMPTED_UNRESOLVED);
    addFinding(RESIDUE_FINDING_CODES.UNCOVERED, id, {
      layer: structuredById.get(id)?.layer || "drill",
      message: `residue ${id} in "${structuredById.get(id)?.section ?? "unknown"}" (${structuredById.get(id)?.source ?? "package"}) has no valid open resolution ticket`,
    });
    const closed = closedByResidue.get(id) || [];
    if (closed.length > 0 || invalidRetirement !== null) {
      addFinding(RESIDUE_FINDING_CODES.RESOLUTION_REQUIRED, id, {
        closedTicketKeys: closed.map((entry) => entry.key).sort(),
        message: `residue ${id} has closed attempts but no open removal or retirement resolution; resolve it without minting another carrier`,
      });
    }
    byId.set(id, {
      id,
      state: RESIDUE_STATES.ATTEMPTED_UNRESOLVED,
      covered: false,
      ticketIds: [],
      closedTicketKeys: closed.map((entry) => entry.key).sort(),
      retirementPending: false,
      nextAction: "resolve-required",
    });
  }

  const unresolved = activeIds.filter((id) => !byId.get(id)?.covered);
  const findFingerprint = fingerprintOf(activeIds, states, covered, findings, usedRetirementIds);
  return {
    activeIds,
    records: activeRecords,
    byId,
    states,
    covered,
    uncovered,
    unstructured,
    findings,
    findingsByResidue,
    unresolvedIds: unresolved,
    resolutionRequired: unresolved.length > 0,
    fingerprint: findFingerprint,
  };
}

export function buildResidueFingerprint(input = {}) {
  return classifyResidueLifecycle(input).fingerprint;
}

export function summarizeResidueLifecycle(result) {
  const states = {};
  for (const [id, state] of result.states.entries()) states[id] = state;
  const needsResolution = result.activeIds.some((id) => {
    const entry = result.byId.get(id);
    return entry !== undefined && !entry.covered;
  });
  const pendingRetirementIds = result.activeIds.filter((id) => result.byId.get(id)?.retirementPending === true);
  const openTicketKeys = [];
  for (const entry of result.byId.values()) {
    for (const key of entry.ticketIds || []) {
      if (!openTicketKeys.includes(key)) openTicketKeys.push(key);
    }
  }
  openTicketKeys.sort();
  return {
    activeIds: result.activeIds,
    states,
    findings: result.findings,
    fingerprint: result.fingerprint,
    needsResolution,
    pendingRetirementIds,
    openTicketKeys,
  };
}

const AUDIT_SKIP_DIRECTORIES = new Set([
  ".git",
  ".conver",
  "node_modules",
  "target",
  "dist",
  "archive",
]);

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function readOptionalText(file) {
  if (!existsSync(file)) return "";
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function readOptionalJson(file) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function collectPackageDirectories(root) {
  const found = [];
  const walk = (directory) => {
    let names;
    try {
      names = readdirSync(directory).sort();
    } catch {
      return;
    }
    const entries = [];
    for (const name of names) {
      const full = path.join(directory, name);
      let stat;
      try {
        stat = statSync(full);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        if (AUDIT_SKIP_DIRECTORIES.has(name)) continue;
        entries.push(full);
      }
    }
    const hasPackageArtifact = ["Tickets.json", "CRYSTALIZE-Status.json", "README.md"]
      .some((file) => existsSync(path.join(directory, file)));
    if (directory !== root && hasPackageArtifact) found.push(directory);
    for (const entry of entries) walk(entry);
  };
  walk(root);
  return found.sort();
}

const GRAPH_FILE_SUFFIX = "-GRAPH.json";
const GRAPH_NON_CANONICAL_SUFFIXES = [".delta.json", ".staging.json", ".baseline.json"];

export function findRequirementGraphFile(packageDirectory) {
  const canonical = path.join(packageDirectory, "RFC-GRAPH.json");
  if (existsSync(canonical)) return canonical;
  let names;
  try {
    names = readdirSync(packageDirectory).sort();
  } catch {
    return null;
  }
  const candidates = names.filter((name) =>
    name.endsWith(GRAPH_FILE_SUFFIX)
    && !GRAPH_NON_CANONICAL_SUFFIXES.some((suffix) => name.endsWith(suffix)));
  return candidates.length === 1 ? path.join(packageDirectory, candidates[0]) : null;
}

export function auditWorkspaceResidues(root) {
  const workspaceReadmeText = readOptionalText(path.join(root, "README.md"));
  const byPackage = {};
  const packages = [];
  for (const directory of collectPackageDirectories(root)) {
    const relative = path.relative(root, directory).split(path.sep).join("/");
    const readmeText = readOptionalText(path.join(directory, "README.md"));
    const tickets = readOptionalJson(path.join(directory, "Tickets.json"));
    const status = readOptionalJson(path.join(directory, "CRYSTALIZE-Status.json"));
    const graphFile = findRequirementGraphFile(directory);
    const graph = graphFile === null ? null : readOptionalJson(graphFile);
    const evaluatePredicate = (condition) => {
      const target = path.join(directory, condition.path);
      const text = readOptionalText(target);
      if (!text && condition.expected === false) return true;
      return evaluateFileTextCondition(condition, () => text);
    };
    const lifecycle = classifyResidueLifecycle({
      readmeText,
      workspaceReadmeText,
      tickets,
      status,
      graph: graph ?? undefined,
      evaluatePredicate,
    });
    const summary = summarizeResidueLifecycle(lifecycle);
    byPackage[relative] = summary;
    packages.push({ path: relative, ...summary });
  }
  return { byPackage, packages };
}
