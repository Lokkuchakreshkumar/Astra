/**
 * On-Device Semantic Indexer & Search Engine (BM25 + Vector Term Similarity)
 * Part of PS26117 Sovereign Private Enterprise Knowledge Base.
 *
 * Runs 100% on-device without external API calls or third-party vector databases.
 */

// Simple tokenizer with stopword filtering
const STOPWORDS = new Set([
  "a", "an", "the", "in", "on", "at", "to", "for", "of", "and", "or", "is",
  "are", "was", "were", "be", "been", "by", "with", "as", "this", "that", "it",
  "from", "which", "into", "their", "will", "all", "our", "we", "can", "should"
]);

export function tokenize(text) {
  if (typeof text !== "string") return [];
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/**
 * Splits document content into semantic passage chunks.
 */
export function chunkDocument(text, chunkSize = 800, overlap = 100) {
  if (typeof text !== "string" || !text.trim()) return [];

  // Split by double newlines or paragraph breaks
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];

  for (const para of paragraphs) {
    if (para.length <= chunkSize) {
      chunks.push(para);
    } else {
      // Split large paragraph into sentence windows
      const sentences = para.match(/[^.!?]+[.!?]+|\S+/g) || [para];
      let currentChunk = "";

      for (const sent of sentences) {
        if ((currentChunk + " " + sent).length > chunkSize && currentChunk.length > 0) {
          chunks.push(currentChunk.trim());
          currentChunk = sent;
        } else {
          currentChunk += (currentChunk ? " " : "") + sent;
        }
      }
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }
    }
  }

  return chunks;
}

/**
 * In-memory BM25 Semantic Index for private enterprise knowledge.
 */
export class BM25Index {
  constructor(k1 = 1.5, b = 0.75) {
    this.k1 = k1;
    this.b = b;
    this.docs = [];       // Array of { id, chunkId, title, content, tokens, metadata }
    this.docFreqs = {};   // term -> count of docs containing term
    this.avgDocLength = 0;
    this.totalLength = 0;
  }

  addChunk(docId, chunkId, title, content, metadata = {}) {
    const tokens = tokenize(content + " " + title);
    const tokenFreq = {};
    const seen = new Set();

    for (const t of tokens) {
      tokenFreq[t] = (tokenFreq[t] || 0) + 1;
      if (!seen.has(t)) {
        seen.add(t);
        this.docFreqs[t] = (this.docFreqs[t] || 0) + 1;
      }
    }

    const chunkObj = {
      docId,
      chunkId,
      title,
      content,
      tokens,
      tokenFreq,
      length: tokens.length,
      metadata,
    };

    this.docs.push(chunkObj);
    this.totalLength += tokens.length;
    this.avgDocLength = this.totalLength / this.docs.length;
  }

  search(query, topK = 3) {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0 || this.docs.length === 0) return [];

    const N = this.docs.length;
    const scores = [];

    for (const doc of this.docs) {
      let score = 0;

      for (const token of queryTokens) {
        const df = this.docFreqs[token] || 0;
        if (df === 0) continue;

        // Inverse Document Frequency (IDF)
        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);

        // Term Frequency in Document
        const tf = doc.tokenFreq[token] || 0;
        const numerator = tf * (this.k1 + 1);
        const denominator = tf + this.k1 * (1 - this.b + this.b * (doc.length / (this.avgDocLength || 1)));

        score += idf * (numerator / denominator);
      }

      // Small bonus if title matches query words
      const titleLower = doc.title.toLowerCase();
      for (const token of queryTokens) {
        if (titleLower.includes(token)) score += 0.5;
      }

      if (score > 0) {
        scores.push({
          docId: doc.docId,
          chunkId: doc.chunkId,
          title: doc.title,
          content: doc.content,
          metadata: doc.metadata,
          score: Math.round(score * 100) / 100,
        });
      }
    }

    scores.sort((a, b) => b.score - a.score);
    return scores.slice(0, topK);
  }
}
