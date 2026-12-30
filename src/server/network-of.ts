/**
 * One IPv6 connection has billions of addresses, and all of them share the first four groups.
 * Counting by those groups stops one person from looking like many.
 */
export function networkOf(address: string): string {
  if (!address.includes(':')) return address;
  const [start = '', end = ''] = address.toLowerCase().split('::');
  const first = start.split(':').filter(Boolean);
  const last = end.split(':').filter(Boolean);
  const zeros = Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0');
  const groups = address.includes('::') ? [...first, ...zeros, ...last] : first;
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':');
}
