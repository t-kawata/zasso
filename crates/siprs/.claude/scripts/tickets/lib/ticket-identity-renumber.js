'use strict';

/**
 * ticket-identity-renumber — one implementation of dense ticket identity.
 *
 * Condensation and phase consolidation both move ticket keys. Every producer must
 * rewrite every reference with the same rules, or a key written against one numbering
 * silently points at another ticket after the move. This module owns that rule:
 *
 *   - a live phase is renumbered 1..N in implementation-array order;
 *   - every live field is rewritten in one pass, so a permutation cannot chain;
 *   - history keeps its old keys and gains the generation they belong to;
 *   - the document carries the alias table that resolves those historical keys.
 *
 * The remap is deliberately single-pass. The previous sequential implementation turned
 * `{P0-1 -> P0-2, P0-2 -> P0-3}` on `P0-1, P0-2` into `P0-3, P0-3`, which is why a
 * dense renumber cannot reuse it.
 */

const PX_PHASE_ID = -1;
const DEFAULT_EXCLUDED_PHASES = Object.freeze([PX_PHASE_ID]);
const KEY_TOKEN_PATTERN = /(^|[^A-Za-z0-9-])((?:PX|P-?\d+)-(\d+))(?![A-Za-z0-9-])/g;
const HISTORICAL_FIELDS = Object.freeze(['changes', 'condensedFrom']);
/** Obligation fields with their own remap rule; the generic string walk must not touch them. */
const IMPLEMENTER_REFERENCE_FIELDS = Object.freeze(['implementerTicketKey']);
const IDENTITY_FIELD = 'identity';
const GENERATION_FIELD = 'generation';
const ALIASES_FIELD = 'aliases';
const EXCLUDED_PHASES_FIELD = 'excludedPhases';
const DENSE_FIRST_ID = 1;

/** The public key of a ticket. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function ticketKeyOf(ticket) {
  return ticket?.phaseId === PX_PHASE_ID
    ? `PX-${ticket.id}`
    : `P${ticket.phaseId}-${ticket.id}`;
}

/** The numeric id encoded in a public key, or null. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function numericIdOfKey(key) {
  const match = /-(\d+)$/.exec(String(key));
  return match === null ? null : parseInt(match[1], 10);
}

/** The absorbed entries a ticket carries, with their numeric id and owner when present. */
// [::TICKET::] PX-415, PX-416, PX-402, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-402|PX-534)' --for-spec --no-implementation-order`.
function collectAbsorbedEntries(ticket) {
  const entries = ticket?.condensedFrom?.tickets;
  if (!Array.isArray(entries)) return [];
  return entries
    .map((entry) => ({
      key: typeof entry?.key === 'string' ? entry.key : null,
      id: typeof entry?.id === 'number' ? entry.id : numericIdOfKey(entry?.key),
      generation: typeof entry?.generation === 'number'
        ? entry.generation
        : (typeof ticket?.condensedFrom?.generation === 'number' ? ticket.condensedFrom.generation : null),
      originKey: typeof entry?.originKey === 'string' ? entry.originKey : null,
    }))
    .filter((entry) => entry.key !== null || entry.id !== null);
}

/** The excluded phase set for a document. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function excludedPhasesOf(document, options = {}) {
  return new Set(options.excludedPhases ?? document?.identity?.[EXCLUDED_PHASES_FIELD] ?? DEFAULT_EXCLUDED_PHASES);
}

/** The dense map of a document: old live key and absorbed key -> current key. */
// [::TICKET::] PX-415, PX-416, PX-402, PX-431, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-402|PX-431|PX-534)' --for-spec --no-implementation-order`.
function buildDenseRenumberMap(phases, options = {}) {
  const excluded = new Set(options.excludedPhases ?? DEFAULT_EXCLUDED_PHASES);
  const currentGeneration = options.currentGeneration ?? 0;
  const keyMap = new Map();
  const idMap = new Map();
  const absorbedAliases = new Map();
  const phasePlans = [];
  const liveRefs = new Map();
  const ticketRefs = [];
  /** Live keys in document order; the return map is rebuilt from this so a
   *  reader iterating it sees dense order, not the two passes' insertion order. */
  const liveEmission = [];
  /** Absorbed key -> owner, collected so the owner can emit its absorbed ids. */
  const absorbedByOwner = new Map();
  /** Absorbed key -> generation -> owner, so cross-generation reuse stays aliased. */
  const absorbedOwners = new Map();
  let changed = false;

  // First pass: every live key owns its own dense id. This must finish before
  // absorbed keys are resolved, because an absorbed key's owner may be a live
  // ticket that appears later in the array.
  for (const phase of phases ?? []) {
    if (!phase) continue;
    if (excluded.has(phase.id)) {
      // An excluded phase is not condensed, but its tickets are still live. A
      // reference from another ticket names that live key and must resolve to
      // itself; treating it as absorbed history would be a false dangling edge.
      for (const ticket of Array.isArray(phase.tickets) ? phase.tickets : []) {
        const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
        const newId = ticket.id;
        keyMap.set(key, key);
        idMap.set(key, newId);
        liveRefs.set(key, { newKey: key, newId });
        liveEmission.push({ oldKey: key, newKey: key, newId });
      }
      continue;
    }
    const tickets = Array.isArray(phase.tickets) ? phase.tickets : [];
    const liveKeys = new Set();
    const ticketPlans = [];

    tickets.forEach((ticket, index) => {
      const newId = index + 1;
      const oldKey = ticketKeyOf({ ...ticket, phaseId: phase.id });
      const newKey = ticketKeyOf({ phaseId: phase.id, id: newId });
      if (liveKeys.has(oldKey)) {
        throw Object.assign(new Error(`duplicate live ticket key ${oldKey}`), { code: 'IDENTITY_DUPLICATE_KEY' });
      }
      liveKeys.add(oldKey);
      if (ticket.id !== newId) changed = true;
      keyMap.set(oldKey, newKey);
      idMap.set(oldKey, newId);
      liveRefs.set(oldKey, { newKey, newId });
      liveEmission.push({ oldKey, newKey, newId });
      ticketRefs.push({ ticket, phaseId: phase.id, oldKey, newKey, newId });
      ticketPlans.push({ oldId: ticket.id, newId, oldKey, newKey });
    });

    phasePlans.push({ phaseId: phase.id, tickets: ticketPlans });
  }

  // Second pass: an absorbed key belongs to its originKey survivor, never to a
  // clone that inherited the ledger. A live key is never overwritten; a
  // historical collision is resolved by the generation-qualified alias.
  for (const ticketRef of ticketRefs) {
    for (const entry of collectAbsorbedEntries(ticketRef.ticket)) {
      const generation = entry.generation ?? currentGeneration;
      const absorbedKey = entry.key !== null
        ? entry.key
        : ticketKeyOf({ phaseId: ticketRef.phaseId, id: entry.id });
      const originRef = entry.originKey === null ? null : liveRefs.get(entry.originKey);
      const ownerNewKey = originRef?.newKey ?? ticketRef.newKey;
      const ownerNewId = originRef?.newId ?? ticketRef.newId;

      if (originRef !== null && ownerNewKey !== ticketRef.newKey) {
        absorbedAliases.set(`${absorbedKey}@g${generation}`, ownerNewKey);
        continue;
      }

      const liveOwner = liveRefs.get(absorbedKey);
      if (liveOwner !== undefined) {
        if (liveOwner.newKey !== ownerNewKey) {
          absorbedAliases.set(`${absorbedKey}@g${generation}`, ownerNewKey);
        }
        continue;
      }

      const generations = absorbedOwners.get(absorbedKey) ?? new Map();
      const prior = generations.get(generation);
      if (prior !== undefined && prior.newKey !== ownerNewKey) {
        throw Object.assign(new Error(`ticket key ${absorbedKey} is owned by ${prior.newKey} and ${ownerNewKey}`), { code: 'IDENTITY_DUPLICATE_KEY' });
      }
      generations.set(generation, { newKey: ownerNewKey, newId: ownerNewId });
      absorbedOwners.set(absorbedKey, generations);
      const distinctOwners = new Set([...generations.values()].map((owner) => owner.newKey));
      if (distinctOwners.size > 1) {
        // The unqualified key is ambiguous; each generation keeps its own alias.
        keyMap.delete(absorbedKey);
        idMap.delete(absorbedKey);
        for (const [absorbedGeneration, owner] of generations) absorbedAliases.set(`${absorbedKey}@g${absorbedGeneration}`, owner.newKey);
        for (const [ownerKey, list] of absorbedByOwner) {
          const remaining = list.filter((entry) => entry.oldKey !== absorbedKey);
          if (remaining.length > 0) absorbedByOwner.set(ownerKey, remaining);
          else absorbedByOwner.delete(ownerKey);
        }
        continue;
      }
      if (absorbedKey !== ownerNewKey && generation >= currentGeneration) changed = true;
      keyMap.set(absorbedKey, ownerNewKey);
      idMap.set(absorbedKey, ownerNewId);
      const ownerAbsorbed = absorbedByOwner.get(ownerNewKey) ?? [];
      if (!ownerAbsorbed.some((entry) => entry.oldKey === absorbedKey)) {
        ownerAbsorbed.push({ oldKey: absorbedKey, newKey: ownerNewKey, newId: ownerNewId });
      }
      absorbedByOwner.set(ownerNewKey, ownerAbsorbed);
    }
  }

  // Rebuild both maps in dense order: a phase's live key, then the ids it
  // absorbed, before the next live key. The two passes compute the right
  // mapping but interleave the groups (all live keys, then all absorbed), and
  // callers read the map as the phase's order.
  const orderedKeyMap = new Map();
  const orderedIdMap = new Map();
  const emitted = new Set();
  const emit = (entry) => {
    if (emitted.has(entry.oldKey)) return;
    emitted.add(entry.oldKey);
    orderedKeyMap.set(entry.oldKey, entry.newKey);
    orderedIdMap.set(entry.oldKey, entry.newId);
    for (const absorbedEntry of absorbedByOwner.get(entry.newKey) ?? []) emit(absorbedEntry);
  };
  for (const entry of liveEmission) emit(entry);
  for (const [oldKey, newKey] of keyMap) {
    if (emitted.has(oldKey)) continue;
    emitted.add(oldKey);
    orderedKeyMap.set(oldKey, newKey);
    orderedIdMap.set(oldKey, idMap.get(oldKey));
  }

  return { keyMap: orderedKeyMap, idMap: orderedIdMap, absorbedAliases, changed, phases: phasePlans };
}

/**
 * Rewrite every key token in a live value once.
 *
 * Objects named in HISTORICAL_FIELDS and the identity object are copied unchanged;
 * callers that need to inspect history must do so explicitly.
 *
 * @param {*} value
 * @param {Map<string, string>} keyMap
 * @param {string} path
 * @param {Array<object>} findings
 * @param {{ rewritten?: number }} [stats]
 * @returns {*}
 */
// [::TICKET::] PX-402, PX-505, PX-506, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-505|PX-506|PX-534)' --for-spec --no-implementation-order`.
function remapLiveReferences(value, keyMap, path = '$', findings = [], stats = null, options = {}) {
  if (typeof value === 'string') {
    return value.replace(KEY_TOKEN_PATTERN, (match, prefix, key) => {
      const mapped = keyMap.get(key);
      if (mapped === undefined) {
        // A key absent from the dense map may be historical prose or a fixture
        // literal. Order repair must leave it alone; condense keeps the strict
        // default and still reports it as an unresolved live reference.
        if (options.strictReferences !== false) {
          findings.push({ code: 'IDENTITY_HISTORY_UNRESOLVED', path, key });
        }
        return match;
      }
      if (mapped !== key && stats !== null && stats !== undefined) {
        stats.rewritten = (stats.rewritten ?? 0) + 1;
      }
      return prefix + mapped;
    });
  }
  if (Array.isArray(value)) {
    return value.map((entry, index) => remapLiveReferences(entry, keyMap, `${path}[${index}]`, findings, stats, options));
  }
  if (value !== null && typeof value === 'object') {
    const remapped = {};
    for (const [field, entry] of Object.entries(value)) {
      if (HISTORICAL_FIELDS.includes(field) || IMPLEMENTER_REFERENCE_FIELDS.includes(field) || field === IDENTITY_FIELD) {
        remapped[field] = entry;
        continue;
      }
      // A prerequisite naming a foreign package owns its ticket key outside this document.
      if (field === 'ticket' && typeof value.package === 'string' && value.package.length > 0) {
        remapped[field] = entry;
        continue;
      }
      remapped[field] = remapLiveReferences(entry, keyMap, `${path}.${field}`, findings, stats, options);
    }
    return remapped;
  }
  return value;
}

/** Stamp the pre-renumber generation on every historical object that lacks one. */
// [::TICKET::] PX-402, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-534)' --for-spec --no-implementation-order`.
function stampHistoricalGeneration(document, generation, excluded = null) {
  let stamped = 0;
  const excludedSet = excluded instanceof Set ? excluded : new Set(excluded ?? []);
  for (const phase of document?.phases ?? []) {
    if (excludedSet.has(phase?.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      if (Array.isArray(ticket?.changes)) {
        const changesGeneration = typeof ticket?.condensedFrom?.[GENERATION_FIELD] === 'number'
          ? ticket.condensedFrom[GENERATION_FIELD]
          : generation;
        for (const entry of ticket.changes) {
          if (entry && typeof entry === 'object' && entry[GENERATION_FIELD] === undefined) {
            entry[GENERATION_FIELD] = changesGeneration;
            stamped += 1;
          }
        }
      }
      const condensed = ticket?.condensedFrom;
      if (condensed && typeof condensed === 'object') {
        if (condensed[GENERATION_FIELD] === undefined) {
          condensed[GENERATION_FIELD] = generation;
          stamped += 1;
        }
        for (const entry of condensed.tickets ?? []) {
          if (entry && typeof entry === 'object' && entry[GENERATION_FIELD] === undefined) {
            entry[GENERATION_FIELD] = generation;
            stamped += 1;
          }
        }
      }
    }
  }
  return stamped;
}

/** The keys of the phases that are deliberately outside the numbering. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function excludedKeysOf(phases, excluded) {
  const keys = new Set();
  for (const phase of phases ?? []) {
    if (!phase || !excluded.has(phase.id)) continue;
    for (const ticket of Array.isArray(phase.tickets) ? phase.tickets : []) {
      keys.add(ticketKeyOf({ ...ticket, phaseId: phase.id }));
    }
  }
  return keys;
}

/** The alias table after a renumber, composed with every earlier generation. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function buildAliasTable(document, keyMap, generation, extraAliases = new Map(), excludedKeys = new Set()) {
  const aliases = { ...(document?.identity?.[ALIASES_FIELD] ?? {}) };
  for (const [aliasKey, target] of Object.entries(aliases)) {
    const remapped = keyMap.get(target);
    if (remapped !== undefined) aliases[aliasKey] = remapped;
  }
  for (const [oldKey, newKey] of keyMap) {
    // An excluded phase is byte-identical by contract; its keys are live but
    // outside the numbering, so they gain no historical alias.
    if (excludedKeys.has(oldKey)) continue;
    aliases[`${oldKey}@g${generation}`] = newKey;
  }
  for (const [oldKey, target] of extraAliases) {
    if (excludedKeys.has(oldKey)) continue;
    const newKey = keyMap.get(target) ?? target;
    aliases[`${oldKey}@g${generation}`] = newKey;
  }
  return aliases;
}

/**
 * Rewrite only the live phases.
 *
 * An excluded phase is byte-identical by contract, so its tickets are never walked.
 * Walking them would report every PX key as an unresolved live reference even though
 * the phase is deliberately outside the numbering.
 */
// [::TICKET::] PX-402, PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-505|PX-506)' --for-spec --no-implementation-order`.
function remapPhases(phases, keyMap, excluded, findings, stats, options = {}) {
  return (phases ?? []).map((phase, index) => {
    if (excluded.has(phase.id)) return phase;
    return {
      ...phase,
      tickets: remapLiveReferences(phase.tickets ?? [], keyMap, `$.phases[${index}].tickets`, findings, stats, options),
    };
  });
}

/** Rewrite the numeric implementer id from the old numeric id, not the already-rewritten string. */
// [::TICKET::] PX-402, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-534)' --for-spec --no-implementation-order`.
function remapImplementerIds(phases, keyMap, excluded = null) {
  let changed = 0;
  const excludedSet = excluded instanceof Set ? excluded : new Set(excluded ?? []);
  for (const phase of phases ?? []) {
    if (excludedSet.has(phase?.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      for (const unit of ticket?.distribution?.units ?? []) {
        const obligation = unit?.obligation;
        if (obligation === null || typeof obligation !== 'object') continue;

        // The string key is the durable identity. The numeric id is phase-local and can
        // disagree with it; treating the number as authoritative rewrote a P0-3 reference
        // to P1-3 merely because the owning ticket lived in phase 1.
        if (typeof obligation.implementerTicketKey === 'string') {
          const oldKey = obligation.implementerTicketKey;
          const newKey = keyMap.get(oldKey);
          if (newKey !== undefined) {
            if (newKey !== oldKey) changed += 1;
            obligation.implementerTicketKey = newKey;
            const newId = numericIdOfKey(newKey);
            if (newId !== null && obligation.implementerTicketId !== newId) {
              obligation.implementerTicketId = newId;
              changed += 1;
            }
            continue;
          }
          const currentId = numericIdOfKey(oldKey);
          if (currentId !== null && obligation.implementerTicketId !== currentId) {
            obligation.implementerTicketId = currentId;
            changed += 1;
          }
          continue;
        }

        if (typeof obligation.implementerTicketId === 'number') {
          const sourcePhaseId = typeof ticket.__sourcePhaseId === 'number'
            ? ticket.__sourcePhaseId
            : ticket.phaseId;
          const sourceKey = ticketKeyOf({ phaseId: sourcePhaseId, id: obligation.implementerTicketId });
          let newKey = keyMap.get(sourceKey);
          if (newKey === undefined) {
            const candidate = [...keyMap.keys()].find((key) => numericIdOfKey(key) === obligation.implementerTicketId);
            if (candidate !== undefined) newKey = keyMap.get(candidate);
          }
          if (newKey !== undefined) {
            obligation.implementerTicketKey = newKey;
            const newId = numericIdOfKey(newKey);
            if (newId !== null) obligation.implementerTicketId = newId;
            changed += 1;
          }
        }
      }
    }
  }
  return changed;
}

/**
 * Collapse prerequisite entries that the renumber made identical.
 *
 * Two old keys can name the same survivor, so a ticket that carried both would now carry
 * the same prerequisite twice. The implementation-order gate compares canonical sets.
 */
// [::TICKET::] PX-402, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-534)' --for-spec --no-implementation-order`.
function deduplicatePrerequisites(phases, excluded = null) {
  const excludedSet = excluded instanceof Set ? excluded : new Set(excluded ?? []);
  for (const phase of phases ?? []) {
    if (excludedSet.has(phase?.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      if (!Array.isArray(ticket.prerequisites)) continue;
      const seen = new Set();
      ticket.prerequisites = ticket.prerequisites.filter((entry) => {
        if (entry === null || typeof entry !== 'object') return true;
        const key = JSON.stringify(entry, Object.keys(entry).sort());
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
  }
}

/** Assign 1..N inside every non-excluded phase, in implementation-array order. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function assignDenseIds(phases, excluded) {
  for (const phase of phases ?? []) {
    if (excluded.has(phase.id)) continue;
    (phase.tickets ?? []).forEach((ticket, index) => {
      ticket.id = index + DENSE_FIRST_ID;
      ticket.phaseId = phase.id;
    });
  }
}

/** The map an archive provides from an old key to the current owner, through nodeIds. */
// [::TICKET::] PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-402 --for-spec --no-implementation-order`.
function buildArchiveAliasMap(archives, currentDocument) {
  const ownersByNodeId = new Map();
  for (const phase of currentDocument?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      for (const nodeId of ticket?.nodeIds ?? []) {
        if (!ownersByNodeId.has(nodeId)) ownersByNodeId.set(nodeId, new Set());
        ownersByNodeId.get(nodeId).add(key);
      }
    }
  }

  const aliasMap = new Map();
  const findings = [];
  for (const archive of archives ?? []) {
    for (const phase of archive?.phases ?? []) {
      for (const ticket of phase?.tickets ?? []) {
        const oldKey = ticketKeyOf({ ...ticket, phaseId: phase.id });
        for (const nodeId of ticket?.nodeIds ?? []) {
          const owners = ownersByNodeId.get(nodeId);
          if (owners === undefined || owners.size === 0) continue;
          if (owners.size > 1) {
            findings.push({ code: 'IDENTITY_ARCHIVE_AMBIGUOUS', key: oldKey, nodeId, owners: [...owners] });
            continue;
          }
          const [owner] = owners;
          const existing = aliasMap.get(oldKey);
          if (existing !== undefined && existing !== owner) {
            findings.push({ code: 'IDENTITY_ARCHIVE_AMBIGUOUS', key: oldKey, nodeId, owners: [existing, owner] });
            continue;
          }
          aliasMap.set(oldKey, owner);
        }
      }
    }
  }
  aliasMap.findings = findings;
  return aliasMap;
}

/** Every key token inside a value, with its JSON path. */
// [::TICKET::] PX-402, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-534)' --for-spec --no-implementation-order`.
function collectKeyTokens(value, path = '$', tokens = [], skipHistorical = false) {
  if (typeof value === 'string') {
    const pattern = new RegExp(KEY_TOKEN_PATTERN.source, 'g');
    let match;
    while ((match = pattern.exec(value)) !== null) tokens.push({ key: match[2], path });
    return tokens;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectKeyTokens(entry, `${path}[${index}]`, tokens, skipHistorical));
    return tokens;
  }
  if (value !== null && typeof value === 'object') {
    for (const [field, entry] of Object.entries(value)) {
      if (skipHistorical && (HISTORICAL_FIELDS.includes(field) || field === IDENTITY_FIELD)) continue;
      // A prerequisite naming a foreign package owns its ticket key outside this document.
      if (field === 'ticket' && typeof value.package === 'string' && value.package.length > 0) continue;
      collectKeyTokens(entry, `${path}.${field}`, tokens, skipHistorical);
    }
  }
  return tokens;
}

/** Check density, live resolution, historical resolution and alias validity. */
// [::TICKET::] PX-415, PX-416, PX-402, PX-503, PX-504, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-402|PX-503|PX-504|PX-534)' --for-spec --no-implementation-order`.
function validateIdentity(document, options = {}) {
  const requireDense = options.requireDense !== false;
  const excluded = excludedPhasesOf(document, options);
  const findings = [];
  const liveKeys = new Set();
  // An excluded phase keeps its own keys outside the dense renumber. A history
  // token naming one is a reference to a live ticket, not to lost history, at
  // any generation the token was stamped with.
  const excludedLiveKeys = new Set();
  const aliases = document?.identity?.[ALIASES_FIELD] ?? {};
  const currentGeneration = document?.identity?.[GENERATION_FIELD] ?? 0;

  for (const phase of document?.phases ?? []) {
    const tickets = phase?.tickets ?? [];
    for (const ticket of tickets) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      if (liveKeys.has(key)) findings.push({ code: 'IDENTITY_DUPLICATE_KEY', path: `$.phases[${phase.id}].tickets`, key });
      liveKeys.add(key);
      if (excluded.has(phase.id)) excludedLiveKeys.add(key);
      if (ticket.phaseId !== undefined && ticket.phaseId !== phase.id) {
        findings.push({ code: 'IDENTITY_PHASE_MISMATCH', phaseId: phase.id, ticketId: ticket.id, key });
      }
    }
    if (excluded.has(phase.id) || !requireDense) continue;
    const ids = tickets.map((ticket) => ticket.id);
    const expected = tickets.map((ticket, index) => index + DENSE_FIRST_ID);
    if (ids.length !== expected.length || ids.some((id, index) => id !== expected[index])) {
      findings.push({ code: 'IDENTITY_NOT_DENSE', phaseId: phase.id, ids, expected });
    }
  }

  for (const phase of document?.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      const liveTokens = collectKeyTokens(ticket, `$.phases[${phase.id}].tickets[${ticket.id}]`, [], true);
      for (const token of liveTokens) {
        if (!liveKeys.has(token.key)) {
          findings.push({ code: 'IDENTITY_DANGLING_REFERENCE', path: token.path, key: token.key });
        }
      }
    }
  }

  for (const phase of document?.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      const historicalGeneration = ticket?.condensedFrom?.[GENERATION_FIELD] ?? currentGeneration;
      const historyTokens = [];
      if (Array.isArray(ticket?.changes)) {
        for (const entry of ticket.changes) {
          const generation = entry?.[GENERATION_FIELD] ?? historicalGeneration;
          for (const token of collectKeyTokens(entry, `$.phases[${phase.id}].tickets[${ticket.id}].changes`, [], false)) {
            historyTokens.push({ ...token, generation });
          }
        }
      }
      if (ticket?.condensedFrom !== undefined) {
        for (const token of collectKeyTokens(ticket.condensedFrom, `$.phases[${phase.id}].tickets[${ticket.id}].condensedFrom`, [], false)) {
          historyTokens.push({ ...token, generation: historicalGeneration });
        }
      }
      const legacyReferences = document?.identity?.legacyReferences ?? {};
      for (const token of historyTokens) {
        if (liveKeys.has(token.key) && token.generation === currentGeneration) continue;
        if (excludedLiveKeys.has(token.key)) continue;
        const alias = aliases[`${token.key}@g${token.generation}`];
        if (typeof alias === 'string' && liveKeys.has(alias)) continue;
        // A pre-existing key whose owner was lost in an earlier phase move is recorded
        // as a legacy label. The historical text stays as it was; the label is the
        // resolution a reader and the repair report use.
        if (typeof legacyReferences[`${token.key}@g${token.generation}`] === 'string') continue;
        findings.push({ code: 'IDENTITY_HISTORY_UNRESOLVED', path: token.path, key: token.key, generation: token.generation });
      }
    }
  }

  for (const [aliasKey, target] of Object.entries(aliases)) {
    if (typeof target !== 'string' || !liveKeys.has(target)) {
      findings.push({ code: 'IDENTITY_ALIAS_INVALID', alias: aliasKey, target });
    }
  }

  const ticketDigests = document?.distribution?.ticketDigests;
  if (ticketDigests !== null && typeof ticketDigests === 'object') {
    for (const key of Object.keys(ticketDigests)) {
      if (!liveKeys.has(key)) findings.push({ code: 'IDENTITY_DIGEST_KEY_NOT_LIVE', key });
    }
    for (const key of liveKeys) {
      const ticket = (document.phases ?? [])
        .flatMap((phase) => phase?.tickets ?? [])
        .find((entry) => ticketKeyOf(entry) === key);
      if (ticket?.distribution !== undefined && ticketDigests[key] === undefined) {
        findings.push({ code: 'IDENTITY_DIGEST_KEY_MISSING', key });
      }
    }
  }

  return { ok: findings.length === 0, findings };
}

/** Map prior one-to-many split aliases through a ticket key map. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function mapSplitAliases(document, keyMap) {
  const result = {};
  for (const [sourceKey, targets] of Object.entries(document?.identity?.splitAliases ?? {})) {
    if (!Array.isArray(targets)) continue;
    const mappedSource = keyMap.get(sourceKey) ?? sourceKey;
    const mappedTargets = targets.map((target) => keyMap.get(target) ?? target);
    if (mappedTargets.length > 0) result[mappedSource] = mappedTargets;
  }
  return result;
}

/** Apply a pre-computed key map; used by phase consolidation. */
// [::TICKET::] PX-402, PX-505, PX-506, PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-402|PX-505|PX-506|PX-533|PX-534)' --for-spec --no-implementation-order`.
function remapDocumentWithKeyMap(document, keyMap, options = {}) {
  const generationBefore = options.generationBefore ?? document?.identity?.[GENERATION_FIELD] ?? 0;
  const excluded = excludedPhasesOf(document, options);
  const clone = JSON.parse(JSON.stringify(document));
  stampHistoricalGeneration(clone, generationBefore, excluded);
  const findings = [];
  const stats = { rewritten: 0 };
  const remapOptions = { strictReferences: options.strictReferences !== false };
  clone.phases = remapPhases(clone.phases, keyMap, excluded, findings, stats, remapOptions);
  const implementerChanges = remapImplementerIds(clone.phases, keyMap, excluded);
  deduplicatePrerequisites(clone.phases, excluded);
  if (options.assignIds === true) assignDenseIds(clone.phases, excluded);
  const changed = stats.rewritten > 0 || implementerChanges > 0 || options.assignIds === true || options.idsMoved === true;
  const generation = changed ? generationBefore + 1 : generationBefore;
  // Legacy labels describe history whose owner is already gone. A key remap
  // must carry them forward; dropping them turns a known legacy key into an
  // unresolved one on the next validation.
  const legacyReferences = {
    ...(document?.identity?.legacyReferences ?? {}),
    ...(options.legacyReferences ?? {}),
  };
  const splitAliases = mapSplitAliases(document, keyMap);
  clone.identity = {
    generation,
    aliases: buildAliasTable(document, keyMap, generationBefore, new Map(), excludedKeysOf(document?.phases, excluded)),
    excludedPhases: [...excluded],
    ...(Object.keys(splitAliases).length > 0 ? { splitAliases } : {}),
    ...(Object.keys(legacyReferences).length > 0 ? { legacyReferences } : {}),
  };
  return { document: clone, keyMap, generationBefore, generation, changed, findings, stats };
}

/** Renumber a whole document and rewrite every live reference. */
// [::TICKET::] PX-415, PX-416, PX-402, PX-505, PX-506, PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-402|PX-505|PX-506|PX-533|PX-534)' --for-spec --no-implementation-order`.
function renumberDocument(document, options = {}) {
  const excluded = excludedPhasesOf(document, options);
  const generationBefore = document?.identity?.[GENERATION_FIELD] ?? 0;
  const plan = buildDenseRenumberMap(document?.phases ?? [], {
    excludedPhases: [...excluded],
    currentGeneration: generationBefore,
  });
  const archiveAliasMap = options.archiveAliasMap instanceof Map ? options.archiveAliasMap : new Map();
  for (const [oldKey, target] of archiveAliasMap) {
    if (plan.keyMap.has(oldKey)) continue;
    plan.keyMap.set(oldKey, plan.keyMap.get(target) ?? target);
  }

  const clone = JSON.parse(JSON.stringify(document));
  stampHistoricalGeneration(clone, generationBefore, excluded);
  const findings = [];
  const stats = { rewritten: 0 };
  const remapOptions = { strictReferences: options.strictReferences !== false };
  clone.phases = remapPhases(clone.phases, plan.keyMap, excluded, findings, stats, remapOptions);
  const implementerChanges = remapImplementerIds(clone.phases, plan.keyMap, excluded);
  deduplicatePrerequisites(clone.phases, excluded);

  if (findings.length > 0) {
    return { document: clone, keyMap: plan.keyMap, generationBefore, generation: generationBefore, changed: false, findings, stats };
  }

  // A merge creates history in this operation. Even when no live reference needed
  // rewriting, the new ledger needs the alias table that resolves its old keys.
  const hasHistory = (clone.phases ?? []).some((phase) => (phase.tickets ?? []).some(
    (ticket) => ticket.condensedFrom !== undefined
      || (Array.isArray(ticket.changes) && ticket.changes.length > 0),
  ));
  const historyNeedsIdentity = hasHistory && document.identity === undefined;
  const changed = plan.changed || stats.rewritten > 0 || implementerChanges > 0
    || historyNeedsIdentity || options.forceChanged === true;
  if (!changed) {
    return { document, keyMap: plan.keyMap, generationBefore, generation: generationBefore, changed: false, findings, stats };
  }

  assignDenseIds(clone.phases, excluded);
  const generation = (plan.changed || stats.rewritten > 0 || implementerChanges > 0 || options.forceChanged === true)
    ? generationBefore + 1
    : generationBefore;
  const legacyReferences = {
    ...(document?.identity?.legacyReferences ?? {}),
    ...(options.legacyReferences ?? {}),
  };
  const aliases = buildAliasTable(
    document,
    plan.keyMap,
    generationBefore,
    archiveAliasMap,
    excludedKeysOf(document?.phases, excluded),
  );
  for (const [aliasKey, target] of plan.absorbedAliases ?? []) {
    aliases[aliasKey] = target;
  }
  const splitAliases = mapSplitAliases(document, plan.keyMap);
  clone.identity = {
    generation,
    aliases,
    excludedPhases: [...excluded],
    ...(Object.keys(splitAliases).length > 0 ? { splitAliases } : {}),
    ...(Object.keys(legacyReferences).length > 0 ? { legacyReferences } : {}),
  };
  return { document: clone, keyMap: plan.keyMap, generationBefore, generation, changed: true, findings, stats };
}

module.exports = {
  PX_PHASE_ID,
  DEFAULT_EXCLUDED_PHASES,
  KEY_TOKEN_PATTERN,
  HISTORICAL_FIELDS,
  DENSE_FIRST_ID,
  ticketKeyOf,
  numericIdOfKey,
  collectAbsorbedEntries,
  buildDenseRenumberMap,
  remapLiveReferences,
  stampHistoricalGeneration,
  buildAliasTable,
  remapImplementerIds,
  deduplicatePrerequisites,
  assignDenseIds,
  buildArchiveAliasMap,
  collectKeyTokens,
  validateIdentity,
  remapDocumentWithKeyMap,
  renumberDocument,
};
