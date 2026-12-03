#!/usr/bin/env node
/**
 * check-all-schema.js <rfc-dir>
 *
 * Validates the schema of Status.json, DesignTree.json, and CheckList.md.
 * Exported as a module and called internally at the end of every script's success path.
 * Also executable standalone as a CLI.
 *
 * Usage (CLI):
 *   node check-all-schema.js <rfc-dir>
 *
 * Usage (import within scripts):
 *   import { validateAll } from './check-all-schema.js';
 *   const errors = validateAll(rfcDir);
 *   if (errors.length) { process.exit(1); }
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ─── State constants (keep in sync with update-status.js) ───
const VALID_STATES = [
  "GRILLING",
  "CHECKLIST_PENDING",
  "CHECKLIST_APPROVED",
  "WRITING",
  "REVIEWING",
  "DONE",
];

// ─── Status.json schema validation ───

/**
 * The material list, when the record carries one.
 *
 * Absent is valid: a Status.json written before materialPaths existed holds only
 * researchPath, and refusing it would make an older session unresumable. Present
 * but malformed is not — a list a reader would silently walk as empty is worse
 * than one it reports.
 */
// [::TICKET::] PX-235 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-235 --for-spec --no-implementation-order`.
function validateMaterialPaths(status, errors) {
  if (status.materialPaths === undefined) return;

  if (!Array.isArray(status.materialPaths)) {
    errors.push("Status.json.materialPaths: must be an array of paths");
    return;
  }
  for (const materialPath of status.materialPaths) {
    if (typeof materialPath !== "string" || materialPath.length === 0) {
      errors.push("Status.json.materialPaths: every entry must be a non-empty string");
    }
  }
}

/**
 * Validate one Status document without reading or writing the filesystem.
 *
 * update-status.js calls this on the object it is about to write, so a refused
 * transition never reaches disk and a caller can no longer persist DONE by
 * writing first and validating second.
 */
export function validateStatusObject(status) {
// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
  const errors = [];

  const requiredFields = ["state", "researchPath", "rfcPath", "rfcDir", "reviewLoopCount", "createdAt", "updatedAt"];
  for (const field of requiredFields) {
    if (status[field] === undefined || status[field] === null) {
      errors.push(`Status.json: required field "${field}" is missing`);
    }
  }

  validateMaterialPaths(status, errors);

  if (status.state && !VALID_STATES.includes(status.state)) {
    errors.push(`Status.json.state: invalid value "${status.state}" (valid: ${VALID_STATES.join(", ")})`);
  }

  if (typeof status.reviewLoopCount !== "number" || status.reviewLoopCount < 0) {
    errors.push("Status.json.reviewLoopCount: must be a non-negative number");
  }

  validateOptionalGeneration(status, "grillGeneration", 1, errors);
  validateOptionalGeneration(status, "distributionGeneration", 0, errors);

  if (status.createdAt && isNaN(Date.parse(status.createdAt))) {
    errors.push("Status.json.createdAt: must be a valid ISO 8601 date");
  }
  if (status.updatedAt && isNaN(Date.parse(status.updatedAt))) {
    errors.push("Status.json.updatedAt: must be a valid ISO 8601 date");
  }

  validateOptionalDates(status, errors);
  validateOptionalRederive(status, errors);

  return errors;
}

export function validateStatus(rfcDir) {
  const statusPath = path.join(rfcDir, "Status.json");

  if (!fs.existsSync(statusPath)) {
    return ["Status.json: file does not exist"];
  }

  let status;
  try {
    status = JSON.parse(fs.readFileSync(statusPath, "utf-8"));
  } catch (e) {
    return ["Status.json: JSON parse failed — " + e.message];
  }

  return validateStatusObject(status);
}

/**
 * The timestamps a session may carry or omit.
 *
 * Named rather than written inline at the check, because the same two fields are
 * written by update-status.js (completedAt, on completion) and init.js
 * (materialsAddedAt, when a resume adds material), and read as a pair by the
 * re-entry signal in session-status.js.
 */
// [::TICKET::] PX-238 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-238 --for-spec --no-implementation-order`.
const OPTIONAL_DATE_FIELDS = ["completedAt", "materialsAddedAt"];

/**
 * Validate the timestamps a session may or may not carry.
 *
 * completedAt and materialsAddedAt are optional: a Status.json written before they
 * existed is valid, and a session that has never completed or never had material
 * added after a completion carries neither. When present they are dates, because
 * the re-entry signal is a comparison between the two rather than the presence of
 * either.
 *
 * @param {object} status — the parsed Status.json
 * @param {string[]} errors — accumulator the caller reports
 */
// [::TICKET::] PX-238 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-238 --for-spec --no-implementation-order`.
function validateOptionalDates(status, errors) {
  for (const optionalDate of OPTIONAL_DATE_FIELDS) {
    if (status[optionalDate] !== undefined && isNaN(Date.parse(status[optionalDate]))) {
      errors.push(`Status.json.${optionalDate}: must be a valid ISO 8601 date`);
    }
  }
}

/** The sha256 shape every receipt digest carries. */
const SOURCE_DIGEST_PATTERN = /^[0-9a-f]{64}$/;

/**
 * Validate the rederive obligation a canonical rewrite leaves.
 *
 * Absent is valid: a Status.json written before PX-377 has no obligation and keeps the
 * legacy completion path. Present but malformed is not: a reader that treated a partial
 * record as discharge would let DONE authorize itself.
 */
// [::TICKET::] PX-377, PX-379 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-377|PX-379) --for-spec --no-implementation-order`.
function validateOptionalRederive(status, errors) {
  const rederive = status.rederive;
  if (rederive === undefined) return;
  if (rederive === null || typeof rederive !== 'object' || Array.isArray(rederive)) {
    errors.push('Status.json.rederive: must be an object when present');
    return;
  }
  if (typeof rederive.required !== 'boolean') {
    errors.push('Status.json.rederive.required: must be a boolean');
  }
  if (!Array.isArray(rederive.chain) || rederive.chain.length === 0
    || rederive.chain.some((stage) => typeof stage !== 'string' || stage.length === 0)) {
    errors.push('Status.json.rederive.chain: must be a non-empty array of stage names');
  }
  if (typeof rederive.sourceDigest !== 'string' || !SOURCE_DIGEST_PATTERN.test(rederive.sourceDigest)) {
    errors.push('Status.json.rederive.sourceDigest: must be a 64-character sha256');
  }
  if (rederive.recordedAt !== undefined && isNaN(Date.parse(rederive.recordedAt))) {
    errors.push('Status.json.rederive.recordedAt: must be a valid ISO 8601 date');
  }
  // Absent is valid: a record written before the generation was stamped is overdue,
  // not malformed. Present must name the run that recorded the debt.
  if (rederive.recordedGeneration !== undefined
    && (!Number.isInteger(rederive.recordedGeneration) || rederive.recordedGeneration < 1)) {
    errors.push('Status.json.rederive.recordedGeneration: must be an integer >= 1');
  }
}

/**
 * Validate an optional generation field: absent is valid, present must be an integer at
 * or above its floor. The floors differ because a distribution generation may be zero
 * (no render recorded yet) while a grill generation starts at one.
 */
// [::TICKET::] PX-309 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-309 --for-spec --no-implementation-order`.
function validateOptionalGeneration(status, field, floor, errors) {
  const value = status[field];
  if (value === undefined) return;
  if (!Number.isInteger(value) || value < floor) {
    errors.push(`Status.json.${field}: must be an integer >= ${floor}`);
  }
}

// ─── DesignTree.json schema validation ───

export function validateDesignTree(rfcDir) {
  const errors = [];
  const treePath = path.join(rfcDir, "DesignTree.json");

  if (!fs.existsSync(treePath)) {
    errors.push("DesignTree.json: file does not exist");
    return errors;
  }

  let tree;
  try {
    tree = JSON.parse(fs.readFileSync(treePath, "utf-8"));
  } catch (e) {
    errors.push("DesignTree.json: JSON parse failed — " + e.message);
    return errors;
  }

  if (tree.version === undefined || typeof tree.version !== "number" || tree.version < 1) {
    errors.push("DesignTree.json.version: must be a number >= 1");
  }

  if (tree.updatedAt && isNaN(Date.parse(tree.updatedAt))) {
    errors.push("DesignTree.json.updatedAt: must be a valid ISO 8601 date");
  }

  if (!Array.isArray(tree.nodes)) {
    errors.push("DesignTree.json.nodes: must be an array");
  } else {
    errors.push(...validateNodeArray(tree.nodes, "nodes", new Set()));
  }

  if (tree.questions !== undefined && !Array.isArray(tree.questions)) {
    errors.push("DesignTree.json.questions: must be an array when present");
  } else if (Array.isArray(tree.questions)) {
    errors.push(...validateQuestionBlocks(tree.questions));
  }

  if (tree.priorScan !== undefined && !Array.isArray(tree.priorScan.artifacts)) {
    errors.push("DesignTree.json.priorScan.artifacts: must be an array when a prior scan is present");
  }

  return errors;
}

/**
 * What is wrong with one settle trace, read as the list of entries the rule states.
 *
 * Each entry names a record the run read and the fact that leaves the point open.
 * Whether those records are ones the run actually read, and whether the facts are
 * facts, is the gate's judgement; that the entries have the shape to be judged at all
 * is this file's.
 *
 * @param {unknown} trace
 * @param {string} path
 * @returns {string[]} error messages
 */
// [::TICKET::] PX-272 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-272 --for-spec --no-implementation-order`.
function traceEntryErrors(trace, path) {
  if (!Array.isArray(trace)) return [`${path}: must be a list of entries naming a record and the fact that leaves it open`];

  return trace.flatMap((entry, index) => {
    const entryPath = `${path}[${index}]`;
    const errors = [];
    if (typeof entry?.record !== "string") errors.push(`${entryPath}.record: must be a string`);
    if (typeof entry?.leavesOpen !== "string") errors.push(`${entryPath}.leavesOpen: must be a string`);
    return errors;
  });
}

/**
 * The question blocks a run has opened.
 *
 * This validates shape only. Whether a block is *allowed* — whether it binds
 * enough nodes, whether its settle trace accounts for the records that were read —
 * is the question gate's judgement and lives in settle-run.js check, because a
 * block is opened empty and filled afterwards and must be readable in between.
 *
 * @param {Array<object>} blocks
 * @returns {string[]} error messages
 */
// [::TICKET::] PX-234 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-234 --for-spec --no-implementation-order`.
export function validateQuestionBlocks(blocks) {
  const errors = [];
  const seenNumbers = new Set();

  blocks.forEach((block, i) => {
    const p = `questions[${i}]`;
    if (typeof block.number !== "number") {
      errors.push(`${p}.number: must be a number`);
    } else if (seenNumbers.has(block.number)) {
      errors.push(`${p}.number: duplicate number ${block.number}`);
    } else {
      seenNumbers.add(block.number);
    }
    if (!Array.isArray(block.boundNodeIds)) errors.push(`${p}.boundNodeIds: must be an array`);
    if (typeof block.scopeLine !== "string") errors.push(`${p}.scopeLine: must be a string`);
    errors.push(...traceEntryErrors(block.settleTrace, `${p}.settleTrace`));
    if (block.framing !== undefined && typeof block.framing !== "object") errors.push(`${p}.framing: must be an object`);
    if (block.choice !== undefined && typeof block.choice !== "object") errors.push(`${p}.choice: must be an object`);
  });

  return errors;
}

// [::TICKET::] PX-234, PX-235 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-234|PX-235) --for-spec --no-implementation-order`.
function validateNodeArray(nodes, pathPrefix, seenIds) {
  const errors = [];
  nodes.forEach((node, i) => {
    const p = `${pathPrefix}[${i}]`;
    if (!node.id || typeof node.id !== "string") {
      errors.push(`${p}.id: must be a non-empty string`);
    } else if (seenIds.has(node.id)) {
      errors.push(`${p}.id: duplicate id "${node.id}"`);
    } else {
      seenIds.add(node.id);
    }
    if (!node.title || typeof node.title !== "string") {
      errors.push(`${p}.title: must be a non-empty string`);
    }
    if (!["open", "resolved"].includes(node.status)) {
      errors.push(`${p}.status: must be "open" or "resolved" (current: "${node.status}")`);
    }
    if (!Array.isArray(node.questions)) {
      errors.push(`${p}.questions: must be an array`);
    } else {
      node.questions.forEach((q, qi) => {
        if (!q.resolvedAt || typeof q.resolvedAt !== "string") {
          errors.push(`${p}.questions[${qi}].resolvedAt: required field`);
        }
        if (!q.answer || typeof q.answer !== "string") {
          errors.push(`${p}.questions[${qi}].answer: required field`);
        }
        // A settlement that names a ground must also say what would overturn it:
        // a decision nobody can name the undoing of is not a decision the run can
        // stand behind. A human resolution carries no ground and is not held to
        // this, because the answer the person gave is its own ground.
        // [::TICKET::] PX-234 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-234 --for-spec --no-implementation-order`.
        if (q.ground !== undefined && (typeof q.override !== "string" || q.override === "")) {
          errors.push(`${p}.questions[${qi}].override: required when a settlement carries a ground`);
        }
      });
    }
    if (!Array.isArray(node.children)) {
      errors.push(`${p}.children: must be an array`);
    } else {
      errors.push(...validateNodeArray(node.children, `${p}.children`, seenIds));
    }
  });
  return errors;
}

// ─── CheckList.md schema validation ───

export function validateChecklist(rfcDir) {
  const errors = [];
  const checklistPath = path.join(rfcDir, "CheckList.md");

  if (!fs.existsSync(checklistPath)) {
    errors.push("CheckList.md: file does not exist");
    return errors;
  }

  const content = fs.readFileSync(checklistPath, "utf-8");

  if (!content.includes("# RFC 要件チェックリスト")) {
    errors.push("CheckList.md: header \"# RFC 要件チェックリスト\" not found");
  }

  return errors;
}

// ─── Combined validation ───

/**
 * Validates the schema of all 3 files and returns an array of error messages.
 * Returns an empty array if there are no errors.
 */
export function validateAll(rfcDir, overrides = {}) {
  const errors = [];
  errors.push(...(overrides.status ? validateStatusObject(overrides.status) : validateStatus(rfcDir)));
  errors.push(...validateDesignTree(rfcDir));
  errors.push(...validateChecklist(rfcDir));
  return errors;
}

// ─── CLI entry point ───
// Guard to prevent side effects when imported as a module

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const cliRfcDir = process.argv[2];
  if (!cliRfcDir) {
    console.error("Usage: check-all-schema.js <rfc-dir>");
    process.exit(1);
  }
  const resolved = path.resolve(cliRfcDir);
  const errors = validateAll(resolved);
  if (errors.length > 0) {
    process.stdout.write(JSON.stringify({ ok: false, errors }, null, 2) + "\n");
    process.exit(1);
  }
  process.stdout.write(JSON.stringify({ ok: true }) + "\n");
}
