import type {
  CodebaseScenario,
  GroundTruthBug,
  ScenarioTestDefinition,
} from "./scenarios";

export type ComprehensionRoleId =
  | "full-stack-sde"
  | "frontend-developer"
  | "backend-engineer"
  | "ml-data-engineer"
  | "devops-cloud-engineer"
  | "cloud-sre"
  | "data-analyst"
  | "mobile-app-developer"
  | "cybersecurity-systems-engineer";

export interface RepoTestInput {
  id: string;
  name: string;
  description?: string;
  runCode: string;
}

export interface RepoScaffoldInput {
  id: string;
  roleId: ComprehensionRoleId;
  title: string;
  tagline: string;
  difficulty: "Medium" | "Medium-Hard" | "Hard";
  estimatedMinutes: number;
  domain: string;
  activeFile: string;
  coreFiles: Record<string, string>;
  visibleTests: RepoTestInput[];
  hiddenTests: RepoTestInput[];
  groundTruthBugs: GroundTruthBug[];
  redHerrings?: Record<string, string>;
  readmeOverview?: string;
}

export function buildLargeVirtualRepo(input: RepoScaffoldInput): CodebaseScenario {
  const {
    id,
    roleId,
    title,
    tagline,
    difficulty,
    estimatedMinutes,
    domain,
    activeFile,
    coreFiles,
    visibleTests,
    hiddenTests,
    groundTruthBugs,
    redHerrings = {},
    readmeOverview = "",
  } = input;

  const repoFiles: Record<string, string> = {};

  // 1. package.json
  repoFiles["package.json"] = JSON.stringify(
    {
      name: `@placement/${id}`,
      version: "2.4.0",
      description: tagline,
      main: activeFile,
      scripts: {
        test: `virtual-runner run tests/${id}.test.ts`,
        lint: "eslint src/**/*.ts",
        build: "tsc --noEmit",
      },
      dependencies: {
        dotenv: "^16.4.5",
        zod: "^3.23.8",
      },
      devDependencies: {
        typescript: "^5.5.0",
      },
    },
    null,
    2
  );

  // 2. README.md
  repoFiles["README.md"] = `# ${title}
> ${tagline}

**Role Domain:** ${domain} (${roleId})  
**Target SLA / Time Limit:** ${estimatedMinutes} Minutes  
**Initial Test Health:** ${visibleTests.length} Automated Unit Tests (${visibleTests.length >= 6 ? "3 Passing, " + (visibleTests.length - 3) + " Failing" : "Multiple Failing"})

## Overview
${readmeOverview || tagline}

## Key Directory Structure
- \`src/config/env.ts\`: Environment loader and system thresholds
- \`src/utils/logger.ts\`: Structured telemetry and trace logger
- \`src/utils/metrics.ts\`: Prometheus-compatible latency and error counters
- \`src/middleware/tracing.ts\`: Request context propagation and correlation IDs
- \`src/models/types.ts\`: Domain contracts and shared state interfaces
- \`src/helpers/validators.ts\`: Schema constraints and integrity guards
- Core domain logic in \`src/services/\` or \`src/core/\`

## Instructions
1. Inspect the failing test output using the Test Runner drawer below.
2. Use **Ctrl+Shift+F** to locate symbol definitions and trace cross-module call stacks.
3. Identify all 3 root-cause defects and make surgical corrections in the target files.
4. Run tests frequently to verify your fix passes without introducing regressions.
`;

  // 3. Shared Standard Role Boilerplate
  repoFiles["src/config/env.ts"] = `// System Configuration & Runtime Thresholds
export interface AppConfig {
  env: "production" | "staging" | "development";
  logLevel: "debug" | "info" | "warn" | "error";
  maxConcurrency: number;
  timeoutMs: number;
  retryAttempts: number;
  enableTelemetry: boolean;
}

export const config: AppConfig = {
  env: "production",
  logLevel: "info",
  maxConcurrency: 100,
  timeoutMs: 3000,
  retryAttempts: 3,
  enableTelemetry: true,
};
`;

  repoFiles["src/utils/logger.ts"] = `// Structured Audit Logger
import { config } from "../config/env";

export interface LogEntry {
  level: string;
  message: string;
  timestamp: number;
  context?: Record<string, any>;
}

export class Logger {
  private buffer: LogEntry[] = [];

  info(message: string, context?: Record<string, any>): void {
    this.record("INFO", message, context);
  }

  warn(message: string, context?: Record<string, any>): void {
    this.record("WARN", message, context);
  }

  error(message: string, context?: Record<string, any>): void {
    this.record("ERROR", message, context);
  }

  private record(level: string, message: string, context?: Record<string, any>): void {
    const entry: LogEntry = { level, message, timestamp: Date.now(), context };
    this.buffer.push(entry);
    if (this.buffer.length > 500) this.buffer.shift();
  }

  getRecentLogs(): LogEntry[] {
    return [...this.buffer];
  }

  clear(): void {
    this.buffer = [];
  }
}

export const logger = new Logger();
`;

  repoFiles["src/utils/metrics.ts"] = `// Latency & Error Counters
export interface MetricSample {
  name: string;
  value: number;
  tags?: Record<string, string>;
  timestamp: number;
}

export class MetricsCollector {
  private counters = new Map<string, number>();
  private timings = new Map<string, number[]>();

  increment(name: string, delta: number = 1): void {
    const current = this.counters.get(name) || 0;
    this.counters.set(name, current + delta);
  }

  timing(name: string, durationMs: number): void {
    const list = this.timings.get(name) || [];
    list.push(durationMs);
    if (list.length > 100) list.shift();
    this.timings.set(name, list);
  }

  getCounter(name: string): number {
    return this.counters.get(name) || 0;
  }

  reset(): void {
    this.counters.clear();
    this.timings.clear();
  }
}

export const metrics = new MetricsCollector();
`;

  repoFiles["src/middleware/tracing.ts"] = `// Request Correlation & Tracing
export interface TraceContext {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  startTime: number;
}

export function createTraceContext(parent?: TraceContext): TraceContext {
  const randHex = () => Math.random().toString(16).substring(2, 10);
  return {
    traceId: parent ? parent.traceId : \`trace-\${randHex()}-\${Date.now()}\`,
    spanId: \`span-\${randHex()}\`,
    parentSpanId: parent?.spanId,
    startTime: Date.now(),
  };
}
`;

  repoFiles["src/models/types.ts"] = `// Shared Base Types
export interface BaseEntity {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
`;

  repoFiles["src/helpers/validators.ts"] = `// Validation Utilities
export function isNonEmptyString(val: any): boolean {
  return typeof val === "string" && val.trim().length > 0;
}

export function isPositiveNumber(val: any): boolean {
  return typeof val === "number" && !isNaN(val) && val > 0;
}

export function validatePayload(payload: any, requiredKeys: string[]): boolean {
  if (!payload || typeof payload !== "object") return false;
  return requiredKeys.every((key) => payload[key] !== undefined && payload[key] !== null);
}
`;

  // 4. Red-herring modules to create a realistic large-codebase exploration challenge
  repoFiles["src/utils/cache.ts"] = `// In-Memory LRU Cache (Red-Herring / Supporting Module)
export class SimpleCache<K, V> {
  private store = new Map<K, { value: V; expiresAt: number }>();
  private defaultTtlMs: number;

  constructor(defaultTtlMs = 60000) {
    this.defaultTtlMs = defaultTtlMs;
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: K, value: V, ttlMs?: number): void {
    const expiresAt = Date.now() + (ttlMs ?? this.defaultTtlMs);
    this.store.set(key, { value, expiresAt });
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}
`;

  repoFiles["src/utils/circuit-breaker.ts"] = `// Circuit Breaker Guard (Red-Herring / Supporting Module)
export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export class CircuitBreaker {
  public state: CircuitState = "CLOSED";
  private failureCount = 0;
  private readonly threshold: number;
  private readonly resetTimeoutMs: number;
  private nextAttempt = 0;

  constructor(threshold = 5, resetTimeoutMs = 10000) {
    this.threshold = threshold;
    this.resetTimeoutMs = resetTimeoutMs;
  }

  async execute(action: any) {
    if (this.state === "OPEN") {
      if (Date.now() > this.nextAttempt) {
        this.state = "HALF_OPEN";
      } else {
        throw new Error("CircuitBreaker is OPEN");
      }
    }

    try {
      const result = await action();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess() {
    this.failureCount = 0;
    this.state = "CLOSED";
  }

  private onFailure() {
    this.failureCount++;
    if (this.failureCount >= this.threshold) {
      this.state = "OPEN";
      this.nextAttempt = Date.now() + this.resetTimeoutMs;
    }
  }
}
`;

  repoFiles["src/services/telemetry-reporter.ts"] = `// Telemetry Dispatcher (Red-Herring / Supporting Module)
import { logger } from "../utils/logger";
import { metrics } from "../utils/metrics";

export class TelemetryReporter {
  static reportHealth() {
    return {
      status: "HEALTHY",
      uptime: process.uptime ? process.uptime() : 120,
      totalErrors: metrics.getCounter("errors"),
    };
  }

  static flush(): void {
    logger.info("Telemetry flushed");
  }
}
`;

  // Merge extra red herrings
  for (const [rPath, rContent] of Object.entries(redHerrings)) {
    repoFiles[rPath] = rContent;
  }

  // Merge core domain files containing bugs
  for (const [cPath, cContent] of Object.entries(coreFiles)) {
    repoFiles[cPath] = cContent;
  }

  // 5. Test Suite File: tests/${id}.test.ts
  const visibleCasesJs = visibleTests
    .map(
      (t) => `  {
    id: ${JSON.stringify(t.id)},
    name: ${JSON.stringify(t.name)},
    run: async function (assert, require) {
${t.runCode.trim()}
    }
  }`
    )
    .join(",\n");

  const hiddenCasesJs = hiddenTests
    .map(
      (ht) => `  {
    id: ${JSON.stringify(ht.id)},
    name: ${JSON.stringify(ht.name)},
    run: async function (assert, require) {
${ht.runCode.trim()}
    }
  }`
    )
    .join(",\n");

  repoFiles[`tests/${id}.test.ts`] = `// Unit & Integration Test Suite for ${title}
// Execute via virtual runner harness

export const testCases = [
${visibleCasesJs}
];

export const hiddenTestCases = [
${hiddenCasesJs}
];

// Fallback monolithic runner
export async function runTests(assert: any) {
  for (let i = 0; i < testCases.length; i++) {
    await testCases[i].run(assert, require);
  }
}
`;

  // Transform tests to ScenarioTestDefinition for UI
  const tests: ScenarioTestDefinition[] = visibleTests.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description || t.name,
    testFunctionCode: t.runCode,
    isHidden: false,
  }));

  const hidden: ScenarioTestDefinition[] = hiddenTests.map((ht) => ({
    id: ht.id,
    name: ht.name,
    description: ht.description || ht.name,
    testFunctionCode: ht.runCode,
    isHidden: true,
  }));

  return {
    id,
    title,
    tagline,
    difficulty,
    estimatedMinutes,
    domain,
    primaryLanguage: "typescript",
    files: repoFiles,
    activeFile,
    tests,
    hiddenTests: hidden,
    groundTruthBugs,
    readmeMarkdown: repoFiles["README.md"],
  };
}
