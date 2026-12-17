// residue-lifecycle.test.mjs — shared residue lifecycle classification and strict retirement rules.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  RESIDUE_STATES,
  RESOLUTION_MODES,
  RESIDUE_FINDING_CODES,
  parseActiveResidues,
  classifyResidueLifecycle,
  validateResidueResolution,
  validateRequirementRetirement,
  buildResidueFingerprint,
  auditWorkspaceResidues,
  findRequirementGraphFile,
} from "../../.claude/scripts/drill-rfc-down/lib/residue-lifecycle.mjs";

const STRUCTURED = [
  "# Package",
  "",
  "## L4S ECN marking and CE observation",
  "",
  "<::README-RESIDUE::>",
  "<!-- crystalize-residue: id=RSD-2dcc52583d7b level=package layer=interface element=l4s-ect1-marking -->",
  "Evidence and reinforcement.",
  "",
].join("\n");

const GRAPH = {
  nodes: [
    { id: "N0160", title: "PX-3.3 L4S ECT(1) Marking and CE Observation" },
    { id: "N0999", title: "Requirement retirement" },
  ],
  edges: [
    { from: "N0999", to: "N0160", type: "supersedes" },
  ],
};

const RETIREMENT = {
  residueId: "RSD-2dcc52583d7b",
  requirementNodeIds: ["N0160"],
  contractIds: ["C994"],
  supersededByNodeIds: ["N0999"],
  amendmentId: "PX-9-1",
  amendmentPath: "amendments/PX-9-1.json",
  condition: {
    kind: "file-text",
    path: "Cargo.toml",
    pattern: "iroh\\s*=\\s*\"=1\\.3\\.0\"",
    expected: true,
  },
  retainedInvariantTests: ["src/tests/pinned_ecn_guard.rs"],
};

// @verifies C001
describe("parseActiveResidues", () => {
  it("reads structured package and workspace markers only from README text", () => {
    const records = parseActiveResidues({
      readmeText: STRUCTURED,
      workspaceReadmeText: "",
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].id, "RSD-2dcc52583d7b");
    assert.equal(records[0].source, "package");
  });
});

// @verifies C001
describe("classifyResidueLifecycle", () => {
  it("classifies a terminal-only legacy carrier as ATTEMPTED_UNRESOLVED and ignores stale status-only residues", () => {
    const status = {
      grill: {
        residues: [{ id: "RSD-stale000001", state: "persisting", lastRun: 2 }],
      },
    };
    const tickets = {
      phases: [{
        id: 1,
        tickets: [{ id: 24, phaseId: 1, status: "reviewed", residueIds: ["RSD-2dcc52583d7b"] }],
      }],
    };
    const before = JSON.stringify({ tickets, status });
    const result = classifyResidueLifecycle({
      readmeText: STRUCTURED,
      workspaceReadmeText: "",
      tickets,
      status,
    });
    assert.deepEqual(result.activeIds, ["RSD-2dcc52583d7b"]);
    assert.equal(result.byId.get("RSD-2dcc52583d7b").state, RESIDUE_STATES.ATTEMPTED_UNRESOLVED);
    assert.equal(result.byId.has("RSD-stale000001"), false);
    assert.equal(result.covered.length, 0);
    assert.ok(result.findings.some((finding) => finding.code === RESIDUE_FINDING_CODES.UNCOVERED));
    assert.ok(result.findings.some((finding) => finding.code === RESIDUE_FINDING_CODES.RESOLUTION_REQUIRED));
    assert.equal(JSON.stringify({ tickets, status }), before);
  });

  it("keeps a legacy nonterminal ticket as OPEN_WORK coverage", () => {
    const tickets = {
      phases: [{
        id: 1,
        tickets: [{ id: 24, phaseId: 1, status: "planned", residueIds: ["RSD-2dcc52583d7b"] }],
      }],
    };
    const result = classifyResidueLifecycle({ readmeText: STRUCTURED, tickets });
    assert.equal(result.byId.get("RSD-2dcc52583d7b").state, RESIDUE_STATES.OPEN_WORK);
    assert.deepEqual(result.covered, [{ id: "RSD-2dcc52583d7b", ticketIds: ["P1-24"] }]);
  });

  it("accepts a structured remove resolution ticket as OPEN_WORK coverage", () => {
    const tickets = {
      phases: [{
        id: -1,
        tickets: [{
          id: 900,
          phaseId: -1,
          status: "todo",
          residueIds: ["RSD-2dcc52583d7b"],
          residueResolution: { mode: RESOLUTION_MODES.REMOVE, residueIds: ["RSD-2dcc52583d7b"] },
        }],
      }],
    };
    const result = classifyResidueLifecycle({ readmeText: STRUCTURED, tickets });
    assert.equal(result.byId.get("RSD-2dcc52583d7b").state, RESIDUE_STATES.OPEN_WORK);
    assert.deepEqual(result.covered, [{ id: "RSD-2dcc52583d7b", ticketIds: ["PX-900"] }]);
  });

  it("rejects an open ticket with invalid residueResolution metadata", () => {
    const tickets = {
      phases: [{
        id: -1,
        tickets: [{
          id: 901,
          phaseId: -1,
          status: "todo",
          residueIds: ["RSD-2dcc52583d7b"],
          residueResolution: { mode: "persist", residueIds: ["RSD-2dcc52583d7b"] },
        }],
      }],
    };
    const result = classifyResidueLifecycle({ readmeText: STRUCTURED, tickets });
    assert.notEqual(result.byId.get("RSD-2dcc52583d7b").state, RESIDUE_STATES.OPEN_WORK);
    assert.ok(result.findings.some((finding) => finding.code === RESIDUE_FINDING_CODES.RESOLUTION_INVALID));
  });

  it("treats a valid retirement record with active marker as pending crystallize coverage", () => {
    const result = classifyResidueLifecycle({
      readmeText: STRUCTURED,
      retirementRecords: [RETIREMENT],
      graph: GRAPH,
      evaluatePredicate: () => true,
    });
    const state = result.byId.get("RSD-2dcc52583d7b");
    assert.equal(state.retirementPending, true);
    assert.equal(state.covered, true);
    assert.ok(result.findings.some((finding) => finding.code === RESIDUE_FINDING_CODES.RETIREMENT_PENDING));
  });

  it("marks a stale retirement predicate as invalid and not covered", () => {
    const result = classifyResidueLifecycle({
      readmeText: STRUCTURED,
      retirementRecords: [RETIREMENT],
      graph: GRAPH,
      evaluatePredicate: () => false,
    });
    const state = result.byId.get("RSD-2dcc52583d7b");
    assert.equal(state.covered, false);
    assert.ok(result.findings.some((finding) => finding.code === RESIDUE_FINDING_CODES.RETIREMENT_STALE));
  });
});

// @verifies C002
describe("validateResidueResolution", () => {
  it("requires residueResolution when residueIds is non-empty for new tickets", () => {
    const result = validateResidueResolution({
      id: 1,
      phaseId: 1,
      status: "todo",
      residueIds: ["RSD-2dcc52583d7b"],
    });
    assert.equal(result.ok, false);
    assert.equal(result.legacy, true);
    assert.match(result.errors.join(" "), /residueResolution/);
  });

  it("accepts valid remove and retire definitions and rejects mismatches", () => {
    const remove = validateResidueResolution({
      residueIds: ["RSD-2dcc52583d7b"],
      residueResolution: { mode: "remove", residueIds: ["RSD-2dcc52583d7b"] },
    });
    assert.equal(remove.ok, true);
    const retire = validateResidueResolution({
      residueIds: ["RSD-2dcc52583d7b"],
      residueResolution: {
        mode: "retire",
        residueIds: ["RSD-2dcc52583d7b"],
        retirementRef: "RET-2dcc52583d7b",
      },
    });
    assert.equal(retire.ok, true);
    const mismatch = validateResidueResolution({
      residueIds: ["RSD-2dcc52583d7b"],
      residueResolution: { mode: "remove", residueIds: ["RSD-other0000001"] },
    });
    assert.equal(mismatch.ok, false);
    const missingRef = validateResidueResolution({
      residueIds: ["RSD-2dcc52583d7b"],
      residueResolution: { mode: "retire", residueIds: ["RSD-2dcc52583d7b"] },
    });
    assert.equal(missingRef.ok, false);
  });

  it("accepts tickets without residueIds", () => {
    assert.deepEqual(validateResidueResolution({ id: 1, residueIds: [] }), {
      ok: true,
      legacy: false,
      errors: [],
      mode: null,
    });
  });
});

// @verifies C003
describe("validateRequirementRetirement", () => {
  it("accepts a linked retirement under pinned condition and reopens when stale", () => {
    const options = { graph: GRAPH, evaluatePredicate: () => true };
    const valid = validateRequirementRetirement(RETIREMENT, options);
    assert.equal(valid.ok, true);
    assert.equal(valid.reopened, false);

    const stale = validateRequirementRetirement(RETIREMENT, {
      graph: GRAPH,
      evaluatePredicate: () => false,
    });
    assert.equal(stale.ok, false);
    assert.equal(stale.reopened, true);
    assert.match(stale.errors.join(" "), /condition/);
  });

  it("rejects missing condition, missing supersedes linkage, and unsafe amendment path", () => {
    const noCondition = validateRequirementRetirement(
      { ...RETIREMENT, condition: null },
      { graph: GRAPH, evaluatePredicate: () => true },
    );
    assert.equal(noCondition.ok, false);

    const noLink = validateRequirementRetirement(RETIREMENT, {
      graph: { nodes: GRAPH.nodes, edges: [] },
      evaluatePredicate: () => true,
    });
    assert.equal(noLink.ok, false);
    assert.match(noLink.errors.join(" "), /supersedes/);

    const unsafePath = validateRequirementRetirement(
      { ...RETIREMENT, amendmentPath: "../outside.json" },
      { graph: GRAPH, evaluatePredicate: () => true },
    );
    assert.equal(unsafePath.ok, false);
  });
});

describe("buildResidueFingerprint", () => {
  it("is deterministic and changes when residue coverage or resolution changes", () => {
    const base = {
      readmeText: STRUCTURED,
      tickets: { phases: [{ id: 1, tickets: [] }] },
    };
    const first = buildResidueFingerprint(base);
    assert.equal(buildResidueFingerprint(base), first);
    const withOpen = {
      ...base,
      tickets: {
        phases: [{
          id: 1,
          tickets: [{
            id: 2,
            phaseId: 1,
            status: "planned",
            residueIds: ["RSD-2dcc52583d7b"],
            residueResolution: { mode: "remove", residueIds: ["RSD-2dcc52583d7b"] },
          }],
        }],
      },
    };
    assert.notEqual(buildResidueFingerprint(withOpen), first);
  });
});

// @verifies C006
describe("auditWorkspaceResidues", () => {
  it("reports deterministic per-package transitions without writing files", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-residue-audit-"));
    try {
      const activeDir = join(root, "pkg-active");
      mkdirSync(activeDir);
      writeFileSync(join(activeDir, "README.md"), STRUCTURED);
      writeFileSync(
        join(activeDir, "Tickets.json"),
        JSON.stringify({
          phases: [{
            id: 1,
            tickets: [{ id: 24, phaseId: 1, status: "reviewed", residueIds: ["RSD-2dcc52583d7b"] }],
          }],
        }),
      );
      const staleDir = join(root, "pkg-stale");
      mkdirSync(staleDir);
      writeFileSync(join(staleDir, "README.md"), "# Package\n\n## Complete\n\nProse.\n");
      writeFileSync(
        join(staleDir, "CRYSTALIZE-Status.json"),
        JSON.stringify({ grill: { residues: [{ id: "RSD-stale000001", state: "persisting" }] } }),
      );
      const before = snapshotTree(root);
      const report = auditWorkspaceResidues(root);
      assert.deepEqual(report.byPackage["pkg-active"].activeIds, ["RSD-2dcc52583d7b"]);
      assert.equal(report.byPackage["pkg-active"].states["RSD-2dcc52583d7b"], RESIDUE_STATES.ATTEMPTED_UNRESOLVED);
      assert.deepEqual(report.byPackage["pkg-stale"].activeIds, []);
      assert.deepEqual(snapshotTree(root), before);
      const policySource = readFileSync(
        new URL("../../.claude/scripts/drill-rfc-down/lib/residue-lifecycle.mjs", import.meta.url),
        "utf8",
      );
      assert.equal(/gaia-network|gaia-grpc|doors-conformance|rtx-connector|p2pbx|lowma|shyme\//.test(policySource), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function snapshotTree(root) {
  const entries = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const full = join(directory, name);
      const stat = statSync(full);
      if (stat.isDirectory()) walk(full);
      else entries.push(`${full}:${readFileSync(full, "utf8")}`);
    }
  };
  walk(root);
  return entries;
}


// @verifies C001
describe("findRequirementGraphFile", () => {
  it("prefers RFC-GRAPH.json and resolves a unique suffixed graph otherwise", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-graph-file-"));
    try {
      writeFileSync(join(root, "RFC-GRAPH.json"), "{}");
      assert.equal(findRequirementGraphFile(root), join(root, "RFC-GRAPH.json"));
      const alternate = join(root, "alt");
      mkdirSync(alternate);
      writeFileSync(join(alternate, "SYSTEM-GRAPH.json"), "{}");
      writeFileSync(join(alternate, "SYSTEM-GRAPH.json.delta.json"), "{}");
      assert.equal(findRequirementGraphFile(alternate), join(alternate, "SYSTEM-GRAPH.json"));
      writeFileSync(join(alternate, "OTHER-GRAPH.json"), "{}");
      assert.equal(findRequirementGraphFile(alternate), null);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
