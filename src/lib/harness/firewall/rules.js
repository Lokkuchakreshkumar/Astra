/**
 * Context Privacy Firewall — Rule Catalog & Regex Pattern Matchers
 * Part of SIH26171 On-Device Privacy & Secret Protection Engine.
 */

// ── Luhn Algorithm for Credit Card validation ──────────────────────────────
export function isValidLuhn(numberString) {
  const digits = numberString.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

// ── Shannon Entropy Calculation for High-Entropy Token Detection ────────────
export function calculateShannonEntropy(str) {
  if (!str || str.length === 0) return 0;
  const freq = {};
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    freq[char] = (freq[char] || 0) + 1;
  }
  let entropy = 0;
  const len = str.length;
  for (const char in freq) {
    const p = freq[char] / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

// ── Master Firewall Rules Definition ────────────────────────────────────────
export const FIREWALL_RULES = [
  // ── 1. CLOUD & API SECRETS ───────────────────────────────────────────────
  {
    id: "sec-aws-key",
    category: "SECRET",
    subcategory: "CLOUD_CREDENTIAL",
    severity: "CRITICAL",
    name: "AWS Access Key ID",
    pattern: /\b(AKIA|ABIA|ACCA|ASIA)[0-9A-Z]{16}\b/g,
    aliasPrefix: "SECRET_AWS_KEY",
    description: "Amazon Web Services IAM Access Key ID",
  },
  {
    id: "sec-aws-secret",
    category: "SECRET",
    subcategory: "CLOUD_CREDENTIAL",
    severity: "CRITICAL",
    name: "AWS Secret Access Key Assignment",
    pattern: /(?:aws_secret_access_key|aws_secret|secret_key)\s*[:=]\s*['"]?([a-zA-Z0-9\/+=]{40})['"]?/gi,
    matchGroup: 1,
    aliasPrefix: "SECRET_AWS_SECRET",
    description: "Amazon Web Services IAM Secret Access Key",
  },
  {
    id: "sec-github-pat",
    category: "SECRET",
    subcategory: "VCS_TOKEN",
    severity: "CRITICAL",
    name: "GitHub Personal Access Token",
    pattern: /\b(ghp_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9]{22}_[a-zA-Z0-9]{59}|gho_[a-zA-Z0-9]{36}|ghu_[a-zA-Z0-9]{36}|ghs_[a-zA-Z0-9]{36}|ghr_[a-zA-Z0-9]{36})\b/g,
    aliasPrefix: "SECRET_GITHUB_TOKEN",
    description: "GitHub Personal or OAuth Access Token",
  },
  {
    id: "sec-openai-key",
    category: "SECRET",
    subcategory: "AI_TOKEN",
    severity: "CRITICAL",
    name: "OpenAI API Key",
    pattern: /\bsk-(?:proj-|svcacct-)?[a-zA-Z0-9_-]{32,120}\b/g,
    aliasPrefix: "SECRET_OPENAI_KEY",
    description: "OpenAI or OpenAI Project API Key",
  },
  {
    id: "sec-anthropic-key",
    category: "SECRET",
    subcategory: "AI_TOKEN",
    severity: "CRITICAL",
    name: "Anthropic API Key",
    pattern: /\bsk-ant-api\d{2}-[a-zA-Z0-9_-]{80,120}\b/g,
    aliasPrefix: "SECRET_ANTHROPIC_KEY",
    description: "Anthropic Claude API Key",
  },
  {
    id: "sec-huggingface-token",
    category: "SECRET",
    subcategory: "AI_TOKEN",
    severity: "HIGH",
    name: "HuggingFace Access Token",
    pattern: /\bhf_[a-zA-Z0-9]{34,40}\b/g,
    aliasPrefix: "SECRET_HF_TOKEN",
    description: "HuggingFace Hub Access Token",
  },
  {
    id: "sec-google-api-key",
    category: "SECRET",
    subcategory: "CLOUD_CREDENTIAL",
    severity: "HIGH",
    name: "Google API Key",
    pattern: /\bAIza[0-9A-Za-z-_]{35}\b/g,
    aliasPrefix: "SECRET_GOOGLE_KEY",
    description: "Google Cloud / Firebase API Key",
  },
  {
    id: "sec-stripe-key",
    category: "SECRET",
    subcategory: "PAYMENT_KEY",
    severity: "CRITICAL",
    name: "Stripe Secret / Live Key",
    pattern: /\b(sk_live|rk_live)_[0-9a-zA-Z]{24,34}\b/g,
    aliasPrefix: "SECRET_STRIPE_KEY",
    description: "Stripe Production API Key",
  },
  {
    id: "sec-slack-token",
    category: "SECRET",
    subcategory: "COMMUNICATION_TOKEN",
    severity: "HIGH",
    name: "Slack API Token",
    pattern: /\bxox[baprs]-[0-9a-zA-Z-]{10,72}\b/g,
    aliasPrefix: "SECRET_SLACK_TOKEN",
    description: "Slack Bot or User OAuth Token",
  },
  {
    id: "sec-jwt-token",
    category: "SECRET",
    subcategory: "AUTH_TOKEN",
    severity: "HIGH",
    name: "JSON Web Token (JWT)",
    pattern: /\beyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/g,
    aliasPrefix: "SECRET_JWT_TOKEN",
    description: "Signed JWT Authentication Bearer Token",
  },
  {
    id: "sec-bearer-header",
    category: "SECRET",
    subcategory: "AUTH_TOKEN",
    severity: "HIGH",
    name: "HTTP Authorization Bearer Header",
    pattern: /(?:Authorization:\s*Bearer\s+|Bearer\s+)([a-zA-Z0-9_\-\.]{24,128})/gi,
    matchGroup: 1,
    aliasPrefix: "SECRET_BEARER_AUTH",
    description: "HTTP Bearer authorization credential",
  },
  {
    id: "sec-private-key",
    category: "SECRET",
    subcategory: "CRYPTOGRAPHIC_KEY",
    severity: "CRITICAL",
    name: "Private Cryptographic Key Block",
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
    aliasPrefix: "SECRET_PRIVATE_KEY_BLOCK",
    description: "PEM-encoded private key structure",
  },
  {
    id: "sec-db-connection-string",
    category: "SECRET",
    subcategory: "DATABASE_URI",
    severity: "CRITICAL",
    name: "Database Connection URI with Password",
    pattern: /\b(?:postgres|postgresql|mysql|mongodb|mongodb\+srv|redis|amqp|mssql):\/\/[a-zA-Z0-9_.-]+:([^@\s]+)@[a-zA-Z0-9_.-]+/gi,
    matchGroup: 1,
    aliasPrefix: "SECRET_DB_PASSWORD",
    description: "Password in database connection string",
  },

  // ── 2. PERSONALLY IDENTIFIABLE INFORMATION (PII) ──────────────────────────
  {
    id: "pii-credit-card",
    category: "PII",
    subcategory: "FINANCIAL",
    severity: "CRITICAL",
    name: "Credit / Debit Card Number",
    pattern: /\b(?:\d{4}[ -]?){3}\d{4}\b|\b(?:\d{4}[ -]?\d{6}[ -]?\d{5})\b/g,
    customValidator: isValidLuhn,
    aliasPrefix: "PII_CREDIT_CARD",
    description: "13 to 16-digit credit card number passing Luhn check",
  },
  {
    id: "pii-ssn",
    category: "PII",
    subcategory: "GOVERNMENT_ID",
    severity: "CRITICAL",
    name: "Social Security Number (SSN)",
    pattern: /\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g,
    aliasPrefix: "PII_SSN",
    description: "US Social Security Number",
  },
  {
    id: "pii-email",
    category: "PII",
    subcategory: "CONTACT",
    severity: "MEDIUM",
    name: "Email Address",
    pattern: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
    aliasPrefix: "PII_EMAIL",
    description: "Personal or corporate email address",
  },
  {
    id: "pii-phone",
    category: "PII",
    subcategory: "CONTACT",
    severity: "MEDIUM",
    name: "Phone Number",
    pattern: /(?:\+?(\d{1,3}))?[-. (]*(\d{3})[-. )]*(\d{3})[-. ]*(\d{4})(?: *x(\d+))?\b/g,
    aliasPrefix: "PII_PHONE",
    description: "International or localized phone number",
  },

  // ── 3. INFRASTRUCTURE & PERIMETER DISCLOSURE ──────────────────────────────
  {
    id: "infra-intranet-host",
    category: "INFRASTRUCTURE",
    subcategory: "NETWORK",
    severity: "HIGH",
    name: "Internal Intranet Domain",
    pattern: /\b[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*\.(?:internal|corp|local|lan|priv|intra)\b/gi,
    aliasPrefix: "INFRA_INTRANET_HOST",
    description: "Corporate intranet domain name",
  },
  {
    id: "infra-private-ipv4",
    category: "INFRASTRUCTURE",
    subcategory: "NETWORK",
    severity: "MEDIUM",
    name: "Private IPv4 Subnet Address",
    pattern: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})\b/g,
    aliasPrefix: "INFRA_PRIVATE_IP",
    description: "RFC 1918 Private IPv4 address",
  },
  {
    id: "infra-sensitive-filepath",
    category: "INFRASTRUCTURE",
    subcategory: "SYSTEM_PATH",
    severity: "HIGH",
    name: "Sensitive Local System File Path",
    pattern: /(?:\/etc\/(?:shadow|passwd|sudoers)|\.ssh\/(?:id_rsa|id_ed25519|authorized_keys)|\.env(?:\.local|\.production|\.development)?)\b/gi,
    aliasPrefix: "INFRA_SENSITIVE_PATH",
    description: "Critical OS credential or environment configuration path",
  },
];
