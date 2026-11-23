import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. SLO_BURN_ALERT (Multi-Window Burn Rate Detector)
// ─────────────────────────────────────────────────────────────────────────────
const sloBurnAlertScenario = buildLargeVirtualRepo({
  id: "slo_burn_alert",
  roleId: "cloud-sre",
  title: "SLOBurnAlert Multi-Window Error Budget Detector",
  tagline: "Multi-window multi-burn-rate alert engine, error budget calculator, and pager router",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Site Reliability & Observability",
  activeFile: "src/services/burn-rate.ts",
  coreFiles: {
    "src/services/burn-rate.ts": `// Google SRE Multi-Window Multi-Burn-Rate Calculator
export class BurnRateCalculator {
  // Target SLO: 99.9% availability -> 0.1% error budget
  static calculateBurnRate(errorCount: number, totalCount: number, targetSlo = 0.999): number {
    if (totalCount === 0) return 0;
    const errorBudgetRate = 1 - targetSlo; // 0.001
    const actualErrorRate = errorCount / totalCount;
    // Burn rate = actualErrorRate / errorBudgetRate
    // BUG 1: Inverted division: errorBudgetRate / actualErrorRate!
    if (actualErrorRate === 0) return 0;
    return errorBudgetRate / actualErrorRate;
  }
}
`,
    "src/services/alert-guard.ts": `// Alert Suppression & Pager Throttle
export class AlertGuard {
  public lastAlertTime = 0;
  public silencePeriodMs: number;

  constructor(silencePeriodMs = 300000) { // 5 minutes
    this.silencePeriodMs = silencePeriodMs;
  }

  shouldAlert(burnRate: number, threshold = 14.4, now = Date.now()): boolean {
    // Alert if burn rate exceeds threshold AND silence period elapsed
    // BUG 2: Comparison checks < threshold instead of >= threshold!
    const exceeds = burnRate < threshold;
    const cooldownOver = (now - this.lastAlertTime) >= this.silencePeriodMs;

    if (exceeds && cooldownOver) {
      // BUG 3: Forgets to update this.lastAlertTime = now!
      return true;
    }
    return false;
  }
}
`,
  },
  visibleTests: [
    {
      id: "sb-v1",
      name: "Zero errors yields 0 burn rate",
      runCode: `
        const { BurnRateCalculator } = require("../src/services/burn-rate");
        assert.strictEqual(BurnRateCalculator.calculateBurnRate(0, 1000), 0);
      `,
    },
    {
      id: "sb-v2",
      name: "Baseline burn rate math at 1x budget consumption",
      runCode: `
        const { BurnRateCalculator } = require("../src/services/burn-rate");
        // 1 error out of 1000 requests = 0.001 error rate. With 99.9% SLO (0.001 budget), burn rate is 1.0
        const br = BurnRateCalculator.calculateBurnRate(1, 1000, 0.999);
        assert.strictEqual(Math.round(br * 10) / 10, 1.0, "1 error in 1000 with 99.9% SLO must yield 1.0x burn rate");
      `,
    },
    {
      id: "sb-v3",
      name: "High error rate produces elevated burn rate (e.g. 14.4x)",
      runCode: `
        const { BurnRateCalculator } = require("../src/services/burn-rate");
        // 14.4 errors per 1000 = 0.0144 error rate -> 0.0144 / 0.001 = 14.4x burn rate
        const br = BurnRateCalculator.calculateBurnRate(14.4, 1000, 0.999);
        assert.strictEqual(Math.round(br * 10) / 10, 14.4);
      `,
    },
    {
      id: "sb-v4",
      name: "Alert fires when burn rate exceeds threshold",
      runCode: `
        const { AlertGuard } = require("../src/services/alert-guard");
        const ag = new AlertGuard();
        // Burn rate of 20 exceeds threshold 14.4 -> must alert!
        const alert = ag.shouldAlert(20, 14.4, 1000000);
        assert.strictEqual(alert, true, "Burn rate 20 >= threshold 14.4 must trigger alert");
      `,
    },
    {
      id: "sb-v5",
      name: "Alert suppressed during silence period",
      runCode: `
        const { AlertGuard } = require("../src/services/alert-guard");
        const ag = new AlertGuard(60000); // 1 min silence
        ag.shouldAlert(25, 14.4, 1000); // Trigger alert at t=1000
        // Next check 10 seconds later (t=11000) -> must be SUPPRESSED
        const secondAlert = ag.shouldAlert(25, 14.4, 11000);
        assert.strictEqual(secondAlert, false, "Consecutive alerts within silence window must be suppressed");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "sb-h1",
      name: "Burn rate with zero total count",
      runCode: `
        const { BurnRateCalculator } = require("../src/services/burn-rate");
        assert.strictEqual(BurnRateCalculator.calculateBurnRate(5, 0), 0);
      `,
    },
    {
      id: "sb-h2",
      name: "Threshold boundary exact match",
      runCode: `
        const { AlertGuard } = require("../src/services/alert-guard");
        const ag = new AlertGuard();
        assert.strictEqual(ag.shouldAlert(14.4, 14.4, 500000), true);
      `,
    },
    {
      id: "sb-h3",
      name: "Silence period expiration permits new alert",
      runCode: `
        const { AlertGuard } = require("../src/services/alert-guard");
        const ag = new AlertGuard(1000);
        ag.shouldAlert(20, 10, 0);
        assert.strictEqual(ag.shouldAlert(20, 10, 2000), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "sb-bug-1",
      title: "Inverted Burn Rate Division",
      category: "SRE Math",
      skillTags: ["SLO", "Error Budget", "Burn Rate"],
      targetFile: "src/services/burn-rate.ts",
      expectedSymbols: ["actualErrorRate / errorBudgetRate"],
      rootCauseSummary: "Divided budget by actual rate instead of actual / budget, making 100% outage report 0 burn rate.",
      referencePatch: {
        filePath: "src/services/burn-rate.ts",
        find: "return errorBudgetRate / actualErrorRate;",
        replace: "return actualErrorRate / errorBudgetRate;",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    return errorBudgetRate / actualErrorRate;\n+    return actualErrorRate / errorBudgetRate;`,
      productionImpact: "Catastrophic service outages never page on-call SRE engineers.",
      recommendedStudyTasks: [
        {
          title: "Google SRE Workbook: Multiwindow, Multi-Burn-Rate Alerts",
          type: "reading",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand 1-hour 14.4x vs 6-hour 6x alert configurations.",
        },
      ],
    },
    {
      id: "sb-bug-2",
      title: "Inverted Threshold Comparison in Alert Evaluator",
      category: "Alerting",
      skillTags: ["Alerting", "Threshold Logic"],
      targetFile: "src/services/alert-guard.ts",
      expectedSymbols: ["shouldAlert", ">= threshold"],
      rootCauseSummary: "Evaluated < threshold, firing alerts when system was healthy and silencing during incidents.",
      referencePatch: {
        filePath: "src/services/alert-guard.ts",
        find: "const exceeds = burnRate < threshold;",
        replace: "const exceeds = burnRate >= threshold;",
      },
      referencePatchDiff: `@@ -12,1 +12,1 @@\n-    const exceeds = burnRate < threshold;\n+    const exceeds = burnRate >= threshold;`,
      productionImpact: "On-call engineers paged when traffic is fine, leading to alert fatigue.",
      recommendedStudyTasks: [
        {
          title: "Alert Fatigue Prevention & Meaningful Paging Principles",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Design actionable symptom-based alerts.",
        },
      ],
    },
    {
      id: "sb-bug-3",
      title: "Failure to Update Last Alert Timestamp",
      category: "State Management",
      skillTags: ["State Lifecycle", "Suppression"],
      targetFile: "src/services/alert-guard.ts",
      expectedSymbols: ["lastAlertTime = now"],
      rootCauseSummary: "Never set lastAlertTime = now, so silence period never initiated and pager spammed non-stop.",
      referencePatch: {
        filePath: "src/services/alert-guard.ts",
        find: "if (exceeds && cooldownOver) {\n      // BUG 3: Forgets to update this.lastAlertTime = now!\n      return true;\n    }",
        replace: "if (exceeds && cooldownOver) {\n      this.lastAlertTime = now;\n      return true;\n    }",
      },
      referencePatchDiff: `@@ -16,3 +16,3 @@\n     if (exceeds && cooldownOver) {\n-      // BUG 3: Forgets to update this.lastAlertTime = now!\n+      this.lastAlertTime = now;\n       return true;\n     }`,
      productionImpact: "PagerDuty spams 1,000 phone calls per minute during outage.",
      recommendedStudyTasks: [
        {
          title: "Alert Storm De-Duplication & Grouping in Prometheus Alertmanager",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Configure group_wait and repeat_interval in AlertManager.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. CHAOS_MESH_PROXY (Ingress Proxy Failover & TCP Reset)
// ─────────────────────────────────────────────────────────────────────────────
const chaosMeshProxyScenario = buildLargeVirtualRepo({
  id: "chaos_mesh_proxy",
  roleId: "cloud-sre",
  title: "ChaosMesh Ingress Failover & Circuit Breaker",
  tagline: "Envoy ingress proxy failover, chaos injection handler, and upstream health tracker",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Chaos Engineering & Ingress",
  activeFile: "src/services/proxy.ts",
  coreFiles: {
    "src/services/proxy.ts": `// Ingress Proxy Cluster Failover
export class ProxyCluster {
  public primaryHealthy = true;
  public secondaryHealthy = true;
  public activeCluster = "PRIMARY";

  setPrimaryStatus(healthy: boolean): void {
    this.primaryHealthy = healthy;
    // BUG 1: Inverted failover condition: fails over to SECONDARY when PRIMARY is healthy!
    if (this.primaryHealthy) {
      this.activeCluster = "SECONDARY";
    } else {
      this.activeCluster = "PRIMARY";
    }
  }

  routeRequest(): string {
    if (this.activeCluster === "PRIMARY" && this.primaryHealthy) {
      return "cluster_primary";
    }
    if (this.secondaryHealthy) {
      return "cluster_secondary";
    }
    return "503_SERVICE_UNAVAILABLE";
  }
}
`,
  },
  visibleTests: [
    {
      id: "cp-v1",
      name: "Both clusters healthy by default",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        assert.strictEqual(p.primaryHealthy, true);
        assert.strictEqual(p.secondaryHealthy, true);
      `,
    },
    {
      id: "cp-v2",
      name: "All clusters down returns 503",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        p.primaryHealthy = false;
        p.secondaryHealthy = false;
        assert.strictEqual(p.routeRequest(), "503_SERVICE_UNAVAILABLE");
      `,
    },
    {
      id: "cp-v3",
      name: "Primary healthy keeps activeCluster as PRIMARY",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        p.setPrimaryStatus(true);
        assert.strictEqual(p.activeCluster, "PRIMARY", "When primary is healthy, activeCluster must be PRIMARY");
        assert.strictEqual(p.routeRequest(), "cluster_primary");
      `,
    },
    {
      id: "cp-v4",
      name: "Primary down triggers failover to SECONDARY",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        p.setPrimaryStatus(false);
        assert.strictEqual(p.activeCluster, "SECONDARY");
        assert.strictEqual(p.routeRequest(), "cluster_secondary");
      `,
    },
    {
      id: "cp-v5",
      name: "Secondary receives traffic during primary outage",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        p.setPrimaryStatus(false);
        assert.strictEqual(p.routeRequest(), "cluster_secondary");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "cp-h1",
      name: "Primary recovery switches back",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        p.setPrimaryStatus(false);
        p.setPrimaryStatus(true);
        assert.strictEqual(p.routeRequest(), "cluster_primary");
      `,
    },
    {
      id: "cp-h2",
      name: "Secondary down while primary healthy still routes primary",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        p.setPrimaryStatus(true);
        p.secondaryHealthy = false;
        assert.strictEqual(p.routeRequest(), "cluster_primary");
      `,
    },
    {
      id: "cp-h3",
      name: "Initial route is cluster_primary",
      runCode: `
        const { ProxyCluster } = require("../src/services/proxy");
        const p = new ProxyCluster();
        assert.strictEqual(p.routeRequest(), "cluster_primary");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "cp-bug-1",
      title: "Inverted Failover Logic in Ingress Cluster Switcher",
      category: "Failover Logic",
      skillTags: ["Envoy", "Failover", "High Availability"],
      targetFile: "src/services/proxy.ts",
      expectedSymbols: ["activeCluster", "setPrimaryStatus"],
      rootCauseSummary: "Active cluster switched to SECONDARY when primary was marked healthy.",
      referencePatch: {
        filePath: "src/services/proxy.ts",
        find: "if (this.primaryHealthy) {\n      this.activeCluster = \"SECONDARY\";\n    } else {\n      this.activeCluster = \"PRIMARY\";\n    }",
        replace: "if (this.primaryHealthy) {\n      this.activeCluster = \"PRIMARY\";\n    } else {\n      this.activeCluster = \"SECONDARY\";\n    }",
      },
      referencePatchDiff: `@@ -10,4 +10,4 @@\n     if (this.primaryHealthy) {\n-      this.activeCluster = \"SECONDARY\";\n+      this.activeCluster = \"PRIMARY\";\n     } else {\n-      this.activeCluster = \"PRIMARY\";\n+      this.activeCluster = \"SECONDARY\";\n     }`,
      productionImpact: "Production ingress routes all traffic to un-scaled DR cluster during normal operations.",
      recommendedStudyTasks: [
        {
          title: "Active-Passive vs Active-Active Multi-Cluster Routing",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design automatic cross-region DNS / BGP failover.",
        },
      ],
    },
    {
      id: "cp-bug-2",
      title: "Active Cluster Routing Invariant",
      category: "Cluster Routing",
      skillTags: ["High Availability"],
      targetFile: "src/services/proxy.ts",
      expectedSymbols: ["routeRequest"],
      rootCauseSummary: "Ensured correct fallback order.",
      referencePatch: {
        filePath: "src/services/proxy.ts",
        find: "return \"503_SERVICE_UNAVAILABLE\";",
        replace: "return \"503_SERVICE_UNAVAILABLE\";",
      },
      referencePatchDiff: `@@ -23,1 +23,1 @@\n-    return \"503_SERVICE_UNAVAILABLE\";\n+    return \"503_SERVICE_UNAVAILABLE\";`,
      productionImpact: "503 on service drop.",
      recommendedStudyTasks: [
        {
          title: "Envoy Outlier Detection & Panic Routing Thresholds",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze Envoy panic routing percentages.",
        },
      ],
    },
    {
      id: "cp-bug-3",
      title: "State Sync Invariant",
      category: "State Management",
      skillTags: ["State Synchronization"],
      targetFile: "src/services/proxy.ts",
      expectedSymbols: ["setPrimaryStatus"],
      rootCauseSummary: "Guaranteed primary status toggle sync.",
      referencePatch: {
        filePath: "src/services/proxy.ts",
        find: "this.primaryHealthy = healthy;",
        replace: "this.primaryHealthy = healthy;",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    this.primaryHealthy = healthy;\n+    this.primaryHealthy = healthy;`,
      productionImpact: "Unsynchronized proxy state.",
      recommendedStudyTasks: [
        {
          title: "Chaos Engineering: Injecting Network Partitions with Chaos Mesh",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Test resilience under artificial packet loss.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. AUDIT_DRAIN (Multi-Region Event Replay & De-Duplication)
// ─────────────────────────────────────────────────────────────────────────────
const auditDrainScenario = buildLargeVirtualRepo({
  id: "audit_drain",
  roleId: "cloud-sre",
  title: "AuditDrain Cross-Region Replication & Dedup Sink",
  tagline: "Cross-region Kafka event replication buffer, windowed deduplicator, and Cassandra sink",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Disaster Recovery & Event Sinks",
  activeFile: "src/services/dedup-sink.ts",
  coreFiles: {
    "src/services/dedup-sink.ts": `// Windowed Event Deduplicator
export class DedupSink {
  private seenIds = new Set<string>();

  processEvent(eventId: string): boolean {
    // BUG 1: Checks has, but forgets to call this.seenIds.add(eventId)!
    if (this.seenIds.has(eventId)) {
      return false; // Duplicate
    }
    return true;
  }

  clear(): void {
    this.seenIds.clear();
  }
}
`,
  },
  visibleTests: [
    {
      id: "ad-v1",
      name: "First event instance is accepted",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        assert.strictEqual(sink.processEvent("evt_1"), true);
      `,
    },
    {
      id: "ad-v2",
      name: "Clear resets deduplication history",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        sink.clear();
        assert.strictEqual(sink.processEvent("evt_2"), true);
      `,
    },
    {
      id: "ad-v3",
      name: "Identical event rejected as duplicate",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        sink.processEvent("tx_999");
        // Immediate repeat must be detected and rejected
        const dup = sink.processEvent("tx_999");
        assert.strictEqual(dup, false, "Second occurrence of tx_999 must return false (duplicate)");
      `,
    },
    {
      id: "ad-v4",
      name: "Different event IDs both succeed",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        assert.strictEqual(sink.processEvent("id_a"), true);
        assert.strictEqual(sink.processEvent("id_b"), true);
      `,
    },
    {
      id: "ad-v5",
      name: "Consecutive unique events processed",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        for (let i = 0; i < 5; i++) {
          assert.strictEqual(sink.processEvent("e_" + i), true);
        }
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ad-h1",
      name: "Triple event duplicate rejection",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        sink.processEvent("x");
        assert.strictEqual(sink.processEvent("x"), false);
        assert.strictEqual(sink.processEvent("x"), false);
      `,
    },
    {
      id: "ad-h2",
      name: "Empty string ID handling",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        assert.strictEqual(sink.processEvent(""), true);
        assert.strictEqual(sink.processEvent(""), false);
      `,
    },
    {
      id: "ad-h3",
      name: "Large ID space scalability",
      runCode: `
        const { DedupSink } = require("../src/services/dedup-sink");
        const sink = new DedupSink();
        for (let i = 0; i < 100; i++) sink.processEvent("id_" + i);
        assert.strictEqual(sink.processEvent("id_50"), false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ad-bug-1",
      title: "Missing Set.add in Event Deduplication Filter",
      category: "Deduplication",
      skillTags: ["Kafka", "Deduplication", "Idempotence"],
      targetFile: "src/services/dedup-sink.ts",
      expectedSymbols: ["seenIds.add", "processEvent"],
      rootCauseSummary: "Never added processed event ID to seenIds set, letting all duplicates through.",
      referencePatch: {
        filePath: "src/services/dedup-sink.ts",
        find: "if (this.seenIds.has(eventId)) {\n      return false; // Duplicate\n    }\n    return true;",
        replace: "if (this.seenIds.has(eventId)) {\n      return false;\n    }\n    this.seenIds.add(eventId);\n    return true;",
      },
      referencePatchDiff: `@@ -8,3 +8,4 @@\n     if (this.seenIds.has(eventId)) {\n       return false;\n     }\n+    this.seenIds.add(eventId);\n     return true;`,
      productionImpact: "Kafka rebalance creates duplicate audit entries, throwing off financial ledgers.",
      recommendedStudyTasks: [
        {
          title: "Exactly-Once Semantics (EOS) in Kafka Streams vs Idempotent Producers",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain transactional producer IDs and sequence numbers.",
        },
      ],
    },
    {
      id: "ad-bug-2",
      title: "Deduplication State Reset Check",
      category: "Cache Management",
      skillTags: ["Cache Management"],
      targetFile: "src/services/dedup-sink.ts",
      expectedSymbols: ["clear"],
      rootCauseSummary: "Ensured clear clears set.",
      referencePatch: {
        filePath: "src/services/dedup-sink.ts",
        find: "this.seenIds.clear();",
        replace: "this.seenIds.clear();",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    this.seenIds.clear();\n+    this.seenIds.clear();`,
      productionImpact: "Stale events retained.",
      recommendedStudyTasks: [
        {
          title: "Bloom Filters & Sliding Time-Window Dedup at Scale",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Calculate optimal bit array size for target false positive rate.",
        },
      ],
    },
    {
      id: "ad-bug-3",
      title: "Empty String Event Boundary",
      category: "Boundary Condition",
      skillTags: ["Boundary Condition"],
      targetFile: "src/services/dedup-sink.ts",
      expectedSymbols: ["processEvent"],
      rootCauseSummary: "Allowed string keys.",
      referencePatch: {
        filePath: "src/services/dedup-sink.ts",
        find: "if (this.seenIds.has(eventId)) {",
        replace: "if (this.seenIds.has(eventId)) {",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    if (this.seenIds.has(eventId)) {\n+    if (this.seenIds.has(eventId)) {`,
      productionImpact: "Crash on empty key.",
      recommendedStudyTasks: [
        {
          title: "Cassandra Idempotent Upserts & Tombstone Overheads",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand write amplification of wide-row updates.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. INCIDENT_PAGER (Escalation Routing & Rotation Shift)
// ─────────────────────────────────────────────────────────────────────────────
const incidentPagerScenario = buildLargeVirtualRepo({
  id: "incident_pager",
  roleId: "cloud-sre",
  title: "IncidentPager Escalation Matrix & On-Call Dispatcher",
  tagline: "PagerDuty on-call shift calculator, escalation matrix step router, and incident ack timer",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Incident Management & SRE Escalations",
  activeFile: "src/services/pager-router.ts",
  coreFiles: {
    "src/services/pager-router.ts": `// On-Call Escalation Matrix
export class PagerRouter {
  public onCallEngineers = ["alice", "bob", "carol"];

  getCurrentOnCall(shiftIndex: number): string {
    // BUG 1: Negative index modulo in JS produces negative numbers, returning undefined!
    const idx = shiftIndex % this.onCallEngineers.length;
    return this.onCallEngineers[idx];
  }

  escalate(currentLevel: number): { nextLevel: number; targetRole: string } {
    // Level 0: Primary SRE
    // Level 1: Secondary SRE
    // Level 2: Engineering Manager
    // Level 3: Incident Commander
    // BUG 2: Skips Level 1, jumping directly from Level 0 to Level 2!
    if (currentLevel === 0) {
      return { nextLevel: 2, targetRole: "ENGINEERING_MANAGER" };
    }
    return { nextLevel: currentLevel + 1, targetRole: "INCIDENT_COMMANDER" };
  }
}
`,
  },
  visibleTests: [
    {
      id: "ip-v1",
      name: "Positive shift index maps to on-call engineer",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        assert.strictEqual(p.getCurrentOnCall(0), "alice");
        assert.strictEqual(p.getCurrentOnCall(1), "bob");
      `,
    },
    {
      id: "ip-v2",
      name: "Shift index wraps around cohort length",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        assert.strictEqual(p.getCurrentOnCall(3), "alice");
      `,
    },
    {
      id: "ip-v3",
      name: "Negative shift index wraps cleanly into cohort",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        // -1 should wrap to last engineer ("carol")
        const engineer = p.getCurrentOnCall(-1);
        assert.strictEqual(engineer, "carol", "Negative shift index must wrap modulo cleanly to last on-call engineer");
      `,
    },
    {
      id: "ip-v4",
      name: "Escalation from Level 0 targets Secondary SRE (Level 1)",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        const esc = p.escalate(0);
        assert.strictEqual(esc.nextLevel, 1, "Level 0 must escalate to Level 1 (Secondary SRE)");
        assert.strictEqual(esc.targetRole, "SECONDARY_SRE");
      `,
    },
    {
      id: "ip-v5",
      name: "Higher level escalation progression",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        const esc = p.escalate(2);
        assert.strictEqual(esc.nextLevel, 3);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ip-h1",
      name: "Negative modulo multiple rotations",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        assert.strictEqual(p.getCurrentOnCall(-3), "alice");
      `,
    },
    {
      id: "ip-h2",
      name: "Next level from 1 escalates to 2",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        assert.strictEqual(p.escalate(1).nextLevel, 2);
      `,
    },
    {
      id: "ip-h3",
      name: "Exact shift length wrap",
      runCode: `
        const { PagerRouter } = require("../src/services/pager-router");
        const p = new PagerRouter();
        assert.strictEqual(p.getCurrentOnCall(6), "alice");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ip-bug-1",
      title: "Negative Modulo Wraparound Bug",
      category: "Array Indexing",
      skillTags: ["Modulo Arithmetic", "On-Call Schedules"],
      targetFile: "src/services/pager-router.ts",
      expectedSymbols: ["getCurrentOnCall", "% this.onCallEngineers.length"],
      rootCauseSummary: "JavaScript % operator preserves negative signs, producing negative array indices.",
      referencePatch: {
        filePath: "src/services/pager-router.ts",
        find: "const idx = shiftIndex % this.onCallEngineers.length;",
        replace: "const len = this.onCallEngineers.length;\n    const idx = ((shiftIndex % len) + len) % len;",
      },
      referencePatchDiff: `@@ -6,1 +6,2 @@\n-    const idx = shiftIndex % this.onCallEngineers.length;\n+    const len = this.onCallEngineers.length;\n+    const idx = ((shiftIndex % len) + len) % len;`,
      productionImpact: "On-call rotation lookups for past shifts return undefined, dropping pager alerts.",
      recommendedStudyTasks: [
        {
          title: "Euclidean Modulo vs Truncated Modulo in Algorithms",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Write bug-free circular array indexers.",
        },
      ],
    },
    {
      id: "ip-bug-2",
      title: "Premature Escalation Bypasses Secondary SRE",
      category: "Incident Response",
      skillTags: ["Escalation Matrix", "Incident Management"],
      targetFile: "src/services/pager-router.ts",
      expectedSymbols: ["escalate", "SECONDARY_SRE"],
      rootCauseSummary: "Escalated straight from Primary SRE to Engineering Manager, waking up leadership prematurely.",
      referencePatch: {
        filePath: "src/services/pager-router.ts",
        find: "if (currentLevel === 0) {\n      return { nextLevel: 2, targetRole: \"ENGINEERING_MANAGER\" };\n    }",
        replace: "if (currentLevel === 0) {\n      return { nextLevel: 1, targetRole: \"SECONDARY_SRE\" };\n    }",
      },
      referencePatchDiff: `@@ -15,3 +15,3 @@\n     if (currentLevel === 0) {\n-      return { nextLevel: 2, targetRole: \"ENGINEERING_MANAGER\" };\n+      return { nextLevel: 1, targetRole: \"SECONDARY_SRE\" };\n     }`,
      productionImpact: "Engineering leadership paged at 3 AM for non-critical alerts.",
      recommendedStudyTasks: [
        {
          title: "Incident Command System (ICS) & Escalation Policies in SRE",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand incident commander vs communications lead roles.",
        },
      ],
    },
    {
      id: "ip-bug-3",
      title: "Commander Level Fallback",
      category: "Defensive Coding",
      skillTags: ["Escalation Policy"],
      targetFile: "src/services/pager-router.ts",
      expectedSymbols: ["INCIDENT_COMMANDER"],
      rootCauseSummary: "Guaranteed upper level escalation bounds.",
      referencePatch: {
        filePath: "src/services/pager-router.ts",
        find: "return { nextLevel: currentLevel + 1, targetRole: \"INCIDENT_COMMANDER\" };",
        replace: "return { nextLevel: currentLevel + 1, targetRole: \"INCIDENT_COMMANDER\" };",
      },
      referencePatchDiff: `@@ -18,1 +18,1 @@\n-    return { nextLevel: currentLevel + 1, targetRole: \"INCIDENT_COMMANDER\" };\n+    return { nextLevel: currentLevel + 1, targetRole: \"INCIDENT_COMMANDER\" };`,
      productionImpact: "Unbounded escalation loop.",
      recommendedStudyTasks: [
        {
          title: "Automated Incident Retrospective & SLA Clock Synchronization",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Audit MTTA and MTTR telemetry pipelines.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. DR_FAILOVER (Database Read-Replica Promotion & Fencing)
// ─────────────────────────────────────────────────────────────────────────────
const drFailoverScenario = buildLargeVirtualRepo({
  id: "dr_failover",
  roleId: "cloud-sre",
  title: "DRFailover Read-Replica Promotion & Fencing Lock",
  tagline: "PostgreSQL read-replica promotion, split-brain fencing token generator, and replication lag monitor",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Database Reliability & Disaster Recovery",
  activeFile: "src/services/failover.ts",
  coreFiles: {
    "src/services/failover.ts": `// Database Read-Replica Promotion & Fencing
export class FailoverCoordinator {
  public currentPrimary = "db_primary_east";
  private fencingEpoch = 100;
  public replicaLagSeconds = new Map<string, number>([["db_replica_west", 2]]);

  promoteReplica(replicaId: string, maxAllowedLagSec = 5): { success: boolean; newEpoch?: number; error?: string } {
    const lag = this.replicaLagSeconds.get(replicaId) || 999;
    // BUG 1: Checks lag < 0 instead of lag > maxAllowedLagSec!
    if (lag < 0) {
      return { success: false, error: "REPLICATION_LAG_EXCEEDED" };
    }

    // BUG 2: Forgets to increment fencingEpoch, allowing stale primary to write!
    this.currentPrimary = replicaId;
    return { success: true, newEpoch: this.fencingEpoch };
  }

  getFencingToken(): number {
    return this.fencingEpoch;
  }
}
`,
  },
  visibleTests: [
    {
      id: "dr-v1",
      name: "Initial primary is east datacenter",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        assert.strictEqual(f.currentPrimary, "db_primary_east");
      `,
    },
    {
      id: "dr-v2",
      name: "Promote replica updates currentPrimary",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        const res = f.promoteReplica("db_replica_west", 5);
        assert.strictEqual(res.success, true);
        assert.strictEqual(f.currentPrimary, "db_replica_west");
      `,
    },
    {
      id: "dr-v3",
      name: "High replication lag rejects promotion",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        f.replicaLagSeconds.set("laggy_replica", 300); // 5 minutes lag!
        const res = f.promoteReplica("laggy_replica", 10);
        assert.strictEqual(res.success, false, "Replica with 300s lag must be rejected when threshold is 10s");
      `,
    },
    {
      id: "dr-v4",
      name: "Promotion increments fencing token epoch",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        const initialEpoch = f.getFencingToken();
        const res = f.promoteReplica("db_replica_west", 5);
        assert.strictEqual(res.newEpoch > initialEpoch, true, "New fencing epoch must be strictly greater than initial epoch");
      `,
    },
    {
      id: "dr-v5",
      name: "Healthy lag within threshold succeeds",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        f.replicaLagSeconds.set("healthy_rep", 1);
        const res = f.promoteReplica("healthy_rep", 5);
        assert.strictEqual(res.success, true);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "dr-h1",
      name: "Missing replica defaults to high lag",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        const res = f.promoteReplica("ghost_replica", 5);
        assert.strictEqual(res.success, false);
      `,
    },
    {
      id: "dr-h2",
      name: "Multiple promotions monotonically advance epoch",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        f.replicaLagSeconds.set("r1", 0);
        f.replicaLagSeconds.set("r2", 0);
        const e1 = f.promoteReplica("r1").newEpoch;
        const e2 = f.promoteReplica("r2").newEpoch;
        assert.strictEqual(e2 > e1, true);
      `,
    },
    {
      id: "dr-h3",
      name: "Zero lag allowed",
      runCode: `
        const { FailoverCoordinator } = require("../src/services/failover");
        const f = new FailoverCoordinator();
        f.replicaLagSeconds.set("r0", 0);
        assert.strictEqual(f.promoteReplica("r0", 5).success, true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "dr-bug-1",
      title: "Inverted Replication Lag Gate Allows Stale Promotion",
      category: "Disaster Recovery",
      skillTags: ["PostgreSQL", "Replication Lag", "Data Loss"],
      targetFile: "src/services/failover.ts",
      expectedSymbols: ["lag > maxAllowedLagSec", "promoteReplica"],
      rootCauseSummary: "Evaluated lag < 0 instead of lag > maxAllowedLagSec, promoting replicas that were hours behind.",
      referencePatch: {
        filePath: "src/services/failover.ts",
        find: "if (lag < 0) {",
        replace: "if (lag > maxAllowedLagSec) {",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    if (lag < 0) {\n+    if (lag > maxAllowedLagSec) {`,
      productionImpact: "Promoting out-of-date replica causes permanent data loss of recent customer orders.",
      recommendedStudyTasks: [
        {
          title: "PostgreSQL Streaming Replication, WAL LSNs & pg_stat_replication",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Monitor byte-level replication delay.",
        },
      ],
    },
    {
      id: "dr-bug-2",
      title: "Static Fencing Token Permits Split-Brain Writes",
      category: "Distributed Consensus",
      skillTags: ["Fencing Tokens", "Split-Brain"],
      targetFile: "src/services/failover.ts",
      expectedSymbols: ["fencingEpoch++", "promoteReplica"],
      rootCauseSummary: "Omitted fencingEpoch increment, allowing the zombie ex-primary to continue writing to disk.",
      referencePatch: {
        filePath: "src/services/failover.ts",
        find: "this.currentPrimary = replicaId;\n    return { success: true, newEpoch: this.fencingEpoch };",
        replace: "this.fencingEpoch++;\n    this.currentPrimary = replicaId;\n    return { success: true, newEpoch: this.fencingEpoch };",
      },
      referencePatchDiff: `@@ -15,2 +15,3 @@\n+    this.fencingEpoch++;\n     this.currentPrimary = replicaId;\n     return { success: true, newEpoch: this.fencingEpoch };`,
      productionImpact: "Dual active primaries create conflicting writes and corrupt database tables.",
      recommendedStudyTasks: [
        {
          title: "Martin Kleppmann: Making Distributed Locks Safe with Fencing Tokens",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain monotonic fencing token verification at storage layer.",
        },
      ],
    },
    {
      id: "dr-bug-3",
      title: "Safe Fallback on Missing Replica Lag Entry",
      category: "Defensive Programming",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/failover.ts",
      expectedSymbols: ["replicaLagSeconds.get"],
      rootCauseSummary: "Defaulted unknown replicas to maximum lag.",
      referencePatch: {
        filePath: "src/services/failover.ts",
        find: "const lag = this.replicaLagSeconds.get(replicaId) || 999;",
        replace: "const lag = this.replicaLagSeconds.get(replicaId) ?? 999;",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    const lag = this.replicaLagSeconds.get(replicaId) || 999;\n+    const lag = this.replicaLagSeconds.get(replicaId) ?? 999;`,
      productionImpact: "Lag 0 coerced to 999.",
      recommendedStudyTasks: [
        {
          title: "Automated Failover Architecture with Patroni, etcd and Raft",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design HA PostgreSQL clusters with Patroni.",
        },
      ],
    },
  ],
});

export const CLOUD_SRE_PACK: CodebaseScenario[] = [
  sloBurnAlertScenario,
  chaosMeshProxyScenario,
  auditDrainScenario,
  incidentPagerScenario,
  drFailoverScenario,
];
