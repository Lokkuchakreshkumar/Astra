/**
 * Sovereign Private SOP Knowledge Engine (PS26117)
 * Ingests, indexes, and queries air-gapped corporate standards, inspection guidelines,
 * and compliance SOPs on-device.
 */

import { BM25Index, chunkDocument } from "./indexer.js";

// Pre-loaded Enterprise Standard Operating Procedures (SOPs)
export const DEFAULT_ENTERPRISE_SOPS = [
  {
    id: "SOP-CORP-402",
    title: "SOP-CORP-402: Structural Quality Inspection & Acceptance Thresholds",
    category: "QUALITY_INSPECTION",
    version: "2026.3",
    content: `
# SOP-CORP-402: Structural Load Tolerances & Material Acceptance Criteria

## Section 1: Objective & Scope
This Standard Operating Procedure governs the automated and manual acceptance criteria for structural components received from external vendor supply chains. All automated inspection agents must evaluate dimensional variance, tensile load limits, and thermal stress against the following defined thresholds.

## Section 2: Dimensional Tolerances & Allowable Variance
1. Maximum Permissible Surface Deviation: The structural surface deviation must not exceed 0.05 mm (50 microns) under standard ambient pressure.
2. Thickness Variance: Nominal thickness must be within ±0.03 mm of engineering blueprint specifications.
3. If measured structural tolerance is ≤ 0.05 mm (e.g. 0.04 mm), the component passes dimensional criteria. If measured tolerance > 0.05 mm, the batch must be flagged for secondary destructive testing.

## Section 3: Material Integrity & Tensile Strength
1. Grade-A Titanium Alloy (Ti-6Al-4V): Minimum yield strength of 880 MPa and ultimate tensile strength of 950 MPa.
2. Surface Fracture Inspection: Micro-crack propagation length must be zero under 50x optical magnification.
3. Micro-porosity percentage must not exceed 0.02% of total cross-sectional volume.

## Section 4: Approval Note Generation & Sign-Off
When an inspection report fulfills all Section 2 and Section 3 thresholds:
1. The agent must generate an official Approval Note containing: Batch ID, Vendor Name, Measured vs Allowable Tolerances, Pass/Fail Verdict, and Cryptographic HMAC Signature.
2. The deliverable document must be finalized and signed with the internal Quality Control certificate before warehouse intake.
`,
  },
  {
    id: "SOP-SEC-101",
    title: "SOP-SEC-101: Enterprise Sovereign Data Perimeter & Air-Gap Egress Limits",
    category: "SECURITY_COMPLIANCE",
    version: "2026.1",
    content: `
# SOP-SEC-101: Data Classification & Zero-Egress Perimeter Rules

## Section 1: Data Classification Tiers
1. Tier 1 (Highly Confidential): Unreleased product blueprints, proprietary vector indexes, customer PII, and medical diagnostic records.
2. Tier 2 (Internal Restricted): Standard operating procedures, vendor contracts, internal network hostnames, and employee directory records.
3. Tier 3 (Public): Published marketing materials, public API docs, and open-source packages.

## Section 2: Zero-Egress Air-Gap Mandate
1. Tier 1 and Tier 2 data must NEVER be transmitted to external cloud reasoning endpoints without on-device Context Firewall masking.
2. In Air-Gapped Sovereign mode, all inferences must be routed strictly to on-premise local model weights (e.g. Llama 3.3, DeepSeek R1 local enclaves).
3. Any outbound socket attempt or HTTP fetch from within a Tier 1 execution container must be intercepted and terminated immediately by the policy harness.
`,
  },
  {
    id: "SOP-FIN-204",
    title: "SOP-FIN-204: Vendor Invoice Verification & Dual-Authorization Thresholds",
    category: "FINANCIAL_GOVERNANCE",
    version: "2026.2",
    content: `
# SOP-FIN-204: Procurement Invoicing & Dual-Signature Policy

## Section 1: Automated Invoice Matching
1. Invoices under $5,000 USD matching an approved purchase order (PO) may be auto-reconciled if line-item variance is less than 1.0%.
2. Invoices exceeding $5,000 USD require explicit Human-in-the-Loop dual authorization before ERP journal posting.

## Section 2: Banking & Wire Verification
1. Any modification to vendor remittance bank account numbers must be confirmed via out-of-band cryptographic signature or phone callback.
2. Wire transfers to non-whitelisted routing codes must be placed on a 24-hour mandatory security hold.
`,
  },
];

class SovereignKnowledgeBase {
  constructor() {
    this.index = new BM25Index();
    this.documents = new Map();
    this._initializeDefaults();
  }

  _initializeDefaults() {
    for (const doc of DEFAULT_ENTERPRISE_SOPS) {
      this.indexDocument(doc);
    }
  }

  /**
   * Ingest and index a new document into the private knowledge base.
   */
  indexDocument({ id, title, category, version, content, metadata = {} }) {
    this.documents.set(id, { id, title, category, version, content, metadata });

    const chunks = chunkDocument(content);
    chunks.forEach((chunkText, idx) => {
      this.index.addChunk(id, `${id}_chunk_${idx}`, title, chunkText, {
        category,
        version,
        ...metadata,
      });
    });

    return { id, totalChunks: chunks.length };
  }

  /**
   * Query private knowledge base for relevant passages.
   *
   * @param {string} query - User or agent natural language query
   * @param {object} options - { topK, category }
   * @returns {Array<object>} Ranked citations with matching passages
   */
  query(query, options = {}) {
    const { topK = 3, category } = options;
    const results = this.index.search(query, topK * 2);

    const filtered = category
      ? results.filter((r) => r.metadata?.category === category)
      : results;

    return filtered.slice(0, topK).map((r) => ({
      docId: r.docId,
      chunkId: r.chunkId,
      title: r.title,
      content: r.content,
      score: r.score,
      metadata: r.metadata,
    }));
  }

  /**
   * Get all registered SOP summaries.
   */
  listDocuments() {
    return Array.from(this.documents.values()).map((d) => ({
      id: d.id,
      title: d.title,
      category: d.category,
      version: d.version,
      length: d.content.length,
    }));
  }
}

// Global Singleton for the harness runtime
export const sovereignKnowledge = new SovereignKnowledgeBase();
