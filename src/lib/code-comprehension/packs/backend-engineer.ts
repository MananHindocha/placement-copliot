import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. LEDGERFLOW (Payment Gateway & Idempotency Coordinator)
// ─────────────────────────────────────────────────────────────────────────────
const ledgerFlowScenario = buildLargeVirtualRepo({
  id: "ledgerflow",
  roleId: "backend-engineer",
  title: "LedgerFlow Distributed Payment & Idempotency Gateway",
  tagline: "High-throughput multi-tenant payment ledger, idempotency coordinator, and settlement engine",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "FinTech & Payment Systems",
  activeFile: "src/services/payment-router.ts",
  coreFiles: {
    "src/services/currency.ts": `// Currency Conversion & Transaction Fee Engine
export class CurrencyService {
  static calculateFee(amountCents: number, feeBasisPoints: number): number {
    // BUG 1: Truncating division loses cents precision on small or odd transactions
    return Math.floor((amountCents * feeBasisPoints) / 10000);
  }

  static convert(amount: number, rate: number): number {
    return Math.round(amount * rate * 100) / 100;
  }
}
`,
    "src/services/idempotency-store.ts": `// In-Memory Idempotency Store
export class IdempotencyStore {
  private cache = new Map<string, any>();

  buildKey(tenantId: string, idempotencyKey: string): string {
    // BUG 2: Omitting tenantId causes cross-tenant idempotency collision!
    return \`idemp:\${idempotencyKey}\`;
  }

  get(tenantId: string, key: string): any {
    return this.cache.get(this.buildKey(tenantId, key));
  }

  set(tenantId: string, key: string, val: any): void {
    this.cache.set(this.buildKey(tenantId, key), val);
  }

  clear(): void {
    this.cache.clear();
  }
}
`,
    "src/services/payment-router.ts": `// Payment Routing & Settlement Dispatcher
import { CurrencyService } from "./currency";
import { IdempotencyStore } from "./idempotency-store";

export interface PaymentRequest {
  id: string;
  tenantId: string;
  amountCents: number;
  idempotencyKey: string;
  targetAccount: string;
}

export interface PaymentResult {
  paymentId: string;
  tenantId: string;
  netAmount: number;
  fee: number;
  status: "SETTLED" | "PENDING_RETRY" | "FAILED";
}

export class PaymentRouter {
  public idempotency = new IdempotencyStore();

  process(req: PaymentRequest, webhookSuccess: boolean = true): PaymentResult {
    const cached = this.idempotency.get(req.tenantId, req.idempotencyKey);
    if (cached) return cached;

    const fee = CurrencyService.calculateFee(req.amountCents, 250); // 2.5%
    const netAmount = req.amountCents - fee;

    // BUG 3: If downstream webhook fails, status is marked FAILED even though ledger moved
    const status = webhookSuccess ? "SETTLED" : "FAILED";

    const result: PaymentResult = {
      paymentId: req.id,
      tenantId: req.tenantId,
      netAmount,
      fee,
      status,
    };

    this.idempotency.set(req.tenantId, req.idempotencyKey, result);
    return result;
  }
}
`,
  },
  visibleTests: [
    {
      id: "lf-v1",
      name: "Baseline currency conversion rates",
      runCode: `
        const { CurrencyService } = require("../src/services/currency");
        const conv = CurrencyService.convert(100, 1.25);
        assert.strictEqual(conv, 125);
      `,
    },
    {
      id: "lf-v2",
      name: "Wallet single tenant idempotency replay",
      runCode: `
        const { PaymentRouter } = require("../src/services/payment-router");
        const router = new PaymentRouter();
        const p1 = router.process({ id: "p1", tenantId: "t1", amountCents: 10000, idempotencyKey: "k1", targetAccount: "acc_1" });
        const p2 = router.process({ id: "p2", tenantId: "t1", amountCents: 20000, idempotencyKey: "k1", targetAccount: "acc_1" });
        assert.strictEqual(p1.paymentId, p2.paymentId);
      `,
    },
    {
      id: "lf-v3",
      name: "Fee calculation rounding precision",
      runCode: `
        const { CurrencyService } = require("../src/services/currency");
        // 12345 cents at 250 bps = 308.625 cents -> should round to 309, not truncate to 308
        const fee = CurrencyService.calculateFee(12345, 250);
        assert.strictEqual(fee, 309, "Fee must be rounded to nearest integer cent, not truncated with Math.floor");
      `,
    },
    {
      id: "lf-v4",
      name: "Cross-Tenant idempotency key isolation",
      runCode: `
        const { PaymentRouter } = require("../src/services/payment-router");
        const router = new PaymentRouter();
        const t1Pay = router.process({ id: "t1_p", tenantId: "tenant_alpha", amountCents: 5000, idempotencyKey: "order_123", targetAccount: "acc_a" });
        const t2Pay = router.process({ id: "t2_p", tenantId: "tenant_beta", amountCents: 9000, idempotencyKey: "order_123", targetAccount: "acc_b" });
        assert.notStrictEqual(t1Pay.tenantId, t2Pay.tenantId, "Tenant IDs must not collide");
        assert.strictEqual(t2Pay.paymentId, "t2_p", "Tenant Beta must not receive Tenant Alpha payment result");
      `,
    },
    {
      id: "lf-v5",
      name: "Downstream webhook transient failure resilience",
      runCode: `
        const { PaymentRouter } = require("../src/services/payment-router");
        const router = new PaymentRouter();
        const res = router.process({ id: "p_wh", tenantId: "t1", amountCents: 10000, idempotencyKey: "wh_1", targetAccount: "acc_1" }, false);
        assert.strictEqual(res.status, "PENDING_RETRY", "Transient webhook failure should mark PENDING_RETRY, not FAILED");
      `,
    },
    {
      id: "lf-v6",
      name: "Large transaction net amount integrity",
      runCode: `
        const { PaymentRouter } = require("../src/services/payment-router");
        const router = new PaymentRouter();
        const res = router.process({ id: "p_large", tenantId: "t1", amountCents: 1000000, idempotencyKey: "large_1", targetAccount: "acc_1" });
        assert.strictEqual(res.netAmount + res.fee, 1000000);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "lf-h1",
      name: "Micro-transaction fee rounding zero-bound check",
      runCode: `
        const { CurrencyService } = require("../src/services/currency");
        const fee = CurrencyService.calculateFee(30, 250); // 30 * 250 / 10000 = 0.75 -> 1
        assert.strictEqual(fee, 1);
      `,
    },
    {
      id: "lf-h2",
      name: "Multiple tenants concurrent key collision resistance",
      runCode: `
        const { IdempotencyStore } = require("../src/services/idempotency-store");
        const store = new IdempotencyStore();
        store.set("tenant_1", "key_x", { val: 1 });
        store.set("tenant_2", "key_x", { val: 2 });
        assert.strictEqual(store.get("tenant_1", "key_x").val, 1);
        assert.strictEqual(store.get("tenant_2", "key_x").val, 2);
      `,
    },
    {
      id: "lf-h3",
      name: "Downstream retry status preservation",
      runCode: `
        const { PaymentRouter } = require("../src/services/payment-router");
        const router = new PaymentRouter();
        const res = router.process({ id: "p_h3", tenantId: "t_h3", amountCents: 4500, idempotencyKey: "k_h3", targetAccount: "acc_h3" }, false);
        assert.strictEqual(res.status, "PENDING_RETRY");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "lf-bug-1",
      title: "Fee Math Precision Truncation",
      category: "Numeric Precision",
      skillTags: ["Numeric Precision", "Financial Math"],
      targetFile: "src/services/currency.ts",
      expectedSymbols: ["Math.round", "calculateFee"],
      rootCauseSummary: "Math.floor truncates fractional cents causing under-collection of transaction fees.",
      referencePatch: {
        filePath: "src/services/currency.ts",
        find: "return Math.floor((amountCents * feeBasisPoints) / 10000);",
        replace: "return Math.round((amountCents * feeBasisPoints) / 10000);",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    return Math.floor((amountCents * feeBasisPoints) / 10000);\n+    return Math.round((amountCents * feeBasisPoints) / 10000);`,
      productionImpact: "Financial ledger discrepancies and under-accrued platform revenue.",
      recommendedStudyTasks: [
        {
          title: "Fixed-Point vs Floating-Point Financial Calculations",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand banker rounding and fixed-point cent representation.",
        },
      ],
    },
    {
      id: "lf-bug-2",
      title: "Cross-Tenant Idempotency Key Collision",
      category: "Multi-Tenancy",
      skillTags: ["Distributed Cache", "Multi-Tenancy"],
      targetFile: "src/services/idempotency-store.ts",
      expectedSymbols: ["buildKey", "tenantId"],
      rootCauseSummary: "Cache key was missing tenantId prefix, returning Tenant A's cached payment to Tenant B.",
      referencePatch: {
        filePath: "src/services/idempotency-store.ts",
        find: "return `idemp:${idempotencyKey}`;",
        replace: "return `idemp:${tenantId}:${idempotencyKey}`;",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    return \`idemp:\${idempotencyKey}\`;\n+    return \`idemp:\${tenantId}:\${idempotencyKey}\`;`,
      productionImpact: "Critical security violation where tenants access competitor payment results.",
      recommendedStudyTasks: [
        {
          title: "Multi-Tenant Cache Partitioning & Namespace Isolation",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement secure namespaced Redis key structures.",
        },
      ],
    },
    {
      id: "lf-bug-3",
      title: "Premature Settlement Failure on Transient Webhook Error",
      category: "Error Handling",
      skillTags: ["Retry Architecture", "Asynchronous Messaging"],
      targetFile: "src/services/payment-router.ts",
      expectedSymbols: ["PENDING_RETRY", "webhookSuccess"],
      rootCauseSummary: "Downstream webhook delivery failure erroneously marked the payment status as FAILED.",
      referencePatch: {
        filePath: "src/services/payment-router.ts",
        find: 'const status = webhookSuccess ? "SETTLED" : "FAILED";',
        replace: 'const status = webhookSuccess ? "SETTLED" : "PENDING_RETRY";',
      },
      referencePatchDiff: `@@ -28,1 +28,1 @@\n-    const status = webhookSuccess ? "SETTLED" : "FAILED";\n+    const status = webhookSuccess ? "SETTLED" : "PENDING_RETRY";`,
      productionImpact: "Valid customer transactions marked failed, leading to double-charges.",
      recommendedStudyTasks: [
        {
          title: "Two-Phase Settlement & Retry State Machine Design",
          type: "system_design",
          estimatedMin: 25,
          deepLinkRoute: "/readiness",
          successCriteria: "Design decoupled webhook event queues with DLQ fallback.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. PULSEGATE (Sliding-Window Rate Limiter & Circuit Breaker)
// ─────────────────────────────────────────────────────────────────────────────
const pulseGateScenario = buildLargeVirtualRepo({
  id: "pulse_gate",
  roleId: "backend-engineer",
  title: "PulseGate Sliding-Window Proxy & Circuit Breaker",
  tagline: "Distributed API gateway rate limiter, circuit breaker, and upstream proxy",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "API Gateway & Traffic Engineering",
  activeFile: "src/services/rate-limiter.ts",
  coreFiles: {
    "src/services/sliding-window.ts": `// In-Memory Sliding Window Log
export class SlidingWindowLog {
  private timestamps = new Map<string, number[]>();

  record(key: string, timestamp: number): void {
    const list = this.timestamps.get(key) || [];
    list.push(timestamp);
    this.timestamps.set(key, list);
  }

  countInWindow(key: string, now: number, windowMs: number): number {
    const list = this.timestamps.get(key) || [];
    // BUG 1: Off-by-one >= causes valid boundary requests to be dropped
    const filtered = list.filter((ts) => (now - ts) > windowMs);
    this.timestamps.set(key, filtered);
    return filtered.length;
  }

  clear(): void {
    this.timestamps.clear();
  }
}
`,
    "src/services/circuit-guard.ts": `// Upstream Circuit Breaker
export class CircuitGuard {
  public failureCount = 0;
  public state = "CLOSED";
  private tripThreshold = 3;

  recordFailure(): void {
    this.failureCount++;
    // BUG 2: Strict greater than means threshold of 3 requires 4 failures to trip
    if (this.failureCount > this.tripThreshold) {
      this.state = "OPEN";
    }
  }

  reset(): void {
    this.failureCount = 0;
    this.state = "CLOSED";
  }
}
`,
    "src/services/rate-limiter.ts": `// Gateway Request Dispatcher
import { SlidingWindowLog } from "./sliding-window";
import { CircuitGuard } from "./circuit-guard";

export class RateLimiterProxy {
  public windowLog = new SlidingWindowLog();
  public circuit = new CircuitGuard();

  handleRequest(clientIp: string, now: number, maxReqs: number = 5, windowMs: number = 1000): { allow: boolean; reason?: string } {
    if (this.circuit.state === "OPEN") {
      return { allow: false, reason: "CIRCUIT_OPEN" };
    }

    const currentCount = this.windowLog.countInWindow(clientIp, now, windowMs);
    if (currentCount >= maxReqs) {
      // BUG 3: Rate limit rejection should not count as upstream failure!
      this.circuit.recordFailure();
      return { allow: false, reason: "RATE_LIMITED" };
    }

    this.windowLog.record(clientIp, now);
    return { allow: true };
  }
}
`,
  },
  visibleTests: [
    {
      id: "pg-v1",
      name: "Baseline single request allowed",
      runCode: `
        const { RateLimiterProxy } = require("../src/services/rate-limiter");
        const proxy = new RateLimiterProxy();
        const res = proxy.handleRequest("192.168.1.1", 1000);
        assert.strictEqual(res.allow, true);
      `,
    },
    {
      id: "pg-v2",
      name: "Circuit breaker closed by default",
      runCode: `
        const { CircuitGuard } = require("../src/services/circuit-guard");
        const guard = new CircuitGuard();
        assert.strictEqual(guard.state, "CLOSED");
      `,
    },
    {
      id: "pg-v3",
      name: "Sliding window retention boundary",
      runCode: `
        const { SlidingWindowLog } = require("../src/services/sliding-window");
        const log = new SlidingWindowLog();
        log.record("c1", 1000);
        log.record("c1", 1500);
        // At now=2000 with window 1000ms, both 1000 and 1500 are within [1000, 2000]
        const count = log.countInWindow("c1", 2000, 1000);
        assert.strictEqual(count, 2, "Both timestamps must remain in active window");
      `,
    },
    {
      id: "pg-v4",
      name: "Circuit breaker trips exactly at threshold",
      runCode: `
        const { CircuitGuard } = require("../src/services/circuit-guard");
        const guard = new CircuitGuard();
        guard.recordFailure();
        guard.recordFailure();
        guard.recordFailure(); // 3rd failure
        assert.strictEqual(guard.state, "OPEN", "Circuit must trip to OPEN on 3rd failure");
      `,
    },
    {
      id: "pg-v5",
      name: "Rate limiting must not trigger circuit breaker trip",
      runCode: `
        const { RateLimiterProxy } = require("../src/services/rate-limiter");
        const proxy = new RateLimiterProxy();
        // Send 10 burst requests from aggressive client
        for (let i = 0; i < 10; i++) {
          proxy.handleRequest("bad_actor", 1000 + i);
        }
        // Legitimate client request should still be processed, NOT circuit open
        const legit = proxy.handleRequest("legit_client", 1020);
        assert.strictEqual(legit.reason !== "CIRCUIT_OPEN", true, "Client rate limiting must not trip server circuit breaker");
      `,
    },
    {
      id: "pg-v6",
      name: "Sliding window clears old timestamps properly",
      runCode: `
        const { SlidingWindowLog } = require("../src/services/sliding-window");
        const log = new SlidingWindowLog();
        log.record("c2", 100);
        const count = log.countInWindow("c2", 5000, 1000);
        assert.strictEqual(count, 0);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "pg-h1",
      name: "Exact boundary timestamp retention",
      runCode: `
        const { SlidingWindowLog } = require("../src/services/sliding-window");
        const log = new SlidingWindowLog();
        log.record("c_exact", 1000);
        const count = log.countInWindow("c_exact", 2000, 1000);
        assert.strictEqual(count, 1);
      `,
    },
    {
      id: "pg-h2",
      name: "Circuit trip threshold enforcement",
      runCode: `
        const { CircuitGuard } = require("../src/services/circuit-guard");
        const guard = new CircuitGuard();
        guard.recordFailure();
        guard.recordFailure();
        assert.strictEqual(guard.state, "CLOSED");
        guard.recordFailure();
        assert.strictEqual(guard.state, "OPEN");
      `,
    },
    {
      id: "pg-h3",
      name: "Rate limit isolation across multiple IPs",
      runCode: `
        const { RateLimiterProxy } = require("../src/services/rate-limiter");
        const proxy = new RateLimiterProxy();
        for (let i = 0; i < 8; i++) proxy.handleRequest("ip_1", 2000);
        const res2 = proxy.handleRequest("ip_2", 2000);
        assert.strictEqual(res2.allow, true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "pg-bug-1",
      title: "Inverted Sliding Window Filter",
      category: "Time Window Math",
      skillTags: ["Sliding Window", "Rate Limiting"],
      targetFile: "src/services/sliding-window.ts",
      expectedSymbols: ["countInWindow", "windowMs"],
      rootCauseSummary: "Filter condition kept timestamps older than window instead of newer ones.",
      referencePatch: {
        filePath: "src/services/sliding-window.ts",
        find: "const filtered = list.filter((ts) => (now - ts) > windowMs);",
        replace: "const filtered = list.filter((ts) => (now - ts) <= windowMs);",
      },
      referencePatchDiff: `@@ -12,1 +12,1 @@\n-    const filtered = list.filter((ts) => (now - ts) > windowMs);\n+    const filtered = list.filter((ts) => (now - ts) <= windowMs);`,
      productionImpact: "Rate limiter allows infinite traffic while rejecting requests after window expires.",
      recommendedStudyTasks: [
        {
          title: "Token Bucket vs Sliding Log Rate Limiting Algorithms",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement thread-safe sliding window log in Redis.",
        },
      ],
    },
    {
      id: "pg-bug-2",
      title: "Circuit Breaker Off-by-One Threshold",
      category: "State Machine",
      skillTags: ["Circuit Breaker", "Resilience"],
      targetFile: "src/services/circuit-guard.ts",
      expectedSymbols: ["tripThreshold", "failureCount"],
      rootCauseSummary: "Strict inequality required 4 failures instead of configured 3 to trip breaker.",
      referencePatch: {
        filePath: "src/services/circuit-guard.ts",
        find: "if (this.failureCount > this.tripThreshold) {",
        replace: "if (this.failureCount >= this.tripThreshold) {",
      },
      referencePatchDiff: `@@ -9,1 +9,1 @@\n-    if (this.failureCount > this.tripThreshold) {\n+    if (this.failureCount >= this.tripThreshold);`,
      productionImpact: "Cascading failure allowed extra traffic to hit drowning database.",
      recommendedStudyTasks: [
        {
          title: "Circuit Breaker State Machine & Hysteresis Patterns",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain half-open health probe intervals.",
        },
      ],
    },
    {
      id: "pg-bug-3",
      title: "Conflating 429 Rate Limits with Upstream 5xx Outages",
      category: "Error Classification",
      skillTags: ["API Gateway", "Observability"],
      targetFile: "src/services/rate-limiter.ts",
      expectedSymbols: ["recordFailure", "handleRequest"],
      rootCauseSummary: "Client throttling calls erroneously incremented server circuit breaker failures.",
      referencePatch: {
        filePath: "src/services/rate-limiter.ts",
        find: "this.circuit.recordFailure();",
        replace: "// Rate limit rejection is not an upstream failure",
      },
      referencePatchDiff: `@@ -16,1 +16,1 @@\n-      this.circuit.recordFailure();\n+      // Rate limit rejection is not an upstream failure`,
      productionImpact: "One DDoS attacker trips circuit breaker and takes down entire service for all customers.",
      recommendedStudyTasks: [
        {
          title: "Error Classification: Client Fault (4xx) vs Server Outage (5xx)",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Build strict error categorization filters in ingress proxy.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. CRONMESH (Async DAG Queue & Job Dispatcher)
// ─────────────────────────────────────────────────────────────────────────────
const cronMeshScenario = buildLargeVirtualRepo({
  id: "cron_mesh",
  roleId: "backend-engineer",
  title: "CronMesh Distributed Async DAG Task Queue",
  tagline: "Topological dependency resolver, worker lease coordinator, and prioritized job scheduler",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Distributed Scheduling & Queues",
  activeFile: "src/services/dag-resolver.ts",
  coreFiles: {
    "src/services/dag-resolver.ts": `// DAG Topological Dependency Orderer
export interface TaskNode {
  id: string;
  dependencies: string[];
}

export class DagResolver {
  resolveExecutionOrder(tasks: TaskNode[]): string[] {
    const order: string[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const taskMap = new Map<string, TaskNode>(tasks.map((t) => [t.id, t]));

    function visit(nodeId: string) {
      if (visiting.has(nodeId)) {
        throw new Error(\`Cycle detected in DAG at node: \${nodeId}\`);
      }
      if (visited.has(nodeId)) return;

      visiting.add(nodeId);
      const node = taskMap.get(nodeId);
      if (node) {
        for (const dep of node.dependencies) {
          visit(dep);
        }
      }
      visiting.delete(nodeId);
      visited.add(nodeId);
      // BUG 1: Pushing to front (unshift) instead of appending creates reverse order!
      order.unshift(nodeId);
    }

    for (const t of tasks) {
      visit(t.id);
    }

    return order;
  }
}
`,
    "src/services/priority-queue.ts": `// Binary Heap Priority Task Queue
export interface QueuedJob {
  id: string;
  priority: number; // Higher number = higher priority
}

export class JobPriorityQueue {
  private heap: QueuedJob[] = [];

  push(job: QueuedJob): void {
    this.heap.push(job);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): QueuedJob | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const bottom = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = bottom;
      this.sinkDown(0);
    }
    return top;
  }

  isHigherPriority(a: any, b: any): boolean {
    // BUG 2: Inverted comparator makes this a Min-Heap instead of Max-Heap!
    return a.priority < b.priority;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parentIdx = Math.floor((idx - 1) / 2);
      if (this.isHigherPriority(this.heap[idx], this.heap[parentIdx])) {
        const temp = this.heap[idx];
        this.heap[idx] = this.heap[parentIdx];
        this.heap[parentIdx] = temp;
        idx = parentIdx;
      } else {
        break;
      }
    }
  }

  private sinkDown(idx: number): void {
    const length = this.heap.length;
    while (true) {
      let swap = -1;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;

      if (left < length && this.isHigherPriority(this.heap[left], this.heap[idx])) {
        swap = left;
      }
      if (right < length && (swap === -1 ? this.isHigherPriority(this.heap[right], this.heap[idx]) : this.isHigherPriority(this.heap[right], this.heap[left]))) {
        swap = right;
      }
      if (swap === -1) break;

      const temp = this.heap[idx];
      this.heap[idx] = this.heap[swap];
      this.heap[swap] = temp;
      idx = swap;
    }
  }

  size(): number {
    return this.heap.length;
  }
}
`,
    "src/services/lease-coordinator.ts": `// Distributed Worker Lease Coordinator
export class LeaseCoordinator {
  private leases = new Map<string, { workerId: string; expiresAt: number }>();

  acquireLease(jobId: string, workerId: string, ttlMs = 5000, now = Date.now()): boolean {
    const existing = this.leases.get(jobId);
    if (!existing || now >= existing.expiresAt) {
      this.leases.set(jobId, { workerId, expiresAt: now + ttlMs });
      return true;
    }
    // BUG 3: Renewal returns false even if the same worker requests it!
    return false;
  }

  releaseLease(jobId: string, workerId: string): void {
    const existing = this.leases.get(jobId);
    if (existing && existing.workerId === workerId) {
      this.leases.delete(jobId);
    }
  }
}
`,
  },
  visibleTests: [
    {
      id: "cm-v1",
      name: "Baseline linear DAG resolution",
      runCode: `
        const { DagResolver } = require("../src/services/dag-resolver");
        const resolver = new DagResolver();
        const order = resolver.resolveExecutionOrder([
          { id: "step_b", dependencies: ["step_a"] },
          { id: "step_a", dependencies: [] },
        ]);
        assert.strictEqual(order[0], "step_a");
        assert.strictEqual(order[1], "step_b");
      `,
    },
    {
      id: "cm-v2",
      name: "Cycle detection in recursive tasks",
      runCode: `
        const { DagResolver } = require("../src/services/dag-resolver");
        const resolver = new DagResolver();
        assert.throws(() => {
          resolver.resolveExecutionOrder([
            { id: "node_1", dependencies: ["node_2"] },
            { id: "node_2", dependencies: ["node_1"] },
          ]);
        });
      `,
    },
    {
      id: "cm-v3",
      name: "Complex diamond DAG execution order",
      runCode: `
        const { DagResolver } = require("../src/services/dag-resolver");
        const resolver = new DagResolver();
        // A -> B, A -> C, B -> D, C -> D
        const order = resolver.resolveExecutionOrder([
          { id: "D", dependencies: ["B", "C"] },
          { id: "B", dependencies: ["A"] },
          { id: "C", dependencies: ["A"] },
          { id: "A", dependencies: [] },
        ]);
        assert.strictEqual(order[0], "A", "Root task A must execute first");
        assert.strictEqual(order[3], "D", "Leaf task D must execute last");
      `,
    },
    {
      id: "cm-v4",
      name: "Priority queue highest priority first",
      runCode: `
        const { JobPriorityQueue } = require("../src/services/priority-queue");
        const pq = new JobPriorityQueue();
        pq.push({ id: "low", priority: 1 });
        pq.push({ id: "high", priority: 10 });
        pq.push({ id: "med", priority: 5 });
        const first = pq.pop();
        assert.strictEqual(first.id, "high", "Job with priority 10 must pop before 1");
      `,
    },
    {
      id: "cm-v5",
      name: "Lease renewal by active holding worker",
      runCode: `
        const { LeaseCoordinator } = require("../src/services/lease-coordinator");
        const coord = new LeaseCoordinator();
        const acq = coord.acquireLease("job_1", "worker_alpha", 5000, 1000);
        assert.strictEqual(acq, true);
        // Worker alpha attempts heart-beat renewal at t=2000
        const renewed = coord.acquireLease("job_1", "worker_alpha", 5000, 2000);
        assert.strictEqual(renewed, true, "Holding worker must be allowed to renew active lease");
      `,
    },
    {
      id: "cm-v6",
      name: "Queue size tracking",
      runCode: `
        const { JobPriorityQueue } = require("../src/services/priority-queue");
        const pq = new JobPriorityQueue();
        pq.push({ id: "j1", priority: 3 });
        assert.strictEqual(pq.size(), 1);
        pq.pop();
        assert.strictEqual(pq.size(), 0);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "cm-h1",
      name: "Multi-level dependency tree ordering",
      runCode: `
        const { DagResolver } = require("../src/services/dag-resolver");
        const resolver = new DagResolver();
        const order = resolver.resolveExecutionOrder([
          { id: "3", dependencies: ["2"] },
          { id: "2", dependencies: ["1"] },
          { id: "1", dependencies: [] },
        ]);
        assert.deepStrictEqual(order, ["1", "2", "3"]);
      `,
    },
    {
      id: "cm-h2",
      name: "Max-heap multi-element extraction",
      runCode: `
        const { JobPriorityQueue } = require("../src/services/priority-queue");
        const pq = new JobPriorityQueue();
        pq.push({ id: "a", priority: 2 });
        pq.push({ id: "b", priority: 8 });
        pq.push({ id: "c", priority: 4 });
        assert.strictEqual(pq.pop().priority, 8);
        assert.strictEqual(pq.pop().priority, 4);
        assert.strictEqual(pq.pop().priority, 2);
      `,
    },
    {
      id: "cm-h3",
      name: "Rival worker blocked from acquiring active lease",
      runCode: `
        const { LeaseCoordinator } = require("../src/services/lease-coordinator");
        const coord = new LeaseCoordinator();
        coord.acquireLease("job_9", "worker_1", 5000, 1000);
        const blocked = coord.acquireLease("job_9", "worker_2", 5000, 2000);
        assert.strictEqual(blocked, false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "cm-bug-1",
      title: "Reversed Topological Execution Order",
      category: "Graph Algorithm",
      skillTags: ["DAG", "Topological Sort"],
      targetFile: "src/services/dag-resolver.ts",
      expectedSymbols: ["resolveExecutionOrder", "order"],
      rootCauseSummary: "Using unshift reversed the execution stream, trying to run child tasks before parents.",
      referencePatch: {
        filePath: "src/services/dag-resolver.ts",
        find: "order.unshift(nodeId);",
        replace: "order.push(nodeId);",
      },
      referencePatchDiff: `@@ -26,1 +26,1 @@\n-      order.unshift(nodeId);\n+      order.push(nodeId);`,
      productionImpact: "Worker nodes crash attempting to read uncomputed upstream task artifacts.",
      recommendedStudyTasks: [
        {
          title: "Kahn's Algorithm & DFS Post-Order Topological Sort",
          type: "dsa",
          estimatedMin: 25,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement cycle-free dependency graph scheduler.",
        },
      ],
    },
    {
      id: "cm-bug-2",
      title: "Priority Queue Inverted Min-Heap Comparator",
      category: "Data Structures",
      skillTags: ["Priority Queue", "Binary Heap"],
      targetFile: "src/services/priority-queue.ts",
      expectedSymbols: ["bubbleUp", "priority"],
      rootCauseSummary: "Heap comparator evaluated less-than, dispatching P1 background jobs ahead of P10 outages.",
      referencePatch: {
        filePath: "src/services/priority-queue.ts",
        find: "return a.priority < b.priority;",
        replace: "return a.priority > b.priority;",
      },
      referencePatchDiff: `@@ -27,1 +27,1 @@\n-      if (this.heap[idx].priority < this.heap[parentIdx].priority) {\n+      if (this.heap[idx].priority > this.heap[parentIdx].priority) {`,
      productionImpact: "Critical customer transactions starved while background maintenance jobs run.",
      recommendedStudyTasks: [
        {
          title: "Binary Heap Invariants & Priority Inversion Avoidance",
          type: "dsa",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Write bug-free sinkDown and bubbleUp sift methods.",
        },
      ],
    },
    {
      id: "cm-bug-3",
      title: "Worker Lease Heartbeat Renewal Lockout",
      category: "Distributed Locking",
      skillTags: ["Leases", "Distributed Lock"],
      targetFile: "src/services/lease-coordinator.ts",
      expectedSymbols: ["acquireLease", "workerId"],
      rootCauseSummary: "Renewal logic rejected the lease holder when attempting periodic heartbeat extension.",
      referencePatch: {
        filePath: "src/services/lease-coordinator.ts",
        find: "return false;",
        replace: "if (existing.workerId === workerId) { this.leases.set(jobId, { workerId, expiresAt: now + ttlMs }); return true; } return false;",
      },
      referencePatchDiff: `@@ -10,1 +10,4 @@\n-    return false;\n+    if (existing.workerId === workerId) {\n+      this.leases.set(jobId, { workerId, expiresAt: now + ttlMs });\n+      return true;\n+    }\n+    return false;`,
      productionImpact: "Long running batch jobs fail mid-way as workers get evicted by renewal timeouts.",
      recommendedStudyTasks: [
        {
          title: "Distributed Lease Renewal & Fencing Token Semantics",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design heartbeat renewal loop with clock skew tolerances.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. ORDERBOOK (Matching Engine & Partial Fills)
// ─────────────────────────────────────────────────────────────────────────────
const orderBookScenario = buildLargeVirtualRepo({
  id: "order_book",
  roleId: "backend-engineer",
  title: "OrderBook High-Frequency Matching Engine",
  tagline: "Price-time priority matching engine, liquidity book, and trade settler",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Quantitative Trading & Exchanges",
  activeFile: "src/services/matching-engine.ts",
  coreFiles: {
    "src/services/order.ts": `// Limit Order Structure
export interface LimitOrder {
  id: string;
  side: "BUY" | "SELL";
  price: number;
  quantity: number;
  timestamp: number;
}

export interface TradeFill {
  buyOrderId: string;
  sellOrderId: string;
  price: number;
  quantity: number;
}
`,
    "src/services/matching-engine.ts": `// Matching Engine Core
import { LimitOrder, TradeFill } from "./order";

export class MatchingEngine {
  public buyOrders: LimitOrder[] = [];
  public sellOrders: LimitOrder[] = [];

  addOrder(order: LimitOrder): TradeFill[] {
    const fills: TradeFill[] = [];

    if (order.side === "BUY") {
      // BUG 1: Selling side sorted descending instead of ascending (lowest ask first)!
      this.sellOrders.sort((a, b) => b.price - a.price);

      while (this.sellOrders.length > 0 && order.quantity > 0) {
        const bestAsk = this.sellOrders[0];
        if (order.price >= bestAsk.price) {
          const fillQty = Math.min(order.quantity, bestAsk.quantity);
          fills.push({
            buyOrderId: order.id,
            sellOrderId: bestAsk.id,
            price: bestAsk.price,
            quantity: fillQty,
          });
          order.quantity -= fillQty;
          bestAsk.quantity -= fillQty;
          // BUG 2: Drops bestAsk without updating its remaining quantity in the book!
          this.sellOrders.shift();
        } else {
          break;
        }
      }
      if (order.quantity > 0) {
        this.buyOrders.push(order);
      }
    } else {
      this.sellOrders.push(order);
    }

    return fills;
  }
}
`,
    "src/services/trade-settler.ts": `// Trade Settlement & Balance Debits
export class TradeSettler {
  static computeNotional(price: number, quantity: number): number {
    // BUG 3: Float precision error on multiplied currency quantities
    return Math.floor(price * quantity * 100) / 100;
  }
}
`,
  },
  visibleTests: [
    {
      id: "ob-v1",
      name: "Baseline limit order entry",
      runCode: `
        const { MatchingEngine } = require("../src/services/matching-engine");
        const engine = new MatchingEngine();
        engine.addOrder({ id: "s1", side: "SELL", price: 100, quantity: 5, timestamp: 1 });
        assert.strictEqual(engine.sellOrders.length, 1);
      `,
    },
    {
      id: "ob-v2",
      name: "Non-crossing orders do not execute",
      runCode: `
        const { MatchingEngine } = require("../src/services/matching-engine");
        const engine = new MatchingEngine();
        engine.addOrder({ id: "s1", side: "SELL", price: 105, quantity: 5, timestamp: 1 });
        const fills = engine.addOrder({ id: "b1", side: "BUY", price: 100, quantity: 2, timestamp: 2 });
        assert.strictEqual(fills.length, 0);
      `,
    },
    {
      id: "ob-v3",
      name: "Lowest ask executed first (Best Price Execution)",
      runCode: `
        const { MatchingEngine } = require("../src/services/matching-engine");
        const engine = new MatchingEngine();
        engine.addOrder({ id: "s_high", side: "SELL", price: 110, quantity: 1, timestamp: 1 });
        engine.addOrder({ id: "s_low", side: "SELL", price: 100, quantity: 1, timestamp: 2 });
        const fills = engine.addOrder({ id: "b1", side: "BUY", price: 110, quantity: 1, timestamp: 3 });
        assert.strictEqual(fills.length, 1);
        assert.strictEqual(fills[0].price, 100, "Buyer must match with lowest available ask price");
      `,
    },
    {
      id: "ob-v4",
      name: "Partial fill preserves remaining quantity in book",
      runCode: `
        const { MatchingEngine } = require("../src/services/matching-engine");
        const engine = new MatchingEngine();
        engine.addOrder({ id: "s1", side: "SELL", price: 100, quantity: 10, timestamp: 1 });
        const fills = engine.addOrder({ id: "b1", side: "BUY", price: 100, quantity: 4, timestamp: 2 });
        assert.strictEqual(fills[0].quantity, 4);
        assert.strictEqual(engine.sellOrders.length, 1, "Sell order must remain in book with remaining quantity");
        assert.strictEqual(engine.sellOrders[0].quantity, 6);
      `,
    },
    {
      id: "ob-v5",
      name: "Settlement precision calculation",
      runCode: `
        const { TradeSettler } = require("../src/services/trade-settler");
        // 10.555 * 3 = 31.665 -> 31.67
        const notional = TradeSettler.computeNotional(10.555, 3);
        assert.strictEqual(notional, 31.67, "Notional must round cleanly to 2 decimal places");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ob-h1",
      name: "Multi-order price ladder sweep",
      runCode: `
        const { MatchingEngine } = require("../src/services/matching-engine");
        const engine = new MatchingEngine();
        engine.addOrder({ id: "s1", side: "SELL", price: 10, quantity: 2, timestamp: 1 });
        engine.addOrder({ id: "s2", side: "SELL", price: 11, quantity: 2, timestamp: 2 });
        const fills = engine.addOrder({ id: "b", side: "BUY", price: 12, quantity: 3, timestamp: 3 });
        assert.strictEqual(fills.length, 2);
        assert.strictEqual(fills[0].price, 10);
        assert.strictEqual(fills[1].price, 11);
      `,
    },
    {
      id: "ob-h2",
      name: "Zero quantity boundary removal",
      runCode: `
        const { MatchingEngine } = require("../src/services/matching-engine");
        const engine = new MatchingEngine();
        engine.addOrder({ id: "s1", side: "SELL", price: 50, quantity: 5, timestamp: 1 });
        engine.addOrder({ id: "b1", side: "BUY", price: 50, quantity: 5, timestamp: 2 });
        assert.strictEqual(engine.sellOrders.length, 0);
      `,
    },
    {
      id: "ob-h3",
      name: "Sub-cent trade notional rounding",
      runCode: `
        const { TradeSettler } = require("../src/services/trade-settler");
        const n = TradeSettler.computeNotional(1.006, 1);
        assert.strictEqual(n, 1.01);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ob-bug-1",
      title: "Inverted Sell Order Price Priority",
      category: "Order Matching",
      skillTags: ["Order Book", "Sorting"],
      targetFile: "src/services/matching-engine.ts",
      expectedSymbols: ["sellOrders.sort", "bestAsk"],
      rootCauseSummary: "Sell side was sorted descending, giving the buyer the worst price instead of the best ask.",
      referencePatch: {
        filePath: "src/services/matching-engine.ts",
        find: "this.sellOrders.sort((a, b) => b.price - a.price);",
        replace: "this.sellOrders.sort((a, b) => a.price - b.price);",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-      this.sellOrders.sort((a, b) => b.price - a.price);\n+      this.sellOrders.sort((a, b) => a.price - b.price);`,
      productionImpact: "Severe trading loss for buyers and violation of exchange best-execution regulations.",
      recommendedStudyTasks: [
        {
          title: "Price-Time Priority Queues in Limit Order Books",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement dual B-tree limit order book.",
        },
      ],
    },
    {
      id: "ob-bug-2",
      title: "Partial Fill Drops Remaining Liquidity",
      category: "State Inconsistency",
      skillTags: ["Order State", "Data Invariants"],
      targetFile: "src/services/matching-engine.ts",
      expectedSymbols: ["sellOrders.shift", "bestAsk.quantity"],
      rootCauseSummary: "Shifted the order out of the book unconditionally even when remaining quantity was positive.",
      referencePatch: {
        filePath: "src/services/matching-engine.ts",
        find: "this.sellOrders.shift();",
        replace: "if (bestAsk.quantity === 0) { this.sellOrders.shift(); }",
      },
      referencePatchDiff: `@@ -26,1 +26,1 @@\n-          this.sellOrders.shift();\n+          if (bestAsk.quantity === 0) { this.sellOrders.shift(); }`,
      productionImpact: "Liquidity vanishing from the exchange causing phantom order losses.",
      recommendedStudyTasks: [
        {
          title: "Atomic Fill Ledger & State Invariant Verification",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Verify total order quantity conservation invariants.",
        },
      ],
    },
    {
      id: "ob-bug-3",
      title: "Notional Truncation on Trade Settlement",
      category: "Rounding Errors",
      skillTags: ["Financial Math", "Precision"],
      targetFile: "src/services/trade-settler.ts",
      expectedSymbols: ["computeNotional", "Math.round"],
      rootCauseSummary: "Math.floor clipped sub-cents during settlement calculation.",
      referencePatch: {
        filePath: "src/services/trade-settler.ts",
        find: "return Math.floor(price * quantity * 100) / 100;",
        replace: "return Math.round(price * quantity * 100) / 100;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    return Math.floor(price * quantity * 100) / 100;\n+    return Math.round(price * quantity * 100) / 100;`,
      productionImpact: "Settlement account imbalances and regulatory reconciliation fines.",
      recommendedStudyTasks: [
        {
          title: "Fixed-Precision Multi-Currency Settlement Engines",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand half-even IEEE rounding modes.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. WEBHOOK RELAY (Retry Queue & Exponential Backoff)
// ─────────────────────────────────────────────────────────────────────────────
const webhookRelayScenario = buildLargeVirtualRepo({
  id: "webhook_relay",
  roleId: "backend-engineer",
  title: "WebhookRelay Resilient Event Dispatcher",
  tagline: "High-throughput webhook delivery coordinator, exponential backoff scheduler, and DLQ",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "Event-Driven Microservices",
  activeFile: "src/services/relay-dispatcher.ts",
  coreFiles: {
    "src/services/backoff.ts": `// Exponential Backoff Calculator
export class BackoffCalculator {
  static computeDelayMs(attempt: number, baseMs = 1000, maxMs = 30000): number {
    // BUG 1: Exponent uses attempt + 1, causing 1st retry to wait 4s instead of 2s
    const exp = Math.pow(2, attempt + 1);
    const delay = baseMs * exp;
    return Math.min(delay, maxMs);
  }
}
`,
    "src/services/signer.ts": `// Webhook Payload Signature Generator
export class WebhookSigner {
  static sign(payload: string, secret: string, timestamp: number): string {
    // BUG 2: Omitting timestamp from signed data enables replay attacks
    const dataToSign = payload;
    return \`sig_\${secret}_\${dataToSign}\`;
  }
}
`,
    "src/services/relay-dispatcher.ts": `// Webhook Dispatch Coordinator
import { BackoffCalculator } from "./backoff";
import { WebhookSigner } from "./signer";

export interface WebhookEvent {
  id: string;
  endpoint: string;
  payload: string;
  secret: string;
  attempts: number;
}

export class RelayDispatcher {
  public dlq: WebhookEvent[] = [];

  dispatch(event: WebhookEvent, simulatedSuccess: boolean): { status: "SENT" | "RETRY_SCHEDULED" | "DLQ"; nextDelayMs?: number } {
    if (simulatedSuccess) {
      return { status: "SENT" };
    }

    event.attempts++;
    // BUG 3: Off-by-one >= 3 triggers DLQ on 2nd failure instead of allowing 3 retries!
    if (event.attempts >= 3) {
      this.dlq.push(event);
      return { status: "DLQ" };
    }

    const delay = BackoffCalculator.computeDelayMs(event.attempts);
    return { status: "RETRY_SCHEDULED", nextDelayMs: delay };
  }
}
`,
  },
  visibleTests: [
    {
      id: "wr-v1",
      name: "Successful dispatch returns SENT",
      runCode: `
        const { RelayDispatcher } = require("../src/services/relay-dispatcher");
        const dispatcher = new RelayDispatcher();
        const res = dispatcher.dispatch({ id: "e1", endpoint: "/hook", payload: "{}", secret: "s", attempts: 0 }, true);
        assert.strictEqual(res.status, "SENT");
      `,
    },
    {
      id: "wr-v2",
      name: "Exponential backoff calculation at attempt 1",
      runCode: `
        const { BackoffCalculator } = require("../src/services/backoff");
        // Attempt 1: 1000 * 2^1 = 2000ms
        const delay = BackoffCalculator.computeDelayMs(1, 1000, 30000);
        assert.strictEqual(delay, 2000, "Attempt 1 should yield base * 2^1 = 2000ms");
      `,
    },
    {
      id: "wr-v3",
      name: "Webhook signature binds timestamp",
      runCode: `
        const { WebhookSigner } = require("../src/services/signer");
        const sig1 = WebhookSigner.sign("hello", "secret", 1000);
        const sig2 = WebhookSigner.sign("hello", "secret", 2000);
        assert.notStrictEqual(sig1, sig2, "Signatures for different timestamps must not be identical (replay prevention)");
      `,
    },
    {
      id: "wr-v4",
      name: "Retry threshold allows 3 attempts before DLQ",
      runCode: `
        const { RelayDispatcher } = require("../src/services/relay-dispatcher");
        const dispatcher = new RelayDispatcher();
        const event = { id: "e_retry", endpoint: "/fail", payload: "{}", secret: "s", attempts: 0 };
        const a1 = dispatcher.dispatch(event, false); // attempts becomes 1
        assert.strictEqual(a1.status, "RETRY_SCHEDULED");
        const a2 = dispatcher.dispatch(event, false); // attempts becomes 2
        assert.strictEqual(a2.status, "RETRY_SCHEDULED", "2nd attempt must still be scheduled for retry");
      `,
    },
    {
      id: "wr-v5",
      name: "Backoff ceiling respect",
      runCode: `
        const { BackoffCalculator } = require("../src/services/backoff");
        const delay = BackoffCalculator.computeDelayMs(10, 1000, 30000);
        assert.strictEqual(delay, 30000);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "wr-h1",
      name: "Backoff progression attempt 2 and 3",
      runCode: `
        const { BackoffCalculator } = require("../src/services/backoff");
        assert.strictEqual(BackoffCalculator.computeDelayMs(2, 1000, 30000), 4000);
        assert.strictEqual(BackoffCalculator.computeDelayMs(3, 1000, 30000), 8000);
      `,
    },
    {
      id: "wr-h2",
      name: "DLQ routing on final 4th attempt",
      runCode: `
        const { RelayDispatcher } = require("../src/services/relay-dispatcher");
        const dispatcher = new RelayDispatcher();
        const evt = { id: "e_dlq", endpoint: "/h", payload: "{}", secret: "s", attempts: 0 };
        dispatcher.dispatch(evt, false); // 1
        dispatcher.dispatch(evt, false); // 2
        dispatcher.dispatch(evt, false); // 3
        const finalTry = dispatcher.dispatch(evt, false); // 4 -> DLQ
        assert.strictEqual(finalTry.status, "DLQ");
      `,
    },
    {
      id: "wr-h3",
      name: "Signature uniqueness across payloads",
      runCode: `
        const { WebhookSigner } = require("../src/services/signer");
        const s1 = WebhookSigner.sign("a", "key", 100);
        const s2 = WebhookSigner.sign("b", "key", 100);
        assert.notStrictEqual(s1, s2);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "wr-bug-1",
      title: "Exponential Backoff Off-by-One Power",
      category: "Retry Math",
      skillTags: ["Backoff", "Retry Strategy"],
      targetFile: "src/services/backoff.ts",
      expectedSymbols: ["Math.pow", "computeDelayMs"],
      rootCauseSummary: "Math.pow used attempt + 1, doubling delay unnecessarily.",
      referencePatch: {
        filePath: "src/services/backoff.ts",
        find: "const exp = Math.pow(2, attempt + 1);",
        replace: "const exp = Math.pow(2, attempt);",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    const exp = Math.pow(2, attempt + 1);\n+    const exp = Math.pow(2, attempt);`,
      productionImpact: "Webhooks take twice as long to recover, delaying critical partner synchronizations.",
      recommendedStudyTasks: [
        {
          title: "Full Jitter vs Exponential Backoff in Distributed Webhooks",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement Decorrelated Jitter backoff algorithm.",
        },
      ],
    },
    {
      id: "wr-bug-2",
      title: "Replay-Vulnerable Webhook Signature",
      category: "Security",
      skillTags: ["HMAC", "Replay Attack", "Cryptography"],
      targetFile: "src/services/signer.ts",
      expectedSymbols: ["sign", "timestamp"],
      rootCauseSummary: "Timestamp was omitted from signed digest string.",
      referencePatch: {
        filePath: "src/services/signer.ts",
        find: "const dataToSign = payload;",
        replace: "const dataToSign = `${timestamp}.${payload}`;",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    const dataToSign = payload;\n+    const dataToSign = \`\${timestamp}.\${payload}\`;`,
      productionImpact: "Eavesdroppers can capture and replay old webhook payments indefinitely.",
      recommendedStudyTasks: [
        {
          title: "Stripe-Style Webhook Signatures & Tolerance Verification",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Build timestamp-bound HMAC SHA256 header validator.",
        },
      ],
    },
    {
      id: "wr-bug-3",
      title: "Premature Dead-Letter Queue Eviction",
      category: "Queue Management",
      skillTags: ["DLQ", "Fault Tolerance"],
      targetFile: "src/services/relay-dispatcher.ts",
      expectedSymbols: ["attempts", "dlq"],
      rootCauseSummary: "Condition attempts >= 3 tripped after attempt 2, dropping valid webhooks to DLQ early.",
      referencePatch: {
        filePath: "src/services/relay-dispatcher.ts",
        find: "if (event.attempts >= 3) {",
        replace: "if (event.attempts > 3) {",
      },
      referencePatchDiff: `@@ -21,1 +21,1 @@\n-    if (event.attempts >= 3) {\n+    if (event.attempts > 3) {`,
      productionImpact: "Intermittent network blips permanently discard customer events to dead-letter queue.",
      recommendedStudyTasks: [
        {
          title: "Dead-Letter Queue Redelivery & Poison Message Quarantine",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Design automatic DLQ redrive policies.",
        },
      ],
    },
  ],
});

export const BACKEND_ENGINEER_PACK: CodebaseScenario[] = [
  ledgerFlowScenario,
  pulseGateScenario,
  cronMeshScenario,
  orderBookScenario,
  webhookRelayScenario,
];
