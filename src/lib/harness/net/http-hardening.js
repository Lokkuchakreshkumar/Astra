/**
 * API hardening helpers (Phase 27): security headers + per-actor rate
 * limiting for the harness API routes.
 */

export const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

export function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(response.body, { status: response.status, headers });
}

/** Fixed-window rate limiter (per key, in-process). */
export function createRateLimit({ limit = 60, windowMs = 60_000 } = {}) {
  const hits = new Map();
  return {
    check(key) {
      const now = Date.now();
      const entry = hits.get(key);
      if (!entry || now - entry.windowStart > windowMs) {
        hits.set(key, { windowStart: now, count: 1 });
        return { allowed: true, remaining: limit - 1 };
      }
      entry.count += 1;
      if (entry.count > limit) {
        return { allowed: false, remaining: 0, retryAfterMs: entry.windowStart + windowMs - now };
      }
      return { allowed: true, remaining: limit - entry.count };
    },
  };
}

const taskPostLimiter = createRateLimit({ limit: 20, windowMs: 60_000 });

/** 429 guard for expensive endpoints. */
export function rateLimitResponse(key) {
  const check = taskPostLimiter.check(key);
  if (check.allowed) return null;
  return Response.json(
    { error: { code: "RATE_LIMITED", message: "Too many requests — slow down." } },
    { status: 429, headers: { "Retry-After": String(Math.ceil((check.retryAfterMs ?? 1000) / 1000)) } }
  );
}
