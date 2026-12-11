import dns from 'node:dns/promises';
import net from 'node:net';
import { AppError } from '../middleware/errorHandler.js';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
]);

const ipv4ToInt = (ip) => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
};

const isInIpv4Cidr = (ipInt, baseIp, prefixBits) => {
  const baseInt = ipv4ToInt(baseIp);
  if (ipInt === null || baseInt === null) return true;
  const mask = prefixBits === 0 ? 0 : (~0 << (32 - prefixBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
};

const PRIVATE_IPV4_CIDRS = [
  ['0.0.0.0', 8],       // "This" network
  ['10.0.0.0', 8],      // Private RFC 1918
  ['100.64.0.0', 10],   // Carrier-grade NAT RFC 6598
  ['127.0.0.0', 8],     // Loopback
  ['169.254.0.0', 16],  // Link-local / cloud metadata
  ['172.16.0.0', 12],   // Private RFC 1918
  ['192.0.0.0', 24],    // IETF protocol assignments
  ['192.0.2.0', 24],    // TEST-NET-1
  ['192.168.0.0', 16],  // Private RFC 1918
  ['198.18.0.0', 15],   // Benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24],  // TEST-NET-3
  ['224.0.0.0', 4],     // Multicast
  ['240.0.0.0', 4],     // Reserved / Broadcast
];

export const isPrivateOrReservedIp = (rawIp) => {
  if (!rawIp || typeof rawIp !== 'string') return true;
  const ip = rawIp.trim().toLowerCase();
  const version = net.isIP(ip);

  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    return PRIVATE_IPV4_CIDRS.some(([base, bits]) => isInIpv4Cidr(ipInt, base, bits));
  }

  if (version === 6) {
    // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      if (net.isIPv4(mapped)) {
        return isPrivateOrReservedIp(mapped);
      }
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIp(v4);
        }
      }
    }

    if (ip === '::' || ip === '::1') return true; // Unspecified / loopback
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local fc00::/7
    if (/^fe[89ab]/.test(ip)) return true; // Link-local fe80::/10
    if (ip.startsWith('ff')) return true; // Multicast ff00::/8
    return false;
  }

  return true;
};

const defaultLookup = (hostname) => dns.lookup(hostname, { all: true });

export const validateExternalHttpUrl = async (rawUrl, { lookupFn = defaultLookup } = {}) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new AppError(400, 'A URL is required.');
  }

  const trimmed = rawUrl.trim();
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new AppError(400, 'Please provide a valid http or https URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(400, 'Only http and https URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new AppError(400, 'URLs with embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new AppError(400, 'Private or local network URLs are not allowed.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new AppError(400, 'Private, loopback, or reserved IP addresses are not allowed.');
    }
    return parsed;
  }

  let resolved;
  try {
    resolved = await lookupFn(hostname);
  } catch {
    throw new AppError(400, `Could not resolve hostname "${hostname}".`);
  }

  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new AppError(400, `Could not resolve hostname "${hostname}".`);
  }

  const hasUnsafeIp = resolved.some((record) => isPrivateOrReservedIp(record.address));
  if (hasUnsafeIp) {
    throw new AppError(400, 'Target hostname resolves to a restricted network address.');
  }

  return parsed;
};
