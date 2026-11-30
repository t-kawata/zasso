// [::TICKET::] PX-194 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-194 --for-spec --no-implementation-order`.
// PX-194 @verifies C003
import { extendImplementationOrder } from '../../workspacify-tree/lib/dag.mjs';
/**
 * Implementation order.
 *
 * Once the coupling contracts are proven, the order in which the directories can
 * be implemented follows from the graph: every provider sits in an earlier wave
 * than each of its consumers. Stage 2 derives that order from the complete edge
 * set and then PROVES it equals the order stage 1 published; it never invents an
 * order and never appends a terminal wave.
 */
/** Derive the providers-first wave order from the verified graph. */
export function deriveImplementationOrder({ graph, manifest }) {
// [::TICKET::] PX-462, PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-468) --for-spec --no-implementation-order`.
  if ((graph?.cycles ?? []).length > 0) {
    return { serial: [], levels: [] };
  }
  const nodeIds = (manifest?.workspace?.packages ?? []).map((pkg) => pkg.id);
  const nodeSet = new Set(nodeIds);
  const edges = (graph?.edges ?? [])
    .filter((edge) => nodeSet.has(edge.consumer_package) && nodeSet.has(edge.provider_package))
    .map((edge) => ({ from: edge.consumer_package, to: edge.provider_package }));
  return extendImplementationOrder({
    nodeIds,
    edges,
    existingOrder: manifest?.dependencies?.dag?.implementation_order ?? null,
  });
}

/**
 * Prove that every edge has its provider in an earlier level than its consumer.
 *
 * @param {{ derived: object, edges?: Array<object> }} input
 * @returns {{ ok: boolean, reason?: string }}
 */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
export function verifyOrderRespectsEdges({ derived, edges = [] }) {
  const levelOf = new Map((derived?.levels ?? []).flatMap((ids, index) => ids.map((id) => [id, index])));
  for (const edge of edges) {
    const consumer = edge.consumer_package ?? edge.from;
    const provider = edge.provider_package ?? edge.to;
    if (!levelOf.has(consumer) || !levelOf.has(provider)) {
      return { ok: false, reason: `edge ${consumer}->${provider} names a package outside the order` };
    }
    if (levelOf.get(provider) >= levelOf.get(consumer)) {
      return {
        ok: false,
        reason: `edge ${consumer}->${provider} places provider ${provider} at level ${levelOf.get(provider)} and consumer ${consumer} at level ${levelOf.get(consumer)}`,
      };
    }
  }
  return { ok: true };
}

/**
 * Verify the derived order against the stage-1 proof.
 *
 * @param {{ derived: object, manifest: object }} input
 * @returns {{ ok: boolean, index?: number, reason?: string }} verdict
 */
export function verifyOrderAgainstStage1({ derived, manifest, edges = null }) {
  const proof = manifest?.dependencies?.dag?.implementation_order;
  if (!proof || !Array.isArray(proof.serial) || !Array.isArray(proof.levels)) {
    return { ok: false, index: 0, reason: 'dependencies.dag.implementation_order is missing' };
  }
  const derivedSerial = derived?.serial ?? [];
  const proofSerial = proof.serial ?? [];
  if (derivedSerial.length !== proofSerial.length) {
    return { ok: false, index: 0, reason: 'implementation_order length differs from the stage-1 proof' };
  }
  for (let index = 0; index < proofSerial.length; index += 1) {
    if (derivedSerial[index] !== proofSerial[index]) {
      return { ok: false, index, reason: `implementation_order diverges at index ${index}: stage 2 has ${derivedSerial[index]}, stage 1 proved ${proofSerial[index]}` };
    }
  }
  const derivedLevels = JSON.stringify(derived?.levels ?? []);
  const proofLevels = JSON.stringify(proof.levels);
  if (derivedLevels !== proofLevels) {
    return { ok: false, index: 0, reason: 'implementation_order levels differ from the stage-1 proof' };
  }
  if (edges !== null) {
    const edgeVerdict = verifyOrderRespectsEdges({ derived, edges });
    if (!edgeVerdict.ok) return { ok: false, index: 0, reason: edgeVerdict.reason };
  }
  return { ok: true };
}

/** The order entry injected into a seed's reference block. */
export function describeOrderForPackage({ derived, packageId }) {
  const levels = derived?.levels ?? [];
  const wave = levels.findIndex((level) => level.includes(packageId));
  if (wave < 0) {
    return { before: [], after: [], parallel_with: [], serial_index: -1, wave: -1 };
  }
  return {
    before: [...(levels[wave - 1] ?? [])],
    after: [...(levels[wave + 1] ?? [])],
    parallel_with: levels[wave].filter((id) => id !== packageId),
    serial_index: (derived.serial ?? []).indexOf(packageId),
    wave,
  };
}
