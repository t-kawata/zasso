// command-completion-oracles.test.ts — terminal oracle coverage for all conver commands.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CompletionRequest, CompletionTarget } from "./command-completion.js";
import { captureCompletionSnapshot, createCompletionOracle } from "./command-completion-oracles.js";
import type { CompletionCommand } from "./command-completion.js";

const ALL_COMMANDS: readonly CompletionCommand[] = [
  "workspacify", "educe", "explain", "grill", "smooth", "graphify", "boundify", "split",
  "make", "plan", "start", "review", "resolve", "consolidate", "find", "crystalize", "drill",
];

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function makeTarget(prefix: string): CompletionTarget {
  const root = mkdtempSync(join(tmpdir(), prefix));
  mkdirSync(join(root, ".claude", "scripts"), { recursive: true });
  return { root, packagePath: ".", directory: root, packageId: "pkg-a", cwd: root, round: 1 };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function writeTickets(root: string, status: string): void {
  writeFileSync(join(root, "Tickets.json"), JSON.stringify({
    round: 1,
    phases: [{ id: 1, name: "P1", tickets: [{ id: 1, phaseId: 1, status, title: "t" }] }],
  }));
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function request(command: CompletionCommand, target: CompletionTarget, before = captureCompletionSnapshot(target), after = captureCompletionSnapshot(target)): CompletionRequest {
  return { command, target, before, after };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function acceptedWithChange(command: CompletionCommand, mutate: (root: string) => void, gateResults?: Partial<Record<CompletionCommand, { exitCode: number | null; stdout: string; stderr: string }>>): CompletionRequest {
  const target = makeTarget(`completion-${command}-`);
  const before = captureCompletionSnapshot(target);
  mutate(target.root);
  const after = captureCompletionSnapshot(target, gateResults === undefined ? {} : { gateResults });
  return { command, target, before, after };
}

describe("completion oracles", () => {
  // @verifies C004
  it("C004 accepts the documented terminal state for every command", () => {
    const cases: Record<CompletionCommand, () => CompletionRequest> = {
      workspacify: () => acceptedWithChange("workspacify", (root) => {
        writeFileSync(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
        writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
      }),
      educe: () => acceptedWithChange("educe", (root) => {
        mkdirSync(join(root, "educe-sequences"), { recursive: true });
        writeFileSync(join(root, "educe-sequences", "status.json"), JSON.stringify({ phases: [{ status: "done" }] }));
      }),
      explain: () => acceptedWithChange("explain", (root) => writeFileSync(join(root, "EXPLAIN-RFC-SEED.md"), "# seed\n"), { explain: { exitCode: 0, stdout: "", stderr: "" } }),
      grill: () => {
        const target = makeTarget("completion-grill-");
        writeFileSync(join(target.root, "Status.json"), JSON.stringify({ state: "GRILLING", distributionGeneration: 1 }));
        const before = captureCompletionSnapshot(target);
        writeFileSync(join(target.root, "Status.json"), JSON.stringify({ state: "DONE", distributionGeneration: 2 }));
        return request("grill", target, before, captureCompletionSnapshot(target));
      },
      smooth: () => acceptedWithChange("smooth", (root) => {
        mkdirSync(join(root, "smooth-sequences"), { recursive: true });
        writeFileSync(join(root, "smooth-sequences", "status.json"), JSON.stringify({ verdict: { exitCode: 0 } }));
      }),
      graphify: () => acceptedWithChange("graphify", (root) => writeFileSync(join(root, "RFC-GRAPHIFY-Status.json"), JSON.stringify({ steps: { a: "done" } }))),
      boundify: () => acceptedWithChange("boundify", (root) => writeFileSync(join(root, "RFC-BOUNDIFY-Status.json"), JSON.stringify({ steps: { a: "done" } }))),
      split: () => acceptedWithChange("split", (root) => writeFileSync(join(root, "RFC-SPLIT-Status.json"), JSON.stringify({ steps: { a: "done" } }))),
      make: () => {
        const target = makeTarget("completion-make-");
        writeTickets(target.root, "todo");
        const before = captureCompletionSnapshot(target);
        writeTickets(target.root, "made");
        return request("make", target, before, captureCompletionSnapshot(target));
      },
      plan: () => {
        const target = makeTarget("completion-plan-");
        writeTickets(target.root, "made");
        const before = captureCompletionSnapshot(target);
        writeTickets(target.root, "planned");
        return request("plan", target, before, captureCompletionSnapshot(target));
      },
      start: () => {
        const target = makeTarget("completion-start-");
        writeTickets(target.root, "planned");
        const before = captureCompletionSnapshot(target);
        writeTickets(target.root, "in_progress");
        return request("start", target, before, captureCompletionSnapshot(target));
      },
      review: () => {
        const target = makeTarget("completion-review-");
        writeTickets(target.root, "in_progress");
        const before = captureCompletionSnapshot(target);
        writeTickets(target.root, "reviewed");
        return request("review", target, before, captureCompletionSnapshot(target));
      },
      resolve: () => {
        const target = makeTarget("completion-resolve-");
        const before = captureCompletionSnapshot(target);
        appendFileSync(join(target.root, ".conver-history.jsonl"), JSON.stringify({ command: "resolve-ticket", stage: "resolve", status: "COMPLETE", at: new Date().toISOString() }) + "\n");
        return request("resolve", target, before, captureCompletionSnapshot(target));
      },
      consolidate: () => acceptedWithChange("consolidate", () => {}, { consolidate: { exitCode: 0, stdout: "", stderr: "" } }),
      find: () => {
        const target = makeTarget("completion-find-");
        const before = captureCompletionSnapshot(target);
        writeFileSync(join(target.root, "OMISSION-CONVERGENCE-V3.json"), JSON.stringify({ version: 1, runs: [{ at: "2026-01-01T00:00:00.000Z" }] }));
        const after = captureCompletionSnapshot(target, { gateResults: { find: { exitCode: 0, stdout: JSON.stringify({ unfinished: false, evidence: [] }), stderr: "" } } });
        return request("find", target, before, after);
      },
      crystalize: () => acceptedWithChange("crystalize", (root) => writeFileSync(join(root, "README.md"), "# readme\n"), { crystalize: { exitCode: 0, stdout: "", stderr: "" } }),
      drill: () => acceptedWithChange("drill", (root) => writeFileSync(join(root, "DRILL-REPORT.json"), JSON.stringify({ state: "COMPLETE" }))),
    };
    const oracle = createCompletionOracle({ capability: true });
    for (const command of ALL_COMMANDS) {
      const verdict = oracle.judge(cases[command]());
      assert.equal(verdict.accepted, true, `expected accepted for ${command}: ${verdict.code} ${verdict.reason}`);
      assert.equal(verdict.verified, true);
    }
    assert.equal(ALL_COMMANDS.length, 17);
  });

  // @verifies C001 C004
  it("C001 C004 rejects incomplete, malformed and unknown commands with named codes", () => {
    const oracle = createCompletionOracle({ capability: true });
    const target = makeTarget("completion-reject-");
    writeFileSync(join(target.root, "RFC-GRAPHIFY-Status.json"), JSON.stringify({ steps: { a: "pending" } }));
    const graphify = oracle.judge(request("graphify", target));
    assert.equal(graphify.accepted, false);
    assert.equal(graphify.code, "GRAPHIFY_STEPS_INCOMPLETE");

    const grillTarget = makeTarget("completion-grill-bad-");
    writeFileSync(join(grillTarget.root, "Status.json"), "{broken");
    const grill = oracle.judge(request("grill", grillTarget));
    assert.equal(grill.accepted, false);
    assert.equal(grill.code, "GRILL_STATUS_INVALID");

    const resolvTarget = makeTarget("completion-resolve-bad-");
    appendFileSync(join(resolvTarget.root, ".conver-history.jsonl"), JSON.stringify({ command: "resolve-ticket", status: "BLOCKED_PREREQUISITE" }) + "\n");
    const resolve = oracle.judge(request("resolve", resolvTarget));
    assert.equal(resolve.accepted, false);
    assert.equal(resolve.code, "RESOLVE_NOT_FINISHED");

    const findTarget = makeTarget("completion-find-bad-");
    writeTickets(findTarget.root, "remanded");
    const find = oracle.judge(request("find", findTarget));
    assert.equal(find.accepted, false);
    assert.equal(find.code, "FIND_UNFINISHED");

    const consolidate = oracle.judge({
      ...request("consolidate", target),
      after: captureCompletionSnapshot(target, { gateResults: { consolidate: { exitCode: 1, stdout: "", stderr: "gate failed" } } }),
    });
    assert.equal(consolidate.accepted, false);
    assert.equal(consolidate.code, "CONSOLIDATE_GATE_FAILED");

    const unknown = oracle.judge({ ...request("find", target), command: "unknown-command" as never });
    assert.equal(unknown.accepted, false);
    assert.equal(unknown.code, "UNKNOWN_COMMAND");
  });

  // @verifies C004
  it("C004 reports legacy capability absent as accepted but unverified", () => {
    const target = makeTarget("completion-legacy-");
    const oracle = createCompletionOracle({ capability: false });
    const verdict = oracle.judge(request("find", target));
    assert.equal(verdict.accepted, true);
    assert.equal(verdict.verified, false);
    assert.equal(verdict.code, "LEGACY_CAPABILITY_ABSENT");
  });

  // @verifies C003 C005
  it("C003 C005 rejects unfinished find evidence even when the detector says clean and requires round proof", () => {
    const target = makeTarget("completion-find-evidence-");
    const before = captureCompletionSnapshot(target);
    writeFileSync(join(target.root, "Ticket.json.tmp"), "x");
    writeFileSync(join(target.root, "_tmp-omissions-20260101000000.json"), "[]");
    const after = captureCompletionSnapshot(target, { gateResults: { find: { exitCode: 0, stdout: JSON.stringify({ unfinished: false, evidence: [] }), stderr: "" } } });
    const oracle = createCompletionOracle({ capability: true });
    const verdict = oracle.judge(request("find", target, before, after));
    assert.equal(verdict.accepted, false);
    assert.equal(verdict.code, "FIND_UNFINISHED");
  });

  // @verifies C003
  it("C003 accepts a clean find when the detector only sees the runner's boundary marker", () => {
    const target = makeTarget("completion-find-boundary-");
    mkdirSync(join(target.root, ".claude", "scripts", "tickets"), { recursive: true });
    writeFileSync(
      join(target.root, ".claude", "scripts", "tickets", "detect-unfinished-find.js"),
      [
        "const fs = require('node:fs');",
        "const boundary = fs.existsSync('.conver-boundary.json') ? JSON.parse(fs.readFileSync('.conver-boundary.json', 'utf8')) : null;",
        "const unfinished = Boolean(boundary && boundary.find && boundary.find.status === 'IN_PROGRESS');",
        "process.stdout.write(JSON.stringify({ unfinished, evidence: unfinished ? [{ kind: 'boundary' }] : [] }));",
        "process.exit(unfinished ? 10 : 0);",
      ].join("\n"),
    );
    writeTickets(target.root, "reviewed");
    writeFileSync(join(target.root, ".conver-boundary.json"), JSON.stringify({ version: 1, find: { status: "IN_PROGRESS" } }));
    const before = captureCompletionSnapshot(target);
    writeFileSync(join(target.root, "OMISSION-CONVERGENCE-V3.json"), JSON.stringify({ version: 1, runs: [{ at: "2026-12-16T04:08:13.735Z" }] }));
    const after = captureCompletionSnapshot(target);
    const verdict = createCompletionOracle({ capability: true }).judge(request("find", target, before, after));
    assert.equal(verdict.accepted, true, `${verdict.code}: ${verdict.reason}`);
  });

  // @verifies C003
  it("C003 still rejects find evidence beyond the boundary marker", () => {
    const target = makeTarget("completion-find-queue-");
    mkdirSync(join(target.root, ".claude", "scripts", "tickets"), { recursive: true });
    writeFileSync(
      join(target.root, ".claude", "scripts", "tickets", "detect-unfinished-find.js"),
      [
        "process.stdout.write(JSON.stringify({ unfinished: true, evidence: [{ kind: 'boundary' }, { kind: 'queue' }] }));",
        "process.exit(10);",
      ].join("\n"),
    );
    writeTickets(target.root, "reviewed");
    const before = captureCompletionSnapshot(target);
    writeFileSync(join(target.root, "OMISSION-CONVERGENCE-V3.json"), JSON.stringify({ version: 1, runs: [{ at: "2026-12-16T04:08:13.735Z" }] }));
    const after = captureCompletionSnapshot(target);
    const verdict = createCompletionOracle({ capability: true }).judge(request("find", target, before, after));
    assert.equal(verdict.accepted, false);
    assert.equal(verdict.code, "FIND_UNFINISHED");
    assert.match(verdict.reason, /queue/);
    assert.doesNotMatch(verdict.reason, /boundary/);
  });

  // @verifies C003
  it("C003 rejects a find with only a boundary marker and no round proof", () => {
    const target = makeTarget("completion-find-no-proof-");
    mkdirSync(join(target.root, ".claude", "scripts", "tickets"), { recursive: true });
    writeFileSync(
      join(target.root, ".claude", "scripts", "tickets", "detect-unfinished-find.js"),
      [
        "process.stdout.write(JSON.stringify({ unfinished: true, evidence: [{ kind: 'boundary' }] }));",
        "process.exit(10);",
      ].join("\n"),
    );
    writeTickets(target.root, "reviewed");
    writeFileSync(join(target.root, ".conver-boundary.json"), JSON.stringify({ version: 1, find: { status: "IN_PROGRESS" } }));
    const before = captureCompletionSnapshot(target);
    const after = captureCompletionSnapshot(target);
    const verdict = createCompletionOracle({ capability: true }).judge(request("find", target, before, after));
    assert.equal(verdict.accepted, false);
    assert.equal(verdict.code, "ROUND_PROOF_MISSING");
  });

  // @verifies C003 C004
  it("C003 C004 accepts a drill run that rewrites the session report under drills/ and rejects an unchanged report", () => {
    const oracle = createCompletionOracle({ capability: true });
    const target = makeTarget("completion-drill-session-");
    writeFileSync(join(target.root, "Tickets.json"), JSON.stringify({
      phases: [],
      metadata: { resolvedPaths: { rfcPath: "RFC.md", graphPath: "RFC-GRAPH.json", dirsTreePath: "RFC-Dirs-Tree.json" } },
    }));
    mkdirSync(join(target.root, "drills"), { recursive: true });
    const before = captureCompletionSnapshot(target);
    writeFileSync(join(target.root, "drills", "DRILL-REPORT.json"), JSON.stringify({ state: "COMPLETE", generatedAt: "2026-12-16T04:00:00.000Z" }));
    const accepted = oracle.judge(request("drill", target, before, captureCompletionSnapshot(target)));
    assert.equal(accepted.accepted, true, `${accepted.code}: ${accepted.reason}`);

    const unchangedBefore = captureCompletionSnapshot(target);
    const unchanged = oracle.judge(request("drill", target, unchangedBefore, captureCompletionSnapshot(target)));
    assert.equal(unchanged.accepted, false);
    assert.equal(unchanged.code, "ROUND_PROOF_MISSING");
  });

  // @verifies C003 C004
  it("C003 C004 resolves the drill session report from metadata.source when resolvedPaths is absent", () => {
    const oracle = createCompletionOracle({ capability: true });
    const target = makeTarget("completion-drill-source-");
    mkdirSync(join(target.root, "nested"), { recursive: true });
    writeFileSync(join(target.root, "nested", "RFC.md"), "# rfc\n");
    writeFileSync(join(target.root, "Tickets.json"), JSON.stringify({
      phases: [],
      metadata: { source: "nested/RFC.md" },
    }));
    mkdirSync(join(target.root, "nested", "drills"), { recursive: true });
    const before = captureCompletionSnapshot(target);
    writeFileSync(
      join(target.root, "nested", "drills", "DRILL-REPORT.json"),
      JSON.stringify({ state: "COMPLETE", generatedAt: "2026-12-16T04:00:00.000Z" }),
    );
    const accepted = oracle.judge(request("drill", target, before, captureCompletionSnapshot(target)));
    assert.equal(accepted.accepted, true, `${accepted.code}: ${accepted.reason}`);
  });
});
