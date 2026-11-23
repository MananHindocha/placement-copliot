/**
 * Probabilistic Placement Readiness & Feature-Attribution Model ($0 Offline-Safe)
 *
 * Replaces static weights with a calibrated logistic probability model:
 * P(shortlist) = σ(w^T x + b)
 *
 * Implements SHAP-style marginal counterfactual attributions:
 * Δ_i = σ(w^T x + b) - σ(w^T x_{-i} + b)
 * Exposes client-side `simulateReadiness(state, overrides)` running at 60 FPS.
 */

export interface ReadinessFeatures {
  bktMastery: number;          // [0, 1] Mean verified mastery across digital twin skills
  bluffRiskPenalty: number;    // [0, 1] Active bluff risk (claimed - verified)
  dsaSolveRate: number;        // [0, 1] Solved / Target DSA ratio (weighted by company frequency)
  resumeJdCosine: number;      // [0, 1] Semantic similarity between candidate resume & target JD
  atsQuantifiedImpact: number; // [0, 1] Ratio of metrics/numbers in resume bullets
  githubGrillScore: number;    // [0, 1] Architecture depth score from GitHub grill
  deliveryConfidence: number;  // [0, 1] Real-time acoustic + MediaPipe biometric confidence
}

export interface FeatureAttribution {
  featureKey: keyof ReadinessFeatures;
  label: string;
  currentValue: number;
  weight: number;
  marginalImpactPct: number;   // e.g. +6.8%
  actionableRecommendation: string;
  isPositive: boolean;
}

export interface ProbabilisticReadinessResult {
  shortlistProbability: number; // [0, 100]
  calibratedTier: "High Likelihood" | "Competitive Contender" | "Foundational Gap";
  logit: number;
  features: ReadinessFeatures;
  attributions: FeatureAttribution[];
  topLeverageActions: string[];
}

/**
 * Calibrated logistic regression weights for tech placement shortlisting
 */
const MODEL_WEIGHTS: Record<keyof ReadinessFeatures, number> = {
  bktMastery: 2.1,
  bluffRiskPenalty: -1.8,
  dsaSolveRate: 1.6,
  resumeJdCosine: 1.5,
  atsQuantifiedImpact: 1.2,
  githubGrillScore: 1.1,
  deliveryConfidence: 0.9,
};

const MODEL_BIAS = -1.35;

/**
 * Baseline/neutral reference state for counterfactual SHAP computation
 */
const NEUTRAL_BASELINE: ReadinessFeatures = {
  bktMastery: 0.40,
  bluffRiskPenalty: 0.20,
  dsaSolveRate: 0.35,
  resumeJdCosine: 0.45,
  atsQuantifiedImpact: 0.35,
  githubGrillScore: 0.40,
  deliveryConfidence: 0.50,
};

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, z))));
}

export function computeLogit(features: ReadinessFeatures): number {
  let z = MODEL_BIAS;
  for (const [k, w] of Object.entries(MODEL_WEIGHTS) as Array<[keyof ReadinessFeatures, number]>) {
    z += w * (features[k] ?? 0);
  }
  return z;
}

export function computeShortlistProbability(features: ReadinessFeatures): number {
  const logit = computeLogit(features);
  const prob = sigmoid(logit);
  return Number((prob * 100).toFixed(1));
}

/**
 * Computes marginal SHAP-style counterfactual feature attributions
 */
export function computeFeatureAttributions(
  features: ReadinessFeatures
): FeatureAttribution[] {
  const currentProb = computeShortlistProbability(features);
  const attributions: FeatureAttribution[] = [];

  const featureMetadata: Record<
    keyof ReadinessFeatures,
    { label: string; positiveAction: string; negativeAction: string }
  > = {
    bktMastery: {
      label: "Verified Skill Mastery (BKT)",
      positiveAction: "Strong concept verification across core technical stacks.",
      negativeAction: "Clear remaining Level 2 concept gaps in Mock Interviews.",
    },
    bluffRiskPenalty: {
      label: "Bluff Risk Discrepancy",
      positiveAction: "Resume claims align cleanly with empirical interview depth.",
      negativeAction: "Tone down unverified Expert claims to eliminate bluff penalties.",
    },
    dsaSolveRate: {
      label: "Company DSA Solve Rate",
      positiveAction: "Optimal frequency coverage on Tier-1 company problemsets.",
      negativeAction: "Solve +5 company-tagged Medium/Hard Graph & DP problems.",
    },
    resumeJdCosine: {
      label: "Semantic Resume Alignment",
      positiveAction: "High dense vector resonance with target job competencies.",
      negativeAction: "Tailor experience bullets to match target role semantic keywords.",
    },
    atsQuantifiedImpact: {
      label: "ATS Metric Quantification",
      positiveAction: "High density of metrics (%, latency, users) in bullet points.",
      negativeAction: "Quantify at least 3 project bullets with measured outcomes.",
    },
    githubGrillScore: {
      label: "GitHub Architecture Depth",
      positiveAction: "Strong system-level trade-offs defensibility in code projects.",
      negativeAction: "Deepen architecture documentation & failure recovery tests.",
    },
    deliveryConfidence: {
      label: "Delivery & Proctor Telemetry",
      positiveAction: "Composed gaze, optimal speech pacing, and calm composure.",
      negativeAction: "Stabilize eye contact and reduce hesitation pauses in mock runs.",
    },
  };

  for (const [key, weight] of Object.entries(MODEL_WEIGHTS) as Array<[keyof ReadinessFeatures, number]>) {
    // Counterfactual: replace feature with baseline
    const counterfactual = {
      ...features,
      [key]: NEUTRAL_BASELINE[key],
    };
    const counterfactualProb = computeShortlistProbability(counterfactual);
    const delta = Number((currentProb - counterfactualProb).toFixed(1));
    const meta = featureMetadata[key];

    const actionable =
      delta >= 0
        ? `+${delta}% from ${meta.label}: ${meta.positiveAction}`
        : `${delta}% drag from ${meta.label}: ${meta.negativeAction}`;

    attributions.push({
      featureKey: key,
      label: meta.label,
      currentValue: Number((features[key] * 100).toFixed(0)),
      weight,
      marginalImpactPct: delta,
      actionableRecommendation: actionable,
      isPositive: delta >= 0,
    });
  }

  // Sort by absolute magnitude of impact
  return attributions.sort((a, b) => Math.abs(b.marginalImpactPct) - Math.abs(a.marginalImpactPct));
}

/**
 * Evaluates the full probabilistic readiness model
 */
export function evaluateReadinessModel(
  features: ReadinessFeatures
): ProbabilisticReadinessResult {
  const shortlistProb = computeShortlistProbability(features);
  const logit = Number(computeLogit(features).toFixed(3));
  const attributions = computeFeatureAttributions(features);

  const topLeverageActions = attributions
    .filter((a) => !a.isPositive || a.featureKey === "bktMastery" || a.featureKey === "dsaSolveRate")
    .slice(0, 3)
    .map((a) => a.actionableRecommendation);

  let calibratedTier: ProbabilisticReadinessResult["calibratedTier"] = "Foundational Gap";
  if (shortlistProb >= 72) {
    calibratedTier = "High Likelihood";
  } else if (shortlistProb >= 48) {
    calibratedTier = "Competitive Contender";
  }

  return {
    shortlistProbability: shortlistProb,
    calibratedTier,
    logit,
    features,
    attributions,
    topLeverageActions,
  };
}

/**
 * Pure client-callable "What-If" simulator running at 60 FPS with zero network overhead.
 */
export function simulateReadiness(
  currentState: ReadinessFeatures,
  overrides: Partial<ReadinessFeatures>
): ProbabilisticReadinessResult {
  const merged: ReadinessFeatures = {
    bktMastery: Math.max(0, Math.min(1, overrides.bktMastery ?? currentState.bktMastery)),
    bluffRiskPenalty: Math.max(0, Math.min(1, overrides.bluffRiskPenalty ?? currentState.bluffRiskPenalty)),
    dsaSolveRate: Math.max(0, Math.min(1, overrides.dsaSolveRate ?? currentState.dsaSolveRate)),
    resumeJdCosine: Math.max(0, Math.min(1, overrides.resumeJdCosine ?? currentState.resumeJdCosine)),
    atsQuantifiedImpact: Math.max(0, Math.min(1, overrides.atsQuantifiedImpact ?? currentState.atsQuantifiedImpact)),
    githubGrillScore: Math.max(0, Math.min(1, overrides.githubGrillScore ?? currentState.githubGrillScore)),
    deliveryConfidence: Math.max(0, Math.min(1, overrides.deliveryConfidence ?? currentState.deliveryConfidence)),
  };

  return evaluateReadinessModel(merged);
}
