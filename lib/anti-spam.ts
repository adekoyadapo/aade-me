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

/** Rate-limit key: IPv4 as is, IPv6 reduced to its /64 so one host cannot rotate addresses. */
export function ipBucket(ip: string): string {
  // IPv4-mapped IPv6 (::ffff:1.2.3.4) is the same client as 1.2.3.4.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  if (ip.includes(":")) {
    // Expand "::" so equal /64 prefixes always share a bucket, whatever the compression.
    const [head, tail = ""] = ip.split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    return [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t].slice(0, 4).join(":").toLowerCase();
  }
  return ip;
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
