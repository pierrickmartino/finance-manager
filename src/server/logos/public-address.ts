import { BlockList, isIPv4, isIPv6 } from 'node:net';

/**
 * Which addresses the server may fetch a logo from (ADR-0026): public ones only, so a website
 * can't make it reach the household's own network or the host's metadata service.
 */

/** IPv4 ranges that are not public (IANA special-purpose registry). */
const NON_PUBLIC_IPV4: readonly [string, number][] = [
  ['0.0.0.0', 8], // "this network", unspecified
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay anycast
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
];

/** The only IPv6 space that is public: global unicast. Everything outside it is refused. */
const GLOBAL_UNICAST_IPV6: readonly [string, number] = ['2000::', 3];

/** Parts of global unicast that are not public, or that tunnel to an IPv4 address. */
const NON_PUBLIC_IPV6: readonly [string, number][] = [
  ['2001::', 23], // IETF protocol assignments, Teredo
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4
  ['3fff::', 20], // documentation
];

function blockList(family: 'ipv4' | 'ipv6', subnets: readonly (readonly [string, number])[]) {
  const list = new BlockList();
  for (const [network, prefix] of subnets) list.addSubnet(network, prefix, family);
  return list;
}

const nonPublicIpv4 = blockList('ipv4', NON_PUBLIC_IPV4);
const globalUnicastIpv6 = blockList('ipv6', [GLOBAL_UNICAST_IPV6]);
const nonPublicIpv6 = blockList('ipv6', NON_PUBLIC_IPV6);

/** An IPv4-mapped IPv6 address in its normal form (`::ffff:7f00:1`). */
const IPV4_MAPPED = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;

/** Bits in one IPv6 group: the mapped address is two groups, high then low. */
const BITS_PER_GROUP = 16;

/** Where each of the four IPv4 octets sits in the 32-bit address, first to last. */
const OCTET_SHIFTS = [24, 16, 8, 0] as const;

const OCTET_MASK = 0xff;

/** The IPv4 address an IPv4-mapped IPv6 address stands for, if it is one. */
function mappedIpv4(address: string): string | undefined {
  const normal = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const match = IPV4_MAPPED.exec(normal);
  if (!match) return undefined;
  const value = (parseInt(match[1]!, 16) << BITS_PER_GROUP) | parseInt(match[2]!, 16);
  return OCTET_SHIFTS.map((shift) => (value >>> shift) & OCTET_MASK).join('.');
}

/** Whether an IP address is public. Anything else, including a host name, is not. */
export function isPublicAddress(address: string): boolean {
  if (isIPv4(address)) return !nonPublicIpv4.check(address, 'ipv4');
  // A zone (`fe80::1%eth0`) only goes with a link-local address.
  if (!isIPv6(address) || address.includes('%')) return false;
  const mapped = mappedIpv4(address);
  if (mapped !== undefined) return isPublicAddress(mapped);
  return globalUnicastIpv6.check(address, 'ipv6') && !nonPublicIpv6.check(address, 'ipv6');
}
