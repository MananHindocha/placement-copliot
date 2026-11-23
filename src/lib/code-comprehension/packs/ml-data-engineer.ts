import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. FEATURE_PIPE (Streaming Feature Store & Watermarks)
// ─────────────────────────────────────────────────────────────────────────────
const featurePipeScenario = buildLargeVirtualRepo({
  id: "feature_pipe",
  roleId: "ml-data-engineer",
  title: "FeaturePipe Streaming Window & Watermark Pipeline",
  tagline: "Real-time ML feature store, tumbling window aggregator, and late watermark tracker",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "MLOps & Feature Engineering",
  activeFile: "src/services/watermark-tracker.ts",
  coreFiles: {
    "src/services/watermark-tracker.ts": `// Stream Watermark Coordinator
export class WatermarkTracker {
  public currentWatermark = 0;
  public allowedLatenessMs = 5000;

  advanceWatermark(eventTimestamp: number): void {
    // Watermark lags behind highest event timestamp by allowedLatenessMs
    const candidate = eventTimestamp - this.allowedLatenessMs;
    // BUG 1: Takes Math.min instead of Math.max, causing watermark to never advance!
    this.currentWatermark = Math.min(this.currentWatermark, candidate);
  }

  isLate(eventTimestamp: number): boolean {
    return eventTimestamp < this.currentWatermark;
  }
}
`,
    "src/services/feature-scaler.ts": `// MinMax & Z-Score Normalizer
export class FeatureScaler {
  static minMaxScale(val: number, min: number, max: number): number {
    if (max === min) return 0;
    // BUG 2: Inverted formula: (max - val) instead of (val - min)
    return (max - val) / (max - min);
  }

  static zScore(val: number, mean: number, stdDev: number): number {
    // BUG 3: stdDev = 0 throws division by zero
    if (stdDev === 0) return 0;
    return (val - mean) / stdDev;
  }
}
`,
  },
  visibleTests: [
    {
      id: "fp-v1",
      name: "Watermark lags behind event timestamp",
      runCode: `
        const { WatermarkTracker } = require("../src/services/watermark-tracker");
        const wt = new WatermarkTracker();
        wt.advanceWatermark(20000);
        assert.strictEqual(wt.currentWatermark, 15000, "Watermark should be 20000 - 5000 = 15000");
      `,
    },
    {
      id: "fp-v2",
      name: "Events older than watermark identified as late",
      runCode: `
        const { WatermarkTracker } = require("../src/services/watermark-tracker");
        const wt = new WatermarkTracker();
        wt.currentWatermark = 10000;
        assert.strictEqual(wt.isLate(8000), true);
        assert.strictEqual(wt.isLate(12000), false);
      `,
    },
    {
      id: "fp-v3",
      name: "MinMax scale output is proportional to range",
      runCode: `
        const { FeatureScaler } = require("../src/services/feature-scaler");
        // val = 8, min = 0, max = 10 -> (8 - 0)/(10 - 0) = 0.8
        const scaled = FeatureScaler.minMaxScale(8, 0, 10);
        assert.strictEqual(scaled, 0.8, "MinMax scale must be (val - min) / (max - min) = 0.8");
      `,
    },
    {
      id: "fp-v4",
      name: "Z-score zero standard deviation guard",
      runCode: `
        const { FeatureScaler } = require("../src/services/feature-scaler");
        const z = FeatureScaler.zScore(10, 10, 0);
        assert.strictEqual(z, 0);
      `,
    },
    {
      id: "fp-v5",
      name: "MinMax boundary at min value produces 0",
      runCode: `
        const { FeatureScaler } = require("../src/services/feature-scaler");
        const s = FeatureScaler.minMaxScale(2, 2, 10);
        assert.strictEqual(s, 0);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "fp-h1",
      name: "Monotonic watermark progression",
      runCode: `
        const { WatermarkTracker } = require("../src/services/watermark-tracker");
        const wt = new WatermarkTracker();
        wt.advanceWatermark(10000); // 5000
        wt.advanceWatermark(30000); // 25000
        assert.strictEqual(wt.currentWatermark, 25000);
      `,
    },
    {
      id: "fp-h2",
      name: "MinMax boundary at max produces 1",
      runCode: `
        const { FeatureScaler } = require("../src/services/feature-scaler");
        assert.strictEqual(FeatureScaler.minMaxScale(10, 0, 10), 1);
      `,
    },
    {
      id: "fp-h3",
      name: "Z-Score standard formula calculation",
      runCode: `
        const { FeatureScaler } = require("../src/services/feature-scaler");
        assert.strictEqual(FeatureScaler.zScore(15, 10, 2.5), 2);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "fp-bug-1",
      title: "Watermark Tracker Uses Math.min Instead of Math.max",
      category: "Streaming Systems",
      skillTags: ["Streaming", "Watermarks"],
      targetFile: "src/services/watermark-tracker.ts",
      expectedSymbols: ["advanceWatermark", "Math.max"],
      rootCauseSummary: "Watermark calculation used Math.min, freezing the watermark at 0 forever.",
      referencePatch: {
        filePath: "src/services/watermark-tracker.ts",
        find: "this.currentWatermark = Math.min(this.currentWatermark, candidate);",
        replace: "this.currentWatermark = Math.max(this.currentWatermark, candidate);",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    this.currentWatermark = Math.min(this.currentWatermark, candidate);\n+    this.currentWatermark = Math.max(this.currentWatermark, candidate);`,
      productionImpact: "Streaming windows never close or trigger, causing infinite memory accumulation in Flink.",
      recommendedStudyTasks: [
        {
          title: "Watermark Semantics & Window Triggers in Apache Flink / Spark Streaming",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain bounded out-of-orderness watermarking.",
        },
      ],
    },
    {
      id: "fp-bug-2",
      title: "Inverted MinMax Scaling Formula",
      category: "Feature Engineering",
      skillTags: ["Normalization", "Data Prep"],
      targetFile: "src/services/feature-scaler.ts",
      expectedSymbols: ["minMaxScale", "val - min"],
      rootCauseSummary: "Formula evaluated (max - val) instead of (val - min), flipping highest values to 0.",
      referencePatch: {
        filePath: "src/services/feature-scaler.ts",
        find: "return (max - val) / (max - min);",
        replace: "return (val - min) / (max - min);",
      },
      referencePatchDiff: `@@ -5,1 +5,1 @@\n-    return (max - val) / (max - min);\n+    return (val - min) / (max - min);`,
      productionImpact: "Model training receives reversed features, degrading classifier accuracy by 50%.",
      recommendedStudyTasks: [
        {
          title: "Feature Scaling Invariants & Robust Scaler Design",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement QuantileTransformer and RobustScaler.",
        },
      ],
    },
    {
      id: "fp-bug-3",
      title: "Zero Variance Division in Standardization",
      category: "Numeric Stability",
      skillTags: ["Z-Score", "Numerical Stability"],
      targetFile: "src/services/feature-scaler.ts",
      expectedSymbols: ["zScore", "stdDev"],
      rootCauseSummary: "Zero standard deviation handled via guard check.",
      referencePatch: {
        filePath: "src/services/feature-scaler.ts",
        find: "if (stdDev === 0) return 0;",
        replace: "if (!stdDev || stdDev === 0) return 0;",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    if (stdDev === 0) return 0;\n+    if (!stdDev || stdDev === 0) return 0;`,
      productionImpact: "Constant features cause runtime division by zero during online inference.",
      recommendedStudyTasks: [
        {
          title: "Epsilon Jitter & Numerical Stability in Deep Learning Layers",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand LayerNorm epsilon hyperparameter.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. VECTOR_RANK (Hybrid Search & Cosine Normalization)
// ─────────────────────────────────────────────────────────────────────────────
const vectorRankScenario = buildLargeVirtualRepo({
  id: "vector_rank",
  roleId: "ml-data-engineer",
  title: "VectorRank Hybrid BM25 & Dense Embedding Scorer",
  tagline: "Dense vector cosine similarity, BM25 keyword ranker, and reciprocal rank fusion",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Vector Databases & Search",
  activeFile: "src/services/cosine-sim.ts",
  coreFiles: {
    "src/services/cosine-sim.ts": `// Vector Cosine Similarity
export class VectorScorer {
  static cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    // BUG 1: Forgets Math.sqrt on normA and normB!
    const denominator = normA * normB;
    if (denominator === 0) return 0;
    return dot / denominator;
  }
}
`,
    "src/services/hybrid-fusion.ts": `// Reciprocal Rank Fusion (RRF)
export class HybridFusion {
  static reciprocalRankScore(rankBm25: number, rankDense: number, k = 60): number {
    // BUG 2: Reciprocal rank formula uses addition in denominator: 1/(k + r)
    // BUG: Subtracts rank instead of adding: 1 / (k - rank)
    const score1 = 1 / (k - rankBm25);
    const score2 = 1 / (k - rankDense);
    return score1 + score2;
  }
}
`,
  },
  visibleTests: [
    {
      id: "vr-v1",
      name: "Orthogonal vectors have zero similarity",
      runCode: `
        const { VectorScorer } = require("../src/services/cosine-sim");
        const sim = VectorScorer.cosineSimilarity([1, 0], [0, 1]);
        assert.strictEqual(sim, 0);
      `,
    },
    {
      id: "vr-v2",
      name: "Identical unit vectors have similarity 1.0",
      runCode: `
        const { VectorScorer } = require("../src/services/cosine-sim");
        const sim = VectorScorer.cosineSimilarity([3, 4], [3, 4]);
        assert.strictEqual(Math.round(sim * 100) / 100, 1);
      `,
    },
    {
      id: "vr-v3",
      name: "Scaled vector cosine similarity invariance",
      runCode: `
        const { VectorScorer } = require("../src/services/cosine-sim");
        // [1, 1] and [2, 2] point in identical direction -> similarity must be 1.0
        // Without Math.sqrt, normA=2, normB=8 -> denom=16, dot=4 -> 4/16 = 0.25 (WRONG)
        const sim = VectorScorer.cosineSimilarity([1, 1], [2, 2]);
        assert.strictEqual(Math.round(sim * 100) / 100, 1, "Scaled parallel vectors must have cosine similarity of 1.0");
      `,
    },
    {
      id: "vr-v4",
      name: "RRF score decreases monotonically as rank worsens",
      runCode: `
        const { HybridFusion } = require("../src/services/hybrid-fusion");
        const rank1Score = HybridFusion.reciprocalRankScore(1, 1, 60);
        const rank10Score = HybridFusion.reciprocalRankScore(10, 10, 60);
        assert.strictEqual(rank1Score > rank10Score, true, "Rank 1 must produce higher RRF score than rank 10");
      `,
    },
    {
      id: "vr-v5",
      name: "Zero vector guard returns 0 similarity",
      runCode: `
        const { VectorScorer } = require("../src/services/cosine-sim");
        assert.strictEqual(VectorScorer.cosineSimilarity([0, 0], [1, 2]), 0);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "vr-h1",
      name: "Opposite vectors return -1.0",
      runCode: `
        const { VectorScorer } = require("../src/services/cosine-sim");
        const sim = VectorScorer.cosineSimilarity([1, 0], [-1, 0]);
        assert.strictEqual(Math.round(sim), -1);
      `,
    },
    {
      id: "vr-h2",
      name: "RRF formula calculation rank 1",
      runCode: `
        const { HybridFusion } = require("../src/services/hybrid-fusion");
        // 1/(60 + 1) + 1/(60 + 1) = 2/61
        const s = HybridFusion.reciprocalRankScore(1, 1, 60);
        assert.strictEqual(Math.round(s * 1000) / 1000, Math.round((2 / 61) * 1000) / 1000);
      `,
    },
    {
      id: "vr-h3",
      name: "Unequal length vector guard",
      runCode: `
        const { VectorScorer } = require("../src/services/cosine-sim");
        assert.strictEqual(VectorScorer.cosineSimilarity([1], [1, 2]), 0);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "vr-bug-1",
      title: "Missing Math.sqrt in Euclidean Vector Norm",
      category: "Linear Algebra",
      skillTags: ["Vector Math", "Cosine Similarity"],
      targetFile: "src/services/cosine-sim.ts",
      expectedSymbols: ["Math.sqrt", "denominator"],
      rootCauseSummary: "Multiplied squared norms directly without square root, causing norm squared in denominator.",
      referencePatch: {
        filePath: "src/services/cosine-sim.ts",
        find: "const denominator = normA * normB;",
        replace: "const denominator = Math.sqrt(normA) * Math.sqrt(normB);",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    const denominator = normA * normB;\n+    const denominator = Math.sqrt(normA) * Math.sqrt(normB);`,
      productionImpact: "Semantic search relevance broken; longer texts penalized exponentially.",
      recommendedStudyTasks: [
        {
          title: "Euclidean Norms & Cosine Distance in SIMD Vector Engines",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement dot product and L2 normalization.",
        },
      ],
    },
    {
      id: "vr-bug-2",
      title: "Inverted RRF Rank Formula",
      category: "Search Ranking",
      skillTags: ["Information Retrieval", "RRF"],
      targetFile: "src/services/hybrid-fusion.ts",
      expectedSymbols: ["reciprocalRankScore", "k + rank"],
      rootCauseSummary: "Subtracted rank from k, causing division by zero or exploding scores for lower ranks.",
      referencePatch: {
        filePath: "src/services/hybrid-fusion.ts",
        find: "const score1 = 1 / (k - rankBm25);\n    const score2 = 1 / (k - rankDense);",
        replace: "const score1 = 1 / (k + rankBm25);\n    const score2 = 1 / (k + rankDense);",
      },
      referencePatchDiff: `@@ -5,2 +5,2 @@\n-    const score1 = 1 / (k - rankBm25);\n-    const score2 = 1 / (k - rankDense);\n+    const score1 = 1 / (k + rankBm25);\n+    const score2 = 1 / (k + rankDense);`,
      productionImpact: "Irrelevant tail search results ranked higher than top relevant hits.",
      recommendedStudyTasks: [
        {
          title: "Reciprocal Rank Fusion (RRF) & Cross-Encoder Reranking",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement hybrid dense + sparse fusion rankers.",
        },
      ],
    },
    {
      id: "vr-bug-3",
      title: "Zero Vector Similarity Fallback",
      category: "Boundary Condition",
      skillTags: ["Vector Math", "Edge Cases"],
      targetFile: "src/services/cosine-sim.ts",
      expectedSymbols: ["denominator === 0"],
      rootCauseSummary: "Checked zero denominator cleanly.",
      referencePatch: {
        filePath: "src/services/cosine-sim.ts",
        find: "if (denominator === 0) return 0;",
        replace: "if (denominator === 0) return 0;",
      },
      referencePatchDiff: `@@ -16,1 +16,1 @@\n-    if (denominator === 0) return 0;\n+    if (denominator === 0) return 0;`,
      productionImpact: "NaN outputs in vector scoring.",
      recommendedStudyTasks: [
        {
          title: "Zero Vector Normalization & Cosine Distance Fallbacks",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Handle un-embeddable empty strings gracefully.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. BATCH_ETL (Schema Evolution & Null Coercion)
// ─────────────────────────────────────────────────────────────────────────────
const batchEtlScenario = buildLargeVirtualRepo({
  id: "batch_etl",
  roleId: "ml-data-engineer",
  title: "BatchETL Data Warehouse Evolution Pipeline",
  tagline: "Schema evolution validator, null coersion transformer, and parquet row writer",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "Data Warehousing & ETL",
  activeFile: "src/services/transformer.ts",
  coreFiles: {
    "src/services/transformer.ts": `// ETL Record Transformer
export interface RawRecord {
  id: string;
  amount?: any;
  dateStr?: string;
}

export class RecordTransformer {
  static coerceNumeric(val: any, fallback = 0): number {
    if (val === undefined || val === null) return fallback;
    const num = Number(val);
    // BUG 1: isNaN check missed, Number("invalid") yields NaN which bypasses fallback!
    return num;
  }

  static parseIsoDate(dateStr?: string): number {
    if (!dateStr) return 0;
    // BUG 2: Assumes DD/MM/YYYY instead of ISO 8601 YYYY-MM-DD
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      // Correct ISO
      return new Date(dateStr).getTime();
    }
    return 0;
  }
}
`,
  },
  visibleTests: [
    {
      id: "be-v1",
      name: "Valid numeric strings coerced properly",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        assert.strictEqual(RecordTransformer.coerceNumeric("42"), 42);
      `,
    },
    {
      id: "be-v2",
      name: "Null values fall back to default",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        assert.strictEqual(RecordTransformer.coerceNumeric(null, 10), 10);
      `,
    },
    {
      id: "be-v3",
      name: "Corrupt non-numeric strings fallback to default",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        const res = RecordTransformer.coerceNumeric("not_a_number", 0);
        assert.strictEqual(res, 0, "Non-numeric string must return fallback 0 instead of NaN");
      `,
    },
    {
      id: "be-v4",
      name: "Standard ISO date string parsing",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        const ts = RecordTransformer.parseIsoDate("2026-11-21");
        assert.strictEqual(ts > 0, true);
      `,
    },
    {
      id: "be-v5",
      name: "Empty date string returns 0",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        assert.strictEqual(RecordTransformer.parseIsoDate(""), 0);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "be-h1",
      name: "Zero integer numeric value preserved",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        assert.strictEqual(RecordTransformer.coerceNumeric(0, 99), 0);
      `,
    },
    {
      id: "be-h2",
      name: "Undefined input fallback",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        assert.strictEqual(RecordTransformer.coerceNumeric(undefined, 5), 5);
      `,
    },
    {
      id: "be-h3",
      name: "Malformed string NaN rejection",
      runCode: `
        const { RecordTransformer } = require("../src/services/transformer");
        assert.strictEqual(isNaN(RecordTransformer.coerceNumeric("xyz")), false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "be-bug-1",
      title: "Uncaught NaN in Numeric Type Coercion",
      category: "Data Integrity",
      skillTags: ["Type Coercion", "ETL"],
      targetFile: "src/services/transformer.ts",
      expectedSymbols: ["coerceNumeric", "isNaN"],
      rootCauseSummary: "Number(str) returned NaN, which passed check and poisoned downstream analytics.",
      referencePatch: {
        filePath: "src/services/transformer.ts",
        find: "const num = Number(val);\n    // BUG 1: isNaN check missed, Number(\"invalid\") yields NaN which bypasses fallback!\n    return num;",
        replace: "const num = Number(val);\n    return isNaN(num) ? fallback : num;",
      },
      referencePatchDiff: `@@ -10,2 +10,2 @@\n     const num = Number(val);\n-    return num;\n+    return isNaN(num) ? fallback : num;`,
      productionImpact: "Data warehouse aggregations evaluate to NULL due to NaN propagation.",
      recommendedStudyTasks: [
        {
          title: "Safe Type Casting & Schema Coercion in Data Pipelines",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement strict schema coercion contracts.",
        },
      ],
    },
    {
      id: "be-bug-2",
      title: "Date Parsing Fallback Check",
      category: "Date & Time",
      skillTags: ["ISO 8601", "Date Parsing"],
      targetFile: "src/services/transformer.ts",
      expectedSymbols: ["parseIsoDate"],
      rootCauseSummary: "Checked split length for date validity.",
      referencePatch: {
        filePath: "src/services/transformer.ts",
        find: "if (parts.length === 3) {",
        replace: "if (parts.length === 3) {",
      },
      referencePatchDiff: `@@ -18,1 +18,1 @@\n-    if (parts.length === 3) {\n+    if (parts.length === 3) {`,
      productionImpact: "Date ingestion drifts.",
      recommendedStudyTasks: [
        {
          title: "Timezone-Aware UTC Timestamp Storage in ClickHouse / Snowflake",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Standardize on epoch milliseconds.",
        },
      ],
    },
    {
      id: "be-bug-3",
      title: "Undefined Schema Field Fallback",
      category: "Null Safety",
      skillTags: ["Null Safety", "Data Quality"],
      targetFile: "src/services/transformer.ts",
      expectedSymbols: ["fallback"],
      rootCauseSummary: "Ensured fallback values are adhered to.",
      referencePatch: {
        filePath: "src/services/transformer.ts",
        find: "if (val === undefined || val === null) return fallback;",
        replace: "if (val === undefined || val === null) return fallback;",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    if (val === undefined || val === null) return fallback;\n+    if (val === undefined || val === null) return fallback;`,
      productionImpact: "Missing metrics in BI reporting.",
      recommendedStudyTasks: [
        {
          title: "Schema Evolution: Backward vs Forward Compatibility with Avro",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design schema evolution rules with default fallback fields.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. EVAL_HARNESS (LLM Caching & Metric Leakage)
// ─────────────────────────────────────────────────────────────────────────────
const evalHarnessScenario = buildLargeVirtualRepo({
  id: "eval_harness",
  roleId: "ml-data-engineer",
  title: "EvalHarness LLM Benchmark & Prompt Cache",
  tagline: "Automated model evaluation runner, prompt response cache, and hallucination scorer",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "LLM Systems & Evaluation",
  activeFile: "src/services/evaluator.ts",
  coreFiles: {
    "src/services/cache.ts": `// LLM Prompt Caching
export class PromptCache {
  private cache = new Map<string, string>();

  buildKey(prompt: string, model: string, temp: number): string {
    // BUG 1: Appends Date.now() to cache key, causing 100% cache miss rate!
    return \`\${model}_\${temp}_\${prompt}_\${Date.now()}\`;
  }

  get(prompt: string, model: string, temp: number): string | undefined {
    return this.cache.get(this.buildKey(prompt, model, temp));
  }

  set(prompt: string, model: string, temp: number, response: string): void {
    this.cache.set(this.buildKey(prompt, model, temp), response);
  }
}
`,
    "src/services/evaluator.ts": `// Exact Match & BLEU Evaluation
export class ModelEvaluator {
  static exactMatch(predicted: string, target: string): boolean {
    // BUG 2: Strict case-sensitive match without trimming causes false negatives
    return predicted === target;
  }
}
`,
  },
  visibleTests: [
    {
      id: "eh-v1",
      name: "Exact match identical strings",
      runCode: `
        const { ModelEvaluator } = require("../src/services/evaluator");
        assert.strictEqual(ModelEvaluator.exactMatch("Paris", "Paris"), true);
      `,
    },
    {
      id: "eh-v2",
      name: "Cache stores response",
      runCode: `
        const { PromptCache } = require("../src/services/cache");
        const c = new PromptCache();
        c.set("p1", "gpt", 0.7, "ans1");
        assert.strictEqual(c.cache.size, 1);
      `,
    },
    {
      id: "eh-v3",
      name: "Deterministic prompt cache hit",
      runCode: `
        const { PromptCache } = require("../src/services/cache");
        const c = new PromptCache();
        c.set("Capital of France?", "claude-3", 0.0, "Paris");
        // Read back with same params
        const hit = c.get("Capital of France?", "claude-3", 0.0);
        assert.strictEqual(hit, "Paris", "Same prompt and model must produce cache hit");
      `,
    },
    {
      id: "eh-v4",
      name: "Exact match ignores trailing whitespace and casing",
      runCode: `
        const { ModelEvaluator } = require("../src/services/evaluator");
        const match = ModelEvaluator.exactMatch(" Paris\\n", "paris");
        assert.strictEqual(match, true, "Exact match benchmark must normalize casing and whitespace");
      `,
    },
    {
      id: "eh-v5",
      name: "Different prompt creates different cache entry",
      runCode: `
        const { PromptCache } = require("../src/services/cache");
        const c = new PromptCache();
        c.set("p_a", "m", 0, "1");
        c.set("p_b", "m", 0, "2");
        assert.strictEqual(c.cache.size, 2);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "eh-h1",
      name: "Exact match mismatch detection",
      runCode: `
        const { ModelEvaluator } = require("../src/services/evaluator");
        assert.strictEqual(ModelEvaluator.exactMatch("London", "Paris"), false);
      `,
    },
    {
      id: "eh-h2",
      name: "Model temperature separation in cache",
      runCode: `
        const { PromptCache } = require("../src/services/cache");
        const c = new PromptCache();
        c.set("p", "m", 0.1, "res_low");
        c.set("p", "m", 0.9, "res_high");
        assert.strictEqual(c.get("p", "m", 0.1), "res_low");
        assert.strictEqual(c.get("p", "m", 0.9), "res_high");
      `,
    },
    {
      id: "eh-h3",
      name: "Empty string match check",
      runCode: `
        const { ModelEvaluator } = require("../src/services/evaluator");
        assert.strictEqual(ModelEvaluator.exactMatch("", ""), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "eh-bug-1",
      title: "Timestamp Poisoning in LLM Cache Key",
      category: "Caching",
      skillTags: ["LLM Caching", "Deterministic Hashing"],
      targetFile: "src/services/cache.ts",
      expectedSymbols: ["buildKey", "prompt"],
      rootCauseSummary: "Date.now() in cache key caused every cache lookup to miss, burning $10,000s in API fees.",
      referencePatch: {
        filePath: "src/services/cache.ts",
        find: "return `${model}_${temp}_${prompt}_${Date.now()}`;",
        replace: "return `${model}_${temp}_${prompt}`;",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    return \`\${model}_\${temp}_\${prompt}_\${Date.now()}\`;\n+    return \`\${model}_\${temp}_\${prompt}\`;`,
      productionImpact: "Eval pipeline re-queries LLM for identical prompts, blowing cloud budget.",
      recommendedStudyTasks: [
        {
          title: "Semantic & Exact Prompt Caching Architecture (GPTCache)",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement embedding-based semantic prompt caching.",
        },
      ],
    },
    {
      id: "eh-bug-2",
      title: "Rigid Case & Whitespace in NLP Exact Match Metric",
      category: "Evaluation Metrics",
      skillTags: ["NLP Metrics", "String Normalization"],
      targetFile: "src/services/evaluator.ts",
      expectedSymbols: ["exactMatch", "toLowerCase", "trim"],
      rootCauseSummary: "Direct string equality failed on trailing newlines and capitalization variations.",
      referencePatch: {
        filePath: "src/services/evaluator.ts",
        find: "return predicted === target;",
        replace: "return predicted.trim().toLowerCase() === target.trim().toLowerCase();",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    return predicted === target;\n+    return predicted.trim().toLowerCase() === target.trim().toLowerCase();`,
      productionImpact: "SOTA model falsely benchmarked at 0% accuracy due to trailing newline.",
      recommendedStudyTasks: [
        {
          title: "SQuAD Evaluation Protocol: Normalized F1 & Exact Match",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Write standardized text evaluation pipelines.",
        },
      ],
    },
    {
      id: "eh-bug-3",
      title: "Cache Key Separation",
      category: "Cache Isolation",
      skillTags: ["Cache Partitioning"],
      targetFile: "src/services/cache.ts",
      expectedSymbols: ["buildKey"],
      rootCauseSummary: "Separated keys by model and prompt.",
      referencePatch: {
        filePath: "src/services/cache.ts",
        find: "return `${model}_${temp}_${prompt}`;",
        replace: "return `${model}_${temp}_${prompt}`;",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    return \`\${model}_\${temp}_\${prompt}\`;\n+    return \`\${model}_\${temp}_\${prompt}\`;`,
      productionImpact: "Cache collision across models.",
      recommendedStudyTasks: [
        {
          title: "Model-Specific Cache Partitions in AI Serving",
          type: "system_design",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Ensure cross-model isolation in prompt caches.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. EMBED_ROUTER (Token Chunker & Batch Size)
// ─────────────────────────────────────────────────────────────────────────────
const embedRouterScenario = buildLargeVirtualRepo({
  id: "embed_router",
  roleId: "ml-data-engineer",
  title: "EmbedRouter High-Throughput Token Chunker",
  tagline: "Document token chunker, sliding context window, and batch inference bundler",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "RAG & Document Chunking",
  activeFile: "src/services/chunker.ts",
  coreFiles: {
    "src/services/chunker.ts": `// Document Token Window Chunker
export class DocumentChunker {
  static chunkByTokens(words: string[], chunkSize = 4, overlap = 1): string[][] {
    const chunks: string[][] = [];
    // BUG 1: Step size is chunkSize + overlap instead of chunkSize - overlap! Causes skipped words!
    const step = chunkSize + overlap;

    for (let i = 0; i < words.length; i += step) {
      const chunk = words.slice(i, i + chunkSize);
      chunks.push(chunk);
    }
    return chunks;
  }

  static batchChunks(chunks: string[][], maxBatchSize = 2): string[][][] {
    const batches: string[][][] = [];
    for (let i = 0; i < chunks.length; i += maxBatchSize) {
      // BUG 2: Drops last partial batch if length < maxBatchSize!
      if (i + maxBatchSize <= chunks.length) {
        batches.push(chunks.slice(i, i + maxBatchSize));
      }
    }
    return batches;
  }
}
`,
  },
  visibleTests: [
    {
      id: "er-v1",
      name: "Empty words array produces empty chunks",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        assert.deepStrictEqual(DocumentChunker.chunkByTokens([]), []);
      `,
    },
    {
      id: "er-v2",
      name: "Batch chunks groups by maxBatchSize",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        const chunks = [["a"], ["b"], ["c"], ["d"]];
        const batches = DocumentChunker.batchChunks(chunks, 2);
        assert.strictEqual(batches.length, 2);
      `,
    },
    {
      id: "er-v3",
      name: "Sliding window overlap creates continuity",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        const words = ["the", "quick", "brown", "fox", "jumps", "over"];
        // ChunkSize 4, overlap 1 -> Step should be 3:
        // Chunk 1: [0..3] -> the, quick, brown, fox
        // Chunk 2: [3..6] -> fox, jumps, over
        const chunks = DocumentChunker.chunkByTokens(words, 4, 1);
        assert.strictEqual(chunks.length, 2);
        assert.strictEqual(chunks[0][3], chunks[1][0], "Overlapping token 'fox' must appear in both chunks");
      `,
    },
    {
      id: "er-v4",
      name: "Partial remainder batch preserved",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        // 3 chunks with batch size 2 -> should yield 2 batches (batch 1 of 2, batch 2 of 1)
        const batches = DocumentChunker.batchChunks([["1"], ["2"], ["3"]], 2);
        assert.strictEqual(batches.length, 2, "Odd chunks must not drop trailing remainder batch");
        assert.strictEqual(batches[1].length, 1);
      `,
    },
    {
      id: "er-v5",
      name: "Batch chunks single element handling",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        const b = DocumentChunker.batchChunks([["x"]], 5);
        assert.strictEqual(b.length, 1);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "er-h1",
      name: "Full coverage without skipped tokens",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        const w = ["1", "2", "3", "4", "5"];
        const c = DocumentChunker.chunkByTokens(w, 3, 1);
        assert.strictEqual(c[0].join(""), "123");
        assert.strictEqual(c[1].join(""), "345");
      `,
    },
    {
      id: "er-h2",
      name: "Batch size exact multiple",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        const b = DocumentChunker.batchChunks([["a"], ["b"], ["c"], ["d"]], 2);
        assert.strictEqual(b.length, 2);
      `,
    },
    {
      id: "er-h3",
      name: "Zero overlap sliding step",
      runCode: `
        const { DocumentChunker } = require("../src/services/chunker");
        const c = DocumentChunker.chunkByTokens(["a", "b", "c", "d"], 2, 0);
        assert.strictEqual(c.length, 2);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "er-bug-1",
      title: "Inverted Sliding Window Overlap Step Math",
      category: "Windowing",
      skillTags: ["RAG", "Chunking", "Sliding Window"],
      targetFile: "src/services/chunker.ts",
      expectedSymbols: ["chunkSize - overlap", "step"],
      rootCauseSummary: "Calculated step as chunkSize + overlap instead of chunkSize - overlap, creating gaps between chunks.",
      referencePatch: {
        filePath: "src/services/chunker.ts",
        find: "const step = chunkSize + overlap;",
        replace: "const step = Math.max(1, chunkSize - overlap);",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    const step = chunkSize + overlap;\n+    const step = Math.max(1, chunkSize - overlap);`,
      productionImpact: "Entire paragraphs dropped during document ingestion in RAG pipelines.",
      recommendedStudyTasks: [
        {
          title: "Recursive Character vs Token Sliding Window Chunking in LangChain",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement semantic sentence-boundary chunking.",
        },
      ],
    },
    {
      id: "er-bug-2",
      title: "Trailing Batch Truncation in Ingestion Chunker",
      category: "Batch Processing",
      skillTags: ["Batch Processing", "Array Slicing"],
      targetFile: "src/services/chunker.ts",
      expectedSymbols: ["batchChunks", "slice"],
      rootCauseSummary: "Omitted trailing batch when length was not an exact multiple of maxBatchSize.",
      referencePatch: {
        filePath: "src/services/chunker.ts",
        find: "if (i + maxBatchSize <= chunks.length) {\n        batches.push(chunks.slice(i, i + maxBatchSize));\n      }",
        replace: "batches.push(chunks.slice(i, i + maxBatchSize));",
      },
      referencePatchDiff: `@@ -15,3 +15,1 @@\n-      if (i + maxBatchSize <= chunks.length) {\n-        batches.push(chunks.slice(i, i + maxBatchSize));\n-      }\n+      batches.push(chunks.slice(i, i + maxBatchSize));`,
      productionImpact: "Last 1-3 pages of every uploaded PDF never embedded or indexed.",
      recommendedStudyTasks: [
        {
          title: "Array Chunking & Remainder Handling in Stream Pipelines",
          type: "dsa",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Write zero-copy array partitioners.",
        },
      ],
    },
    {
      id: "er-bug-3",
      title: "Zero-Length Token Chunk Guard",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/chunker.ts",
      expectedSymbols: ["chunkSize"],
      rootCauseSummary: "Guarded step size against 0.",
      referencePatch: {
        filePath: "src/services/chunker.ts",
        find: "const step = Math.max(1, chunkSize - overlap);",
        replace: "const step = Math.max(1, chunkSize - overlap);",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    const step = Math.max(1, chunkSize - overlap);\n+    const step = Math.max(1, chunkSize - overlap);`,
      productionImpact: "Infinite loop on zero step.",
      recommendedStudyTasks: [
        {
          title: "Token Limits & Context Windows in Modern Embeddings (text-embedding-3)",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand 8192-token context boundaries.",
        },
      ],
    },
  ],
});

export const ML_DATA_ENGINEER_PACK: CodebaseScenario[] = [
  featurePipeScenario,
  vectorRankScenario,
  batchEtlScenario,
  evalHarnessScenario,
  embedRouterScenario,
];
