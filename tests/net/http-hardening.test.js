import { describe, it, expect } from "vitest";
import { createRateLimit, SECURITY_HEADERS } from "@/lib/harness/net/http-hardening.js";

describe("API hardening (Phase 27)", () => {
  it("rate limiter allows up to the limit then blocks with retry-after", () => {
    const rl = createRateLimit({ limit: 3, windowMs: 60_000 });
    expect(rl.check("actor").allowed).toBe(true);
    expect(rl.check("actor").allowed).toBe(true);
    expect(rl.check("actor").allowed).toBe(true);
    const blocked = rl.check("actor");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    // A different actor is unaffected.
    expect(rl.check("other").allowed).toBe(true);
  });

  it("window resets after expiry", async () => {
    const rl = createRateLimit({ limit: 1, windowMs: 20 });
    expect(rl.check("a").allowed).toBe(true);
    expect(rl.check("a").allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 30));
    expect(rl.check("a").allowed).toBe(true);
  });

  it("security headers are the strict set", () => {
    expect(SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    expect(SECURITY_HEADERS["Content-Security-Policy"]).toContain("default-src 'none'");
    expect(SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
  });
});
