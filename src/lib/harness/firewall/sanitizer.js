/**
 * Context Privacy Firewall — Sanitizer & Token Redaction Vault
 * Part of SIH26171 On-Device Privacy & Secret Protection Engine.
 */

import { FIREWALL_RULES, calculateShannonEntropy } from "./rules.js";

export const POLICY_MODES = {
  STRICT: "strict",       // Redact all secrets, PII, high-entropy tokens, and infrastructure
  BALANCED: "balanced",   // Redact all secrets and PII; preserve benign infrastructure names
  AUDIT_ONLY: "audit_only", // Passive observation mode (flags without altering text)
};

/**
 * Scan and sanitize input text according to the selected policy mode.
 * Returns the sanitized string, detected entities metadata, reversible vault, and metrics.
 *
 * @param {string} text - Raw input text (prompt, tool output, or document content)
 * @param {object} options - Policy options
 * @param {string} options.mode - 'strict' | 'balanced' | 'audit_only'
 * @param {string[]} options.enabledCategories - ['SECRET', 'PII', 'INFRASTRUCTURE']
 * @param {boolean} options.scanEntropy - Detect high-entropy candidate secrets
 * @param {number} options.entropyThreshold - Min Shannon entropy for detection (default 4.5)
 * @param {object} options.existingVault - Optional pre-existing vault for consistency across turns
 * @returns {object} Result object with sanitized text, telemetry, and vault
 */
export function sanitizeText(text, options = {}) {
  const startTime = Date.now();
  if (typeof text !== "string" || !text) {
    return {
      sanitizedText: text || "",
      originalText: text || "",
      detections: [],
      vault: options.existingVault || {},
      stats: { totalRedactions: 0, severitySummary: {}, processingTimeMs: 0 },
    };
  }

  const mode = options.mode || POLICY_MODES.BALANCED;
  const enabledCategories = options.enabledCategories || (
    mode === POLICY_MODES.STRICT
      ? ["SECRET", "PII", "INFRASTRUCTURE"]
      : ["SECRET", "PII"]
  );
  const scanEntropy = options.scanEntropy ?? (mode === POLICY_MODES.STRICT);
  const entropyThreshold = options.entropyThreshold || 4.5;

  const vault = { ...(options.existingVault || {}) };
  const reverseMap = new Map(); // originalValue -> alias
  // Populate reverseMap from existing vault
  for (const [alias, orig] of Object.entries(vault)) {
    reverseMap.set(orig, alias);
  }

  const detections = [];
  const aliasCounters = {};

  const getNextAlias = (prefix) => {
    aliasCounters[prefix] = (aliasCounters[prefix] || 0) + 1;
    return `[${prefix}_${aliasCounters[prefix]}]`;
  };

  // List of replacements with { start, end, original, alias, rule }
  const matches = [];

  // 1. Run Regex Rules
  for (const rule of FIREWALL_RULES) {
    if (!enabledCategories.includes(rule.category)) continue;

    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      let targetValue = match[0];
      let start = match.index;
      let end = start + targetValue.length;

      if (rule.matchGroup !== undefined && match[rule.matchGroup] !== undefined) {
        targetValue = match[rule.matchGroup];
        const groupIndex = match[0].indexOf(targetValue);
        start = match.index + groupIndex;
        end = start + targetValue.length;
      }

      // Check custom validator if present (e.g. Luhn algorithm)
      if (rule.customValidator && !rule.customValidator(targetValue)) {
        continue;
      }

      // Skip very short matches to prevent false positives
      if (targetValue.length < 3) continue;

      let alias = reverseMap.get(targetValue);
      if (!alias) {
        alias = getNextAlias(rule.aliasPrefix);
        reverseMap.set(targetValue, alias);
        vault[alias] = targetValue;
      }

      matches.push({
        start,
        end,
        original: targetValue,
        alias,
        ruleId: rule.id,
        ruleName: rule.name,
        category: rule.category,
        severity: rule.severity,
      });
    }
  }

  // 2. High-Entropy Secret Scanner for uncaptured tokens (tokens of length >= 20)
  if (scanEntropy) {
    const tokenRegex = /\b[A-Za-z0-9_\-\/+=]{20,80}\b/g;
    let tokenMatch;
    while ((tokenMatch = tokenRegex.exec(text)) !== null) {
      const token = tokenMatch[0];
      const start = tokenMatch.index;
      const end = start + token.length;

      // Check if already overlapped with known regex matches
      const isOverlapped = matches.some(
        (m) => (start >= m.start && start < m.end) || (end > m.start && end <= m.end)
      );

      if (!isOverlapped) {
        const entropy = calculateShannonEntropy(token);
        if (entropy >= entropyThreshold) {
          let alias = reverseMap.get(token);
          if (!alias) {
            alias = getNextAlias("SECRET_HIGH_ENTROPY");
            reverseMap.set(token, alias);
            vault[alias] = token;
          }
          matches.push({
            start,
            end,
            original: token,
            alias,
            ruleId: "sec-high-entropy",
            ruleName: `High-Entropy Token (H=${entropy.toFixed(2)})`,
            category: "SECRET",
            severity: "HIGH",
          });
        }
      }
    }
  }

  // 3. Sort matches by start position descending to apply string replacements safely
  matches.sort((a, b) => b.start - a.start || b.end - a.end);

  // Filter overlapping matches
  const nonOverlapping = [];
  let lastStart = Infinity;
  for (const m of matches) {
    if (m.end <= lastStart) {
      nonOverlapping.push(m);
      lastStart = m.start;
    }
  }

  let sanitized = text;
  const severitySummary = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };

  for (const m of nonOverlapping) {
    detections.push({
      ruleId: m.ruleId,
      ruleName: m.ruleName,
      category: m.category,
      severity: m.severity,
      alias: m.alias,
      length: m.original.length,
      start: m.start,
      end: m.end,
    });
    severitySummary[m.severity] = (severitySummary[m.severity] || 0) + 1;

    if (mode !== POLICY_MODES.AUDIT_ONLY) {
      sanitized = sanitized.slice(0, m.start) + m.alias + sanitized.slice(m.end);
    }
  }

  // Detections sorted in original text order
  detections.reverse();

  const processingTimeMs = Date.now() - startTime;

  return {
    sanitizedText: sanitized,
    originalText: text,
    isSanitized: nonOverlapping.length > 0 && mode !== POLICY_MODES.AUDIT_ONLY,
    mode,
    detections,
    vault,
    stats: {
      totalRedactions: nonOverlapping.length,
      severitySummary,
      processingTimeMs,
    },
  };
}

/**
 * Reversible unmasking: Replaces all alias placeholders with their original values from the vault.
 * Used exclusively for presenting verified results back to authorized user interfaces.
 *
 * @param {string} sanitizedText - Text containing alias placeholders
 * @param {object} vault - Mapping of alias -> originalValue
 * @returns {string} Unmasked text
 */
export function unmaskText(sanitizedText, vault = {}) {
  if (typeof sanitizedText !== "string" || !sanitizedText || !vault) {
    return sanitizedText || "";
  }

  let result = sanitizedText;
  for (const [alias, originalValue] of Object.entries(vault)) {
    if (alias && typeof originalValue === "string") {
      result = result.replaceAll(alias, originalValue);
    }
  }
  return result;
}
