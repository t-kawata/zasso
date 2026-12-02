// stage-acceptance.test.ts — terminal acceptance for every upstream stage.
//
// The acceptance reader is the contract between a stage command and the
// scheduler: artifact existence is not completion, and a recorded counter is
// not a proof. Each fixture states the terminal record the stage itself owns.
// @verifies C001
// @verifies C002
// @verifies C005
// @verifies C006
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
  artifactMessage,
  formatStageAcceptanceError,
  preconditionMessage,
  readStageAcceptance,
} from "./stage-acceptance.js";

const createdRoots: string[] = [];

after(() => {
  for (const root of createdRoots) rmSync(root, { recursive: true, force: true });
});

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function createRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "px475-acceptance-"));
  createdRoots.push(root);
  return root;
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value), "utf8");
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function writeClosureWorkspace(root: string): void {
  writeJson(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), { status: "COMPLETE" });
  writeJson(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), { status: "COMPLETE" });
  writeJson(join(root, "educe-sequences", "EVIDENCE-MANIFEST.json"), {});
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function writeSmoothStatus(root: string, exitCode: number): void {
  writeJson(join(root, "smooth-sequences", "status.json"), {
    generation: 23,
    verdict: { exitCode, findings: 0, blocked: 0, readings: 0, withheld: 0 },
  });
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function writeCertificate(root: string, status: string, open = 0): void {
  writeJson(join(root, "smooth-sequences", "COMPLETION-CERTIFICATE.json"), {
    status,
    obligations: { total: 2721, closed: 2721 - open, open },
  });
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function writeStepStatus(directory: string, file: string, currentStep: number | string, steps: Record<string, string>): void {
  writeJson(join(directory, file), { currentStep, steps });
}

describe("readStageAcceptance — smooth", () => {
  it("rejects a missing smooth status", () => {
    const root = createRoot();
    const acceptance = readStageAcceptance("smooth", { root });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "MISSING_SMOOTH_STATUS");
  });

  it("rejects a non-pass smooth verdict", () => {
    const root = createRoot();
    writeSmoothStatus(root, 1);
    const acceptance = readStageAcceptance("smooth", { root });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "SMOOTH_VERDICT_NOT_PASS");
  });

  it("accepts a non-closure pass without a certificate", () => {
    const root = createRoot();
    writeSmoothStatus(root, 0);
    const acceptance = readStageAcceptance("smooth", { root });
    assert.equal(acceptance.accepted, true);
  });

  it("rejects a closure workspace with no certificate", () => {
    const root = createRoot();
    writeClosureWorkspace(root);
    writeSmoothStatus(root, 0);
    const acceptance = readStageAcceptance("smooth", { root });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "MISSING_SMOOTH_CERTIFICATE");
  });

  it("rejects a legacy pass whose certificate is incomplete", () => {
    const root = createRoot();
    writeClosureWorkspace(root);
    writeSmoothStatus(root, 0);
    writeCertificate(root, "incomplete", 2533);
    const acceptance = readStageAcceptance("smooth", { root });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "SMOOTH_CERTIFICATE_INCOMPLETE");
    assert.match(acceptance.reason, /2533/);
  });

  it("accepts a closure pass whose certificate is complete", () => {
    const root = createRoot();
    writeClosureWorkspace(root);
    writeSmoothStatus(root, 0);
    writeCertificate(root, "complete");
    const acceptance = readStageAcceptance("smooth", { root });
    assert.equal(acceptance.accepted, true);
  });
});

describe("readStageAcceptance — step-status stages", () => {
  it("rejects a missing graphify status", () => {
    const root = createRoot();
    const directory = join(root, "pkg-a");
    mkdirSync(directory, { recursive: true });
    writeJson(join(directory, "RFC-GRAPH.json"), {});
    const acceptance = readStageAcceptance("graphify", { root, packagePath: "pkg-a", directory });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "GRAPHIFY_STATUS_MISSING");
  });

  it("rejects a partial graphify status even when the graph exists", () => {
    const root = createRoot();
    const directory = join(root, "pkg-a");
    mkdirSync(directory, { recursive: true });
    writeJson(join(directory, "RFC-GRAPH.json"), {});
    writeStepStatus(directory, "RFC-GRAPHIFY-Status.json", 1, {
      "0": "done",
      "1": "pending",
      "2": "pending",
      "3": "pending",
      "4": "pending",
      "5": "pending",
    });
    const acceptance = readStageAcceptance("graphify", { root, packagePath: "pkg-a", directory });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "GRAPHIFY_STEPS_INCOMPLETE");
    assert.match(acceptance.reason, /currentStep=1/);
    assert.match(acceptance.reason, /1, 2, 3, 4, 5/);
  });

  it("accepts a graphify status whose steps are all done", () => {
    const root = createRoot();
    const directory = join(root, "pkg-a");
    mkdirSync(directory, { recursive: true });
    writeStepStatus(directory, "RFC-GRAPHIFY-Status.json", 6, {
      "0": "done",
      "1": "done",
      "2": "done",
      "3": "done",
      "4": "done",
      "5": "done",
    });
    const acceptance = readStageAcceptance("graphify", { root, packagePath: "pkg-a", directory });
    assert.equal(acceptance.accepted, true);
  });

  it("rejects a partial boundify status", () => {
    const root = createRoot();
    const directory = join(root, "pkg-a");
    mkdirSync(directory, { recursive: true });
    writeStepStatus(directory, "RFC-BOUNDIFY-Status.json", 2, { "0": "done", "1": "done", "2": "pending", "3": "pending" });
    const acceptance = readStageAcceptance("boundify", { root, packagePath: "pkg-a", directory });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "BOUNDIFY_STEPS_INCOMPLETE");
  });

  it("rejects a partial split status", () => {
    const root = createRoot();
    const directory = join(root, "pkg-a");
    mkdirSync(directory, { recursive: true });
    writeStepStatus(directory, "RFC-SPLIT-Status.json", "5-3", { "5-3": "pending", "6": "pending" });
    const acceptance = readStageAcceptance("split", { root, packagePath: "pkg-a", directory });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "SPLIT_STEPS_INCOMPLETE");
  });
});

describe("readStageAcceptance — workspace stages", () => {
  it("rejects workspacify until both manifests are COMPLETE", () => {
    const root = createRoot();
    writeJson(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), { status: "INCOMPLETE" });
    writeJson(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), { status: "COMPLETE" });
    const acceptance = readStageAcceptance("workspacify", { root });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "WORKSPACIFY_MANIFESTS_INCOMPLETE");
  });

  it("accepts workspacify when both manifests are COMPLETE", () => {
    const root = createRoot();
    writeJson(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), { status: "COMPLETE" });
    writeJson(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), { status: "COMPLETE" });
    assert.equal(readStageAcceptance("workspacify", { root }).accepted, true);
  });

  it("rejects educe until every phase is done", () => {
    const root = createRoot();
    writeJson(join(root, "educe-sequences", "status.json"), {
      generation: 2,
      phases: [{ id: 1, status: "done" }, { id: 2, status: "pending" }],
    });
    const acceptance = readStageAcceptance("educe", { root });
    assert.equal(acceptance.accepted, false);
    if (acceptance.accepted) return;
    assert.equal(acceptance.code, "EDUCE_PHASES_INCOMPLETE");
  });

  it("accepts educe when every phase is done", () => {
    const root = createRoot();
    writeJson(join(root, "educe-sequences", "status.json"), {
      generation: 2,
      phases: [{ id: 1, status: "done" }, { id: 2, status: "done" }],
    });
    assert.equal(readStageAcceptance("educe", { root }).accepted, true);
  });

  it("leaves explain and grill to their existing counters", () => {
    const root = createRoot();
    assert.equal(readStageAcceptance("explain", { root }).accepted, true);
    assert.equal(readStageAcceptance("grill", { root }).accepted, true);
  });
});

describe("stage gate messages", () => {
  it("distinguishes a precondition file from an artifact file", () => {
    const precondition = preconditionMessage("graphify", "/ws/pkg/RFC.md");
    const artifact = artifactMessage("graphify", "/ws/pkg/RFC-GRAPH.json");
    assert.match(precondition, /before it runs/);
    assert.match(artifact, /ran but did not produce/);
    assert.notEqual(precondition, artifact);
  });

  it("formats an acceptance error with code, reason and a bounded response", () => {
    const message = formatStageAcceptanceError(
      "smooth",
      "/ws",
      { accepted: false, code: "SMOOTH_CERTIFICATE_INCOMPLETE", reason: "certificate status=incomplete" },
      "x".repeat(5000),
    );
    assert.match(message, /SMOOTH_CERTIFICATE_INCOMPLETE/);
    assert.match(message, /certificate status=incomplete/);
    assert.match(message, /last command response:/);
    assert.ok(message.length < 5000 + 400, "the response must be bounded");
  });
});
