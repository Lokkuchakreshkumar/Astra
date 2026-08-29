/**
 * Egress policy + secure fetch (Phase 27).
 *
 * Every outbound request crosses this module:
 * - scheme allowlist (http/https only), no userinfo in URLs
 * - domain allowlist (exact or *.suffix) with default-deny
 * - DNS resolution checked against private/reserved ranges (SSRF defense)
 * - redirects followed manually — every hop re-validated (no redirect bypass)
 * - response size cap + timeout
 * - network decisions are auditable via onDecision hook
 *
 * Fail closed: DNS errors, policy uncertainty, too many redirects → denied.
 */
import dns from "node:dns/promises";
import { classifyIp } from "./ip-ranges.js";

export class EgressError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const DEFAULT_EGRESS_POLICY = {
  allowedSchemes: ["http:", "https:"],
  /** Exact hosts or "*.suffix.com" entries. */
  allowedHosts: [],
  /** Explicitly permitted private-range hosts/IPs (e.g. local test servers). */
  allowedPrivateHosts: [],
  blockPrivate: true,
  maxRedirects: 3,
  maxResponseBytes: 5 * 1024 * 1024,
  timeoutMs: 15_000,
};

export function hostMatches(host, pattern) {
  const h = host.toLowerCase();
  const p = pattern.toLowerCase();
  if (p.startsWith("*.")) return h === p.slice(2) || h.endsWith("." + p.slice(2));
  return h === p;
}

export function isHostAllowed(host, policy) {
  return policy.allowedHosts.some((p) => hostMatches(host, p));
}

export function isPrivateAllowed(host, policy) {
  return policy.allowedPrivateHosts.some((p) => hostMatches(host, p));
}

/**
 * Validate a URL against the egress policy WITHOUT connecting.
 * Resolves DNS and classifies every answer. Returns { host, ips } or throws.
 */
export async function validateEgressUrl(urlInput, policy, { lookup = dns.lookup } = {}) {
  let url;
  try {
    url = new URL(urlInput);
  } catch {
    throw new EgressError("EGRESS_URL_INVALID", "invalid URL");
  }
  if (!policy.allowedSchemes.includes(url.protocol)) {
    throw new EgressError("EGRESS_SCHEME_BLOCKED", `scheme ${url.protocol} is not allowed`);
  }
  if (url.username || url.password) {
    throw new EgressError("EGRESS_USERINFO_BLOCKED", "credentials in URLs are not allowed");
  }
  const host = url.hostname.toLowerCase();
  if (!host) throw new EgressError("EGRESS_URL_INVALID", "empty host");

  // Direct IP literal?
  const direct = classifyIp(host);
  if (direct.isIp) {
    if (direct.isPrivate && policy.blockPrivate && !isPrivateAllowed(host, policy)) {
      throw new EgressError("EGRESS_PRIVATE_BLOCKED", `private/reserved address blocked: ${direct.range}`);
    }
    if (!direct.isPrivate && policy.allowedHosts.length && !isHostAllowed(host, policy)) {
      throw new EgressError("EGRESS_HOST_BLOCKED", `host ${host} is not on the allowlist`);
    }
    return { url, host, ips: [host] };
  }

  // Hostname: allowlist applies when configured.
  if (policy.allowedHosts.length && !isHostAllowed(host, policy)) {
    throw new EgressError("EGRESS_HOST_BLOCKED", `host ${host} is not on the allowlist`);
  }

  let addresses;
  try {
    const res = await lookup(host, { all: true });
    addresses = res.map((a) => a.address);
  } catch (err) {
    throw new EgressError("EGRESS_DNS_FAILED", `DNS resolution failed for ${host} (fail closed)`);
  }
  if (!addresses.length) {
    throw new EgressError("EGRESS_DNS_FAILED", `DNS returned no addresses for ${host} (fail closed)`);
  }
  for (const ip of addresses) {
    const cls = classifyIp(ip);
    if (cls.isIp && cls.isPrivate && policy.blockPrivate && !isPrivateAllowed(host, policy) && !isPrivateAllowed(ip, policy)) {
      throw new EgressError("EGRESS_PRIVATE_BLOCKED", `${host} resolves to private address ${ip} (${cls.range})`);
    }
  }
  return { url, host, ips: addresses };
}

export function createSecureFetch({
  policy: overrides = {},
  fetchImpl = fetch,
  lookup,
  onDecision = () => {},
  clock = () => Date.now(),
} = {}) {
  const policy = { ...DEFAULT_EGRESS_POLICY, ...overrides };

  /**
   * Fetch with full egress policy enforcement. Redirects are followed
   * manually so every hop is re-validated (redirect chains cannot bypass).
   */
  async function secureFetch(urlInput, { method = "GET", headers = {}, body, maxBytes, timeoutMs } = {}) {
    let current = urlInput;
    const hops = [];
    const started = clock();

    for (let redirectCount = 0; ; redirectCount++) {
      if (redirectCount > policy.maxRedirects) {
        onDecision({ action: "net.egress", target: current, decision: "deny", reason: "too many redirects" });
        throw new EgressError("EGRESS_REDIRECT_LIMIT", `more than ${policy.maxRedirects} redirects`);
      }
      const validated = await validateEgressUrl(current, policy, { lookup });
      onDecision({ action: "net.egress", target: validated.url.origin + validated.url.pathname, decision: "allow", ips: validated.ips.length });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs ?? policy.timeoutMs);
      let response;
      try {
        response = await fetchImpl(validated.url.toString(), {
          method,
          headers,
          body,
          redirect: "manual", // we follow ourselves, re-validating each hop
          signal: controller.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        if (err?.name === "AbortError") throw new EgressError("EGRESS_TIMEOUT", "request timed out");
        throw new EgressError("EGRESS_CONNECT_FAILED", `connection failed (fail closed)`);
      }
      clearTimeout(timer);
      hops.push({ url: validated.url.toString(), status: response.status });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location) throw new EgressError("EGRESS_REDIRECT_INVALID", "redirect without Location header");
        current = new URL(location, validated.url).toString();
        continue;
      }

      // Response body with size cap.
      const cap = maxBytes ?? policy.maxResponseBytes;
      const reader = response.body?.getReader ? response.body.getReader() : null;
      let data = Buffer.alloc(0);
      let truncated = false;
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (data.length + value.length > cap) {
            truncated = true;
            data = Buffer.concat([data, value.slice(0, Math.max(0, cap - data.length))]);
            await reader.cancel().catch(() => {});
            break;
          }
          data = Buffer.concat([data, value]);
        }
      } else {
        data = Buffer.from(await response.arrayBuffer());
        if (data.length > cap) {
          truncated = true;
          data = data.subarray(0, cap);
        }
      }

      return {
        status: response.status,
        headers: response.headers,
        body: data,
        truncated,
        hops,
        durationMs: clock() - started,
      };
    }
  }

  return { secureFetch, policy };
}
