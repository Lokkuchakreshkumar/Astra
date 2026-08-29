import { describe, it, expect } from "vitest";
import { createDetector, fingerprint } from "@/lib/harness/security/detect.js";
import { redactText, redactStructured, createRedactionVault, redactionAuditMeta, placeholderFor } from "@/lib/harness/security/redact.js";

const detector = createDetector();

describe("sensitive data detection (Phase 13)", () => {
  it.each([
    ["private_key", "-----BEGIN RSA PRIVATE KEY-----\nMIIE..."],
    ["jwt", "token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQssw5c"],
    ["aws_access_key", "AKIAIOSFODNN7EXAMPLE in config"],
    ["github_token", "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij"],
    ["slack_token", "xoxb-123456789012-abcdefghijkl"],
    ["api_key", "sk-proj-abcdefghijklmnopqrstuvwxyz123456"],
    ["bearer_token", "Authorization: Bearer abcdefghijklmnopqrstuvwxyz12345"],
    ["password_assignment", 'password: "hunter2secret"'],
    ["ssn", "SSN 123-45-6789"],
    ["email", "contact alice@example.com"],
  ])("detects %s", (type, text) => {
    const findings = detector.scan(text);
    expect(findings.map((f) => f.type)).toContain(type);
  });

  it("credit card requires Luhn validity (false-positive control)", () => {
    expect(detector.scan("card 4111 1111 1111 1111").map((f) => f.type)).toContain("credit_card");
    expect(detector.scan("number 4111 1111 1111 1112").map((f) => f.type)).not.toContain("credit_card");
  });

  it("findings never contain the raw secret", () => {
    const secret = "sk-proj-abcdefghijklmnopqrstuvwxyz123456";
    const findings = detector.scan(`key is ${secret} ok`);
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toContain(secret);
    expect(findings[0].fingerprint).toBe(fingerprint(secret));
  });

  it("suppressors handle known false positives",  () => {
    const d = createDetector({ suppressors: [{ contains: "EXAMPLE" }] });
    expect(d.scan("AKIAIOSFODNN7EXAMPLE docs sample")).toHaveLength(0);
  });

  it("custom patterns can be added", () => {
    const d = createDetector({ extraPatterns: [{ type: "internal_id", severity: "low", confidence: 0.5, re: /ACME-\d{6}/g }] });
    expect(d.scan("ref ACME-123456").map((f) => f.type)).toContain("internal_id");
  });
});

describe("redaction engine (Phase 14)", () => {
  it("replaces secrets with deterministic placeholders", () => {
    const secret = "sk-proj-abcdefghijklmnopqrstuvwxyz123456";
    const r1 = redactText(`use ${secret} here`, { detector });
    const r2 = redactText(`and ${secret} there`, { detector });
    expect(r1.text).not.toContain(secret);
    expect(r1.text).toContain("[REDACTED:api_key:");
    // Same value → same placeholder (derived fields cannot leak, equality works)
    const ph = placeholderFor("api_key", secret);
    expect(r1.text).toContain(ph);
    expect(r2.text).toContain(ph);
  });

  it("structured redaction covers nested objects and arrays", () => {
    const doc = {
      config: { key: "AKIAIOSFODNN7EXAMPLE" },
      list: ["plain", "token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQssw5c"],
      deep: { deeper: [{ pw: 'password: "sup3rsecret"' }] },
      n: 42,
    };
    const r = redactStructured(doc, { detector });
    const serialized = JSON.stringify(r.data);
    expect(serialized).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(serialized).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(serialized).not.toContain("sup3rsecret");
    expect(r.data.n).toBe(42);
    expect(r.findings.length).toBeGreaterThanOrEqual(3);
  });

  it("reversible vault rehydrates only with policy permission", () => {
    const vaultAllow = createRedactionVault({ allowRehydrate: () => true });
    const secret = "sk-proj-abcdefghijklmnopqrstuvwxyz123456";
    const r = redactText(`key ${secret}`, { detector, vault: vaultAllow });
    expect(vaultAllow.rehydrate(r.text, { purpose: "local tool exec" })).toBe(`key ${secret}`);

    const vaultDeny = createRedactionVault({ allowRehydrate: () => false });
    redactText(`key ${secret}`, { detector, vault: vaultDeny });
    expect(() => vaultDeny.rehydrate("[REDACTED:api_key:x]", { purpose: "remote model" })).toThrowError(
      expect.objectContaining({ code: "REHYDRATION_DENIED" })
    );
  });

  it("audit metadata has types and fingerprints only", () => {
    const r = redactText("AKIAIOSFODNN7EXAMPLE and sk-proj-abcdefghijklmnopqrstuvwxyz123456", { detector });
    const meta = redactionAuditMeta(r.findings);
    expect(meta.count).toBe(2);
    expect(meta.byType.aws_access_key).toBe(1);
    expect(JSON.stringify(meta)).not.toContain("AKIAIOSFODNN7EXAMPLE");
  });

  it("clean text passes through untouched", () => {
    const r = redactText("nothing sensitive here", { detector });
    expect(r.text).toBe("nothing sensitive here");
    expect(r.findings).toHaveLength(0);
  });
});
