/**
 * Bayesian Knowledge Tracing (BKT) + 2PL Item Response Theory (IRT) Engine
 *
 * Implements probabilistic mastery tracking:
 * - P(L_t): Latent probability that candidate has mastered the skill.
 * - P(T): Transition probability (learning rate during an interview/drill).
 * - P(S): Slip probability (candidate knows skill but fumbles question).
 * - P(G): Guess probability (candidate answers correctly without full mastery).
 * - 2PL IRT Fisher Information: Selects optimal question difficulty (Level 1, 2, or 3)
 *   that maximizes information gain given candidate ability θ.
 * - Bluff Risk Score: max(0, claimedPrior - P(L_t)), continuous [0, 1].
 */

export type DiscreteConfidenceTier = "UNVERIFIED" | "LOW" | "MEDIUM" | "HIGH";
export type ClaimedLevel = "LOW" | "MEDIUM" | "HIGH" | "UNVERIFIED";

export interface BktParams {
  pL0: number; // Prior mastery
  pT: number;  // Transition (learning)
  pS: number;  // Slip
  pG: number;  // Guess
}

export interface BktSkillState {
  skillName: string;
  claimedLevel: ClaimedLevel;
  claimedPrior: number;
  masteryProbability: number; // P(L_t) in [0, 1]
  confidenceTier: DiscreteConfidenceTier;
  bluffRisk: number; // [0, 1]
  isBluffSuspect: boolean;
  historyLength: number;
  lastUpdated: string;
  irtTheta: number; // Estimated latent ability in [-3.0, 3.0]
}

export interface IrtItemParameters {
  level: 1 | 2 | 3;
  difficultyB: number; // b parameter: -1.0 (Level 1), 0.0 (Level 2), 1.0 (Level 3)
  discriminationA: number; // a parameter (~1.25)
}

const DEFAULT_BKT_PARAMS: BktParams = {
  pL0: 0.15,
  pT: 0.15,
  pS: 0.10,
  pG: 0.20,
};

const CLAIMED_PRIORS: Record<ClaimedLevel, number> = {
  UNVERIFIED: 0.15,
  LOW: 0.35,
  MEDIUM: 0.60,
  HIGH: 0.85,
};

export const IRT_LEVEL_MAP: Record<1 | 2 | 3, IrtItemParameters> = {
  1: { level: 1, difficultyB: -1.0, discriminationA: 1.2 },
  2: { level: 2, difficultyB: 0.0, discriminationA: 1.3 },
  3: { level: 3, difficultyB: 1.0, discriminationA: 1.4 },
};

/**
 * Maps probability [0, 1] to discrete backwards-compatible confidence tier.
 */
export function masteryToTier(p: number): DiscreteConfidenceTier {
  if (p >= 0.75) return "HIGH";
  if (p >= 0.45) return "MEDIUM";
  if (p >= 0.20) return "LOW";
  return "UNVERIFIED";
}

/**
 * Computes latent ability θ from mastery probability using logit transform.
 */
export function masteryToIrtTheta(mastery: number): number {
  const clamped = Math.max(0.01, Math.min(0.99, mastery));
  const logit = Math.log(clamped / (1 - clamped));
  return Math.max(-3.0, Math.min(3.0, Number((logit * 0.75).toFixed(3))));
}

/**
 * Initializes a BktSkillState from claimed level.
 */
export function initializeBktSkill(
  skillName: string,
  claimedLevel: ClaimedLevel = "MEDIUM",
  initialMasteryOverride?: number
): BktSkillState {
  const claimedPrior = CLAIMED_PRIORS[claimedLevel] ?? 0.50;
  const mastery = initialMasteryOverride !== undefined
    ? Math.max(0, Math.min(1, initialMasteryOverride))
    : claimedPrior;
  const bluffRisk = Math.max(0, claimedPrior - mastery);

  return {
    skillName,
    claimedLevel,
    claimedPrior,
    masteryProbability: Number(mastery.toFixed(4)),
    confidenceTier: masteryToTier(mastery),
    bluffRisk: Number(bluffRisk.toFixed(4)),
    isBluffSuspect: bluffRisk >= 0.25,
    historyLength: 0,
    lastUpdated: new Date().toISOString(),
    irtTheta: masteryToIrtTheta(mastery),
  };
}

/**
 * Updates BKT mastery state based on an observation score [0, 100].
 * Employs continuous partial credit interpolation between correct and incorrect updates.
 */
export function updateBktSkill(
  current: BktSkillState,
  observationScore: number, // 0-100
  params: BktParams = DEFAULT_BKT_PARAMS
): { nextState: BktSkillState; delta: number; isBluffTriggered: boolean } {
  const normScore = Math.max(0, Math.min(100, observationScore)) / 100;
  const { pS, pG, pT } = params;
  const pL = current.masteryProbability;

  // Posterior given correct observation (O=1)
  const denomCorrect = pL * (1 - pS) + (1 - pL) * pG;
  const pL_given_correct = denomCorrect > 0 ? (pL * (1 - pS)) / denomCorrect : pL;

  // Posterior given incorrect observation (O=0)
  const denomIncorrect = pL * pS + (1 - pL) * (1 - pG);
  const pL_given_incorrect = denomIncorrect > 0 ? (pL * pS) / denomIncorrect : pL;

  // Soft interpolation based on continuous performance score
  const pL_posterior = normScore * pL_given_correct + (1 - normScore) * pL_given_incorrect;

  // BKT transition step (learning during the interaction)
  const nextMasteryRaw = pL_posterior + (1 - pL_posterior) * pT;
  const nextMastery = Math.max(0.02, Math.min(0.98, Number(nextMasteryRaw.toFixed(4))));

  const bluffRisk = Math.max(0, Number((current.claimedPrior - nextMastery).toFixed(4)));
  const isBluffSuspect = bluffRisk >= 0.25;

  const nextState: BktSkillState = {
    ...current,
    masteryProbability: nextMastery,
    confidenceTier: masteryToTier(nextMastery),
    bluffRisk,
    isBluffSuspect,
    historyLength: current.historyLength + 1,
    lastUpdated: new Date().toISOString(),
    irtTheta: masteryToIrtTheta(nextMastery),
  };

  const delta = Number((nextMastery - current.masteryProbability).toFixed(4));
  const isBluffTriggered = !current.isBluffSuspect && isBluffSuspect;

  return { nextState, delta, isBluffTriggered };
}

/**
 * 2PL IRT Probability: P(correct | θ, a, b)
 */
export function irtProbability(theta: number, item: IrtItemParameters): number {
  const exponent = -item.discriminationA * (theta - item.difficultyB);
  return 1 / (1 + Math.exp(exponent));
}

/**
 * 2PL IRT Fisher Information: I(θ) = a^2 * P(θ) * (1 - P(θ))
 * Maximum information is delivered when difficulty matches ability (P ≈ 0.50).
 */
export function irtFisherInformation(theta: number, item: IrtItemParameters): number {
  const p = irtProbability(theta, item);
  return Math.pow(item.discriminationA, 2) * p * (1 - p);
}

/**
 * Selects optimal question difficulty level (1, 2, or 3) maximizing Fisher Information
 * for the candidate's current BKT ability θ.
 */
export function selectOptimalQuestionDifficulty(
  theta: number
): {
  recommendedLevel: 1 | 2 | 3;
  fisherInformation: number;
  projectedAccuracy: number;
  decisionReason: string;
} {
  const levels: Array<1 | 2 | 3> = [1, 2, 3];
  let maxInfo = -1;
  let bestLevel: 1 | 2 | 3 = 2;
  let bestP = 0.5;

  for (const lvl of levels) {
    const item = IRT_LEVEL_MAP[lvl];
    const info = irtFisherInformation(theta, item);
    const p = irtProbability(theta, item);
    if (info > maxInfo) {
      maxInfo = info;
      bestLevel = lvl;
      bestP = p;
    }
  }

  const decisionReason =
    bestLevel === 3
      ? "Candidate demonstrates high mastery; Level 3 maximizes discriminatory power for staff-level edge cases."
      : bestLevel === 2
      ? "Candidate shows solid baseline; Level 2 balances depth and production trade-off testing."
      : "Candidate requires foundational calibration; Level 1 stabilizes confidence before escalating.";

  return {
    recommendedLevel: bestLevel,
    fisherInformation: Number(maxInfo.toFixed(3)),
    projectedAccuracy: Number((bestP * 100).toFixed(1)),
    decisionReason,
  };
}
