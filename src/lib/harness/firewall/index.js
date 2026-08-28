/**
 * Astra Context Privacy Firewall (SIH26171)
 * On-Device Privacy, Secret Masking & Context Sanitization Suite.
 */

export * from "./rules.js";
export * from "./sanitizer.js";

import { sanitizeText, unmaskText, POLICY_MODES } from "./sanitizer.js";
import { FIREWALL_RULES } from "./rules.js";

export class ContextFirewall {
  constructor(config = {}) {
    this.mode = config.mode || POLICY_MODES.BALANCED;
    this.enabledCategories = config.enabledCategories || ["SECRET", "PII"];
    this.scanEntropy = config.scanEntropy ?? (this.mode === POLICY_MODES.STRICT);
    this.entropyThreshold = config.entropyThreshold || 4.5;
    this.vault = config.vault || {};
  }

  /**
   * Sanitize an incoming prompt, document, or tool response
   */
  sanitize(text) {
    const res = sanitizeText(text, {
      mode: this.mode,
      enabledCategories: this.enabledCategories,
      scanEntropy: this.scanEntropy,
      entropyThreshold: this.entropyThreshold,
      existingVault: this.vault,
    });
    // Update internal vault
    this.vault = res.vault;
    return res;
  }

  /**
   * Unmask sanitized text for client display
   */
  unmask(sanitizedText) {
    return unmaskText(sanitizedText, this.vault);
  }

  /**
   * Retrieve active rules
   */
  static getRules() {
    return FIREWALL_RULES;
  }
}
