// canonical-artifacts.ts — resolve conver artifacts beside a package or root.
//
// The command tooling fixes RFC.md and RFC-GRAPH.json as canonical names and
// reads a single legacy *-GRAPH.json / *-Dirs-Tree.json candidate as a
// compatibility fallback. Ambiguous candidates are reported, never guessed.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export interface CanonicalArtifactSet {
  readonly rfc: string | null;
  readonly graph: string | null;
  readonly dirsTree: string | null;
  readonly sequences: string | null;
  readonly readme: string | null;
  readonly ambiguities: readonly string[];
}

/** Directory entries matching one suffix while excluding staged backups. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function candidatesBySuffix(directory: string, suffix: string): string[] {
  try {
    return readdirSync(directory)
      .filter((name) => name.endsWith(suffix))
      .filter((name) => !name.includes(".staging.") && !name.includes(".delta.") && !name.includes(".baseline."))
      .sort();
  } catch {
    return [];
  }
}

/** Resolve one canonical file, then a single unique legacy candidate. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function resolveOne(
  directory: string,
  canonicalName: string,
  legacyCandidates: readonly string[],
  label: string,
  ambiguities: string[],
): string | null {
  const canonical = path.join(directory, canonicalName);
  if (existsSync(canonical)) return canonical;
  if (legacyCandidates.length === 1) return path.join(directory, legacyCandidates[0] as string);
  if (legacyCandidates.length > 1) {
    ambiguities.push(`multiple ${label} candidates: ${legacyCandidates.join(", ")}`);
  }
  return null;
}

/** Resolve the conver artifacts that live beside a package directory. */
export function resolveCanonicalArtifacts(packageDirectory: string): CanonicalArtifactSet {
  const directory = path.resolve(packageDirectory);
  const ambiguities: string[] = [];

  const rfcCandidates = candidatesBySuffix(directory, ".md").filter(
    (name) =>
      name.startsWith("RFC") &&
      name !== "RFC-SEED.md" &&
      !name.startsWith("RFC-SEED.") &&
      name !== "RFC.md",
  );
  const rfc = resolveOne(directory, "RFC.md", rfcCandidates, "RFC", ambiguities);

  const graphCandidates = candidatesBySuffix(directory, "-GRAPH.json");
  const graph = resolveOne(directory, "RFC-GRAPH.json", graphCandidates, "graph", ambiguities);

  const dirsTreeCandidates = candidatesBySuffix(directory, "-Dirs-Tree.json");
  const dirsTree = resolveOne(
    directory,
    "RFC-Dirs-Tree.json",
    dirsTreeCandidates,
    "Dirs-Tree",
    ambiguities,
  );

  const sequencesPath = path.join(directory, "SEQUENCES.json");
  const readmePath = path.join(directory, "README.md");

  return {
    rfc,
    graph,
    dirsTree,
    sequences: existsSync(sequencesPath) ? sequencesPath : null,
    readme: existsSync(readmePath) ? readmePath : null,
    ambiguities,
  };
}
