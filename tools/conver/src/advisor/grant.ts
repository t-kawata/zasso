// grant.ts — declared cross-package writes and their lifecycle.
//
// A grant is a declaration, not a security boundary: the agent names the target,
// the files and the reason; conver records the kind and allows the paths. A
// protected path remains protected even when granted.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { AdvisorError } from "./types.js";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface GrantRequest {
  readonly to: string;
  readonly files: readonly string[];
  readonly reason: string;
  readonly evidence: readonly string[];
  readonly alreadyChanged?: boolean;
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface Grant {
  readonly target: string;
  readonly files: readonly string[];
  readonly reason: string;
  readonly evidence: readonly string[];
  readonly kind: "automatic" | "provisional" | "retroactive";
  readonly at: string;
}

/** In-memory grants for one session; request files are proposals only. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export class GrantRegistry {
  private readonly grants: Grant[] = [];
  private readonly loadedFiles = new Set<string>();

  constructor(private readonly now: () => string = () => new Date().toISOString()) {}

  /** Validate and record one request. */
  request(request: GrantRequest): Grant {
    if (request.to.trim() === "") {
      throw new AdvisorError("INVALID_GRANT", "target package is required");
    }
    if (request.files.length === 0) {
      throw new AdvisorError("INVALID_GRANT", "at least one file is required");
    }
    if (request.reason.trim() === "") {
      throw new AdvisorError("INVALID_GRANT", "a reason is required");
    }
    const kind = request.evidence.length > 0
      ? "automatic"
      : request.alreadyChanged === true
        ? "retroactive"
        : "provisional";
    const grant: Grant = {
      target: request.to,
      files: request.files.map((file) => path.resolve(file)),
      reason: request.reason,
      evidence: [...request.evidence],
      kind,
      at: this.now(),
    };
    this.grants.push(grant);
    return grant;
  }

  /** Refresh grants from `.conver/grants/*.json`; new files only. */
  refresh(root: string): void {
    const directory = path.join(root, ".conver", "grants");
    if (!existsSync(directory)) return;
    for (const name of readdirSync(directory).sort()) {
      if (!name.endsWith(".json") || this.loadedFiles.has(name)) continue;
      const file = path.join(directory, name);
      try {
        const record = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
        this.loadedFiles.add(name);
        this.request({
          to: typeof record.to === "string" ? record.to : "",
          files: Array.isArray(record.files)
            ? record.files.filter((entry): entry is string => typeof entry === "string")
            : [],
          reason: typeof record.reason === "string" ? record.reason : "",
          evidence: Array.isArray(record.evidence)
            ? record.evidence.filter((entry): entry is string => typeof entry === "string")
            : [],
          ...(record.alreadyChanged === true ? { alreadyChanged: true } : {}),
        });
      } catch {
        this.loadedFiles.add(name);
      }
    }
  }

  /** True when a path is covered by a grant. */
  allows(absolutePath: string): boolean {
    return this.matchingGrant(absolutePath) !== undefined;
  }

  /** The grant that covers a path, if any. */
  matchingGrant(absolutePath: string): Grant | undefined {
    const normalized = path.resolve(absolutePath);
    return this.grants.find((grant) =>
      grant.files.some((file) => normalized === file || normalized.startsWith(file + path.sep)),
    );
  }

  list(): readonly Grant[] {
    return [...this.grants];
  }
}

/** Write one request under `.conver/grants`; the permission handler loads it. */
export function writeGrantRequest(root: string, request: GrantRequest): string {
  if (request.reason.trim() === "") {
    throw new AdvisorError("INVALID_GRANT", "a reason is required");
  }
  const directory = path.join(root, ".conver", "grants");
  mkdirSync(directory, { recursive: true });
  const file = path.join(directory, `${Date.now()}-${randomUUID()}.json`);
  writeFileSync(
    file,
    JSON.stringify({
      to: request.to,
      files: request.files.map((entry) => path.resolve(entry)),
      reason: request.reason,
      evidence: [...request.evidence],
      ...(request.alreadyChanged === true ? { alreadyChanged: true } : {}),
    }, null, 2) + "\n",
    "utf8",
  );
  return file;
}

/** Load every existing request as a grant. */
export function loadGrants(root: string): GrantRegistry {
  const registry = new GrantRegistry();
  registry.refresh(root);
  return registry;
}
