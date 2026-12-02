// checkpoint-push.test.ts — deterministic checkpoint commits and guarded pushes.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runCheckpointPush } from "./checkpoint-push.js";
import type { CheckpointGitIo } from "./checkpoint-push.js";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface FakeGitState {
  branch: string;
  status: string;
  conflicts?: string;
  remote?: string;
  upstream?: string;
  unpushed?: number;
  files?: Record<string, string>;
  addStatus?: number;
  commitStatus?: number;
  pushStatus?: number;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface FakeGit extends CheckpointGitIo {
  readonly calls: Array<{ args: string[]; cwd: string }>;
  readonly added: string[];
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function fakeGit(state: FakeGitState): FakeGit {
  const calls: Array<{ args: string[]; cwd: string }> = [];
  const added: string[] = [];
  const git = (args: string[], cwd: string) => {
    calls.push({ args, cwd });
    const command = args[0];
    if (command === "rev-parse" && args[1] === "--is-inside-work-tree") {
      return { status: 0, stdout: "true\n", stderr: "" };
    }
    if (command === "rev-parse" && args[1] === "--show-toplevel") {
      return { status: 0, stdout: `${cwd}\n`, stderr: "" };
    }
    if (command === "rev-parse" && args[1] === "--abbrev-ref" && args[2] === "HEAD") {
      return { status: 0, stdout: `${state.branch}\n`, stderr: "" };
    }
    if (command === "rev-parse" && args[1] === "HEAD") {
      return { status: 0, stdout: "abc123\n", stderr: "" };
    }
    if (command === "diff") {
      return { status: 0, stdout: state.conflicts ?? "", stderr: "" };
    }
    if (command === "status") {
      return { status: 0, stdout: state.status, stderr: "" };
    }
    if (command === "remote") {
      return state.remote === undefined
        ? { status: 1, stdout: "", stderr: "no remote" }
        : { status: 0, stdout: `${state.remote}\n`, stderr: "" };
    }
    if (command === "rev-parse" && args[1] === "--abbrev-ref" && args[2] === "--symbolic-full-name") {
      return state.upstream === undefined
        ? { status: 1, stdout: "", stderr: "no upstream" }
        : { status: 0, stdout: `${state.upstream}\n`, stderr: "" };
    }
    if (command === "rev-list") {
      return { status: 0, stdout: `${state.unpushed ?? 0}\n`, stderr: "" };
    }
    if (command === "add") {
      added.push(...args);
      return { status: state.addStatus ?? 0, stdout: "", stderr: "" };
    }
    if (command === "commit") {
      return { status: state.commitStatus ?? 0, stdout: "", stderr: "" };
    }
    if (command === "push") {
      return { status: state.pushStatus ?? 0, stdout: "", stderr: "" };
    }
    return { status: 1, stdout: "", stderr: `unexpected git ${args.join(" ")}` };
  };
  return {
    calls,
    added,
    run: git,
    exists: (file) => state.files !== undefined && Object.prototype.hasOwnProperty.call(state.files, file),
    readFile: (file) => state.files?.[file] ?? "",
  };
}

const INPUT = {
  repoRoot: "/repo",
  sessionId: "s-0001",
  stage: "split" as const,
  round: 1,
  allowProtectedBranch: false,
};

describe("runCheckpointPush", () => {
  it("returns nothing for a clean tree with no unpushed commits", () => {
    const git = fakeGit({ branch: "feature/x", status: "", remote: "origin", upstream: "origin/feature/x", unpushed: 0 });
    assert.deepEqual(runCheckpointPush(INPUT, git), { kind: "nothing", reason: "clean" });
  });

  it("commits with a deterministic message and pushes without force", () => {
    const git = fakeGit({
      branch: "feature/x",
      status: " M RFC.md\n",
      remote: "origin",
      upstream: "origin/feature/x",
      unpushed: 0,
    });
    const result = runCheckpointPush(INPUT, git);
    assert.deepEqual(result, { kind: "pushed", commit: "abc123", branch: "feature/x" });
    const commit = git.calls.find((call) => call.args[0] === "commit");
    assert.ok(commit?.args.includes("chore(conver): checkpoint split round 1 (s-0001)"));
    const push = git.calls.find((call) => call.args[0] === "push");
    assert.deepEqual(push?.args, ["push", "-u", "origin", "feature/x"]);
    assert.equal(git.calls.some((call) => call.args.includes("--force")), false);
    assert.deepEqual(git.added, ["add", "-A", "--", ".", ":(exclude).conver"]);
  });

  it("refuses a conflict, detached HEAD, protected branch, missing remote and secret-like path", () => {
    const conflict = runCheckpointPush(INPUT, fakeGit({ branch: "feature/x", status: "", conflicts: "RFC.md\n" }));
    assert.equal(conflict.kind, "refused");
    assert.equal((conflict as { code: string }).code, "CONFLICT");

    const detached = runCheckpointPush(INPUT, fakeGit({ branch: "HEAD", status: " M RFC.md\n" }));
    assert.equal((detached as { code: string }).code, "DETACHED_HEAD");

    const protectedBranch = runCheckpointPush(INPUT, fakeGit({ branch: "master", status: " M RFC.md\n" }));
    assert.equal((protectedBranch as { code: string }).code, "PROTECTED_BRANCH");
    const allowed = runCheckpointPush(
      { ...INPUT, allowProtectedBranch: true },
      fakeGit({ branch: "master", status: " M RFC.md\n", remote: "origin", upstream: "origin/master" }),
    );
    assert.equal(allowed.kind, "pushed");

    const noRemote = runCheckpointPush(INPUT, fakeGit({ branch: "feature/x", status: " M RFC.md\n" }));
    assert.equal((noRemote as { code: string }).code, "NO_REMOTE");

    const secretPath = runCheckpointPush(INPUT, fakeGit({ branch: "feature/x", status: "?? .env\n", remote: "origin" }));
    assert.equal((secretPath as { code: string }).code, "SECRET_PATH");

    const secretContent = runCheckpointPush(
      INPUT,
      fakeGit({
        branch: "feature/x",
        status: " M config.ts\n",
        remote: "origin",
        files: { "/repo/config.ts": "const apiKey = \"AKIAABCDEFGHIJKLMNOP\";" },
      }),
    );
    assert.equal((secretContent as { code: string }).code, "SECRET_CONTENT");
  });

  it("reports a failed commit or push as a named refusal", () => {
    const commitFailed = runCheckpointPush(
      INPUT,
      fakeGit({ branch: "feature/x", status: " M RFC.md\n", remote: "origin", commitStatus: 1 }),
    );
    assert.equal((commitFailed as { code: string }).code, "COMMIT_FAILED");

    const pushFailed = runCheckpointPush(
      INPUT,
      fakeGit({ branch: "feature/x", status: " M RFC.md\n", remote: "origin", pushStatus: 1 }),
    );
    assert.equal((pushFailed as { code: string }).code, "PUSH_FAILED");
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("runCheckpointPush — unpushed commits", () => {
  it("C007: pushes an existing unpushed commit without creating a new one", () => {
    const git = fakeGit({
      branch: "feature/x",
      status: "",
      remote: "origin",
      upstream: "origin/feature/x",
      unpushed: 2,
    });
    assert.deepEqual(runCheckpointPush(INPUT, git), {
      kind: "pushed",
      commit: "abc123",
      branch: "feature/x",
    });
    assert.equal(git.calls.some((call) => call.args[0] === "commit"), false);
    assert.deepEqual(
      git.calls.find((call) => call.args[0] === "push")?.args,
      ["push", "-u", "origin", "feature/x"],
    );
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("runCheckpointPush — local git integration", () => {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "conver",
    GIT_AUTHOR_EMAIL: "conver@example.invalid",
    GIT_COMMITTER_NAME: "conver",
    GIT_COMMITTER_EMAIL: "conver@example.invalid",
  };
  const git = (cwd: string, ...args: string[]): string =>
    execFileSync("git", args, { cwd, encoding: "utf8", env });

  // [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
  function repository(): { root: string; remote: string } {
    const root = mkdtempSync(join(tmpdir(), "px474-push-"));
    const remote = mkdtempSync(join(tmpdir(), "px474-remote-"));
    git(remote, "init", "--bare", "--initial-branch=feature/x");
    git(root, "init", "--initial-branch=feature/x");
    writeFileSync(join(root, "RFC.md"), "# RFC\n");
    git(root, "add", ".");
    git(root, "commit", "-m", "init");
    git(root, "remote", "add", "origin", remote);
    git(root, "push", "-u", "origin", "feature/x");
    return { root, remote };
  }

  it("C007: commits and pushes a real checkpoint, excluding .conver", () => {
    const { root, remote } = repository();
    writeFileSync(join(root, "RFC.md"), "# RFC\nupdated\n");
    mkdirSync(join(root, ".conver"), { recursive: true });
    writeFileSync(join(root, ".conver", "session.json"), "{}");
    const result = runCheckpointPush({
      repoRoot: root,
      sessionId: "s-0001",
      stage: "split",
      round: 1,
      allowProtectedBranch: false,
    });
    assert.equal(result.kind, "pushed");
    const log = git(remote, "log", "--oneline", "-1");
    assert.match(log, /chore\(conver\): checkpoint split round 1 \(s-0001\)/);
    const tree = git(remote, "ls-tree", "-r", "--name-only", "HEAD");
    assert.equal(tree.includes(".conver"), false);
  });

  it("C007: refuses a secret-like path in a real repository", () => {
    const { root } = repository();
    writeFileSync(join(root, ".env"), "TOKEN=value\n");
    const result = runCheckpointPush({
      repoRoot: root,
      sessionId: "s-0001",
      stage: "split",
      round: 1,
      allowProtectedBranch: false,
    });
    assert.equal(result.kind, "refused");
    assert.equal((result as { code: string }).code, "SECRET_PATH");
  });
});
