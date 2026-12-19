// test-fixture.ts — a small scope workspace shared by the PX-509 unit tests.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface ScopeWorkspace {
  readonly root: string;
  readonly core: string;
  readonly store: string;
}

/** Options controlling which workspace-root artifacts the fixture seeds. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
export interface ScopeWorkspaceOptions {
  /** Seed the tracked implementation-order sidecar. Defaults to true for existing tests. */
  readonly seedOrderSidecar?: boolean;
}

/** Build a two-package workspace with the protected files the scope guards. */
export function createScopeWorkspace(options: ScopeWorkspaceOptions = {}): ScopeWorkspace {
  const root = mkdtempSync(join(tmpdir(), "conver-scope-"));
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({
      status: "COMPLETE",
      workspace: {
        packages: [
          { id: "pkg-0001", name: "core", path: "crates/core", seed_required: true },
          { id: "pkg-0002", name: "store", path: "crates/store", seed_required: true },
        ],
      },
    }),
  );
  writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
  if (options.seedOrderSidecar !== false) {
    writeFileSync(
      join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
      JSON.stringify({ implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] } }),
    );
  }
  const core = join(root, "crates", "core");
  const store = join(root, "crates", "store");
  mkdirSync(core, { recursive: true });
  mkdirSync(store, { recursive: true });
  mkdirSync(join(core, "src"), { recursive: true });
  mkdirSync(join(store, "src"), { recursive: true });
  mkdirSync(join(root, ".conver", "sessions"), { recursive: true });
  writeFileSync(
    join(root, ".conver", "workspace.lock"),
    JSON.stringify({ pid: 123, startedAt: "2026-12-13T00:00:00Z", heartbeatAt: "2026-12-13T00:01:00Z" }),
  );
  for (const [directory, packageId] of [
    [core, "pkg-0001"],
    [store, "pkg-0002"],
  ] as const) {
    writeFileSync(join(directory, "Tickets.json"), JSON.stringify({ phases: [] }));
    writeFileSync(
      join(directory, ".conver-boundary.json"),
      JSON.stringify({
        version: 1,
        packageId,
        lastReviewedTicketKey: null,
        lastReviewedAt: null,
        reviewedSinceResolve: 0,
        ticketSetDigest: null,
        consolidate: null,
        find: null,
        completionSource: "boundary",
        adoptedAt: null,
      }),
    );
    writeFileSync(join(directory, ".conver-history.jsonl"), "");
  }
  execFileSync("git", ["init", "-q"], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  execFileSync("git", ["add", "."], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  execFileSync(
    "git",
    ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "fixture"],
    { cwd: root, stdio: ["ignore", "ignore", "ignore"] },
  );
  return { root, core, store };
}
