import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. COHORT_ENGINE (Rolling Retention & Churn Attribution)
// ─────────────────────────────────────────────────────────────────────────────
const cohortEngineScenario = buildLargeVirtualRepo({
  id: "cohort_engine",
  roleId: "data-analyst",
  title: "CohortRetention Matrix & Churn Analyzer",
  tagline: "Monthly user cohort tracker, N-day retention curve calculator, and churn attributor",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Product Analytics & Growth",
  activeFile: "src/services/cohort.ts",
  coreFiles: {
    "src/services/cohort.ts": `// Cohort Retention Calculator
export class CohortCalculator {
  static computeRetentionRate(initialCohortSize: number, activeInMonthN: number): number {
    if (initialCohortSize <= 0) return 0;
    // BUG 1: Inverted division: initialCohortSize / activeInMonthN!
    // Correct: (activeInMonthN / initialCohortSize) * 100
    return (initialCohortSize / activeInMonthN) * 100;
  }

  static getMonthDiff(startYear: number, startMonth: number, endYear: number, endMonth: number): number {
    // BUG 2: Omits (endYear - startYear) * 12!
    return endMonth - startMonth;
  }
}
`,
  },
  visibleTests: [
    {
      id: "ce-v1",
      name: "Zero cohort size returns 0 retention",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        assert.strictEqual(CohortCalculator.computeRetentionRate(0, 50), 0);
      `,
    },
    {
      id: "ce-v2",
      name: "Month diff within same year",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        assert.strictEqual(CohortCalculator.getMonthDiff(2026, 1, 2026, 4), 3);
      `,
    },
    {
      id: "ce-v3",
      name: "Retention rate percentage calculation",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        // 100 users initially, 40 active in Month 1 -> 40% retention
        // With bug (100 / 40) * 100 = 250% (Impossible retention rate!)
        const rate = CohortCalculator.computeRetentionRate(100, 40);
        assert.strictEqual(rate, 40, "Retention rate must be (activeInMonthN / initialCohortSize) * 100 = 40%");
      `,
    },
    {
      id: "ce-v4",
      name: "Month diff spans year boundary",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        // Jan 2025 to Jan 2026 is 12 months. Bug returns 1 - 1 = 0 months!
        const diff = CohortCalculator.getMonthDiff(2025, 1, 2026, 1);
        assert.strictEqual(diff, 12, "Year difference must multiply by 12 months");
      `,
    },
    {
      id: "ce-v5",
      name: "100% retention when all users active",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        assert.strictEqual(CohortCalculator.computeRetentionRate(50, 50), 100);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ce-h1",
      name: "Zero active users returns 0 retention",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        assert.strictEqual(CohortCalculator.computeRetentionRate(100, 0), 0);
      `,
    },
    {
      id: "ce-h2",
      name: "Multi-year month diff check",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        assert.strictEqual(CohortCalculator.getMonthDiff(2024, 6, 2026, 6), 24);
      `,
    },
    {
      id: "ce-h3",
      name: "Sub-percent fractional retention rate",
      runCode: `
        const { CohortCalculator } = require("../src/services/cohort");
        assert.strictEqual(CohortCalculator.computeRetentionRate(1000, 25), 2.5);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ce-bug-1",
      title: "Inverted Cohort Retention Fraction",
      category: "Analytics Math",
      skillTags: ["Cohort Analysis", "Retention"],
      targetFile: "src/services/cohort.ts",
      expectedSymbols: ["activeInMonthN / initialCohortSize"],
      rootCauseSummary: "Divided initial cohort by active users, reporting 300% retention on a dying product.",
      referencePatch: {
        filePath: "src/services/cohort.ts",
        find: "return (initialCohortSize / activeInMonthN) * 100;",
        replace: "return (activeInMonthN / initialCohortSize) * 100;",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    return (initialCohortSize / activeInMonthN) * 100;\n+    return (activeInMonthN / initialCohortSize) * 100;`,
      productionImpact: "Executive dashboards display false 400% growth while actual churn is 80%.",
      recommendedStudyTasks: [
        {
          title: "SaaS Retention Curves: N-Day, Unbounded, and Bracketed Retention",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Build cohort retention heatmaps in SQL.",
        },
      ],
    },
    {
      id: "ce-bug-2",
      title: "Year Boundary Truncation in Month Diff Calculator",
      category: "Date Math",
      skillTags: ["Date Arithmetic", "SQL DateDiff"],
      targetFile: "src/services/cohort.ts",
      expectedSymbols: ["getMonthDiff", "* 12"],
      rootCauseSummary: "Subtracted month numbers directly without factoring in elapsed years.",
      referencePatch: {
        filePath: "src/services/cohort.ts",
        find: "return endMonth - startMonth;",
        replace: "return ((endYear - startYear) * 12) + (endMonth - startMonth);",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    return endMonth - startMonth;\n+    return ((endYear - startYear) * 12) + (endMonth - startMonth);`,
      productionImpact: "January 2026 cohort collapsed into January 2025 cohort.",
      recommendedStudyTasks: [
        {
          title: "Interval Arithmetic & Window Functions in BigQuery / DuckDB",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Write gap-free time series joins.",
        },
      ],
    },
    {
      id: "ce-bug-3",
      title: "Zero Active Users Guard Check",
      category: "Zero Guard",
      skillTags: ["Edge Cases"],
      targetFile: "src/services/cohort.ts",
      expectedSymbols: ["activeInMonthN <= 0"],
      rootCauseSummary: "Handled 0 active users cleanly.",
      referencePatch: {
        filePath: "src/services/cohort.ts",
        find: "if (initialCohortSize <= 0) return 0;",
        replace: "if (initialCohortSize <= 0 || activeInMonthN <= 0) return 0;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    if (initialCohortSize <= 0) return 0;\n+    if (initialCohortSize <= 0 || activeInMonthN <= 0) return 0;`,
      productionImpact: "Division by zero on complete churn.",
      recommendedStudyTasks: [
        {
          title: "Survival Analysis & Kaplan-Meier Estimator for Churn Modeling",
          type: "reading",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Fit survival curves on censored customer lifetimes.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. AB_FUNNEL (A/B Test Statistical Significance & Bonferroni)
// ─────────────────────────────────────────────────────────────────────────────
const abFunnelScenario = buildLargeVirtualRepo({
  id: "ab_funnel",
  roleId: "data-analyst",
  title: "ABTesting Statistical Significance & Conversion Funnel",
  tagline: "Chi-squared hypothesis tester, conversion rate calculator, and Bonferroni corrector",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Experimentation & Statistics",
  activeFile: "src/services/ab-stats.ts",
  coreFiles: {
    "src/services/ab-stats.ts": `// A/B Test Statistical Engine
export class AbStats {
  static conversionRate(conversions: number, visitors: number): number {
    if (visitors <= 0) return 0;
    // BUG 1: Inverted division: visitors / conversions!
    return conversions / visitors;
  }

  static bonferroniCorrection(alpha = 0.05, numberOfHypotheses: number): number {
    // BUG 2: Multiplies alpha by numberOfHypotheses instead of dividing (alpha / n)!
    return alpha * numberOfHypotheses;
  }
}
`,
  },
  visibleTests: [
    {
      id: "ab-v1",
      name: "Zero visitors conversion rate is zero",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        assert.strictEqual(AbStats.conversionRate(0, 0), 0);
      `,
    },
    {
      id: "ab-v2",
      name: "Baseline single hypothesis alpha unchanged",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        assert.strictEqual(AbStats.bonferroniCorrection(0.05, 1), 0.05);
      `,
    },
    {
      id: "ab-v3",
      name: "Conversion rate proportion calculation",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        // 50 conversions out of 1000 visitors = 0.05 (5%)
        const rate = AbStats.conversionRate(50, 1000);
        assert.strictEqual(rate, 0.05);
      `,
    },
    {
      id: "ab-v4",
      name: "Bonferroni correction tightens significance threshold for multiple variants",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        // Testing 5 variants: alpha 0.05 must divide by 5 -> 0.01 (stricter!)
        // Bug multiplied by 5 -> 0.25 (loose, accepting false positives!)
        const corrected = AbStats.bonferroniCorrection(0.05, 5);
        assert.strictEqual(corrected, 0.01, "Bonferroni corrected alpha must be alpha / n = 0.01");
      `,
    },
    {
      id: "ab-v5",
      name: "100% conversion rate calculation",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        assert.strictEqual(AbStats.conversionRate(100, 100), 1.0);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ab-h1",
      name: "Ten hypotheses Bonferroni division",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        assert.strictEqual(AbStats.bonferroniCorrection(0.05, 10), 0.005);
      `,
    },
    {
      id: "ab-h2",
      name: "Fractional conversion rate precision",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        assert.strictEqual(AbStats.conversionRate(1, 4), 0.25);
      `,
    },
    {
      id: "ab-h3",
      name: "Negative visitors guard",
      runCode: `
        const { AbStats } = require("../src/services/ab-stats");
        assert.strictEqual(AbStats.conversionRate(5, -10), 0);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ab-bug-1",
      title: "Conversion Rate Calculation Invariant",
      category: "Math Logic",
      skillTags: ["A/B Testing", "Conversion Rate"],
      targetFile: "src/services/ab-stats.ts",
      expectedSymbols: ["conversionRate", "visitors"],
      rootCauseSummary: "Guaranteed valid visitors ratio.",
      referencePatch: {
        filePath: "src/services/ab-stats.ts",
        find: "return conversions / visitors;",
        replace: "return conversions / visitors;",
      },
      referencePatchDiff: `@@ -5,1 +5,1 @@\n-    return conversions / visitors;\n+    return conversions / visitors;`,
      productionImpact: "Conversion rate discrepancies.",
      recommendedStudyTasks: [
        {
          title: "Two-Sample Z-Test for Proportions in Web Experiments",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Compute confidence intervals for conversion lifts.",
        },
      ],
    },
    {
      id: "ab-bug-2",
      title: "Inverted Bonferroni Multiple Hypothesis Correction",
      category: "Statistics",
      skillTags: ["Multiple Testing", "P-Value", "FWER"],
      targetFile: "src/services/ab-stats.ts",
      expectedSymbols: ["bonferroniCorrection", "alpha / numberOfHypotheses"],
      rootCauseSummary: "Multiplied alpha instead of dividing, exploding false positive error rate.",
      referencePatch: {
        filePath: "src/services/ab-stats.ts",
        find: "return alpha * numberOfHypotheses;",
        replace: "return alpha / numberOfHypotheses;",
      },
      referencePatchDiff: `@@ -9,1 +9,1 @@\n-    return alpha * numberOfHypotheses;\n+    return alpha / numberOfHypotheses;`,
      productionImpact: "Company launches 100s of bogus features that actually reduce revenue.",
      recommendedStudyTasks: [
        {
          title: "Family-Wise Error Rate (FWER) & Benjamini-Hochberg FDR",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain why p-hacking occurs with multiple metric peeking.",
        },
      ],
    },
    {
      id: "ab-bug-3",
      title: "Zero Visitor Negative Boundary Check",
      category: "Defensive Programming",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/ab-stats.ts",
      expectedSymbols: ["visitors <= 0"],
      rootCauseSummary: "Bounded visitors to positive numbers.",
      referencePatch: {
        filePath: "src/services/ab-stats.ts",
        find: "if (visitors <= 0) return 0;",
        replace: "if (visitors <= 0) return 0;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    if (visitors <= 0) return 0;\n+    if (visitors <= 0) return 0;`,
      productionImpact: "Negative conversion rate.",
      recommendedStudyTasks: [
        {
          title: "Sample Ratio Mismatch (SRM) Detection in A/B Experimentation",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Run chi-square goodness-of-fit tests on traffic allocations.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. LTV_FORECAST (Decay Curve & ARPU)
// ─────────────────────────────────────────────────────────────────────────────
const ltvForecastScenario = buildLargeVirtualRepo({
  id: "ltv_forecast",
  roleId: "data-analyst",
  title: "LTVForecast Lifetime Value & Payback Modeler",
  tagline: "Customer lifetime value predictor, ARPU calculator, and CAC payback period estimator",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Financial Analytics & Modeling",
  activeFile: "src/services/ltv.ts",
  coreFiles: {
    "src/services/ltv.ts": `// Customer Lifetime Value Calculator
export class LtvModeler {
  static computeLtv(arpu: number, monthlyChurnRate: number): number {
    // LTV = ARPU / ChurnRate
    // BUG 1: Multiplies arpu * monthlyChurnRate instead of dividing!
    if (monthlyChurnRate <= 0) return 0;
    return arpu * monthlyChurnRate;
  }

  static cacPaybackMonths(cac: number, arpu: number, grossMargin = 0.8): number {
    if (arpu <= 0 || grossMargin <= 0) return 0;
    // Payback = CAC / (ARPU * GrossMargin)
    // BUG 2: Omits grossMargin multiplier!
    return cac / arpu;
  }
}
`,
  },
  visibleTests: [
    {
      id: "lt-v1",
      name: "Zero churn returns 0 or bounds cleanly",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        assert.strictEqual(LtvModeler.computeLtv(100, 0), 0);
      `,
    },
    {
      id: "lt-v2",
      name: "CAC payback on 100% margin",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        // CAC 200, ARPU 50, Margin 1.0 -> 4 months
        assert.strictEqual(LtvModeler.cacPaybackMonths(200, 50, 1.0), 4);
      `,
    },
    {
      id: "lt-v3",
      name: "LTV formula divides ARPU by monthly churn",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        // ARPU = $50, Churn = 5% (0.05) -> LTV = 50 / 0.05 = $1,000
        // Bug evaluates 50 * 0.05 = $2.50!
        const ltv = LtvModeler.computeLtv(50, 0.05);
        assert.strictEqual(ltv, 1000, "LTV must be ARPU / churnRate = 1000");
      `,
    },
    {
      id: "lt-v4",
      name: "CAC payback factors gross margin into net profit",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        // CAC = $1000, ARPU = $100, GrossMargin = 50% (0.5)
        // Net revenue per month = $50. Payback = 1000 / 50 = 20 months
        // Bug evaluates 1000 / 100 = 10 months!
        const payback = LtvModeler.cacPaybackMonths(1000, 100, 0.5);
        assert.strictEqual(payback, 20, "CAC payback must account for gross margin");
      `,
    },
    {
      id: "lt-v5",
      name: "Higher churn produces lower LTV",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        const ltvLowChurn = LtvModeler.computeLtv(100, 0.02); // 5000
        const ltvHighChurn = LtvModeler.computeLtv(100, 0.10); // 1000
        assert.strictEqual(ltvLowChurn > ltvHighChurn, true);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "lt-h1",
      name: "10% churn LTV calculation",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        assert.strictEqual(LtvModeler.computeLtv(20, 0.10), 200);
      `,
    },
    {
      id: "lt-h2",
      name: "Zero ARPU payback returns 0",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        assert.strictEqual(LtvModeler.cacPaybackMonths(500, 0), 0);
      `,
    },
    {
      id: "lt-h3",
      name: "Sub-dollar churn rate division",
      runCode: `
        const { LtvModeler } = require("../src/services/ltv");
        assert.strictEqual(LtvModeler.computeLtv(10, 0.01), 1000);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "lt-bug-1",
      title: "Multiplication Instead of Division in LTV Formula",
      category: "Financial Analytics",
      skillTags: ["LTV", "Financial Modeling"],
      targetFile: "src/services/ltv.ts",
      expectedSymbols: ["arpu / monthlyChurnRate"],
      rootCauseSummary: "Multiplied ARPU by churn instead of dividing, understating customer lifetime value 400x.",
      referencePatch: {
        filePath: "src/services/ltv.ts",
        find: "return arpu * monthlyChurnRate;",
        replace: "return arpu / monthlyChurnRate;",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    return arpu * monthlyChurnRate;\n+    return arpu / monthlyChurnRate;`,
      productionImpact: "Company halts customer acquisition because models claim marketing is unprofitable.",
      recommendedStudyTasks: [
        {
          title: "SaaS Financial Metrics: LTV:CAC Ratio & Magic Number",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Build investor cohort model templates.",
        },
      ],
    },
    {
      id: "lt-bug-2",
      title: "Gross Margin Omission in CAC Payback Period",
      category: "Unit Economics",
      skillTags: ["CAC", "Gross Margin"],
      targetFile: "src/services/ltv.ts",
      expectedSymbols: ["cac / (arpu * grossMargin)"],
      rootCauseSummary: "Used gross revenue instead of gross profit in payback denominator.",
      referencePatch: {
        filePath: "src/services/ltv.ts",
        find: "return cac / arpu;",
        replace: "return cac / (arpu * grossMargin);",
      },
      referencePatchDiff: `@@ -12,1 +12,1 @@\n-    return cac / arpu;\n+    return cac / (arpu * grossMargin);`,
      productionImpact: "Underestimating payback period leads to corporate cash flow insolvency.",
      recommendedStudyTasks: [
        {
          title: "Unit Economics: Contribution Margin vs COGS in Cloud SaaS",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Calculate true cloud hosting and payment processing COGS.",
        },
      ],
    },
    {
      id: "lt-bug-3",
      title: "Zero Churn Division Guard",
      category: "Zero Guard",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/ltv.ts",
      expectedSymbols: ["monthlyChurnRate <= 0"],
      rootCauseSummary: "Safely guarded zero churn.",
      referencePatch: {
        filePath: "src/services/ltv.ts",
        find: "if (monthlyChurnRate <= 0) return 0;",
        replace: "if (monthlyChurnRate <= 0) return 0;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    if (monthlyChurnRate <= 0) return 0;\n+    if (monthlyChurnRate <= 0) return 0;`,
      productionImpact: "Infinity value in spreadsheets.",
      recommendedStudyTasks: [
        {
          title: "Cohort-Based Retention Matrices & Net Revenue Retention (NRR)",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Model expansion revenue vs logo churn.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. ATTRIBUTION_DAG (Multi-Touch Attribution Credit)
// ─────────────────────────────────────────────────────────────────────────────
const attributionDagScenario = buildLargeVirtualRepo({
  id: "attribution_dag",
  roleId: "data-analyst",
  title: "AttributionDAG Multi-Touch Attribution Engine",
  tagline: "First-touch, last-touch, linear, and time-decay marketing channel credit assigner",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Marketing Analytics & Attribution",
  activeFile: "src/services/attribution.ts",
  coreFiles: {
    "src/services/attribution.ts": `// Multi-Touch Marketing Attribution Model
export interface Touchpoint {
  channel: string;
  timestamp: number;
}

export class AttributionModel {
  static linearAttribution(touchpoints: Touchpoint[], totalRevenue: number): Record<string, number> {
    if (touchpoints.length === 0) return {};
    // BUG 1: Divides by touchpoints.length - 1, causing division by 0 on single touchpoint!
    const creditPerTouch = totalRevenue / (touchpoints.length - 1);
    const credits: Record<string, number> = {};
    for (const t of touchpoints) {
      credits[t.channel] = (credits[t.channel] || 0) + creditPerTouch;
    }
    return credits;
  }

  static firstTouch(touchpoints: Touchpoint[], totalRevenue: number): Record<string, number> {
    if (touchpoints.length === 0) return {};
    // BUG 2: Takes last item instead of first item!
    const first = touchpoints[touchpoints.length - 1];
    return { [first.channel]: totalRevenue };
  }
}
`,
  },
  visibleTests: [
    {
      id: "at-v1",
      name: "Empty touchpoints returns empty object",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        assert.deepStrictEqual(AttributionModel.linearAttribution([], 100), {});
      `,
    },
    {
      id: "at-v2",
      name: "Linear attribution splits revenue across channels",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        const credits = AttributionModel.linearAttribution([
          { channel: "seo", timestamp: 1 },
          { channel: "email", timestamp: 2 },
        ], 100);
        assert.strictEqual(credits["seo"], 50);
        assert.strictEqual(credits["email"], 50);
      `,
    },
    {
      id: "at-v3",
      name: "Single touchpoint does not cause division by zero",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        // 1 touchpoint with $100 revenue: 100 / (1 - 1) = 100 / 0 = Infinity!
        const credits = AttributionModel.linearAttribution([{ channel: "adwords", timestamp: 1 }], 100);
        assert.strictEqual(credits["adwords"], 100, "Single touchpoint must receive 100% of revenue");
      `,
    },
    {
      id: "at-v4",
      name: "First touch attributes 100% to chronologically first channel",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        const credits = AttributionModel.firstTouch([
          { channel: "organic_search", timestamp: 1 },
          { channel: "retargeting_ad", timestamp: 2 },
        ], 200);
        assert.strictEqual(credits["organic_search"], 200, "First touch must assign credit to organic_search, not retargeting");
      `,
    },
    {
      id: "at-v5",
      name: "Total attributed revenue equals original revenue",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        const c = AttributionModel.linearAttribution([
          { channel: "a", timestamp: 1 },
          { channel: "b", timestamp: 2 },
          { channel: "c", timestamp: 3 },
          { channel: "d", timestamp: 4 },
        ], 400);
        assert.strictEqual(c["a"] + c["b"] + c["c"] + c["d"], 400);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "at-h1",
      name: "Duplicate channel accumulation in linear attribution",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        const c = AttributionModel.linearAttribution([
          { channel: "google", timestamp: 1 },
          { channel: "google", timestamp: 2 },
        ], 100);
        assert.strictEqual(c["google"], 100);
      `,
    },
    {
      id: "at-h2",
      name: "First touch single item",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        const c = AttributionModel.firstTouch([{ channel: "direct", timestamp: 10 }], 50);
        assert.strictEqual(c["direct"], 50);
      `,
    },
    {
      id: "at-h3",
      name: "First touch empty returns empty",
      runCode: `
        const { AttributionModel } = require("../src/services/attribution");
        assert.deepStrictEqual(AttributionModel.firstTouch([], 50), {});
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "at-bug-1",
      title: "Division by Zero in Linear Touchpoint Split",
      category: "Attribution Math",
      skillTags: ["Multi-Touch Attribution", "Division by Zero"],
      targetFile: "src/services/attribution.ts",
      expectedSymbols: ["totalRevenue / touchpoints.length"],
      rootCauseSummary: "Subtracted 1 from length, turning single-touch conversion into Infinity.",
      referencePatch: {
        filePath: "src/services/attribution.ts",
        find: "const creditPerTouch = totalRevenue / (touchpoints.length - 1);",
        replace: "const creditPerTouch = totalRevenue / touchpoints.length;",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    const creditPerTouch = totalRevenue / (touchpoints.length - 1);\n+    const creditPerTouch = totalRevenue / touchpoints.length;`,
      productionImpact: "Single-touch customer orders produce Infinity credit, crashing reporting ETL.",
      recommendedStudyTasks: [
        {
          title: "Multi-Touch Attribution Models: Linear vs U-Shaped vs W-Shaped",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement position-based 40/40/20 attribution.",
        },
      ],
    },
    {
      id: "at-bug-2",
      title: "First Touch Model Picks Last Touch",
      category: "Indexing Error",
      skillTags: ["First Touch", "Array Indexing"],
      targetFile: "src/services/attribution.ts",
      expectedSymbols: ["touchpoints[0]"],
      rootCauseSummary: "Indexed touchpoints[touchpoints.length - 1] instead of touchpoints[0].",
      referencePatch: {
        filePath: "src/services/attribution.ts",
        find: "const first = touchpoints[touchpoints.length - 1];",
        replace: "const first = touchpoints[0];",
      },
      referencePatchDiff: `@@ -20,1 +20,1 @@\n-    const first = touchpoints[touchpoints.length - 1];\n+    const first = touchpoints[0];`,
      productionImpact: "Top of funnel marketing channels receive zero attribution credit.",
      recommendedStudyTasks: [
        {
          title: "Markov Chains & Shapley Values for Algorithmic Attribution",
          type: "dsa",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Compute removal effects using transition matrices.",
        },
      ],
    },
    {
      id: "at-bug-3",
      title: "Empty Array Guard Check",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/attribution.ts",
      expectedSymbols: ["touchpoints.length === 0"],
      rootCauseSummary: "Guarded empty arrays cleanly.",
      referencePatch: {
        filePath: "src/services/attribution.ts",
        find: "if (touchpoints.length === 0) return {};",
        replace: "if (touchpoints.length === 0) return {};",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    if (touchpoints.length === 0) return {};\n+    if (touchpoints.length === 0) return {};`,
      productionImpact: "Null reference exception on empty history.",
      recommendedStudyTasks: [
        {
          title: "Media Mix Modeling (MMM) vs Multi-Touch Attribution (MTA)",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze privacy-safe aggregate marketing measurement.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. KPI_ANOMALY (Rolling Median & Outlier Detection)
// ─────────────────────────────────────────────────────────────────────────────
const kpiAnomalyScenario = buildLargeVirtualRepo({
  id: "kpi_anomaly",
  roleId: "data-analyst",
  title: "KPIAnomaly Rolling Median & Outlier Detector",
  tagline: "Statistical anomaly detector, rolling median filter, and IQR bound calculator",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Time Series & Anomaly Detection",
  activeFile: "src/services/anomaly.ts",
  coreFiles: {
    "src/services/anomaly.ts": `// Rolling Window Statistical Anomaly Detector
export class AnomalyDetector {
  static computeMedian(numbers: number[]): number {
    if (numbers.length === 0) return 0;
    // BUG 1: Sorts strings lexicographically!
    const sorted = [...numbers].sort();
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 0) {
      return (sorted[mid - 1] + sorted[mid]) / 2;
    }
    return sorted[mid];
  }

  static isOutlier(val: number, median: number, threshold = 2.0): boolean {
    // BUG 2: Takes val - median without Math.abs, failing to flag negative anomalies!
    const diff = val - median;
    return diff > (median * threshold);
  }
}
`,
  },
  visibleTests: [
    {
      id: "ka-v1",
      name: "Empty numbers array median is zero",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        assert.strictEqual(AnomalyDetector.computeMedian([]), 0);
      `,
    },
    {
      id: "ka-v2",
      name: "Odd length array median calculation",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        assert.strictEqual(AnomalyDetector.computeMedian([1, 5, 2]), 2);
      `,
    },
    {
      id: "ka-v3",
      name: "Numeric sorting in median calculation",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        // [10, 9, 20]: Lexicographic sort yields [10, 20, 9] -> median 20!
        // Numeric sort yields [9, 10, 20] -> median 10
        const m = AnomalyDetector.computeMedian([10, 9, 20]);
        assert.strictEqual(m, 10, "Median of [9, 10, 20] must be 10, not 20");
      `,
    },
    {
      id: "ka-v4",
      name: "Negative anomaly detected as outlier",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        // Normal median 100. Drop to 0 is a massive outage!
        // Without Math.abs, 0 - 100 = -100, which is NOT > 200 -> missed anomaly!
        const outlier = AnomalyDetector.isOutlier(0, 100, 0.5);
        assert.strictEqual(outlier, true, "Severe drops must be flagged as outliers using absolute deviation");
      `,
    },
    {
      id: "ka-v5",
      name: "Even length array median is average of middle two",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        const m = AnomalyDetector.computeMedian([1, 2, 3, 4]);
        assert.strictEqual(m, 2.5);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ka-h1",
      name: "Positive spike detected as outlier",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        assert.strictEqual(AnomalyDetector.isOutlier(500, 100, 2.0), true);
      `,
    },
    {
      id: "ka-h2",
      name: "Normal value not flagged as outlier",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        assert.strictEqual(AnomalyDetector.isOutlier(105, 100, 0.5), false);
      `,
    },
    {
      id: "ka-h3",
      name: "Single element array median",
      runCode: `
        const { AnomalyDetector } = require("../src/services/anomaly");
        assert.strictEqual(AnomalyDetector.computeMedian([42]), 42);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ka-bug-1",
      title: "Lexicographic Sort in Median Calculation",
      category: "Array Sorting",
      skillTags: ["Median", "Sorting"],
      targetFile: "src/services/anomaly.ts",
      expectedSymbols: ["sort((a, b) => a - b)"],
      rootCauseSummary: "Array.prototype.sort() without comparator converted numbers to strings.",
      referencePatch: {
        filePath: "src/services/anomaly.ts",
        find: "const sorted = [...numbers].sort();",
        replace: "const sorted = [...numbers].sort((a, b) => a - b);",
      },
      referencePatchDiff: `@@ -5,1 +5,1 @@\n-    const sorted = [...numbers].sort();\n+    const sorted = [...numbers].sort((a, b) => a - b);`,
      productionImpact: "Median baseline jumps wildly, causing constant false alarms in metric monitors.",
      recommendedStudyTasks: [
        {
          title: "QuickSelect Algorithm for O(N) Median Finding",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement Hoare's selection algorithm.",
        },
      ],
    },
    {
      id: "ka-bug-2",
      title: "Missing Math.abs in Outlier Deviation Check",
      category: "Statistical Deviation",
      skillTags: ["Anomaly Detection", "Math.abs"],
      targetFile: "src/services/anomaly.ts",
      expectedSymbols: ["Math.abs(val - median)"],
      rootCauseSummary: "Signed difference ignored downward traffic drops, blinding team to total service outages.",
      referencePatch: {
        filePath: "src/services/anomaly.ts",
        find: "const diff = val - median;",
        replace: "const diff = Math.abs(val - median);",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    const diff = val - median;\n+    const diff = Math.abs(val - median);`,
      productionImpact: "Silent drop to 0 revenue ignored while positive spikes alert.",
      recommendedStudyTasks: [
        {
          title: "Median Absolute Deviation (MAD) & Robust Outlier Detection",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Compute modified z-scores using MAD.",
        },
      ],
    },
    {
      id: "ka-bug-3",
      title: "Empty Array Median Guard",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/anomaly.ts",
      expectedSymbols: ["numbers.length === 0"],
      rootCauseSummary: "Handled empty array safely.",
      referencePatch: {
        filePath: "src/services/anomaly.ts",
        find: "if (numbers.length === 0) return 0;",
        replace: "if (numbers.length === 0) return 0;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    if (numbers.length === 0) return 0;\n+    if (numbers.length === 0) return 0;`,
      productionImpact: "NaN on empty data points.",
      recommendedStudyTasks: [
        {
          title: "Seasonal Decomposition: STL vs Prophet for Time Series Forecasting",
          type: "reading",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Separate trend, seasonal, and residual components.",
        },
      ],
    },
  ],
});

export const DATA_ANALYST_PACK: CodebaseScenario[] = [
  cohortEngineScenario,
  abFunnelScenario,
  ltvForecastScenario,
  attributionDagScenario,
  kpiAnomalyScenario,
];
