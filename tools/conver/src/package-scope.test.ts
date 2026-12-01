// package-scope.test.ts — the -P execution scope: parse, validate, freeze, filter.
//
// The scope is the single authority that keeps every package-scoped stage inside
// the operator's selection. These tests cover the four failure modes that must
// stop a run before its first package command and the snapshot filter that makes
// the reducer selection-aware without changing its pure interface.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  PackageScopeError,
  assertScopeStillPresent,
  filterSnapshotToScope,
  parsePackageScopeRequest,
  resolvePackageScope,
  validatePackageScopeRequest,
  workspaceScopedStageNames,
} from "./package-scope.js";
import type { PackageScopeRequest } from "./package-scope.js";
import { PackageSelectionError } from "./package-selection.js";
import type { PipelineSnapshot } from "./pipeline-snapshot.js";
import { parseStagePlan } from "./stage-plan.js";
import type { WorkspacePackage } from "./workspace.js";

function packageEntry(id: string, name: string, path = `crates/${name}`): WorkspacePackage {
  return {
    id,
    name,
    path,
    directory: `/ws/${path}`,
    ticketsPath: `/ws/${path}/Tickets.json`,
  };
}

function snapshotOf(packages: readonly WorkspacePackage[]): PipelineSnapshot {
  return {
    root: "/ws",
    plan: parseStagePlan("graphify"),
    rootCounts: new Map(),
    packages: packages.map((pkg) => ({
      id: pkg.id,
      path: pkg.path,
      directory: pkg.directory,
      tickets: null,
      ticketSetDigest: `sha256:${pkg.id}`,
      endpoint: false,
      seedRequired: true,
      counts: new Map(),
    })),
  };
}

const gaiaPackages = [
  packageEntry("pkg-0001", "gaia-foundation", "crates/foundation/gaia-foundation"),
  packageEntry("pkg-0030", "gaia-grpc", "crates/gaia-grpc"),
  packageEntry("pkg-0031", "gaia-mcp", "crates/gaia-mcp"),
  packageEntry("pkg-0032", "gaia-a2a", "crates/gaia-a2a"),
];

describe("parsePackageScopeRequest", () => {
  it("returns an empty request when -P was not supplied", () => {
    assert.deepStrictEqual(parsePackageScopeRequest([], false), {
      given: false,
      raw: [],
      names: [],
    });
  });

  it("splits comma-separated values, trims them and deduplicates", () => {
    const request = parsePackageScopeRequest(["gaia-grpc, gaia-mcp", " gaia-grpc "], true);
    assert.deepStrictEqual(request.names, ["gaia-grpc", "gaia-mcp"]);
    assert.deepStrictEqual(request.raw, ["gaia-grpc, gaia-mcp", " gaia-grpc "]);
  });

  it("rejects an empty value instead of widening the request to every package", () => {
    for (const raw of [[""], [","], ["gaia-grpc,,gaia-mcp"], ["gaia-grpc,"]]) {
      assert.throws(
        () => parsePackageScopeRequest(raw, true),
        (error: unknown) => error instanceof PackageScopeError && error.code === "EMPTY",
        `raw=${JSON.stringify(raw)}`,
      );
    }
  });

  it("rejects a supplied selection that carries no value", () => {
    assert.throws(
      () => parsePackageScopeRequest([], true),
      (error: unknown) => error instanceof PackageScopeError && error.code === "EMPTY",
    );
  });
});

describe("validatePackageScopeRequest", () => {
  const request = parsePackageScopeRequest(["gaia-grpc"], true);

  it("accepts a package-scoped plan", () => {
    assert.doesNotThrow(() =>
      validatePackageScopeRequest({
        plan: parseStagePlan("graphify+1,boundify+1,split+1"),
        request,
        allowWorkspaceScope: false,
      }),
    );
  });

  it("rejects a plan that has no package-scoped stage", () => {
    assert.throws(
      () =>
        validatePackageScopeRequest({
          plan: parseStagePlan("workspacify,educe"),
          request,
          allowWorkspaceScope: false,
        }),
      (error: unknown) => error instanceof PackageScopeError && error.code === "UNUSED",
    );
  });

  it("rejects a mixed plan unless workspace scope is explicitly allowed", () => {
    assert.throws(
      () =>
        validatePackageScopeRequest({
          plan: parseStagePlan("workspacify,educe,explain"),
          request,
          allowWorkspaceScope: false,
        }),
      (error: unknown) =>
        error instanceof PackageScopeError &&
        error.code === "WORKSPACE_STAGE" &&
        error.message.includes("workspacify") &&
        error.message.includes("educe"),
    );

    assert.doesNotThrow(() =>
      validatePackageScopeRequest({
        plan: parseStagePlan("workspacify,educe,explain"),
        request,
        allowWorkspaceScope: true,
      }),
    );
  });

  it("does not validate anything when -P was not supplied", () => {
    assert.doesNotThrow(() =>
      validatePackageScopeRequest({
        plan: parseStagePlan("workspacify,educe"),
        request: parsePackageScopeRequest([], false),
        allowWorkspaceScope: false,
      }),
    );
  });
});

describe("workspaceScopedStageNames", () => {
  it("lists only the stages that run once for the whole workspace", () => {
    assert.deepStrictEqual(
      workspaceScopedStageNames(parseStagePlan("workspacify,educe,explain")),
      ["workspacify", "educe"],
    );
    assert.deepStrictEqual(
      workspaceScopedStageNames(parseStagePlan("graphify,boundify,split")),
      [],
    );
  });
});

describe("resolvePackageScope", () => {
  it("returns all packages when -P was not supplied", () => {
    const scope = resolvePackageScope(gaiaPackages, parsePackageScopeRequest([], false));
    assert.deepStrictEqual(scope, { kind: "all" });
  });

  it("resolves the selection in workspace order, not command-line order", () => {
    const scope = resolvePackageScope(
      gaiaPackages,
      parsePackageScopeRequest(["gaia-a2a", "gaia-grpc"], true),
    );
    assert.strictEqual(scope.kind, "selected");
    if (scope.kind !== "selected") return;
    assert.deepStrictEqual(scope.names, ["gaia-grpc", "gaia-a2a"]);
    assert.deepStrictEqual([...scope.ids].sort(), ["pkg-0030", "pkg-0032"]);
  });

  it("prefers an exact root name over its prefix siblings", () => {
    const packages = [
      packageEntry("pkg-root", "crystal", "."),
      packageEntry("pkg-websocket", "crystal-websocket"),
    ];
    const scope = resolvePackageScope(packages, parsePackageScopeRequest(["crystal"], true));
    assert.strictEqual(scope.kind, "selected");
    if (scope.kind !== "selected") return;
    assert.deepStrictEqual(scope.names, ["crystal"]);
  });

  it("reports unknown and ambiguous names as PackageSelectionError", () => {
    assert.throws(
      () => resolvePackageScope(gaiaPackages, parsePackageScopeRequest(["."], true)),
      (error: unknown) =>
        error instanceof PackageSelectionError && error.code === "UNKNOWN",
    );
    assert.throws(
      () => resolvePackageScope(gaiaPackages, parsePackageScopeRequest(["gaia-"], true)),
      (error: unknown) =>
        error instanceof PackageSelectionError && error.code === "AMBIGUOUS",
    );
  });
});

describe("filterSnapshotToScope", () => {
  it("returns the same snapshot for an all scope", () => {
    const snapshot = snapshotOf(gaiaPackages);
    assert.strictEqual(filterSnapshotToScope(snapshot, { kind: "all" }), snapshot);
  });

  it("filters packages in order and keeps every other snapshot field", () => {
    const snapshot = snapshotOf(gaiaPackages);
    const scope = resolvePackageScope(
      gaiaPackages,
      parsePackageScopeRequest(["gaia-grpc,gaia-a2a"], true),
    );
    const scoped = filterSnapshotToScope(snapshot, scope);
    assert.notStrictEqual(scoped, snapshot);
    assert.strictEqual(scoped.plan, snapshot.plan);
    assert.strictEqual(scoped.rootCounts, snapshot.rootCounts);
    assert.strictEqual(scoped.root, snapshot.root);
    assert.deepStrictEqual(
      scoped.packages.map((pkg) => pkg.id),
      ["pkg-0030", "pkg-0032"],
    );
  });
});

describe("assertScopeStillPresent", () => {
  it("accepts an unchanged package set", () => {
    const scope = resolvePackageScope(
      gaiaPackages,
      parsePackageScopeRequest(["gaia-grpc"], true),
    );
    assert.doesNotThrow(() => assertScopeStillPresent(gaiaPackages, scope));
  });

  it("fails closed when a selected package disappears", () => {
    const scope = resolvePackageScope(
      gaiaPackages,
      parsePackageScopeRequest(["gaia-grpc"], true),
    );
    const remaining = gaiaPackages.filter((pkg) => pkg.id !== "pkg-0030");
    assert.throws(
      () => assertScopeStillPresent(remaining, scope),
      (error: unknown) =>
        error instanceof PackageScopeError &&
        error.code === "STALE" &&
        error.message.includes("gaia-grpc"),
    );
  });

  it("ignores missing packages for an all scope", () => {
    const request: PackageScopeRequest = parsePackageScopeRequest([], false);
    const scope = resolvePackageScope(gaiaPackages, request);
    assert.doesNotThrow(() => assertScopeStillPresent([], scope));
  });
});
