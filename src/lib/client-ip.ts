/**
 * Returns the caller's IP address for rate limiting.
 *
 * Cloud Run's front end appends the address it saw to the end of
 * X-Forwarded-For. Anything before that came from the client and can be
 * forged, so the leftmost entry must never be trusted for rate limiting.
 *
 * TRUSTED_PROXY_HOPS covers extra proxies that also append an entry (for
 * example a Google external load balancer in front of Cloud Run adds one,
 * so set it to 1). With the default of 0 the last entry is used.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) {
    return "unknown";
  }

  const entries = forwarded
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (entries.length === 0) {
    return "unknown";
  }

  const hops = Math.max(0, Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "0", 10) || 0);
  const index = Math.max(0, entries.length - 1 - hops);
  return entries[index]!;
}

/** Makes a value safe to use as a Firestore document id. */
export function toRateLimitKey(prefix: string, value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9.:_-]/g, "_").slice(0, 100) || "unknown";
  return `${prefix}_${cleaned}`;
}
