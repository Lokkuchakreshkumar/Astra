/**
 * IP parsing + private/reserved range classification (Phase 27).
 * No dependency: IPv4 dotted-quad (incl. integer/hex/octal forms browsers
 * accept), IPv6 basics, and IPv4-mapped IPv6.
 */

/** Parse an IPv4 literal to a 32-bit number, or null. Handles dotted quad,
 *  single integer, hex (0x), and octal (0) components like URL parsers do. */
export function parseIPv4(input) {
  const s = String(input).trim();
  if (!s) return null;

  if (/^\d+$/.test(s)) {
    // Single integer form: 2130706433 = 127.0.0.1
    const n = Number(s);
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) return null;
    return n >>> 0;
  }
  if (/^0x[0-9a-f]+$/i.test(s)) {
    // Single hex form: 0x7f000001 = 127.0.0.1
    const n = parseInt(s, 16);
    if (n > 0xffffffff) return null;
    return n >>> 0;
  }
  if (/^0[0-7]+$/.test(s)) {
    // Single octal form: 017700000001 = 127.0.0.1
    const n = parseInt(s, 8);
    if (n > 0xffffffff) return null;
    return n >>> 0;
  }

  const parts = s.split(".");
  if (parts.length < 2 || parts.length > 4) return null;
  let nums = [];
  for (const part of parts) {
    if (!part) return null;
    let n;
    if (/^0x[0-9a-f]+$/i.test(part)) n = parseInt(part, 16);
    else if (/^0[0-7]+$/.test(part)) n = parseInt(part, 8);
    else if (/^\d+$/.test(part)) n = parseInt(part, 10);
    else return null;
    if (n > 255) return null;
    nums.push(n);
  }
  // Fewer than 4 parts: last part expands (e.g. 127.1 = 127.0.0.1)
  if (nums.length < 4) {
    const last = nums.pop();
    const maxLast = 2 ** (8 * (4 - nums.length)) - 1;
    // Re-parse last component without the 255 cap for compressed forms
    const lastRaw = parts[parts.length - 1];
    let lastN;
    if (/^0x[0-9a-f]+$/i.test(lastRaw)) lastN = parseInt(lastRaw, 16);
    else if (/^0[0-7]+$/.test(lastRaw)) lastN = parseInt(lastRaw, 8);
    else lastN = parseInt(lastRaw, 10);
    if (lastN > maxLast) return null;
    let out = 0;
    for (const n of nums) out = (out << 8) | n;
    out = (out * 2 ** (8 * (4 - nums.length))) + lastN;
    return out >>> 0;
  }
  return (((nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8) | nums[3]) >>> 0);
}

/** IPv4-mapped IPv6 extraction: ::ffff:127.0.0.1 → ipv4 number. */
export function parseIPv6(input) {
  let s = String(input).trim().toLowerCase();
  if (!s.includes(":")) return null;
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1);
  // IPv4-mapped
  const mapped = /^(?:0+:){1,6}ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s) ?? /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (mapped) {
    const v4 = parseIPv4(mapped[1]);
    return v4 === null ? null : { kind: "mapped", v4 };
  }
  // Expand ::
  if (s.includes("::")) {
    const [head, tail] = s.split("::");
    const headParts = head ? head.split(":") : [];
    const tailParts = tail ? tail.split(":") : [];
    if (headParts.length + tailParts.length > 7) return null;
    const missing = 8 - headParts.length - tailParts.length;
    s = [...headParts, ...Array(missing).fill("0"), ...tailParts].join(":");
  }
  const groups = s.split(":");
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const nums = groups.map((g) => parseInt(g, 16));
  return { kind: "v6", groups: nums };
}

const PRIVATE_V4_RANGES = [
  [0x00000000, 0xff000000, "0.0.0.0/8 (this network)"],
  [0x0a000000, 0xff000000, "10.0.0.0/8 (private)"],
  [0x64400000, 0xffc00000, "100.64.0.0/10 (CGNAT)"],
  [0x7f000000, 0xff000000, "127.0.0.0/8 (loopback)"],
  [0xa9fe0000, 0xffff0000, "169.254.0.0/16 (link-local)"],
  [0xac100000, 0xfff00000, "172.16.0.0/12 (private)"],
  [0xc0000000, 0xffffff00, "192.0.0.0/24 (IETF protocol)"],
  [0xc0000200, 0xffffff00, "192.0.2.0/24 (documentation)"],
  [0xc0a80000, 0xffff0000, "192.168.0.0/16 (private)"],
  [0xc6120000, 0xfffe0000, "198.18.0.0/15 (benchmarking)"],
  [0xc6336400, 0xffffff00, "198.51.100.0/24 (documentation)"],
  [0xcb007100, 0xffffff00, "203.0.113.0/24 (documentation)"],
  [0xe0000000, 0xf0000000, "224.0.0.0/4 (multicast)"],
  [0xf0000000, 0xf0000000, "240.0.0.0/4 (reserved)"],
];

/**
 * Classify an IP literal (v4 or v6). Returns
 * { isIp: true, isPrivate: boolean, range: string|null } or { isIp: false }.
 */
export function classifyIp(host) {
  const v4 = parseIPv4(host);
  if (v4 !== null) {
    for (const [base, mask, label] of PRIVATE_V4_RANGES) {
      // JS bitwise is signed-32 — compare unsigned on both sides.
      if (((v4 & mask) >>> 0) === (base >>> 0)) return { isIp: true, isPrivate: true, range: label };
    }
    return { isIp: true, isPrivate: false, range: null };
  }
  const v6 = parseIPv6(host);
  if (v6) {
    if (v6.kind === "mapped") return classifyIp(`${(v6.v4 >>> 24) & 255}.${(v6.v4 >>> 16) & 255}.${(v6.v4 >>> 8) & 255}.${v6.v4 & 255}`);
    const [g0] = v6.groups;
    if (v6.groups.slice(0, 7).every((g) => g === 0) && v6.groups[7] === 1) return { isIp: true, isPrivate: true, range: "::1 (loopback)" };
    if ((g0 & 0xfe00) === 0xfc00) return { isIp: true, isPrivate: true, range: "fc00::/7 (unique local)" };
    if ((g0 & 0xffc0) === 0xfe80) return { isIp: true, isPrivate: true, range: "fe80::/10 (link-local)" };
    if ((g0 & 0xff00) === 0xff00) return { isIp: true, isPrivate: true, range: "ff00::/8 (multicast)" };
    if (v6.groups.every((g) => g === 0)) return { isIp: true, isPrivate: true, range: ":: (unspecified)" };
    return { isIp: true, isPrivate: false, range: null };
  }
  return { isIp: false };
}
