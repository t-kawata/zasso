// scope-closure.ts — one definition of what a package, file or glob scope selects.
//
// The adviser returned whole-workspace facts for a package scope and selected
// every package for an empty selector because each analyzer carried its own
// filter. This module is the single closure every analyzer and the planner use.
import path from "node:path";

import type { AssetIndex, IndexedPackage, Scope } from "./types.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
type ScopeIndex = Pick<AssetIndex, "root" | "packages">;

/** True when `candidate` is the directory itself or one of its descendants. */
export function isPathWithin(directory: string, candidate: string): boolean {
  const resolvedDirectory = path.resolve(directory);
  const resolvedCandidate = path.resolve(candidate);
  if (resolvedCandidate === resolvedDirectory) return true;
  const prefix = resolvedDirectory.endsWith(path.sep) ? resolvedDirectory : resolvedDirectory + path.sep;
  return resolvedCandidate.startsWith(prefix);
}

/** Normalize a scope path against the workspace root. */
export function resolveScopePath(root: string, candidate: string): string {
  return path.isAbsolute(candidate) ? path.resolve(candidate) : path.resolve(root, candidate);
}

/** The package path relative to the workspace root, using "." for the root package. */
export function relativePackagePath(index: ScopeIndex, pkg: IndexedPackage): string {
  const relative = path.relative(index.root, pkg.directory);
  return relative === "" ? "." : relative;
}

/** Translate a glob into a regular expression without adding a dependency. */
export function globToRegExp(pattern: string): RegExp {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index] ?? "";
    if (character === "*") {
      if (pattern[index + 1] === "*") {
        source += ".*";
        index += 1;
      } else {
        source += "[^/]*";
      }
      continue;
    }
    if (character === "?") {
      source += "[^/]";
      continue;
    }
    source += character.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

/** True when a glob names a package path, id or name. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function globMatchesPackage(pattern: string, index: ScopeIndex, pkg: IndexedPackage): boolean {
  const packagePath = relativePackagePath(index, pkg);
  const normalized = pattern.replace(/^\.\//, "").replace(/\/+$/, "");
  const base = normalized.endsWith("/**") ? normalized.slice(0, -3) : normalized;
  const candidates = new Set([packagePath, packagePath + "/", pkg.id, pkg.name]);
  if (base === "" || base === ".") return true;
  if (globToRegExp(base).test(packagePath) || globToRegExp(base + "/**").test(packagePath)) return true;
  for (const candidate of candidates) {
    if (globToRegExp(normalized).test(candidate)) return true;
  }
  return false;
}

/** The packages a scope selects; an unknown selector is an empty selection. */
export function selectPackages(index: ScopeIndex, scope: Scope): IndexedPackage[] {
  if (scope.kind === "workspace") return index.packages;
  if (scope.kind === "package") {
    if (scope.packageId.trim() === "") return [];
    const exact = index.packages.filter(
      (pkg) => pkg.id === scope.packageId || pkg.name === scope.packageId,
    );
    if (exact.length > 0) return exact;
    return index.packages.filter((pkg) => pkg.name.includes(scope.packageId));
  }
  if (scope.kind === "file") {
    if (scope.path.trim() === "") return [];
    const absolute = resolveScopePath(index.root, scope.path);
    const matches = index.packages.filter((pkg) => isPathWithin(pkg.directory, absolute));
    if (matches.length === 0) return [];
    const deepest = matches.reduce((longest, pkg) =>
      pkg.directory.length > longest.directory.length ? pkg : longest,
    );
    return [deepest];
  }
  if (scope.pattern.trim() === "") return [];
  return index.packages.filter((pkg) => globMatchesPackage(scope.pattern, index, pkg));
}

/** The deepest package that owns a path, or null for workspace-level files. */
export function packageForPath(index: ScopeIndex, candidate: string): IndexedPackage | null {
  const matches = index.packages.filter((pkg) => isPathWithin(pkg.directory, candidate));
  if (matches.length === 0) return null;
  return matches.reduce((deepest, pkg) =>
    pkg.directory.length > deepest.directory.length ? pkg : deepest,
  );
}

/** The selected package ids as a set. */
export function selectedPackageIds(index: ScopeIndex, scope: Scope): Set<string> {
  return new Set(selectPackages(index, scope).map((pkg) => pkg.id));
}

/** True when a workspace-relative or absolute path belongs to the selection. */
export function isPathInScope(index: AssetIndex, scope: Scope, candidate: string): boolean {
  if (scope.kind === "workspace") return true;
  const absolute = resolveScopePath(index.root, candidate);
  if (scope.kind === "file") {
    const selected = resolveScopePath(index.root, scope.path);
    return absolute === selected || isPathWithin(selected, absolute);
  }
  return selectPackages(index, scope).some((pkg) => isPathWithin(pkg.directory, absolute));
}

/**
 * Validate a scope selector against the workspace index.
 *
 * Unknown package names and file paths that escape the workspace are caller
 * errors, not empty results: silently returning no findings hid both mistakes.
 */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export function validateScope(index: ScopeIndex, scope: Scope): void {
  if (scope.kind === "file") {
    if (scope.path.trim() === "") {
      throw new AdvisorError("INVALID_SCOPE", "file scope needs a path");
    }
    const absolute = resolveScopePath(index.root, scope.path);
    const root = path.resolve(index.root);
    if (!isPathWithin(root, absolute)) {
      throw new AdvisorError(
        "INVALID_SCOPE",
        `file scope escapes the workspace root: ${scope.path}`,
      );
    }
    return;
  }
  if (scope.kind === "package") {
    const selected = selectPackages(index, scope);
    if (selected.length === 0) {
      const names = index.packages.map((pkg) => pkg.name).slice(0, 20);
      throw new AdvisorError(
        "UNKNOWN_PACKAGE",
        `unknown package "${scope.packageId}"; known packages: ${names.join(", ")}${
          index.packages.length > names.length ? ", …" : ""
        }`,
      );
    }
  }
}

/** A scope label that keeps the package id or path visible in the report header. */
export function formatScope(scope: Scope): string {
  if (scope.kind === "workspace") return "workspace";
  if (scope.kind === "package") return `package:${scope.packageId}`;
  if (scope.kind === "file") return `file:${scope.path}`;
  return `glob:${scope.pattern}`;
}
