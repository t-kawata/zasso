/**
 * Package-family reference for the command prompt.
 *
 * The reference is data, not policy: the workspacify gates already proved the
 * mandatory nine interface roles and the five persistence entries. This module
 * only reads the published tree manifest, derives the family once, and renders
 * a short non-summary note for exactly the commands that need it.
 */

import path from "node:path";

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export type PackageFamily = "interface" | "persistence" | "none";

/** The nine role names mandated for a Rust interface workspace. */
export const INTERFACE_ROLE_SUFFIXES = Object.freeze([
  "core",
  "operation",
  "rest",
  "websocket",
  "cli",
  "grpc",
  "mcp",
  "a2a",
  "conformance",
]);

/** The four SeaORM backends mandated beside the StorePort package. */
export const PERSISTENCE_BACKEND_SUFFIXES = Object.freeze([
  "memory",
  "sqlite",
  "postgres",
  "mysql",
]);

/**
 * Commands that encode package-family obligations into an artifact.
 *
 * plan/start/review are deliberately absent: the upstream spec or ticket
 * already carries those obligations, and repeating them on every later command
 * would only add prompt weight.
 */
export const TARGET_COMMANDS: ReadonlySet<string> = new Set([
  "/explain-seed",
  "/grill-me-for-rfc",
  "/graphify-rfc",
  "/boundify-graph",
  "/split-to-tickets",
  "/make-ticket",
  "/resolve-ticket",
  "/find-omissions",
  "/drill-rfc-down",
]);

const EDUCE_COMMAND = "/educe-sequences";

const SHARED_CLAUSE =
  "Cross-package omission/contradiction/deficiency/danger: resolve everywhere.";

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export interface InterfaceFamily {
  readonly roleNames: Readonly<Record<string, string>>;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export interface PersistenceFamily {
  readonly portPackage: string;
  readonly backendNames: Readonly<Record<string, string>>;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export interface FamilyIndex {
  readonly interfaceFamily: InterfaceFamily | null;
  readonly persistenceFamily: PersistenceFamily | null;
}

export const EMPTY_FAMILY_INDEX: FamilyIndex = Object.freeze({
  interfaceFamily: null,
  persistenceFamily: null,
});

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export interface PackageIdentity {
  readonly name: string;
  readonly directory: string;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export interface PackageReferenceInput {
  readonly command: string;
  readonly cwd: string;
  readonly workspaceRoot: string;
  readonly pkg: PackageIdentity | null;
  readonly familyIndex: FamilyIndex;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
interface NamedPackage {
  readonly name: string;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function asRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/** Read only the names from the published package catalog. */
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function readNamedPackages(tree: Record<string, unknown>): NamedPackage[] {
  const workspace = asRecord(tree.workspace);
  const entries = workspace?.packages;
  if (!Array.isArray(entries)) return [];

  const packages: NamedPackage[] = [];
  for (const entry of entries) {
    const record = asRecord(entry);
    if (record !== null && typeof record.name === "string") {
      packages.push({ name: record.name });
    }
  }
  return packages;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function namesEndingWith(packages: NamedPackage[], suffix: string): string[] {
  const expected = `-${suffix}`;
  return packages
    .map((pkg) => pkg.name)
    .filter((name) => name.endsWith(expected));
}

/** The role suffix of a package name, or null when it has none. */
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function roleSuffixOf(name: string): string | null {
  for (const role of INTERFACE_ROLE_SUFFIXES) {
    const expected = `-${role}`;
    if (name.endsWith(expected) && name.length > expected.length) return role;
  }
  return null;
}

/**
 * The project prefix of the first role package.
 *
 * This mirrors the workspacify policy: a manifest that omits backend_prefix is
 * still usable because the interface roles carry the common prefix.
 */
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function inferInterfacePrefix(packages: NamedPackage[]): string | null {
  for (const pkg of packages) {
    const role = roleSuffixOf(pkg.name);
    if (role !== null) return pkg.name.slice(0, -(role.length + 1));
  }
  return null;
}

/**
 * A family is complete only when every required name occurs exactly once.
 *
 * A partial or duplicated catalog is not a smaller family; it is an invalid
 * workspace that the workspacify gate refuses. Returning null here keeps the
 * prompt silent instead of asserting a relationship the manifest cannot prove.
 */
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function buildInterfaceFamily(packages: NamedPackage[]): InterfaceFamily | null {
  const roleNames: Record<string, string> = {};
  for (const role of INTERFACE_ROLE_SUFFIXES) {
    const matches = namesEndingWith(packages, role);
    if (matches.length !== 1) return null;
    roleNames[role] = matches[0] as string;
  }
  return { roleNames };
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function buildPersistenceFamily(
  packages: NamedPackage[],
  tree: Record<string, unknown>,
): PersistenceFamily | null {
  const adapters = asRecord(tree.adapters);
  const policy = asRecord(adapters?.database_policy);
  if (policy?.applicable !== true) return null;

  const portPackage = typeof policy.port_package === "string" ? policy.port_package : "";
  if (portPackage === "" || roleSuffixOf(portPackage) !== null) return null;
  if (packages.filter((pkg) => pkg.name === portPackage).length !== 1) return null;

  const explicitPrefix = typeof policy.backend_prefix === "string" ? policy.backend_prefix : "";
  const backendPrefix = explicitPrefix !== "" ? explicitPrefix : inferInterfacePrefix(packages);
  if (backendPrefix === null || backendPrefix === "") return null;

  const backendNames: Record<string, string> = {};
  for (const suffix of PERSISTENCE_BACKEND_SUFFIXES) {
    const name = `${backendPrefix}-${suffix}`;
    if (packages.filter((pkg) => pkg.name === name).length !== 1) return null;
    backendNames[suffix] = name;
  }
  return { portPackage, backendNames };
}

/** Derive both families once from the published tree manifest. */
export function buildFamilyIndex(tree: Record<string, unknown>): FamilyIndex {
  const packages = readNamedPackages(tree);
  return {
    interfaceFamily: buildInterfaceFamily(packages),
    persistenceFamily: buildPersistenceFamily(packages, tree),
  };
}

export function classifyPackageFamily(name: string, index: FamilyIndex): PackageFamily {
  const isInterface = index.interfaceFamily !== null
    && Object.values(index.interfaceFamily.roleNames).includes(name);
  const isPersistence = index.persistenceFamily !== null
    && (name === index.persistenceFamily.portPackage
      || Object.values(index.persistenceFamily.backendNames).includes(name));

  if (isInterface && isPersistence) return "none";
  if (isInterface) return "interface";
  if (isPersistence) return "persistence";
  return "none";
}

/** The command without its ticket argument or resume suffix. */
export function firstCommandToken(command: string): string {
  return command.trim().split(/\s+/, 1)[0] ?? "";
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function renderInterfaceBody(family: InterfaceFamily | null): string | null {
  if (family === null) return null;
  const names = family.roleNames;
  return `Ref: ${names.core}=domain API; ${names.operation}=operation envelope; `
    + `${names.rest}/${names.websocket}/${names.cli}/${names.grpc}/${names.mcp}/${names.a2a}`
    + `=transport adapters->${names.operation}; ${names.conformance}=contract tests over all adapters. `
    + "Edges: adapters->operation->core; conformance->adapters. Use rust-interface-law skill.";
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function renderPersistenceBody(family: PersistenceFamily | null): string | null {
  if (family === null) return null;
  const names = family.backendNames;
  return `Ref: ${family.portPackage}=StorePort; `
    + `${names.memory}/${names.sqlite}/${names.postgres}/${names.mysql}`
    + "=SeaORM RDB backends, one shared suite. "
    + "Port signatures: no sea_orm/sqlx/DatabaseConnection/DatabaseTransaction. "
    + "Backend: open(config)+from_connection(DatabaseConnection); "
    + "injected conn as-is, no 2nd pool, never closed; engine mismatch fail-closed. "
    + "Non-RDB outside. Use seaorm-okf skill R1-R11.";
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function renderWorkspaceFamilyReference(index: FamilyIndex): string | undefined {
  const bodies: string[] = [];
  const interfaceBody = renderInterfaceBody(index.interfaceFamily);
  if (interfaceBody !== null) bodies.push(interfaceBody);
  const persistenceBody = renderPersistenceBody(index.persistenceFamily);
  if (persistenceBody !== null) bodies.push(persistenceBody);
  if (bodies.length === 0) return undefined;
  return `${bodies.join("\n")}\n${SHARED_CLAUSE}`;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function renderFamilyReference(family: PackageFamily, index: FamilyIndex): string | undefined {
  const body = family === "interface"
    ? renderInterfaceBody(index.interfaceFamily)
    : renderPersistenceBody(index.persistenceFamily);
  if (body === null) return undefined;
  return `${body}\n${SHARED_CLAUSE}`;
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function sameDirectory(left: string, right: string): boolean {
  return path.resolve(left) === path.resolve(right);
}

/**
 * Render the reference for the one command that earns it.
 *
 * Exactly two shapes attach: the workspace-root educe command, and a target
 * command running inside a target-suffix package. Everything else returns
 * undefined so the prompt stays byte-identical.
 */
export function renderPackageReference(input: PackageReferenceInput): string | undefined {
  const command = firstCommandToken(input.command);

  if (sameDirectory(input.cwd, input.workspaceRoot)) {
    // Educe takes no argument; the exact command is the only root command that
    // earns the family note, so a stray suffix cannot widen the rule.
    return input.command.trim() === EDUCE_COMMAND
      ? renderWorkspaceFamilyReference(input.familyIndex)
      : undefined;
  }

  if (input.pkg === null || !sameDirectory(input.cwd, input.pkg.directory)) return undefined;
  if (!TARGET_COMMANDS.has(command)) return undefined;

  const family = classifyPackageFamily(input.pkg.name, input.familyIndex);
  if (family === "none") return undefined;
  return renderFamilyReference(family, input.familyIndex);
}
