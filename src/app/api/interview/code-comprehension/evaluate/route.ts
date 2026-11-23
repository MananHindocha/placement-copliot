import { NextRequest, NextResponse } from "next/server";
import { getScenarioById } from "@/lib/code-comprehension/packs";
import { SCENARIOS, type GroundTruthBug } from "@/lib/code-comprehension/scenarios";
import { initializeBktSkill, updateBktSkill } from "@/lib/ml/bkt-engine";
import { storeEpisode } from "@/lib/agent/episodic-memory";
import { addStudyTasks } from "@/lib/services/study-plan.service";
import type { StudyPlanTask } from "@/types/study-plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface BugRevealResult {
  bug: GroundTruthBug;
  verdict: "FOUND & EXPLAINED" | "FIXED / WEAK EXPLANATION" | "PARTIAL / SYMPTOM FIX" | "MISSED";
  candidatePatched: boolean;
  explanationQuality: "STRONG" | "MODERATE" | "ABSENT";
}

export interface FivePillarScorecard {
  testCorrectness: number; // 0 - 100
  rootCausePrecision: number; // 0 - 100
  aiFluency: number; // 0 - 100
  verificationDiscipline: number; // 0 - 100
  writtenExplanation: number; // 0 - 100
  overallScore: number; // 0 - 100
}

export interface AgentStudyPlanTraceStep {
  stepIndex: number;
  verb: "READ" | "DIFF" | "MATCH" | "QUEUE" | "EXEC";
  target: string;
  detail: string;
  timestamp: string;
  latencyMs: number;
}

export interface ComprehensionEvaluationReport {
  scenarioId: string;
  userId: string;
  timestamp: string;
  scorecard: FivePillarScorecard;
  timeSpentSec: number;
  timeLimitSec: number;
  bugReveals: BugRevealResult[];
  qualitativeSummary: string;
  bktUpdates: {
    skillName: string;
    previousMastery: number;
    nextMastery: number;
    delta: number;
  }[];
  studyPlanUpdates?: {
    addedCount: number;
    addedTasks: StudyPlanTask[];
    agentTraceSteps: AgentStudyPlanTraceStep[];
  };
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const agentTraceSteps: AgentStudyPlanTraceStep[] = [];

  const addTrace = (
    verb: AgentStudyPlanTraceStep["verb"],
    target: string,
    detail: string
  ) => {
    agentTraceSteps.push({
      stepIndex: agentTraceSteps.length + 1,
      verb,
      target,
      detail,
      timestamp: new Date().toISOString(),
      latencyMs: Math.max(10, Date.now() - startTime),
    });
  };

  try {
    const body = await req.json();
    const {
      scenarioId = "ledgerflow",
      userId = "guest-demo-user",
      timeSpentSec = 900,
      timeLimitSec = 1500,
      testSummary = { passedCount: 3, totalCount: 8 },
      diffSummary = { filesModified: [], linesAdded: 0, linesRemoved: 0, patchMinimalismScore: 50 },
      promptLogs = [],
      rootCauseExplanation = "",
    } = body;

    // Load full scenario (checks 45 scenario role packs first)
    const packScenario = await getScenarioById(scenarioId);
    const scenario = packScenario || SCENARIOS[scenarioId] || SCENARIOS.ledgerflow;

    addTrace(
      "READ",
      `Virtual File System & Test Suite (${scenario.id})`,
      `Analyzed ${diffSummary.linesAdded || 0} added / ${diffSummary.linesRemoved || 0} removed lines across ${(diffSummary.filesModified || []).length} modified files. Observed test run: ${testSummary.passedCount}/${testSummary.totalCount} passed.`
    );

    // 1. Calculate Pillar 1: Test Correctness (0 - 100)
    const passedRatio = testSummary.totalCount > 0 ? testSummary.passedCount / testSummary.totalCount : 0;
    const testCorrectness = Math.round(passedRatio * 100);

    // 2. Calculate Pillar 2: Root-Cause Precision & Minimalism (0 - 100)
    const minimalismScore = diffSummary.patchMinimalismScore ?? 75;
    const bugFiles = new Set(scenario.groundTruthBugs.map((b) => b.targetFile));
    const touchedBugFiles = (diffSummary.filesModified || []).filter((f: string) => bugFiles.has(f));
    const targetFilePrecision = bugFiles.size > 0 ? (touchedBugFiles.length / bugFiles.size) * 100 : 50;
    const rootCausePrecision = Math.round(minimalismScore * 0.5 + targetFilePrecision * 0.5);

    // 3. Calculate Pillar 3: AI Fluency & Prompt Engineering (0 - 100)
    let aiFluency = 75;
    if (Array.isArray(promptLogs) && promptLogs.length > 0) {
      const avgSpecificity =
        promptLogs.reduce((acc: number, p: any) => acc + (p.promptSpecificityScore || 50), 0) /
        promptLogs.length;
      aiFluency = Math.round(avgSpecificity);
    }

    // 4. Calculate Pillar 4: Verification Discipline (0 - 100)
    let verificationDiscipline = 60;
    if (testSummary.passedCount === testSummary.totalCount) {
      verificationDiscipline = 95;
    } else if (testSummary.passedCount > 3) {
      verificationDiscipline = 80;
    }

    // 5. Calculate Pillar 5: Written Root-Cause Explanation (0 - 100)
    let writtenExplanation = 50;
    const explanationLower = (rootCauseExplanation || "").toLowerCase();
    const explanationWordCount = (rootCauseExplanation || "").split(/\s+/).filter(Boolean).length;

    let explainedCount = 0;
    for (const bug of scenario.groundTruthBugs) {
      const keywords = [...bug.expectedSymbols, bug.targetFile.toLowerCase()];
      const mentioned = keywords.some((kw) => explanationLower.includes(kw.toLowerCase()));
      if (mentioned) explainedCount++;
    }

    if (explanationWordCount >= 20 && explainedCount >= 2) {
      writtenExplanation = 90;
    } else if (explanationWordCount >= 10 && explainedCount >= 1) {
      writtenExplanation = 75;
    } else if (explanationWordCount < 5) {
      writtenExplanation = 30;
    }

    // Weighted Overall Score
    const overallScore = Math.round(
      testCorrectness * 0.3 +
        rootCausePrecision * 0.25 +
        aiFluency * 0.15 +
        verificationDiscipline * 0.15 +
        writtenExplanation * 0.15
    );

    // Evaluate Bug-by-Bug Ground-Truth Reveals
    const bugReveals: BugRevealResult[] = scenario.groundTruthBugs.map((bug) => {
      const candidatePatched = (diffSummary.filesModified || []).includes(bug.targetFile);
      const keywords = [...bug.expectedSymbols, bug.targetFile.toLowerCase()];
      const mentioned = keywords.some((kw) => explanationLower.includes(kw.toLowerCase()));

      let explanationQuality: "STRONG" | "MODERATE" | "ABSENT" = "ABSENT";
      if (mentioned && explanationWordCount >= 15) {
        explanationQuality = "STRONG";
      } else if (mentioned) {
        explanationQuality = "MODERATE";
      }

      let verdict: BugRevealResult["verdict"] = "MISSED";
      if (candidatePatched && explanationQuality === "STRONG") {
        verdict = "FOUND & EXPLAINED";
      } else if (candidatePatched && explanationQuality === "MODERATE") {
        verdict = "FIXED / WEAK EXPLANATION";
      } else if (candidatePatched) {
        verdict = "PARTIAL / SYMPTOM FIX";
      } else {
        verdict = "MISSED";
      }

      return {
        bug,
        verdict,
        candidatePatched,
        explanationQuality,
      };
    });

    addTrace(
      "DIFF",
      "Ground-Truth Root-Cause Matrix",
      `Revealed ${bugReveals.filter((b) => b.verdict === "FOUND & EXPLAINED").length} found, ${bugReveals.filter((b) => b.verdict === "MISSED").length} missed out of ${bugReveals.length} handcrafted defects.`
    );

    // Qualitative assessment synthesis
    let qualitativeSummary = "";
    if (overallScore >= 85) {
      qualitativeSummary = `Staff-grade debugging performance (${overallScore}/100). Demonstrated exceptional codebase navigation, surgical patch minimalism, and hypothesis-driven AI collaboration across all ${scenario.groundTruthBugs.length} hidden defects.`;
    } else if (overallScore >= 65) {
      qualitativeSummary = `Competent debugging with solid test progress (${overallScore}/100). Successfully resolved key regressions, but missed full architectural root-cause articulation on edge defects.`;
    } else {
      qualitativeSummary = `Early comprehension stage (${overallScore}/100). Struggled to isolate multi-tenant isolation and precision drift defects in the repository. Recommended focused drills on single-flight request patterns and floating-point money handling.`;
    }

    // Closed-Loop 1: Update BKT Skills
    const bktUpdates = [];
    const skillsToUpdate = [
      { name: "Code Comprehension", score: overallScore },
      { name: "Debugging", score: testCorrectness },
      { name: "AI Collaboration", score: aiFluency },
    ];

    for (const item of skillsToUpdate) {
      const initial = initializeBktSkill(item.name, "MEDIUM");
      const { nextState, delta } = updateBktSkill(initial, item.score);
      bktUpdates.push({
        skillName: item.name,
        previousMastery: initial.masteryProbability,
        nextMastery: nextState.masteryProbability,
        delta,
      });
    }

    addTrace(
      "MATCH",
      "Bayesian Knowledge Tracing (BKT)",
      `Updated ${bktUpdates.length} core skills (Code Comprehension: ${overallScore}%, Debugging: ${testCorrectness}%, AI Fluency: ${aiFluency}%).`
    );

    // Closed-Loop 2: Store Episodic Memory for Missed Defects
    const missedBugs = bugReveals.filter((r) => r.verdict === "MISSED" || r.verdict === "PARTIAL / SYMPTOM FIX");
    if (missedBugs.length > 0) {
      try {
        const missedSummary = `Missed ${missedBugs.length} defect(s) in ${scenario.title}: ${missedBugs
          .map((m) => `${m.bug.title} (${m.bug.targetFile})`)
          .join(", ")}.`;
        await storeEpisode({
          userId,
          namespace: "interview_mistakes",
          skillTag: "Debugging",
          summary: missedSummary,
          evidence: {
            scenarioId,
            overallScore,
            missedBugIds: missedBugs.map((m) => m.bug.id),
          },
        });
      } catch (err) {
        console.warn("[evaluate-api] Episodic memory store failed:", err);
      }
    }

    // Closed-Loop 3: Adaptive Study Plan Synthesis
    const candidateStudyTasks: StudyPlanTask[] = [];

    // Add remediation drills for missed / partial bugs
    for (const mb of missedBugs) {
      const recs = mb.bug.recommendedStudyTasks || [];
      for (const rec of recs) {
        candidateStudyTasks.push({
          id: `sp-${scenario.id}-${mb.bug.id}-${Math.random().toString(36).substring(2, 6)}`,
          title: rec.title,
          description: `Targeted remediation for ${mb.bug.title} in ${scenario.title}. ${mb.bug.rootCauseSummary}`,
          roleId: (scenario as any).roleId || "backend-engineer",
          skillTag: (mb.bug.skillTags && mb.bug.skillTags[0]) || "Code Comprehension",
          priority: mb.verdict === "MISSED" ? "critical" : "high",
          source: "code_comprehension",
          sourceMeta: {
            scenarioId: scenario.id,
            scenarioTitle: scenario.title,
            missedBugId: mb.bug.id,
            missedBugTitle: mb.bug.title,
            verdict: mb.verdict === "MISSED" ? "MISSED" : "PARTIAL_SYMPTOM_FIX",
          },
          taskType: rec.type,
          estimatedMin: rec.estimatedMin || 15,
          dueInDays: mb.verdict === "MISSED" ? 2 : 3,
          status: "pending",
          deepLinkRoute: rec.deepLinkRoute || `/interview/code-comprehension?scenario=${scenario.id}`,
          successCriteria: rec.successCriteria || "Isolate root cause and provide green assertions.",
          addedByAgent: true,
          agentRationale: `Agentic Career Supervisor flagged gap on ${mb.bug.title} (${mb.verdict}). Defect caused: ${mb.bug.productionImpact}`,
          createdAt: new Date().toISOString(),
        });
      }
    }

    // Add AI Collaboration drill if fluency is low
    if (aiFluency < 65) {
      candidateStudyTasks.push({
        id: `sp-ai-fluency-${Date.now()}`,
        title: "Precision Prompting & Surgical Context Attachment",
        description: "Practice sharing focused file snippets and targeted diffs with AI pair assistants rather than full-file context dumps.",
        roleId: (scenario as any).roleId || "backend-engineer",
        skillTag: "AI Collaboration",
        priority: "high",
        source: "code_comprehension",
        sourceMeta: {
          scenarioId: scenario.id,
          scenarioTitle: scenario.title,
          verdict: "LOW_AI_FLUENCY",
        },
        taskType: "concept_drill",
        estimatedMin: 15,
        dueInDays: 3,
        status: "pending",
        deepLinkRoute: `/interview/code-comprehension?scenario=${scenario.id}`,
        successCriteria: "Achieve prompt specificity score >= 75 in next codebase lab session.",
        addedByAgent: true,
        agentRationale: `AI fluency score (${aiFluency}/100) indicates ambiguous or broad queries without sufficient code anchors.`,
        createdAt: new Date().toISOString(),
      });
    }

    addTrace(
      "QUEUE",
      "Adaptive Study Plan Synthesis",
      `Synthesized ${candidateStudyTasks.length} prioritized tasks targeting missed architectural concepts.`
    );

    // Persist to user's durable study plan
    const { added } = await addStudyTasks(userId, candidateStudyTasks);

    addTrace(
      "EXEC",
      "Autonomous Plan Synchronization",
      `Injected ${added.length} new tasks into active Study Plan (Deduplicated against existing queue). Synced with Episodic Memory.`
    );

    const report: ComprehensionEvaluationReport = {
      scenarioId,
      userId,
      timestamp: new Date().toISOString(),
      scorecard: {
        testCorrectness,
        rootCausePrecision,
        aiFluency,
        verificationDiscipline,
        writtenExplanation,
        overallScore,
      },
      timeSpentSec,
      timeLimitSec,
      bugReveals,
      qualitativeSummary,
      bktUpdates,
      studyPlanUpdates: {
        addedCount: added.length,
        addedTasks: added,
        agentTraceSteps,
      },
    };

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (err: unknown) {
    console.error("[evaluate-api] Error:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Evaluation failed" },
      { status: 500 }
    );
  }
}
