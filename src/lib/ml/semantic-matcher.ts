/**
 * Semantic Embeddings & Cosine Similarity Engine ($0 Offline-Safe)
 *
 * Primary: Google Gemini free-tier embeddings (`text-embedding-004` / `gemini-embedding-001`) with LRU caching.
 * Offline Fallback: Pure TypeScript deterministic TF-IDF + Character/Word N-Gram + Synonym Sparse Vector Matcher.
 */

interface CacheEntry {
  vector: number[];
  timestamp: number;
}

const LRU_CACHE_MAX = 500;
const embeddingCache = new Map<string, CacheEntry>();

function getCachedVector(key: string): number[] | null {
  const entry = embeddingCache.get(key);
  if (entry) {
    // Refresh LRU
    embeddingCache.delete(key);
    embeddingCache.set(key, { ...entry, timestamp: Date.now() });
    return entry.vector;
  }
  return null;
}

function setCachedVector(key: string, vector: number[]): void {
  if (embeddingCache.size >= LRU_CACHE_MAX) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, { vector, timestamp: Date.now() });
}

function getGeminiApiKey(): string | null {
  const key =
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    "";
  const cleaned = key.trim().replace(/^["']|["']$/g, "");
  if (!cleaned || cleaned.includes("placeholder") || cleaned.length < 10) return null;
  return cleaned;
}

/**
 * Common tech stop words to ignore during sparse TF-IDF calculation
 */
const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "in", "on", "at", "to", "for", "with",
  "by", "from", "as", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "we", "our", "you", "your",
  "they", "their", "it", "its", "of", "that", "this", "these", "those",
]);

/**
 * Curated tech synonyms to expand sparse vector overlap
 */
const TECH_SYNONYMS: Record<string, string[]> = {
  k8s: ["kubernetes", "container", "orchestration"],
  kubernetes: ["k8s", "docker", "containers"],
  react: ["reactjs", "nextjs", "frontend", "ui"],
  node: ["nodejs", "express", "backend"],
  postgres: ["postgresql", "sql", "relational", "database"],
  mongo: ["mongodb", "nosql", "database"],
  aws: ["cloud", "s3", "ec2", "lambda"],
  docker: ["containers", "containerization", "dockerfile"],
  typescript: ["ts", "javascript", "typed"],
  python: ["django", "fastapi", "flask"],
  dsa: ["algorithms", "datastructures", "leetcode", "complexity"],
  ats: ["resume", "keywords", "parsing"],
  ci: ["cd", "githubactions", "pipeline", "devops"],
};

/**
 * Tokenizes text into normalized lemmas, bi-grams, and expanded synonyms
 */
export function extractSparseFeatures(text: string): Map<string, number> {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9#+.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const tokens = clean.split(" ").filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  const featureFreq = new Map<string, number>();

  const addTerm = (term: string, weight = 1.0) => {
    featureFreq.set(term, (featureFreq.get(term) || 0) + weight);
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    addTerm(token, 1.0);

    // Bigrams for tech terms (e.g., "system design", "app router")
    if (i < tokens.length - 1) {
      addTerm(`${token}_${tokens[i + 1]}`, 1.5);
    }

    // Synonym expansion
    const synonyms = TECH_SYNONYMS[token];
    if (synonyms) {
      for (const syn of synonyms) {
        addTerm(syn, 0.6);
      }
    }
  }

  return featureFreq;
}

/**
 * Deterministic pure-TypeScript TF-IDF cosine similarity between two texts.
 * Zero network dependencies, runs offline with microsecond latency.
 */
export function computeSparseCosineSimilarity(textA: string, textB: string): number {
  if (!textA.trim() || !textB.trim()) return 0;

  const featuresA = extractSparseFeatures(textA);
  const featuresB = extractSparseFeatures(textB);

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (const [, weight] of featuresA) {
    normA += weight * weight;
  }
  for (const [, weight] of featuresB) {
    normB += weight * weight;
  }

  if (normA === 0 || normB === 0) return 0;

  for (const [term, weightA] of featuresA) {
    const weightB = featuresB.get(term);
    if (weightB) {
      dotProduct += weightA * weightB;
    }
  }

  const sim = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.min(1.0, Math.max(0.0, Number(sim.toFixed(4))));
}

/**
 * Computes standard vector cosine similarity: (u · v) / (||u|| * ||v||)
 */
export function computeCosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  if (normA === 0 || normB === 0) return 0;
  const sim = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.min(1.0, Math.max(0.0, Number(sim.toFixed(4))));
}

/**
 * Deterministic pure-TypeScript 768-dimensional normalized feature vector
 * generated via feature hashing over sparse lemmas, n-grams, and tech synonyms.
 * Ensures zero-cost, offline-safe vector compatibility with pgvector vector(768).
 */
export function generateDeterministic768Vector(text: string): number[] {
  const vec = new Array<number>(768).fill(0);
  const features = extractSparseFeatures(text);

  if (features.size === 0) {
    vec[0] = 1.0;
    return vec;
  }

  for (const [term, weight] of features) {
    // 32-bit FNV-1a hash
    let h = 0x811c9dc5;
    for (let i = 0; i < term.length; i++) {
      h ^= term.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    const idx = Math.abs(h) % 768;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  }

  // L2 unit normalization
  let norm = 0;
  for (let i = 0; i < 768; i++) {
    norm += vec[i] * vec[i];
  }

  if (norm > 0) {
    const sqrtNorm = Math.sqrt(norm);
    for (let i = 0; i < 768; i++) {
      vec[i] = Number((vec[i] / sqrtNorm).toFixed(6));
    }
  } else {
    vec[0] = 1.0;
  }

  return vec;
}

/**
 * Fetches dense vector embedding via Gemini API (`gemini-embedding-001` with outputDimensionality: 768).
 * Falls back safely to text-embedding-004 if needed.
 */
export async function getEmbedding(text: string): Promise<number[] | null> {
  const trimmed = text.slice(0, 1500).trim();
  if (!trimmed) return null;

  const cacheKey = trimmed;
  const cached = getCachedVector(cacheKey);
  if (cached) return cached;

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const modelsToTry = [
    { name: "gemini-embedding-001", body: { model: "models/gemini-embedding-001", content: { parts: [{ text: trimmed }] }, outputDimensionality: 768 } },
    { name: "text-embedding-004", body: { model: "models/text-embedding-004", content: { parts: [{ text: trimmed }] }, outputDimensionality: 768 } },
  ];

  for (const candidate of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${candidate.name}:embedContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify(candidate.body),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as { embedding?: { values?: number[] } };
        let values = data.embedding?.values;
        if (Array.isArray(values) && values.length > 0) {
          if (values.length > 768) {
            values = values.slice(0, 768);
          } else if (values.length < 768) {
            values = [...values, ...new Array<number>(768 - values.length).fill(0)];
          }
          setCachedVector(cacheKey, values);
          return values;
        }
      }
    } catch {
      // Try next candidate or fall back
    }
  }

  return null;
}

/**
 * Reusable cached embedding helper for Episodic Memory and Semantic Matcher.
 * Returns a 768-dimensional vector guaranteed to align with pgvector vector(768).
 */
export async function embedText(
  text: string
): Promise<{ vector: number[]; source: "gemini" | "tfidf-fallback" }> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { vector: new Array<number>(768).fill(0), source: "tfidf-fallback" };
  }

  const dense = await getEmbedding(trimmed);
  if (dense && dense.length === 768) {
    return { vector: dense, source: "gemini" };
  }

  return { vector: generateDeterministic768Vector(trimmed), source: "tfidf-fallback" };
}

export interface BulletSemanticMatch {
  jdRequirement: string;
  bestResumeBulletIndex: number;
  bestResumeBullet: string;
  similarityScore: number; // [0, 1]
  isStrongMatch: boolean;  // >= 0.65
}

/**
 * Matches resume bullet points against job description requirements.
 * Employs Gemini dense embeddings if available; seamlessly falls back to sparse cosine similarity.
 */
export async function matchBulletsToJd(
  resumeBullets: string[],
  jdRequirements: string[]
): Promise<BulletSemanticMatch[]> {
  if (!resumeBullets.length || !jdRequirements.length) return [];

  const results: BulletSemanticMatch[] = [];

  // Try dense embedding batch if feasible
  const denseBulletEmbeddings = await Promise.all(
    resumeBullets.slice(0, 12).map((b) => getEmbedding(b))
  );

  for (const req of jdRequirements) {
    const reqEmbedding = await getEmbedding(req);
    let bestIndex = -1;
    let bestBullet = "";
    let highestSim = 0;

    for (let i = 0; i < resumeBullets.length; i++) {
      const bullet = resumeBullets[i];
      let sim = 0;

      const bulletEmb = denseBulletEmbeddings[i];
      if (reqEmbedding && bulletEmb) {
        sim = computeCosineSimilarity(reqEmbedding, bulletEmb);
      } else {
        // Fallback to sparse cosine similarity
        sim = computeSparseCosineSimilarity(req, bullet);
      }

      if (sim > highestSim) {
        highestSim = sim;
        bestIndex = i;
        bestBullet = bullet;
      }
    }

    results.push({
      jdRequirement: req,
      bestResumeBulletIndex: bestIndex,
      bestResumeBullet: bestBullet,
      similarityScore: Number(highestSim.toFixed(2)),
      isStrongMatch: highestSim >= 0.65,
    });
  }

  return results;
}
