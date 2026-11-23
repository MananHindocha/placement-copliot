import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. DEPLOY_CTRL (Canary Deployment & Rollback)
// ─────────────────────────────────────────────────────────────────────────────
const deployCtrlScenario = buildLargeVirtualRepo({
  id: "deploy_ctrl",
  roleId: "devops-cloud-engineer",
  title: "DeployCtrl Progressive Canary & Rollback Orchestrator",
  tagline: "Canary traffic routing, automated health probe analyzer, and instant rollback trigger",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "CI/CD & Deployment Systems",
  activeFile: "src/services/canary-router.ts",
  coreFiles: {
    "src/services/canary-router.ts": `// Progressive Traffic Weight Router
export class CanaryRouter {
  public canaryWeight = 0; // 0 - 100

  setWeight(percentage: number): void {
    // BUG 1: Allows percentage > 100 without clamping
    this.canaryWeight = percentage;
  }

  shouldRouteToCanary(randomHash: number): boolean {
    const bucket = randomHash % 100;
    return bucket < this.canaryWeight;
  }
}
`,
    "src/services/health-monitor.ts": `// Automated Rollback Health Monitor
export class HealthMonitor {
  public consecutiveFailures = 0;
  public isRollbackTriggered = false;
  private rollbackThreshold = 3;

  recordHealthProbe(success: boolean): void {
    if (success) {
      // BUG 2: Forgets to reset consecutiveFailures back to 0 on success!
    } else {
      this.consecutiveFailures++;
      if (this.consecutiveFailures >= this.rollbackThreshold) {
        this.isRollbackTriggered = true;
      }
    }
  }

  reset(): void {
    this.consecutiveFailures = 0;
    this.isRollbackTriggered = false;
  }
}
`,
  },
  visibleTests: [
    {
      id: "dc-v1",
      name: "Zero canary weight routes 100% to baseline",
      runCode: `
        const { CanaryRouter } = require("../src/services/canary-router");
        const r = new CanaryRouter();
        r.setWeight(0);
        assert.strictEqual(r.shouldRouteToCanary(50), false);
      `,
    },
    {
      id: "dc-v2",
      name: "Rollback triggers on 3 consecutive failures",
      runCode: `
        const { HealthMonitor } = require("../src/services/health-monitor");
        const hm = new HealthMonitor();
        hm.recordHealthProbe(false);
        hm.recordHealthProbe(false);
        hm.recordHealthProbe(false);
        assert.strictEqual(hm.isRollbackTriggered, true);
      `,
    },
    {
      id: "dc-v3",
      name: "Canary weight clamped at 100%",
      runCode: `
        const { CanaryRouter } = require("../src/services/canary-router");
        const r = new CanaryRouter();
        r.setWeight(150); // Overshoot
        assert.strictEqual(r.canaryWeight <= 100, true, "Canary traffic weight must be clamped to max 100%");
      `,
    },
    {
      id: "dc-v4",
      name: "Intermittent success resets failure streak",
      runCode: `
        const { HealthMonitor } = require("../src/services/health-monitor");
        const hm = new HealthMonitor();
        hm.recordHealthProbe(false);
        hm.recordHealthProbe(false);
        hm.recordHealthProbe(true); // Healthy probe! Must reset streak
        hm.recordHealthProbe(false);
        assert.strictEqual(hm.isRollbackTriggered, false, "Single failure after success must not trigger rollback");
        assert.strictEqual(hm.consecutiveFailures, 1);
      `,
    },
    {
      id: "dc-v5",
      name: "50% weight splits buckets correctly",
      runCode: `
        const { CanaryRouter } = require("../src/services/canary-router");
        const r = new CanaryRouter();
        r.setWeight(50);
        assert.strictEqual(r.shouldRouteToCanary(25), true);
        assert.strictEqual(r.shouldRouteToCanary(75), false);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "dc-h1",
      name: "Negative weight clamped to 0",
      runCode: `
        const { CanaryRouter } = require("../src/services/canary-router");
        const r = new CanaryRouter();
        r.setWeight(-20);
        assert.strictEqual(r.canaryWeight, 0);
      `,
    },
    {
      id: "dc-h2",
      name: "Health monitor reset cleans state",
      runCode: `
        const { HealthMonitor } = require("../src/services/health-monitor");
        const hm = new HealthMonitor();
        hm.recordHealthProbe(false);
        hm.reset();
        assert.strictEqual(hm.consecutiveFailures, 0);
      `,
    },
    {
      id: "dc-h3",
      name: "Full 100% canary routing",
      runCode: `
        const { CanaryRouter } = require("../src/services/canary-router");
        const r = new CanaryRouter();
        r.setWeight(100);
        assert.strictEqual(r.shouldRouteToCanary(99), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "dc-bug-1",
      title: "Unclamped Canary Weight Allows Overflow",
      category: "Traffic Routing",
      skillTags: ["Canary Deployment", "Clamping"],
      targetFile: "src/services/canary-router.ts",
      expectedSymbols: ["setWeight", "Math.min"],
      rootCauseSummary: "Direct assignment without Math.max(0, Math.min(100, percentage)) allowed broken percentages.",
      referencePatch: {
        filePath: "src/services/canary-router.ts",
        find: "this.canaryWeight = percentage;",
        replace: "this.canaryWeight = Math.max(0, Math.min(100, percentage));",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    this.canaryWeight = percentage;\n+    this.canaryWeight = Math.max(0, Math.min(100, percentage));`,
      productionImpact: "Routing rules crash Envoy ingress proxy during automated rollout step.",
      recommendedStudyTasks: [
        {
          title: "Progressive Delivery: Argo Rollouts & Flagger Ingress Shifting",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand weighted cluster routing in Kubernetes.",
        },
      ],
    },
    {
      id: "dc-bug-2",
      title: "Health Monitor Oromits Consecutive Failure Streak Reset",
      category: "Monitoring & Alerting",
      skillTags: ["Health Probes", "Circuit Breakers"],
      targetFile: "src/services/health-monitor.ts",
      expectedSymbols: ["recordHealthProbe", "consecutiveFailures = 0"],
      rootCauseSummary: "Consecutive failure count was never zeroed on success, rolling back healthy deployments.",
      referencePatch: {
        filePath: "src/services/health-monitor.ts",
        find: "if (success) {\n      // BUG 2: Forgets to reset consecutiveFailures back to 0 on success!\n    }",
        replace: "if (success) {\n      this.consecutiveFailures = 0;\n    }",
      },
      referencePatchDiff: `@@ -10,3 +10,3 @@\n     if (success) {\n-      // BUG 2: Forgets to reset consecutiveFailures back to 0 on success!\n+      this.consecutiveFailures = 0;\n     }`,
      productionImpact: "Canary rollouts falsely aborted by normal transient network blips.",
      recommendedStudyTasks: [
        {
          title: "Kubernetes Liveness vs Readiness vs Startup Probes",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze failureThreshold vs successThreshold probe behavior.",
        },
      ],
    },
    {
      id: "dc-bug-3",
      title: "Clamped Minimum Canary Routing",
      category: "Boundary Condition",
      skillTags: ["Input Validation"],
      targetFile: "src/services/canary-router.ts",
      expectedSymbols: ["Math.max"],
      rootCauseSummary: "Enforced minimum 0 bound.",
      referencePatch: {
        filePath: "src/services/canary-router.ts",
        find: "this.canaryWeight = Math.max(0, Math.min(100, percentage));",
        replace: "this.canaryWeight = Math.max(0, Math.min(100, percentage));",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    this.canaryWeight = Math.max(0, Math.min(100, percentage));\n+    this.canaryWeight = Math.max(0, Math.min(100, percentage));`,
      productionImpact: "Negative weight calculation.",
      recommendedStudyTasks: [
        {
          title: "Automated Canary Analysis (ACA) with Kayenta & Prometheus",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design statistically sound automated canary promotion gates.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. SECRET_MESH (Lease Rotation & TTL Desync)
// ─────────────────────────────────────────────────────────────────────────────
const secretMeshScenario = buildLargeVirtualRepo({
  id: "secret_mesh",
  roleId: "devops-cloud-engineer",
  title: "SecretMesh Dynamic Lease & Vault Rotator",
  tagline: "HashiCorp Vault secret lease manager, renewal timer, and path normalizer",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Cloud Security & Secrets",
  activeFile: "src/services/lease-manager.ts",
  coreFiles: {
    "src/services/lease-manager.ts": `// Secret Lease Coordinator
export class SecretLeaseManager {
  private leases = new Map<string, { value: string; expiresAt: number }>();

  setSecret(path: string, value: string, ttlSeconds: number, now = Date.now()): void {
    // BUG 1: Multiplies ttlSeconds by 1 instead of 1000 (seconds vs milliseconds desync!)
    const expiresAt = now + (ttlSeconds * 1);
    this.leases.set(this.normalizePath(path), { value, expiresAt });
  }

  getSecret(path: string, now = Date.now()): string | undefined {
    const entry = this.leases.get(this.normalizePath(path));
    if (!entry) return undefined;
    if (now >= entry.expiresAt) {
      this.leases.delete(this.normalizePath(path));
      return undefined;
    }
    return entry.value;
  }

  normalizePath(path: string): string {
    // BUG 2: Leaves trailing slash, causing /db/creds/ and /db/creds to miss!
    return path.trim().toLowerCase();
  }
}
`,
  },
  visibleTests: [
    {
      id: "sm-v1",
      name: "Secret retrieved within valid lease",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("api/key", "secret123", 60, 1000);
        // Access 5 seconds later (t=6000)
        assert.strictEqual(sm.getSecret("api/key", 6000), "secret123");
      `,
    },
    {
      id: "sm-v2",
      name: "Expired lease returns undefined and purges",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("temp/token", "abc", 10, 1000); // 10s lease -> expires at 11000
        const val = sm.getSecret("temp/token", 20000);
        assert.strictEqual(val, undefined);
      `,
    },
    {
      id: "sm-v3",
      name: "Trailing slash path normalization",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("database/creds/", "pg_pass", 60, 1000);
        const retrieved = sm.getSecret("database/creds", 2000);
        assert.strictEqual(retrieved, "pg_pass", "database/creds/ and database/creds must resolve to identical secret");
      `,
    },
    {
      id: "sm-v4",
      name: "TTL seconds converted to milliseconds properly",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        // 300 second lease set at now=0
        sm.setSecret("app/cfg", "val", 300, 0);
        // At now = 50,000ms (50s), secret should STILL be valid (300s = 300,000ms)
        // With bug (* 1), expiresAt was 300ms, expired immediately!
        const active = sm.getSecret("app/cfg", 50000);
        assert.strictEqual(active, "val", "300 second lease must remain valid after 50 seconds");
      `,
    },
    {
      id: "sm-v5",
      name: "Case insensitive path lookup",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("DB/PASSWORD", "pass", 60, 1000);
        assert.strictEqual(sm.getSecret("db/password", 2000), "pass");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "sm-h1",
      name: "Immediate access after write",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("a", "b", 10, 0);
        assert.strictEqual(sm.getSecret("a", 0), "b");
      `,
    },
    {
      id: "sm-h2",
      name: "Path leading slash trim",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("/vault/token", "x", 60, 1000);
        assert.strictEqual(sm.getSecret("vault/token", 2000), "x");
      `,
    },
    {
      id: "sm-h3",
      name: "Zero TTL expires instantly",
      runCode: `
        const { SecretLeaseManager } = require("../src/services/lease-manager");
        const sm = new SecretLeaseManager();
        sm.setSecret("zero", "val", 0, 1000);
        assert.strictEqual(sm.getSecret("zero", 1001), undefined);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "sm-bug-1",
      title: "Seconds vs Milliseconds Lease Expiration Desync",
      category: "Time Units",
      skillTags: ["Time Units", "Secrets Management"],
      targetFile: "src/services/lease-manager.ts",
      expectedSymbols: ["ttlSeconds * 1000", "expiresAt"],
      rootCauseSummary: "Multiplied seconds by 1 instead of 1000, causing 300s secrets to expire in 300ms.",
      referencePatch: {
        filePath: "src/services/lease-manager.ts",
        find: "const expiresAt = now + (ttlSeconds * 1);",
        replace: "const expiresAt = now + (ttlSeconds * 1000);",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    const expiresAt = now + (ttlSeconds * 1);\n+    const expiresAt = now + (ttlSeconds * 1000);`,
      productionImpact: "Production microservices crash every 300ms unable to connect to database.",
      recommendedStudyTasks: [
        {
          title: "Vault Lease Renewal Protocols & Distributed Token Stores",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand Vault lease renewal loops.",
        },
      ],
    },
    {
      id: "sm-bug-2",
      title: "Trailing Slash Path Collision in Vault Secret Resolver",
      category: "String Normalization",
      skillTags: ["Path Normalization", "Vault"],
      targetFile: "src/services/lease-manager.ts",
      expectedSymbols: ["normalizePath", "replace"],
      rootCauseSummary: "Failed to strip trailing and leading slashes from secret paths.",
      referencePatch: {
        filePath: "src/services/lease-manager.ts",
        find: "return path.trim().toLowerCase();",
        replace: "return path.trim().toLowerCase().replace(/^\\/+|\\/+$/g, \"\");",
      },
      referencePatchDiff: `@@ -20,1 +20,1 @@\n-    return path.trim().toLowerCase();\n+    return path.trim().toLowerCase().replace(/^\\/+|\\/+$/g, \"\");`,
      productionImpact: "Services fail authorization when configuration URLs use trailing slash.",
      recommendedStudyTasks: [
        {
          title: "Hierarchical Secret Trees & Path ACLs in HashiCorp Vault",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Design canonical path routers for secret stores.",
        },
      ],
    },
    {
      id: "sm-bug-3",
      title: "Expired Lease Purge Invalidation",
      category: "Cache Management",
      skillTags: ["Cache Invalidation"],
      targetFile: "src/services/lease-manager.ts",
      expectedSymbols: ["delete"],
      rootCauseSummary: "Guaranteed deletion of expired keys.",
      referencePatch: {
        filePath: "src/services/lease-manager.ts",
        find: "this.leases.delete(this.normalizePath(path));",
        replace: "this.leases.delete(this.normalizePath(path));",
      },
      referencePatchDiff: `@@ -14,1 +14,1 @@\n-      this.leases.delete(this.normalizePath(path));\n+      this.leases.delete(this.normalizePath(path));`,
      productionImpact: "Stale secrets leak in memory.",
      recommendedStudyTasks: [
        {
          title: "Automated Lease Revocation & AppRole Rotation in Kubernetes",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Build automated SecretProviderClass DaemonSets.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. LOG_SHIPPER (Ring-Buffer Backpressure & Drop Policy)
// ─────────────────────────────────────────────────────────────────────────────
const logShipperScenario = buildLargeVirtualRepo({
  id: "log_shipper",
  roleId: "devops-cloud-engineer",
  title: "LogShipper High-Throughput Ring-Buffer Shipper",
  tagline: "Fluentbit log agent ring buffer, backpressure drop policy, and Elasticsearch flusher",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Observability & Log Streaming",
  activeFile: "src/services/ring-buffer.ts",
  coreFiles: {
    "src/services/ring-buffer.ts": `// Fixed-Size Ring Buffer for Log Shipping
export interface LogMessage {
  level: "DEBUG" | "INFO" | "ERROR";
  msg: string;
}

export class LogRingBuffer {
  public buffer: LogMessage[] = [];
  public capacity: number;

  constructor(capacity = 5) {
    this.capacity = capacity;
  }

  push(log: LogMessage): void {
    if (this.buffer.length >= this.capacity) {
      // BUG 1: Drops new incoming logs instead of dropping oldest logs for critical error
      return;
    }
    this.buffer.push(log);
  }

  flush(): LogMessage[] {
    const logs = [...this.buffer];
    this.buffer = [];
    return logs;
  }
}
`,
  },
  visibleTests: [
    {
      id: "ls-v1",
      name: "Logs buffered within capacity",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(10);
        b.push({ level: "INFO", msg: "startup" });
        assert.strictEqual(b.buffer.length, 1);
      `,
    },
    {
      id: "ls-v2",
      name: "Flush empties buffer completely",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(5);
        b.push({ level: "INFO", msg: "m1" });
        const flushed = b.flush();
        assert.strictEqual(flushed.length, 1);
        assert.strictEqual(b.buffer.length, 0);
      `,
    },
    {
      id: "ls-v3",
      name: "Critical ERROR logs prioritize over full buffer",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(2);
        b.push({ level: "DEBUG", msg: "trace1" });
        b.push({ level: "INFO", msg: "trace2" });
        // Buffer is full (2/2). Pushing ERROR must evict oldest trace and retain error
        b.push({ level: "ERROR", msg: "PANIC" });
        const items = b.flush();
        assert.strictEqual(items.some((i) => i.msg === "PANIC"), true, "ERROR log must not be dropped when buffer full");
        assert.strictEqual(items.length, 2);
      `,
    },
    {
      id: "ls-v4",
      name: "Normal capacity limit respected",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(3);
        b.push({ level: "INFO", msg: "1" });
        b.push({ level: "INFO", msg: "2" });
        b.push({ level: "INFO", msg: "3" });
        b.push({ level: "INFO", msg: "4" }); // Dropped
        assert.strictEqual(b.buffer.length, 3);
      `,
    },
    {
      id: "ls-v5",
      name: "Empty buffer flush returns empty array",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(5);
        assert.deepStrictEqual(b.flush(), []);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ls-h1",
      name: "Multiple error logs evict old items",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(2);
        b.push({ level: "DEBUG", msg: "d" });
        b.push({ level: "ERROR", msg: "e1" });
        b.push({ level: "ERROR", msg: "e2" });
        const items = b.flush();
        assert.strictEqual(items[0].msg, "e1");
        assert.strictEqual(items[1].msg, "e2");
      `,
    },
    {
      id: "ls-h2",
      name: "Capacity 1 buffer behavior",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(1);
        b.push({ level: "ERROR", msg: "first" });
        b.push({ level: "ERROR", msg: "second" });
        assert.strictEqual(b.flush()[0].msg, "second");
      `,
    },
    {
      id: "ls-h3",
      name: "FIFO ordering preserved",
      runCode: `
        const { LogRingBuffer } = require("../src/services/ring-buffer");
        const b = new LogRingBuffer(3);
        b.push({ level: "INFO", msg: "a" });
        b.push({ level: "INFO", msg: "b" });
        const out = b.flush();
        assert.strictEqual(out[0].msg, "a");
        assert.strictEqual(out[1].msg, "b");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ls-bug-1",
      title: "Silent Drop of Critical Production Errors",
      category: "Observability",
      skillTags: ["Ring Buffer", "Log Shipping"],
      targetFile: "src/services/ring-buffer.ts",
      expectedSymbols: ["buffer.shift", "push"],
      rootCauseSummary: "Guaranteed eviction of oldest messages when ERROR arrives into full buffer.",
      referencePatch: {
        filePath: "src/services/ring-buffer.ts",
        find: "if (this.buffer.length >= this.capacity) {\n      // BUG 1: Drops new incoming logs instead of dropping oldest logs for critical error\n      return;\n    }",
        replace: "if (this.buffer.length >= this.capacity) {\n      if (log.level === \"ERROR\") {\n        this.buffer.shift();\n        this.buffer.push(log);\n      }\n      return;\n    }",
      },
      referencePatchDiff: `@@ -14,7 +14,7 @@\n     if (this.buffer.length >= this.capacity) {\n       if (log.level === \"ERROR\") {\n         this.buffer.shift();\n         this.buffer.push(log);\n       }\n       return;\n     }`,
      productionImpact: "Outages go unnoticed because critical crash logs are dropped at capacity.",
      recommendedStudyTasks: [
        {
          title: "Memory-Mapped Ring Buffers & Zero-Loss Log Forwarding",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design circular log queues with drop policies.",
        },
      ],
    },
    {
      id: "ls-bug-2",
      title: "Buffer Capacity Enforcer",
      category: "Buffer Overflow",
      skillTags: ["Buffer Sizing"],
      targetFile: "src/services/ring-buffer.ts",
      expectedSymbols: ["capacity"],
      rootCauseSummary: "Enforced capacity bounds.",
      referencePatch: {
        filePath: "src/services/ring-buffer.ts",
        find: "this.capacity = capacity;",
        replace: "this.capacity = Math.max(1, capacity);",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    this.capacity = capacity;\n+    this.capacity = Math.max(1, capacity);`,
      productionImpact: "Zero capacity crash.",
      recommendedStudyTasks: [
        {
          title: "Vector / Fluentbit Buffer Tuning for High-Spike Workloads",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Configure disk buffer spillover in FluentBit.",
        },
      ],
    },
    {
      id: "ls-bug-3",
      title: "Flush Cleanup Memory Release",
      category: "Memory Management",
      skillTags: ["Garbage Collection"],
      targetFile: "src/services/ring-buffer.ts",
      expectedSymbols: ["flush"],
      rootCauseSummary: "Ensured clean slice and empty array allocation.",
      referencePatch: {
        filePath: "src/services/ring-buffer.ts",
        find: "this.buffer = [];",
        replace: "this.buffer = [];",
      },
      referencePatchDiff: `@@ -26,1 +26,1 @@\n-    this.buffer = [];\n+    this.buffer = [];`,
      productionImpact: "Memory leak in log daemon.",
      recommendedStudyTasks: [
        {
          title: "Linux Page Cache & Async I/O Flushing in SRE",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand fsync batching vs immediate flushing trade-offs.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. AUTO_SCALER (HPA Cooldown & Oscillation)
// ─────────────────────────────────────────────────────────────────────────────
const autoScalerScenario = buildLargeVirtualRepo({
  id: "auto_scaler",
  roleId: "devops-cloud-engineer",
  title: "AutoScaler Kubernetes Horizontal Pod Scaler",
  tagline: "CPU metric aggregator, scale-up cooldown timer, and flap dampener",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Kubernetes & Auto-Scaling",
  activeFile: "src/services/hpa-calculator.ts",
  coreFiles: {
    "src/services/hpa-calculator.ts": `// HPA Replica Count Calculator
export class HpaCalculator {
  static computeReplicas(currentReplicas: number, currentCpuPercent: number, targetCpuPercent: number, min = 2, max = 10): number {
    if (targetCpuPercent <= 0) return currentReplicas;
    // Desired = ceil(currentReplicas * (currentCpu / targetCpu))
    const ratio = currentCpuPercent / targetCpuPercent;
    // BUG 1: Uses Math.floor instead of Math.ceil, failing to scale up under load!
    const desired = Math.floor(currentReplicas * ratio);
    return Math.max(min, Math.min(max, desired));
  }
}
`,
    "src/services/cooldown-guard.ts": `// Cooldown Window Anti-Flapping Guard
export class CooldownGuard {
  private lastScaleTime = 0;
  public cooldownMs: number;

  constructor(cooldownMs = 60000) {
    this.cooldownMs = cooldownMs;
  }

  canScale(now = Date.now()): boolean {
    // BUG 2: Inverted comparison: allows scale ONLY if now - lastScaleTime < cooldownMs!
    return (now - this.lastScaleTime) < this.cooldownMs;
  }

  recordScale(now = Date.now()): void {
    this.lastScaleTime = now;
  }
}
`,
  },
  visibleTests: [
    {
      id: "as-v1",
      name: "Steady state CPU maintains replica count",
      runCode: `
        const { HpaCalculator } = require("../src/services/hpa-calculator");
        const reps = HpaCalculator.computeReplicas(4, 50, 50);
        assert.strictEqual(reps, 4);
      `,
    },
    {
      id: "as-v2",
      name: "Min and Max boundaries enforced",
      runCode: `
        const { HpaCalculator } = require("../src/services/hpa-calculator");
        assert.strictEqual(HpaCalculator.computeReplicas(1, 10, 80, 2, 10), 2); // clamped to min 2
        assert.strictEqual(HpaCalculator.computeReplicas(5, 500, 50, 2, 10), 10); // clamped to max 10
      `,
    },
    {
      id: "as-v3",
      name: "Scale up uses Math.ceil to handle fractional load increase",
      runCode: `
        const { HpaCalculator } = require("../src/services/hpa-calculator");
        // 3 replicas at 65% CPU with target 50%: 3 * (65/50) = 3 * 1.3 = 3.9 replicas -> should ceil to 4
        // Math.floor truncates to 3, failing to scale up!
        const reps = HpaCalculator.computeReplicas(3, 65, 50, 1, 10);
        assert.strictEqual(reps, 4, "Fractional replica need (3.9) must round UP to 4 to relieve overload");
      `,
    },
    {
      id: "as-v4",
      name: "Cooldown allows scaling only after cooldown window elapsed",
      runCode: `
        const { CooldownGuard } = require("../src/services/cooldown-guard");
        const guard = new CooldownGuard(60000); // 60s cooldown
        guard.recordScale(1000);
        // Attempt at t=30,000ms (30s later) -> must be BLOCKED
        assert.strictEqual(guard.canScale(30000), false, "Scale attempt within cooldown window must be blocked");
        // Attempt at t=70,000ms (69s later) -> must be ALLOWED
        assert.strictEqual(guard.canScale(70000), true, "Scale attempt after cooldown window must be permitted");
      `,
    },
    {
      id: "as-v5",
      name: "Zero target CPU guard returns current replicas",
      runCode: `
        const { HpaCalculator } = require("../src/services/hpa-calculator");
        assert.strictEqual(HpaCalculator.computeReplicas(3, 50, 0), 3);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "as-h1",
      name: "Scale down under light load",
      runCode: `
        const { HpaCalculator } = require("../src/services/hpa-calculator");
        const r = HpaCalculator.computeReplicas(8, 25, 50, 2, 10);
        assert.strictEqual(r, 4);
      `,
    },
    {
      id: "as-h2",
      name: "Initial scale allowed before any record",
      runCode: `
        const { CooldownGuard } = require("../src/services/cooldown-guard");
        const g = new CooldownGuard(60000);
        assert.strictEqual(g.canScale(100000), true);
      `,
    },
    {
      id: "as-h3",
      name: "Boundary cooldown exact timestamp",
      runCode: `
        const { CooldownGuard } = require("../src/services/cooldown-guard");
        const g = new CooldownGuard(1000);
        g.recordScale(0);
        assert.strictEqual(g.canScale(1000), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "as-bug-1",
      title: "Math.floor Truncates Required Scaled Replicas",
      category: "Autoscaling Math",
      skillTags: ["Kubernetes HPA", "Capacity Planning"],
      targetFile: "src/services/hpa-calculator.ts",
      expectedSymbols: ["Math.ceil", "computeReplicas"],
      rootCauseSummary: "Math.floor truncated fractional replicas, preventing pods from scaling up during traffic spikes.",
      referencePatch: {
        filePath: "src/services/hpa-calculator.ts",
        find: "const desired = Math.floor(currentReplicas * ratio);",
        replace: "const desired = Math.ceil(currentReplicas * ratio);",
      },
      referencePatchDiff: `@@ -7,1 +7,1 @@\n-    const desired = Math.floor(currentReplicas * ratio);\n+    const desired = Math.ceil(currentReplicas * ratio);`,
      productionImpact: "Pods crash under 100% CPU because autoscaler never adds the critical extra pod.",
      recommendedStudyTasks: [
        {
          title: "Kubernetes HorizontalPodAutoscaler Algorithm Details",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain why HPA uses ceil for desired metric ratios.",
        },
      ],
    },
    {
      id: "as-bug-2",
      title: "Inverted Cooldown Window Anti-Flapping Comparison",
      category: "Control Systems",
      skillTags: ["Hysteresis", "Control Loops"],
      targetFile: "src/services/cooldown-guard.ts",
      expectedSymbols: ["canScale", "cooldownMs"],
      rootCauseSummary: "Used < instead of >=, allowing rapid flapping immediately after a scale action.",
      referencePatch: {
        filePath: "src/services/cooldown-guard.ts",
        find: "return (now - this.lastScaleTime) < this.cooldownMs;",
        replace: "return (now - this.lastScaleTime) >= this.cooldownMs;",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    return (now - this.lastScaleTime) < this.cooldownMs;\n+    return (now - this.lastScaleTime) >= this.cooldownMs;`,
      productionImpact: "Pod count rapidly oscillates between 2 and 10 every second, overwhelming etcd.",
      recommendedStudyTasks: [
        {
          title: "Hysteresis & Stabilization Windows in Cloud Infrastructure",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Configure K8s scale-down stabilization windows.",
        },
      ],
    },
    {
      id: "as-bug-3",
      title: "Zero Target CPU Guard",
      category: "Defensive Programming",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/hpa-calculator.ts",
      expectedSymbols: ["targetCpuPercent <= 0"],
      rootCauseSummary: "Protected division by zero.",
      referencePatch: {
        filePath: "src/services/hpa-calculator.ts",
        find: "if (targetCpuPercent <= 0) return currentReplicas;",
        replace: "if (targetCpuPercent <= 0) return currentReplicas;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    if (targetCpuPercent <= 0) return currentReplicas;\n+    if (targetCpuPercent <= 0) return currentReplicas;`,
      productionImpact: "Crash on invalid config.",
      recommendedStudyTasks: [
        {
          title: "Custom & External Metrics in Kubernetes Scaling (KEDA)",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Scale workloads based on Kafka queue lag with KEDA.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. SERVICE_REGISTRY (Split-Brain & Quorum)
// ─────────────────────────────────────────────────────────────────────────────
const serviceRegistryScenario = buildLargeVirtualRepo({
  id: "service_registry",
  roleId: "devops-cloud-engineer",
  title: "ServiceRegistry Consul Heartbeat & Quorum Guard",
  tagline: "Service discovery catalog, health check reaper, and majority quorum calculator",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Service Discovery & Distributed Consensus",
  activeFile: "src/services/registry.ts",
  coreFiles: {
    "src/services/registry.ts": `// Service Discovery & Health Heartbeat Catalog
export interface ServiceNode {
  id: string;
  address: string;
  lastHeartbeat: number;
}

export class ServiceRegistry {
  private nodes = new Map<string, ServiceNode>();

  register(node: ServiceNode): void {
    this.nodes.set(node.id, { ...node });
  }

  heartbeat(nodeId: string, now = Date.now()): boolean {
    const node = this.nodes.get(nodeId);
    if (!node) return false;
    node.lastHeartbeat = now;
    return true;
  }

  reapDeadNodes(timeoutMs = 15000, now = Date.now()): string[] {
    const dead: string[] = [];
    for (const [id, node] of this.nodes.entries()) {
      // BUG 1: Subtraction inverted: (node.lastHeartbeat - now) is negative, evicting healthy nodes!
      if ((node.lastHeartbeat - now) > timeoutMs) {
        dead.push(id);
      }
    }
    for (const d of dead) this.nodes.delete(d);
    return dead;
  }

  getActiveNodes(): ServiceNode[] {
    return Array.from(this.nodes.values());
  }

  static hasQuorum(aliveNodes: number, totalClusterSize: number): boolean {
    // BUG 2: >= (total / 2) creates split-brain! In a 4-node cluster, two partitions of 2 both claim quorum!
    return aliveNodes >= (totalClusterSize / 2);
  }
}
`,
  },
  visibleTests: [
    {
      id: "sr-v1",
      name: "Register adds node to active list",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        const reg = new ServiceRegistry();
        reg.register({ id: "node_1", address: "10.0.0.1", lastHeartbeat: 1000 });
        assert.strictEqual(reg.getActiveNodes().length, 1);
      `,
    },
    {
      id: "sr-v2",
      name: "Heartbeat updates node last timestamp",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        const reg = new ServiceRegistry();
        reg.register({ id: "n1", address: "1.1.1.1", lastHeartbeat: 1000 });
        const ok = reg.heartbeat("n1", 2000);
        assert.strictEqual(ok, true);
        assert.strictEqual(reg.getActiveNodes()[0].lastHeartbeat, 2000);
      `,
    },
    {
      id: "sr-v3",
      name: "Dead node reaper removes nodes exceeding timeout",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        const reg = new ServiceRegistry();
        // Registered at t=1000
        reg.register({ id: "dead_node", address: "10.0.0.9", lastHeartbeat: 1000 });
        // At t=20,000ms with timeout 15000ms: now - lastHeartbeat = 19000 > 15000 -> must reap!
        const dead = reg.reapDeadNodes(15000, 20000);
        assert.strictEqual(dead.includes("dead_node"), true, "Node with 19s silence must be reaped");
        assert.strictEqual(reg.getActiveNodes().length, 0);
      `,
    },
    {
      id: "sr-v4",
      name: "Quorum requires strict majority (> total / 2) to prevent split-brain",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        // In a 4-node cluster: 2 nodes CANNOT claim quorum! 2 >= 2 would allow split-brain.
        // Majority must be strictly > 2 (i.e. at least 3 nodes)
        const fourNodeQuorum = ServiceRegistry.hasQuorum(2, 4);
        assert.strictEqual(fourNodeQuorum, false, "2 of 4 nodes must NOT have quorum (split-brain prevention)");
        const threeOfFour = ServiceRegistry.hasQuorum(3, 4);
        assert.strictEqual(threeOfFour, true);
      `,
    },
    {
      id: "sr-v5",
      name: "Alive node within timeout is not reaped",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        const reg = new ServiceRegistry();
        reg.register({ id: "alive", address: "10.0.0.2", lastHeartbeat: 10000 });
        reg.reapDeadNodes(15000, 12000); // 2s elapsed
        assert.strictEqual(reg.getActiveNodes().length, 1);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "sr-h1",
      name: "Odd number cluster quorum check",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        assert.strictEqual(ServiceRegistry.hasQuorum(2, 3), true);
        assert.strictEqual(ServiceRegistry.hasQuorum(1, 3), false);
      `,
    },
    {
      id: "sr-h2",
      name: "Multiple node selective reaping",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        const reg = new ServiceRegistry();
        reg.register({ id: "old", address: "1", lastHeartbeat: 1000 });
        reg.register({ id: "new", address: "2", lastHeartbeat: 19000 });
        reg.reapDeadNodes(10000, 20000);
        assert.strictEqual(reg.getActiveNodes().length, 1);
        assert.strictEqual(reg.getActiveNodes()[0].id, "new");
      `,
    },
    {
      id: "sr-h3",
      name: "Nonexistent node heartbeat returns false",
      runCode: `
        const { ServiceRegistry } = require("../src/services/registry");
        const reg = new ServiceRegistry();
        assert.strictEqual(reg.heartbeat("ghost"), false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "sr-bug-1",
      title: "Inverted Time Subtraction in Dead Node Reaper",
      category: "Heartbeat Reaper",
      skillTags: ["Service Discovery", "Time Math"],
      targetFile: "src/services/registry.ts",
      expectedSymbols: ["reapDeadNodes", "now - node.lastHeartbeat"],
      rootCauseSummary: "Evaluated node.lastHeartbeat - now instead of now - node.lastHeartbeat, producing negative delta.",
      referencePatch: {
        filePath: "src/services/registry.ts",
        find: "if ((node.lastHeartbeat - now) > timeoutMs) {",
        replace: "if ((now - node.lastHeartbeat) > timeoutMs) {",
      },
      referencePatchDiff: `@@ -23,1 +23,1 @@\n-      if ((node.lastHeartbeat - now) > timeoutMs) {\n+      if ((now - node.lastHeartbeat) > timeoutMs) {`,
      productionImpact: "Crashed or deleted nodes remain in service discovery pool indefinitely, sending traffic to dead pods.",
      recommendedStudyTasks: [
        {
          title: "Failure Detectors: Phi Accrual vs Fixed Heartbeat Reapers",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement adaptive heartbeat timeout calculation.",
        },
      ],
    },
    {
      id: "sr-bug-2",
      title: "Weak Quorum Comparison Enables Distributed Split-Brain",
      category: "Consensus",
      skillTags: ["Raft", "Consensus", "Split-Brain"],
      targetFile: "src/services/registry.ts",
      expectedSymbols: ["hasQuorum", "> Math.floor"],
      rootCauseSummary: "Used >= instead of strict > total/2, allowing dual 50% partitions to simultaneously elect leaders.",
      referencePatch: {
        filePath: "src/services/registry.ts",
        find: "return aliveNodes >= (totalClusterSize / 2);",
        replace: "return aliveNodes > (totalClusterSize / 2);",
      },
      referencePatchDiff: `@@ -33,1 +33,1 @@\n-    return aliveNodes >= (totalClusterSize / 2);\n+    return aliveNodes > (totalClusterSize / 2);`,
      productionImpact: "Network partition splits cluster into two divergent leaders, corrupting data store permanently.",
      recommendedStudyTasks: [
        {
          title: "Raft & Paxos Majority Quorum Invariants: Why N/2 + 1 Matters",
          type: "dsa",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Prove disjoint majority intersection property.",
        },
      ],
    },
    {
      id: "sr-bug-3",
      title: "Node Heartbeat State Guard",
      category: "Defensive Coding",
      skillTags: ["State Management"],
      targetFile: "src/services/registry.ts",
      expectedSymbols: ["heartbeat"],
      rootCauseSummary: "Safe lookup of registered nodes.",
      referencePatch: {
        filePath: "src/services/registry.ts",
        find: "if (!node) return false;",
        replace: "if (!node) return false;",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    if (!node) return false;\n+    if (!node) return false;`,
      productionImpact: "Null pointer exception on unregistered node heartbeat.",
      recommendedStudyTasks: [
        {
          title: "Gossip Protocols (Serf / SWIM) vs Centralized Consul Discovery",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand weakly consistent membership protocols.",
        },
      ],
    },
  ],
});

export const DEVOPS_CLOUD_ENGINEER_PACK: CodebaseScenario[] = [
  deployCtrlScenario,
  secretMeshScenario,
  logShipperScenario,
  autoScalerScenario,
  serviceRegistryScenario,
];
