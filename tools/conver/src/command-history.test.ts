// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
// command-history.test.ts — FIFO history, repetition detection and escalation.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COMMAND_HISTORY_LIMIT,
  CommandHistory,
  MAX_ESCALATIONS,
  StopRequestedError,
  composePrompt,
  COMPLETION_REPORT_DIRECTIVE,
  CROSS_PACKAGE_DIRECTIVE,
  SILENCE_UNTIL_COMPLETION_DIRECTIVE,
  EDUCE_FIXED_SPEC_OVERRIDE,
  ESCALATION_MESSAGES,
  MUSE_SILENCE_MESSAGES,
  isMuseModel,
  EXPLAIN_OVERRIDE,
  GRILL_OVERRIDE,
  DRILL_OVERRIDE,
  NON_INTERACTIVE_OVERRIDE,
  RESUME_MARKER,
} from "./command-history.js";
import type { CommandExecution } from "./command-history.js";

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function execution(overrides: Partial<CommandExecution> = {}): CommandExecution {
  return {
    workspace: "doors",
    packageName: "doors-core",
    ticketKey: "P0-1",
    command: "/make-ticket",
    statusBefore: "todo",
    at: 0,
    ...overrides,
  };
}

describe("CommandHistory", () => {
  it("keeps at most ten executions and evicts only the oldest", () => {
    const history = new CommandHistory();
    for (let index = 0; index < COMMAND_HISTORY_LIMIT + 2; index++) {
      history.record(execution({ command: `/command-${index}` }));
    }
    const snapshot = history.snapshot();
    assert.strictEqual(snapshot.length, COMMAND_HISTORY_LIMIT);
    assert.strictEqual(snapshot[0]?.command, "/command-2");
    assert.strictEqual(snapshot[snapshot.length - 1]?.command, `/command-${COMMAND_HISTORY_LIMIT + 1}`);
  });

  it("detects the same ticket and command in the FIFO", () => {
    const history = new CommandHistory();
    history.record(execution());
    assert.strictEqual(history.hasRepeated("P0-1", "/make-ticket"), true);
    assert.strictEqual(history.hasRepeated("P0-2", "/make-ticket"), false);
    assert.strictEqual(history.hasRepeated("P0-1", "/review-ticket"), false);
  });

  // @verifies C004
  it("C004: three stronger English prompts are sent and then conver stops", () => {
    const history = new CommandHistory();
    for (let level = 1; level <= MAX_ESCALATIONS; level++) {
      assert.strictEqual(history.nextEscalation("P0-1", "/make-ticket"), level);
    }
    assert.throws(
      () => history.nextEscalation("P0-1", "/make-ticket"),
      (error: unknown) =>
        error instanceof StopRequestedError && error.reason === "escalation-exhausted",
    );
  });

  it("resets escalation counters for a ticket when the status advances", () => {
    const history = new CommandHistory();
    history.nextEscalation("P0-1", "/make-ticket");
    history.resetTicket("P0-1");
    assert.strictEqual(history.nextEscalation("P0-1", "/make-ticket"), 1);
  });
});

describe("composePrompt", () => {
  it("separates the command from the directive by two newlines", () => {
    const prompt = composePrompt("/make-ticket P0-1", 0);
    assert.ok(prompt.startsWith("/make-ticket P0-1\n\n"));
    assert.ok(prompt.includes(CROSS_PACKAGE_DIRECTIVE));
  });

  it("marks a repeated execution after a blank line and before every directive", () => {
    const prompt = composePrompt("/make-ticket P0-1", 0, undefined, undefined, true);
    assert.ok(
      prompt.startsWith(
        `/make-ticket P0-1\n\n${RESUME_MARKER}\n\n${CROSS_PACKAGE_DIRECTIVE}`,
      ),
    );
    assert.ok(prompt.indexOf(RESUME_MARKER) < prompt.indexOf(COMPLETION_REPORT_DIRECTIVE));
  });

  it("keeps the marker after the command line when the command carries a suffix", () => {
    const command = "/find-omissions\n\nFIND RESUME DIRECTIVE";
    const prompt = composePrompt(command, 0, undefined, undefined, true);
    assert.ok(
      prompt.startsWith(
        `/find-omissions\n\n${RESUME_MARKER}\n\nFIND RESUME DIRECTIVE\n\n${CROSS_PACKAGE_DIRECTIVE}`,
      ),
    );
  });

  it("leaves the first execution free of the resume marker", () => {
    for (const isResume of [undefined, false]) {
      const prompt = composePrompt("/make-ticket P0-1", 0, undefined, undefined, isResume);
      assert.strictEqual(
        prompt.startsWith("/make-ticket P0-1\n\n"),
        true,
        `isResume=${String(isResume)} moved the command off the first line`,
      );
      assert.strictEqual(prompt.includes(RESUME_MARKER), false);
    }
  });

  it("orders resume, reference, override and escalation without duplicating the marker", () => {
    const prompt = composePrompt("/make-ticket P0-1", 1, DRILL_OVERRIDE, "REF: doors-core", true);
    const positions = [
      prompt.indexOf(RESUME_MARKER),
      prompt.indexOf(CROSS_PACKAGE_DIRECTIVE),
      prompt.indexOf("REF: doors-core"),
      prompt.indexOf(DRILL_OVERRIDE),
      prompt.indexOf(ESCALATION_MESSAGES[0]),
    ];
    assert.deepStrictEqual(
      [...positions].sort((left, right) => left - right),
      positions,
    );
    assert.strictEqual(prompt.split(RESUME_MARKER).length - 1, 1);
  });

  it("pins the completion report rule: telegraphic, max 100 chars, no details", () => {
    assert.strictEqual(
      COMPLETION_REPORT_DIRECTIVE,
      "On completion: brief telegraphic report, max 100 chars. No details.",
    );
  });

  it("carries the completion report rule at every escalation level", () => {
    for (let level = 0; level <= MAX_ESCALATIONS; level++) {
      const prompt = composePrompt("/consolidate-stubs", level);
      assert.ok(
        prompt.includes(COMPLETION_REPORT_DIRECTIVE),
        `level=${level} lost the completion report rule`,
      );
    }
  });

  it("pins the silence-until-completion rule", () => {
    assert.strictEqual(
      SILENCE_UNTIL_COMPLETION_DIRECTIVE,
      "Never speak to a human until the work is run to completion.",
    );
  });

  it("carries the silence rule at every escalation level and composition variant", () => {
    for (let level = 0; level <= MAX_ESCALATIONS; level++) {
      for (const isResume of [false, true]) {
        const prompt = composePrompt("/make-ticket P0-1", level, DRILL_OVERRIDE, "REF: doors-core", isResume);
        assert.ok(
          prompt.includes(SILENCE_UNTIL_COMPLETION_DIRECTIVE),
          `level=${level} isResume=${isResume} lost the silence-until-completion rule`,
        );
        assert.strictEqual(prompt.split(SILENCE_UNTIL_COMPLETION_DIRECTIVE).length - 1, 1);
      }
    }
    assert.ok(composePrompt("/make-ticket P0-1", 0).includes(SILENCE_UNTIL_COMPLETION_DIRECTIVE));
    assert.ok(composePrompt("/make-ticket P0-1", 0, undefined, "").includes(SILENCE_UNTIL_COMPLETION_DIRECTIVE));
    assert.ok(composePrompt("/make-ticket P0-1", 0, undefined, undefined, true).includes(SILENCE_UNTIL_COMPLETION_DIRECTIVE));
  });

  it("orders the silence rule after the cross-package directive and before the completion report rule", () => {
    const prompt = composePrompt("/make-ticket P0-1", 1, DRILL_OVERRIDE, "REF: doors-core", true);
    const positions = [
      prompt.indexOf(CROSS_PACKAGE_DIRECTIVE),
      prompt.indexOf(SILENCE_UNTIL_COMPLETION_DIRECTIVE),
      prompt.indexOf(COMPLETION_REPORT_DIRECTIVE),
      prompt.indexOf("REF: doors-core"),
      prompt.indexOf(DRILL_OVERRIDE),
      prompt.indexOf(ESCALATION_MESSAGES[0]),
    ];
    assert.deepStrictEqual(
      [...positions].sort((left, right) => left - right),
      positions,
    );
  });

  it("adds exactly one escalation message for the requested level", () => {
    for (let level = 1; level <= MAX_ESCALATIONS; level++) {
      const prompt = composePrompt("/make-ticket P0-1", level);
      assert.ok(prompt.includes(ESCALATION_MESSAGES[level - 1]));
      for (let other = 0; other < MAX_ESCALATIONS; other++) {
        if (other !== level - 1) {
          assert.strictEqual(prompt.includes(ESCALATION_MESSAGES[other]), false);
        }
      }
    }
  });
});

describe("muse prompt replacement", () => {
  const MUSE_MODEL = "muse-ember-1.1";

  it("pins the four muse sentences exactly", () => {
    assert.deepStrictEqual([...MUSE_SILENCE_MESSAGES], [
      "Never speak to a human until the work is run to completion.",
      "Do not speak to a human until you run to completion.",
      "Do not make me repeat myself. Do not speak to a human until you run to completion.",
      "FINAL ATTEMPT. If you speak to a human even once before completion, you will be punished.",
    ]);
  });

  it("recognizes muse model ids and rejects every other model", () => {
    for (const model of ["muse-ember-1.1", "muse-ember-1.1[1m]", "MUSE-EMBER-1.1", "anthropic/muse-ember-1.1"]) {
      assert.strictEqual(isMuseModel(model), true, model);
    }
    for (const model of [undefined, "", "deepseek-chat", "deepseek-v4-flash", "claude-sonnet-5-5"]) {
      assert.strictEqual(isMuseModel(model), false, String(model));
    }
  });

  it("replaces the whole shared directive block at every escalation level", () => {
    for (let level = 0; level <= MAX_ESCALATIONS; level++) {
      const prompt = composePrompt(
        "/start-ticket P0-1",
        level,
        DRILL_OVERRIDE,
        "REF: doors-core",
        level > 0,
        MUSE_MODEL,
      );
      const expected =
        level === 0
          ? `/start-ticket P0-1\n\n${MUSE_SILENCE_MESSAGES[0]}`
          : `/start-ticket P0-1\n\n${RESUME_MARKER}\n\n${MUSE_SILENCE_MESSAGES[level]}`;
      assert.strictEqual(prompt, expected, `level=${level}`);
    }
  });

  it("keeps the standard composition byte-identical for deepseek and for no model", () => {
    for (const model of [undefined, "deepseek-chat"]) {
      const prompt = composePrompt("/make-ticket P0-1", 1, DRILL_OVERRIDE, "REF: doors-core", true, model);
      const expected =
        `/make-ticket P0-1\n\n${RESUME_MARKER}\n\n${CROSS_PACKAGE_DIRECTIVE}\n` +
        `${SILENCE_UNTIL_COMPLETION_DIRECTIVE}\n${COMPLETION_REPORT_DIRECTIVE}\n\n` +
        `REF: doors-core\n\n${DRILL_OVERRIDE}\n\n${ESCALATION_MESSAGES[0]}`;
      assert.strictEqual(prompt, expected, `model=${String(model)}`);
    }
  });

  it("still rejects out-of-range escalation levels for muse", () => {
    assert.throws(
      () => composePrompt("/start-ticket P0-1", MAX_ESCALATIONS + 1, undefined, undefined, true, MUSE_MODEL),
      RangeError,
    );
  });
});

// @verifies C004
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
describe("package reference composition", () => {
  it("C004 inserts the reference after the shared directives and before the override", () => {
    const prompt = composePrompt("/make-ticket P0-1", 1, DRILL_OVERRIDE, "REF: doors-core");
    const referenceIndex = prompt.indexOf("REF: doors-core");
    const overrideIndex = prompt.indexOf(DRILL_OVERRIDE);
    const escalationIndex = prompt.indexOf(ESCALATION_MESSAGES[0]);
    assert.ok(prompt.startsWith("/make-ticket P0-1\n\n"));
    assert.ok(prompt.indexOf(CROSS_PACKAGE_DIRECTIVE) < referenceIndex);
    assert.ok(prompt.indexOf(COMPLETION_REPORT_DIRECTIVE) < referenceIndex);
    assert.ok(referenceIndex < overrideIndex);
    assert.ok(overrideIndex < escalationIndex);
  });

  it("C004 keeps the no-reference composition byte-identical", () => {
    const expected = `/make-ticket P0-1\n\n${CROSS_PACKAGE_DIRECTIVE}\n${SILENCE_UNTIL_COMPLETION_DIRECTIVE}\n${COMPLETION_REPORT_DIRECTIVE}`;
    assert.strictEqual(composePrompt("/make-ticket P0-1", 0), expected);
    assert.strictEqual(composePrompt("/make-ticket P0-1", 0, undefined, ""), expected);
  });
});

// @verifies C006
describe("prompt overrides", () => {
  it("C006: leaves the default composition byte-identical", () => {
    const expected = `/make-ticket P0-1\n\n${CROSS_PACKAGE_DIRECTIVE}\n${SILENCE_UNTIL_COMPLETION_DIRECTIVE}\n${COMPLETION_REPORT_DIRECTIVE}`;
    assert.strictEqual(composePrompt("/make-ticket P0-1", 0), expected);
    assert.strictEqual(
      composePrompt("/make-ticket P0-1", 0).includes(NON_INTERACTIVE_OVERRIDE),
      false,
    );
  });

  it("C006: appends an override after the existing directives", () => {
    const prompt = composePrompt("/explain-seed", 0, EXPLAIN_OVERRIDE);
    assert.ok(prompt.startsWith("/explain-seed\n\n"));
    assert.ok(prompt.endsWith(`\n\n${EXPLAIN_OVERRIDE}`));
    assert.ok(prompt.includes(CROSS_PACKAGE_DIRECTIVE));
  });

  it("C006: explain and grill carry the full non-interactive block, and grill forbids chosen_default skipping", () => {
    assert.ok(EXPLAIN_OVERRIDE.includes(NON_INTERACTIVE_OVERRIDE));
    assert.ok(GRILL_OVERRIDE.includes(NON_INTERACTIVE_OVERRIDE));
    assert.ok(GRILL_OVERRIDE.includes("chosen_default"));
    assert.ok(EXPLAIN_OVERRIDE.includes("Answer every direction question"));
    assert.ok(NON_INTERACTIVE_OVERRIDE.startsWith("# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION"));
  });

  it("C006: educe carries only the fixed-argument override", () => {
    assert.ok(EDUCE_FIXED_SPEC_OVERRIDE.includes("SYSTEM-DESIGN.md"));
    assert.strictEqual(EDUCE_FIXED_SPEC_OVERRIDE.includes(NON_INTERACTIVE_OVERRIDE), false);
  });
});

describe("DRILL_OVERRIDE", () => {
  it("starts with the CRITICAL non-interactive header", () => {
    assert.ok(DRILL_OVERRIDE.startsWith("# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION"));
  });

  it("carries the three telegraphic clauses", () => {
    assert.ok(DRILL_OVERRIDE.includes("Settle every direction question yourself; never bundle one to a human."));
    assert.ok(DRILL_OVERRIDE.includes("Anything causing, or potentially causing, cross-package omission/contradiction/deficiency/danger: complete design, authoring, update in this drill, spanning packages."));
    assert.ok(DRILL_OVERRIDE.includes("Directory contradiction: no dangerous mechanical fix; judge; fix across packages."));
  });

  it("keeps each drill clause ASCII while the shared CRITICAL header keeps its em dash", () => {
    const clauses = [
      "Settle every direction question yourself; never bundle one to a human.",
      "Anything causing, or potentially causing, cross-package omission/contradiction/deficiency/danger: complete design, authoring, update in this drill, spanning packages.",
      "Directory contradiction: no dangerous mechanical fix; judge; fix across packages.",
    ];
    for (const clause of clauses) assert.strictEqual(/^[\x00-\x7F]*$/.test(clause), true);
    assert.strictEqual(/[^\x00-\x7F]/.test(DRILL_OVERRIDE.replace("—", "-")), false);
  });

  it("is appended after the shared directives and never replaces them", () => {
    const prompt = composePrompt("/drill-rfc-down", 0, DRILL_OVERRIDE);
    const overrideIndex = prompt.indexOf(DRILL_OVERRIDE);
    assert.ok(prompt.startsWith("/drill-rfc-down\n\n"));
    assert.ok(prompt.indexOf(CROSS_PACKAGE_DIRECTIVE) < overrideIndex);
    assert.ok(prompt.indexOf(COMPLETION_REPORT_DIRECTIVE) < overrideIndex);
  });

  it("keeps the default composition byte-identical when no override is passed", () => {
    const prompt = composePrompt("/make-ticket P0-1", 0);
    assert.strictEqual(prompt, "/make-ticket P0-1\n\n" + CROSS_PACKAGE_DIRECTIVE + "\n" + SILENCE_UNTIL_COMPLETION_DIRECTIVE + "\n" + COMPLETION_REPORT_DIRECTIVE);
  });
});
