import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  EMPTY_FAMILY_INDEX,
  buildFamilyIndex,
  classifyPackageFamily,
  firstCommandToken,
  renderPackageReference,
} from "./package-relationship.js";
import type { FamilyIndex } from "./package-relationship.js";

// A package-name catalog is all buildFamilyIndex reads from the tree manifest.
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function manifestWith(packages: Array<{ id: string; name: string }>): Record<string, unknown> {
  return {
    status: "COMPLETE",
    workspace: { packages: packages.map((pkg) => ({ ...pkg, path: `crates/${pkg.name}` })) },
    adapters: {},
  };
}

const INTERFACE_ROLES = [
  "core",
  "operation",
  "rest",
  "websocket",
  "cli",
  "grpc",
  "mcp",
  "a2a",
  "conformance",
] as const;

const PERSISTENCE_BACKENDS = ["memory", "sqlite", "postgres", "mysql"] as const;

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function interfacePackages(prefix = "doors"): Array<{ id: string; name: string }> {
  return INTERFACE_ROLES.map((role) => ({ id: `pkg-${role}`, name: `${prefix}-${role}` }));
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function persistenceTree(options: { applicable?: boolean; backendPrefix?: string } = {}): Record<string, unknown> {
  const interface_ = interfacePackages();
  const backends = PERSISTENCE_BACKENDS.map((suffix) => ({
    id: `pkg-${suffix}`,
    name: `doors-${suffix}`,
  }));
  const tree = manifestWith([
    ...interface_,
    { id: "pkg-port", name: "doors-store" },
    ...backends,
  ]);
  (tree.adapters as Record<string, unknown>).database_policy = {
    applicable: options.applicable ?? true,
    port_package: "doors-store",
    ...(options.backendPrefix === undefined ? {} : { backend_prefix: options.backendPrefix }),
  };
  return tree;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function bothFamiliesTree(): Record<string, unknown> {
  const tree = persistenceTree();
  return tree;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function interfaceTreeWithout(role: string): Record<string, unknown> {
  const packages = interfacePackages().filter((pkg) => pkg.name !== `doors-${role}`);
  return manifestWith(packages);
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function duplicateRoleTree(): Record<string, unknown> {
  return manifestWith([...interfacePackages(), { id: "pkg-extra", name: "doors-extra-core" }]);
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function packageOf(name: string, family: "interface" | "persistence" | "none" = "interface") {
  return {
    id: `pkg-${name}`,
    name,
    path: `crates/${name}`,
    directory: `/ws/crates/${name}`,
    ticketsPath: `/ws/crates/${name}/Tickets.json`,
    seedRequired: true,
    family,
  };
}

describe("buildFamilyIndex and classifyPackageFamily", () => {
  it("C003 classifies all nine interface roles from a complete catalog", () => {
    const index = buildFamilyIndex(manifestWith(interfacePackages()));
    for (const role of INTERFACE_ROLES) {
      assert.equal(classifyPackageFamily(`doors-${role}`, index), "interface", role);
    }
    assert.equal(classifyPackageFamily("doors-unrelated", index), "none");
  });

  it("C003 classifies the port and four backends from an applicable policy", () => {
    const index = buildFamilyIndex(persistenceTree());
    assert.equal(classifyPackageFamily("doors-store", index), "persistence");
    for (const suffix of PERSISTENCE_BACKENDS) {
      assert.equal(classifyPackageFamily(`doors-${suffix}`, index), "persistence", suffix);
    }
  });

  it("C003 infers the backend prefix from the interface role prefix when absent", () => {
    const index = buildFamilyIndex(persistenceTree({ backendPrefix: undefined }));
    assert.equal(classifyPackageFamily("doors-postgres", index), "persistence");
  });

  it("C003 refuses a non-applicable policy, a missing backend and a duplicate role", () => {
    assert.equal(classifyPackageFamily("doors-store", buildFamilyIndex(persistenceTree({ applicable: false }))), "none");
    const missing = manifestWith([
      ...interfacePackages(),
      { id: "pkg-port", name: "doors-store" },
      { id: "pkg-memory", name: "doors-memory" },
      { id: "pkg-sqlite", name: "doors-sqlite" },
      { id: "pkg-postgres", name: "doors-postgres" },
    ]);
    (missing.adapters as Record<string, unknown>).database_policy = {
      applicable: true,
      port_package: "doors-store",
    };
    assert.equal(classifyPackageFamily("doors-postgres", buildFamilyIndex(missing)), "none");
    assert.equal(classifyPackageFamily("doors-core", buildFamilyIndex(duplicateRoleTree())), "none");
  });

  it("C003 refuses an ambiguous name that belongs to both families", () => {
    const ambiguous: FamilyIndex = {
      interfaceFamily: { roleNames: { core: "doors-core" } },
      persistenceFamily: { portPackage: "doors-core", backendNames: { memory: "doors-memory" } },
    };
    assert.equal(classifyPackageFamily("doors-core", ambiguous), "none");
  });

  it("C006 returns none for an empty catalog", () => {
    assert.equal(classifyPackageFamily("doors-core", buildFamilyIndex(manifestWith([]))), "none");
    assert.equal(classifyPackageFamily("doors-postgres", EMPTY_FAMILY_INDEX), "none");
  });
});

describe("renderPackageReference", () => {
  it("C001 attaches for a target command in the package directory", () => {
    const index = buildFamilyIndex(manifestWith(interfacePackages()));
    const pkg = packageOf("doors-rest");
    const reference = renderPackageReference({
      command: "/make-ticket PX-1",
      cwd: pkg.directory,
      workspaceRoot: "/ws",
      pkg,
      familyIndex: index,
    });
    assert.match(reference ?? "", /doors-core=domain API/);
  });

  it("C001 refuses plan, start, review and every non-target command", () => {
    const index = buildFamilyIndex(manifestWith(interfacePackages()));
    const pkg = packageOf("doors-rest");
    for (const command of [
      "/plan-ticket PX-1",
      "/start-ticket PX-1",
      "/review-ticket PX-1",
      "/crystalize-readme",
      "/consolidate-stubs",
      "/epush-branch",
      "/unknown-command",
    ]) {
      const reference = renderPackageReference({
        command,
        cwd: pkg.directory,
        workspaceRoot: "/ws",
        pkg,
        familyIndex: index,
      });
      assert.equal(reference, undefined, command);
    }
  });

  it("C001 uses the first token for an argument or a resume suffix", () => {
    assert.equal(firstCommandToken("/start-ticket PX-1"), "/start-ticket");
    assert.equal(firstCommandToken("/find-omissions\nPrevious detection incomplete"), "/find-omissions");
    const index = buildFamilyIndex(manifestWith(interfacePackages()));
    const pkg = packageOf("doors-rest");
    const reference = renderPackageReference({
      command: "/find-omissions\nPrevious detection incomplete",
      cwd: pkg.directory,
      workspaceRoot: "/ws",
      pkg,
      familyIndex: index,
    });
    assert.match(reference ?? "", /rust-interface-law skill/);
  });

  it("C001 refuses a target command whose cwd is not the package directory", () => {
    const index = buildFamilyIndex(manifestWith(interfacePackages()));
    const pkg = packageOf("doors-rest");
    assert.equal(
      renderPackageReference({
        command: "/make-ticket PX-1",
        cwd: "/ws",
        workspaceRoot: "/ws",
        pkg,
        familyIndex: index,
      }),
      undefined,
    );
  });

  it("C002 renders each present family body once and the shared clause once at educe", () => {
    const index = buildFamilyIndex(bothFamiliesTree());
    const reference = renderPackageReference({
      command: "/educe-sequences",
      cwd: "/ws",
      workspaceRoot: "/ws",
      pkg: null,
      familyIndex: index,
    });
    assert.match(reference ?? "", /doors-core=domain API/);
    assert.match(reference ?? "", /doors-store=StorePort/);
    assert.equal(reference?.split("Cross-package omission/contradiction/deficiency/danger").length, 2);
  });

  it("C002 refuses every other workspace-root command", () => {
    const index = buildFamilyIndex(bothFamiliesTree());
    for (const command of ["/workspacify-tree", "/workspacify-allocate", "/smooth-sequences", "/educe-sequences extra"]) {
      const reference = renderPackageReference({
        command,
        cwd: "/ws",
        workspaceRoot: "/ws",
        pkg: null,
        familyIndex: index,
      });
      assert.equal(reference, undefined, command);
    }
  });

  it("C005 interface text carries every actual name, the skill and the clause", () => {
    const index = buildFamilyIndex(manifestWith(interfacePackages()));
    const reference = renderPackageReference({
      command: "/make-ticket PX-1",
      cwd: "/ws/crates/doors-rest",
      workspaceRoot: "/ws",
      pkg: packageOf("doors-rest"),
      familyIndex: index,
    });
    for (const role of INTERFACE_ROLES) {
      assert.ok(reference?.includes(`doors-${role}`), role);
    }
    assert.match(reference ?? "", /rust-interface-law skill/);
    assert.match(reference ?? "", /adapters->operation->core/);
    assert.match(reference ?? "", /cross-package|Cross-package/);
    assert.equal(reference?.includes("/ws/crates"), false);
    assert.equal(reference?.includes("{"), false);
  });

  it("C005 persistence text carries every actual name, the skill and the injection contract", () => {
    const index = buildFamilyIndex(persistenceTree());
    const reference = renderPackageReference({
      command: "/make-ticket PX-1",
      cwd: "/ws/crates/doors-postgres",
      workspaceRoot: "/ws",
      pkg: packageOf("doors-postgres", "persistence"),
      familyIndex: index,
    });
    for (const name of ["doors-store", "doors-memory", "doors-sqlite", "doors-postgres", "doors-mysql"]) {
      assert.ok(reference?.includes(name), name);
    }
    assert.match(reference ?? "", /seaorm-okf skill R1-R11/);
    assert.match(reference ?? "", /from_connection\(DatabaseConnection\)/);
    assert.match(reference ?? "", /no 2nd pool, never closed/);
    assert.match(reference ?? "", /Non-RDB outside/);
    assert.equal(reference?.includes("/ws"), false);
  });

  it("C006 returns undefined when no family exists", () => {
    const index = buildFamilyIndex(manifestWith([]));
    const pkg = packageOf("doors-rest", "none");
    assert.equal(
      renderPackageReference({
        command: "/make-ticket PX-1",
        cwd: pkg.directory,
        workspaceRoot: "/ws",
        pkg,
        familyIndex: index,
      }),
      undefined,
    );
  });
});
