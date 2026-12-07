// Lab manifest validation and deterministic rendering.
//
// The manifest is the only editable topology input. Scripts receive rendered
// arguments; no second address table exists.

const OOB_PREFIX = '192.168.83.0/24';
const SCHEMA = 'natenv-lab-manifest/v1';
const MAX_IPV4_OCTET = 255;
const MAX_IPV4_PREFIX = 32;

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || manifest.schema !== SCHEMA) errors.push('schema');
  if (!manifest || !manifest.wan_vm || !isIpv4(manifest.wan_vm.oob_address)) errors.push('wan_vm.oob_address');
  for (const client of manifest?.clients ?? []) {
    for (const key of ['id', 'target', 'source', 'tunnel', 'namespace', 'profile', 'route', 'wan_ip', 'wan_peer']) {
      if (!client[key]) errors.push(`client.${client.id ?? '?'}.${key}`);
    }
    if (client.source && !isIpv4(client.source)) errors.push(`client.${client.id}.source`);
    if (client.tunnel && !isCidr(client.tunnel)) errors.push(`client.${client.id}.tunnel`);
    if (client.route && (!isCidr(client.route) || overlapsOob(client.route))) errors.push(`client.${client.id}.route`);
    if (client.tunnel && overlapsOob(client.tunnel)) errors.push(`client.${client.id}.tunnel-oob`);
    if (client.wan_ip && !isIpv4(client.wan_ip)) errors.push(`client.${client.id}.wan_ip`);
    if (client.wan_peer && !isIpv4(client.wan_peer)) errors.push(`client.${client.id}.wan_peer`);
  }
  const clients = manifest?.clients ?? [];
  if (duplicates(clients.map((client) => client.id))) errors.push('duplicate.client.id');
  if (duplicates(clients.map((client) => client.source))) errors.push('duplicate.client.source');
  if (duplicates(clients.map((client) => client.namespace))) errors.push('duplicate.client.namespace');
  if (clients.some((left, index) => clients.some((right, other) => index !== other && left.tunnel && right.tunnel && overlaps(left.tunnel, right.tunnel)))) {
    errors.push('overlap.client.tunnel');
  }
  for (const service of manifest?.services ?? []) {
    for (const key of ['id', 'namespace', 'address']) {
      if (!service[key]) errors.push(`service.${service.id ?? '?'}.${key}`);
    }
    if (!Array.isArray(service.ports) || service.ports.length === 0) errors.push(`service.${service.id}.ports`);
    if (service.command !== undefined && (!Array.isArray(service.command) || service.command.length === 0)) {
      errors.push(`service.${service.id}.command`);
    }
  }
  if (!manifest?.acceptance?.matrix) errors.push('acceptance.matrix');
  if (!manifest?.thresholds || typeof manifest.thresholds !== 'object') errors.push('thresholds');
  if (!manifest?.redaction || !Array.isArray(manifest.redaction.exclude)) errors.push('redaction.exclude');
  return { ok: errors.length === 0, errors };
}

export function renderAutoinstall(manifest) {
  return [
    '#cloud-config',
    `hostname: ${manifest.wan_vm.name}`,
    'network:',
    '  version: 2',
    '  ethernets:',
    '    oob:',
    '      addresses:',
    `        - ${manifest.wan_vm.oob_address}/24`,
    '',
  ].join('\n');
}

export function renderNetplan(manifest) {
  return [
    'network:',
    '  version: 2',
    '  ethernets:',
    '    oob:',
    '      addresses:',
    `        - ${manifest.wan_vm.oob_address}/24`,
    '',
  ].join('\n');
}

export function renderNamespaceArgs(manifest, clientId) {
  const client = (manifest.clients ?? []).find((entry) => entry.id === clientId || entry.id.toLowerCase() === String(clientId).toLowerCase());
  if (!client) throw new Error(`unknown client: ${clientId}`);
  const netnsProfile = client.profile.startsWith('double') ? 'double' : 'single';
  return [
    '--client', client.id.toLowerCase(),
    '--source', client.source,
    '--tunnel', client.tunnel,
    '--wan-ip', client.wan_ip,
    '--wan-peer', client.wan_peer,
    '--profile', netnsProfile,
  ];
}

export function renderRouteArgs(manifest, target) {
  return [...new Set((manifest.clients ?? []).filter((client) => client.target === target).map((client) => client.route))];
}

export function renderServiceConfig(manifest, serviceId) {
  const service = (manifest.services ?? []).find((entry) => entry.id === serviceId);
  if (!service) throw new Error(`unknown service: ${serviceId}`);
  return JSON.stringify({ schema: 'natenv-service/v1', ...service }, null, 2);
}

export function renderMatrix(manifest) {
  return JSON.stringify(
    {
      schema: 'natenv-acceptance/v1',
      matrix: manifest.acceptance.matrix,
      clients: (manifest.clients ?? []).map((client) => ({ id: client.id, target: client.target, profile: client.profile })),
    },
    null,
    2,
  );
}

export function renderManifest(manifest) {
  return JSON.stringify(sortObject(manifest), null, 2);
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortObject(value[key])]));
  }
  return value;
}

function duplicates(values) {
  return new Set(values).size !== values.length;
}

function isIpv4(value) {
  return typeof value === 'string'
    && /^\d{1,3}(\.\d{1,3}){3}$/.test(value)
    && value.split('.').every((part) => Number(part) <= MAX_IPV4_OCTET);
}

function isCidr(value) {
  if (typeof value !== 'string' || !value.includes('/')) return false;
  const [address, prefix] = value.split('/');
  return isIpv4(address) && Number(prefix) >= 0 && Number(prefix) <= MAX_IPV4_PREFIX;
}

function overlapsOob(cidr) {
  return overlaps(cidr, OOB_PREFIX);
}

function overlaps(left, right) {
  const leftRange = cidrRange(left);
  const rightRange = cidrRange(right);
  if (!leftRange || !rightRange) return false;
  return leftRange.start <= rightRange.end && rightRange.start <= leftRange.end;
}

function cidrRange(cidr) {
  if (!isCidr(cidr)) return null;
  const [address, prefix] = cidr.split('/');
  const value = ipv4ToInt(address);
  const mask = prefix === '0' ? 0 : (0xffffffff << (32 - Number(prefix))) >>> 0;
  return { start: (value & mask) >>> 0, end: ((value & mask) | (~mask >>> 0)) >>> 0 };
}

function ipv4ToInt(address) {
  return address.split('.').reduce((total, part) => ((total << 8) | Number(part)) >>> 0, 0);
}
