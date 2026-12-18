import { isIPv4, isIPv6 } from "node:net";

type HeaderReader = { get(name: string): string | null };

/**
 * Best-effort client address. Platform headers set by the edge come first (x-real-ip on Vercel);
 * x-forwarded-for is client-influenced behind a non-overwriting proxy, so it is only a fallback.
 */
export function getClientIpFromHeaders(h: HeaderReader): string {
  const pick = (v: string | null) => (v ? v.split(",")[0].trim().slice(0, 64) : "");
  const ip = pick(h.get("x-real-ip")) || pick(h.get("cf-connecting-ip")) || pick(h.get("x-forwarded-for"));
  return ip || "unknown";
}

/**
 * Rate-limit key. IPv4 as is; IPv6 reduced to its /64 so one host cannot rotate addresses; every IPv4-mapped spelling maps to its
 * IPv4; anything unparseable gets a "raw:" prefix so a hostile header value can never collide with, or alias, another key.
 */
export function ipBucket(raw: string): string {
  const ip = raw.split("%")[0].toLowerCase();
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return "raw:" + ip.slice(0, 64);
  let s = ip;
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) {
    const o = v4[1].split(".").map(Number);
    s = s.slice(0, -v4[1].length) + ((o[0] << 8) | o[1]).toString(16) + ":" + ((o[2] << 8) | o[3]).toString(16);
  }
  const [h, t = ""] = s.split("::");
  const hh = h ? h.split(":") : [];
  const tt = t ? t.split(":") : [];
  const g = [...hh, ...Array(Math.max(0, 8 - hh.length - tt.length)).fill("0"), ...tt].map((x) => parseInt(x, 16));
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  return g.slice(0, 4).map((x) => x.toString(16)).join(":");
}

export function isSpamContent(message: string, senderEmail: string): boolean {
  const text = `${senderEmail}\n${message}`.toLowerCase();

  // Too many links is suspicious
  const linkCount = (message.match(/https?:\/\//gi) || []).length;
  if (linkCount > 2) return true;

  // Common spammy keywords (very small, non-exhaustive)
  const keywords = [
    "viagra",
    "cialis",
    "casino",
    "loan",
    "crypto",
    "investment",
    "forex",
    "porn",
    "escort",
    "betting",
  ];
  if (keywords.some((k) => text.includes(k))) return true;

  // Excessively long single word (often tracking blobs)
  if (/\w{80,}/.test(message)) return true;

  return false;
}
