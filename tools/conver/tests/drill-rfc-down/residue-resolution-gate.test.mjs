// residue-resolution-gate.test.mjs — lifecycle-aware gate findings and coverage compatibility.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateResidueCoverage } from "../../.claude/scripts/drill-rfc-down/lib/residue-coverage.mjs";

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
  nodes: [{ id: "N0160" }, { id: "N0999" }],
  edges: [{ from: "N0999", to: "N0160", type: "supersedes" }],
};

const RETIREMENT = {
  residueId: "RSD-2dcc52583d7b",
  requirementNodeIds: ["N0160"],
  contractIds: ["C994"],
  supersededByNodeIds: ["N0999"],
  amendmentId: "PX-9-1",
  amendmentPath: "amendments/PX-9-1.json",
  condition: { kind: "file-text", path: "Cargo.toml", pattern: "iroh", expected: true },
  retainedInvariantTests: ["src/tests/pinned_ecn_guard.rs"],
};

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function ticketsWith(ticket) {
  return { phases: [{ id: ticket.phaseId ?? 1, tickets: [ticket] }] };
}

// @verifies C004
describe("evaluateResidueCoverage lifecycle integration", () => {
  it("adds RESIDUE_RESOLUTION_REQUIRED for terminal-only legacy coverage", () => {
    const result = evaluateResidueCoverage({
      readmeText: STRUCTURED,
      workspaceReadmeText: "",
      tickets: ticketsWith({
        id: 24,
        phaseId: 1,
        status: "reviewed",
        residueIds: ["RSD-2dcc52583d7b"],
      }),
    });
    assert.deepEqual(result.uncovered, ["RSD-2dcc52583d7b"]);
    assert.equal(result.findings[0].code, "RESIDUE_UNCOVERED");
    assert.ok(result.findings.some((finding) => finding.code === "RESIDUE_RESOLUTION_REQUIRED"));
    assert.equal(result.lifecycle.byId.get("RSD-2dcc52583d7b").state, "ATTEMPTED_UNRESOLVED");
  });

  it("covers a valid structured remove ticket and rejects an invalid resolution ticket", () => {
    const covered = evaluateResidueCoverage({
      readmeText: STRUCTURED,
      tickets: ticketsWith({
        id: 900,
        phaseId: -1,
        status: "todo",
        residueIds: ["RSD-2dcc52583d7b"],
        residueResolution: { mode: "remove", residueIds: ["RSD-2dcc52583d7b"] },
      }),
    });
    assert.deepEqual(covered.covered, [{ id: "RSD-2dcc52583d7b", ticketIds: ["PX-900"] }]);
    assert.equal(covered.gate.exitCode, 0);

    const invalid = evaluateResidueCoverage({
      readmeText: STRUCTURED,
      tickets: ticketsWith({
        id: 901,
        phaseId: -1,
        status: "todo",
        residueIds: ["RSD-2dcc52583d7b"],
        residueResolution: { mode: "persist", residueIds: ["RSD-2dcc52583d7b"] },
      }),
    });
    assert.deepEqual(invalid.uncovered, ["RSD-2dcc52583d7b"]);
    assert.ok(invalid.findings.some((finding) => finding.code === "RESIDUE_RESOLUTION_INVALID"));
  });

  it("reports retirement pending coverage with valid graph linkage and predicate", () => {
    const result = evaluateResidueCoverage({
      readmeText: STRUCTURED,
      tickets: { phases: [] },
      retirementRecords: [RETIREMENT],
      graph: GRAPH,
      evaluatePredicate: () => true,
    });
    assert.deepEqual(result.uncovered, []);
    assert.equal(result.gate.exitCode, 0);
    assert.ok(result.findings.some((finding) => finding.code === "RESIDUE_RETIREMENT_PENDING"));
    assert.equal(result.covered[0].retirementId, "PX-9-1");
  });

  it("reports a stale retirement predicate as uncovered and stale", () => {
    const result = evaluateResidueCoverage({
      readmeText: STRUCTURED,
      tickets: { phases: [] },
      retirementRecords: [RETIREMENT],
      graph: GRAPH,
      evaluatePredicate: () => false,
    });
    assert.deepEqual(result.uncovered, ["RSD-2dcc52583d7b"]);
    assert.equal(result.gate.exitCode, 1);
    assert.ok(result.findings.some((finding) => finding.code === "RESIDUE_RETIREMENT_STALE"));
  });

  it("ignores status-only stale residues by default", () => {
    const result = evaluateResidueCoverage({
      readmeText: "",
      workspaceReadmeText: "",
      tickets: { phases: [] },
      status: { grill: { residues: [{ id: "RSD-stale000001", state: "persisting" }] } },
    });
    assert.deepEqual(result.uncovered, []);
    assert.deepEqual(result.findings, []);
    assert.equal(result.gate.exitCode, 0);
  });
});
