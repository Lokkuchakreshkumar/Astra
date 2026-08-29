import { describe, it, expect } from "vitest";
import { parseIPv4, parseIPv6, classifyIp } from "@/lib/harness/net/ip-ranges.js";
import { validateEgressUrl, createSecureFetch, EgressError, hostMatches } from "@/lib/harness/net/egress.js";

describe("IP classification (SSRF primitives)", () => {
  it.each([
    ["127.0.0.1", true], ["127.1", true], ["2130706433", true], ["0x7f000001", true],
    ["0177.0.0.1", true], ["10.0.0.5", true], ["192.168.1.1", true], ["172.16.0.1", true],
    ["169.254.169.254", true], ["0.0.0.0", true], ["100.64.0.1", true],
    ["224.0.0.1", true], ["240.0.0.1", true],
  ])("blocks private/reserved IPv4: %s", (ip, isPrivate) => {
    expect(classifyIp(ip)).toMatchObject({ isIp: true, isPrivate });
  });

  it.each([["8.8.8.8"], ["1.1.1.1"], ["93.184.216.34"]])("allows public IPv4: %s", (ip) => {
    expect(classifyIp(ip)).toMatchObject({ isIp: true, isPrivate: false });
  });

  it("handles IPv6 loopback, ULA, link-local, mapped v4", () => {
    expect(classifyIp("::1")).toMatchObject({ isIp: true, isPrivate: true });
    expect(classifyIp("[::1]")).toMatchObject({ isIp: true, isPrivate: true });
    expect(classifyIp("fd00::1")).toMatchObject({ isIp: true, isPrivate: true });
    expect(classifyIp("fe80::1")).toMatchObject({ isIp: true, isPrivate: true });
    expect(classifyIp("::ffff:127.0.0.1")).toMatchObject({ isIp: true, isPrivate: true });
    expect(classifyIp("::ffff:8.8.8.8")).toMatchObject({ isIp: true, isPrivate: false });
    expect(classifyIp("2606:4700:4700::1111")).toMatchObject({ isIp: true, isPrivate: false });
  });

  it("parseIPv4 rejects garbage", () => {
    expect(parseIPv4("999.1.1.1")).toBeNull();
    expect(parseIPv4("a.b.c.d")).toBeNull();
    expect(parseIPv4("")).toBeNull();
    expect(parseIPv6("not-an-ip")).toBeNull();
  });
});

describe("egress URL validation", () => {
  const policy = {
    allowedSchemes: ["http:", "https:"],
    allowedHosts: [],
    allowedPrivateHosts: [],
    blockPrivate: true,
    maxRedirects: 3,
    maxResponseBytes: 1024,
    timeoutMs: 1000,
  };

  it.each([
    "http://127.0.0.1/admin",
    "http://2130706433/admin",
    "http://0x7f000001/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]:8080/",
    "http://10.0.0.1/",
    "http://192.168.0.1/",
  ])("blocks SSRF target: %s", async (url) => {
    await expect(validateEgressUrl(url, policy)).rejects.toMatchObject({ code: "EGRESS_PRIVATE_BLOCKED" });
  });

  it.each([
    "ftp://example.com/file",
    "file:///etc/passwd",
    "gopher://evil/",
  ])("blocks scheme: %s", async (url) => {
    await expect(validateEgressUrl(url, policy)).rejects.toMatchObject({ code: "EGRESS_SCHEME_BLOCKED" });
  });

  it("blocks userinfo in URLs", async () => {
    await expect(validateEgressUrl("http://user:pass@example.com/", policy)).rejects.toMatchObject({
      code: "EGRESS_USERINFO_BLOCKED",
    });
  });

  it("blocks hosts whose DNS resolves to private addresses", async () => {
    const lookup = async () => [{ address: "127.0.0.1" }];
    await expect(validateEgressUrl("http://rebinding.attacker.com/", policy, { lookup })).rejects.toMatchObject({
      code: "EGRESS_PRIVATE_BLOCKED",
    });
  });

  it("fails closed on DNS errors", async () => {
    const lookup = async () => { throw new Error("ENOTFOUND"); };
    await expect(validateEgressUrl("http://nonexistent.invalid/", policy, { lookup })).rejects.toMatchObject({
      code: "EGRESS_DNS_FAILED",
    });
  });

  it("enforces the host allowlist when configured", async () => {
    const p = { ...policy, allowedHosts: ["*.example.com"] };
    const lookup = async () => [{ address: "93.184.216.34" }];
    await expect(validateEgressUrl("http://evil.com/", p, { lookup })).rejects.toMatchObject({ code: "EGRESS_HOST_BLOCKED" });
    const ok = await validateEgressUrl("http://api.example.com/", p, { lookup });
    expect(ok.host).toBe("api.example.com");
  });

  it("host pattern matching: exact and wildcard suffix", () => {
    expect(hostMatches("example.com", "example.com")).toBe(true);
    expect(hostMatches("api.example.com", "*.example.com")).toBe(true);
    expect(hostMatches("example.com", "*.example.com")).toBe(true);
    expect(hostMatches("notexample.com", "*.example.com")).toBe(false);
    expect(hostMatches("example.com.evil.net", "*.example.com")).toBe(false);
  });
});

describe("secure fetch with redirect re-validation", () => {
  const basePolicy = {
    allowedSchemes: ["http:"],
    allowedHosts: [],
    allowedPrivateHosts: ["127.0.0.1"], // local fixture server allowed explicitly
    blockPrivate: true,
    maxRedirects: 2,
    maxResponseBytes: 64,
    timeoutMs: 2000,
  };

  function responseOf(status, headers = {}, bodyText = "") {
    return {
      status,
      headers: { get: (k) => headers[k.toLowerCase()] ?? null },
      body: new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(bodyText));
          c.close();
        },
      }),
      arrayBuffer: async () => new TextEncoder().encode(bodyText).buffer,
    };
  }

  it("follows an allowlisted redirect chain and reports hops", async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (url === "http://127.0.0.1/a") return responseOf(302, { location: "http://127.0.0.1/b" });
      return responseOf(200, {}, "final");
    };
    const decisions = [];
    const { secureFetch } = createSecureFetch({ policy: basePolicy, fetchImpl, lookup: async () => [{ address: "127.0.0.1" }], onDecision: (d) => decisions.push(d) });
    const res = await secureFetch("http://127.0.0.1/a");
    expect(res.status).toBe(200);
    expect(res.body.toString()).toBe("final");
    expect(res.hops).toHaveLength(2); // the 302 hop + the final 200 hop
    expect(res.hops[0].status).toBe(302);
    expect(decisions.filter((d) => d.decision === "allow")).toHaveLength(2);
  });

  it("blocks a redirect that escapes to a private target", async () => {
    const fetchImpl = async (url) => {
      if (url === "http://127.0.0.1/a") return responseOf(302, { location: "http://169.254.169.254/meta" });
      return responseOf(200, {}, "x");
    };
    const { secureFetch } = createSecureFetch({ policy: basePolicy, fetchImpl, lookup: async () => [{ address: "127.0.0.1" }] });
    await expect(secureFetch("http://127.0.0.1/a")).rejects.toMatchObject({ code: "EGRESS_PRIVATE_BLOCKED" });
  });

  it("blocks redirect loops beyond the limit", async () => {
    const fetchImpl = async () => responseOf(302, { location: "http://127.0.0.1/loop" });
    const { secureFetch } = createSecureFetch({ policy: basePolicy, fetchImpl, lookup: async () => [{ address: "127.0.0.1" }] });
    await expect(secureFetch("http://127.0.0.1/loop")).rejects.toMatchObject({ code: "EGRESS_REDIRECT_LIMIT" });
  });

  it("caps oversized responses", async () => {
    const fetchImpl = async () => responseOf(200, {}, "x".repeat(500));
    const { secureFetch } = createSecureFetch({ policy: basePolicy, fetchImpl, lookup: async () => [{ address: "127.0.0.1" }] });
    const res = await secureFetch("http://127.0.0.1/big");
    expect(res.truncated).toBe(true);
    expect(res.body.length).toBeLessThanOrEqual(64);
  });
});
