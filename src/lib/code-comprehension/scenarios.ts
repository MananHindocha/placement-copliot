/**
 * Placement Co-pilot: Large-Codebase Debugging Lab Scenarios
 *
 * 3 Production-grade unfamiliar multi-file TypeScript/JavaScript codebases
 * (18–24 realistic files each across src/config, src/core, src/services,
 * src/middleware, src/utils, src/repositories, tests, README.md, totaling 1,200–1,800+ lines)
 * with interconnected defects, unit tests, and hidden regression tests.
 */

export interface RecommendedStudyTask {
  title: string;
  type: "dsa" | "concept_drill" | "code_lab_retry" | "system_design" | "reading";
  estimatedMin: number;
  deepLinkRoute: string;
  successCriteria: string;
}

export interface GroundTruthBug {
  id: string;
  title: string;
  category?: string;
  skillTags?: string[];
  targetFile: string;
  expectedSymbols: string[];
  rootCauseSummary: string;
  referencePatch?: { filePath: string; find: string; replace: string };
  referencePatchDiff: string;
  productionImpact: string;
  recommendedStudyTasks?: RecommendedStudyTask[];
}

export interface ScenarioTestDefinition {
  id: string;
  name: string;
  description: string;
  testFunctionCode: string;
  isHidden?: boolean;
}

export interface CodebaseScenario {
  id: string;
  title: string;
  tagline: string;
  difficulty: "Medium" | "Medium-Hard" | "Hard";
  estimatedMinutes: number;
  domain: string;
  primaryLanguage: "typescript" | "javascript";
  files: Record<string, string>; // path -> content
  activeFile: string;
  tests: ScenarioTestDefinition[];
  hiddenTests: ScenarioTestDefinition[];
  groundTruthBugs: GroundTruthBug[];
  readmeMarkdown: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// SCENARIO 1: LedgerFlow (Distributed Payment & Idempotency Gateway)
// ─────────────────────────────────────────────────────────────────────────────

const LEDGERFLOW_FILES: Record<string, string> = {
  "README.md": `# LedgerFlow Core Payment Engine (v2.4)

High-throughput multi-tenant payment ledger, idempotency coordinator, and settlement dispatcher.

## Architecture
- \`src/config/env.ts\`: Gateway runtime configuration & limits
- \`src/types/payment.ts\`: Ledger domain interfaces & state enums
- \`src/types/wallet.ts\`: Wallet balances & ledger entry structures
- \`src/utils/money.ts\`: High-precision multi-currency math & fee calculations
- \`src/utils/hash.ts\`: Payload hashing & deterministic signature verification
- \`src/utils/logger.ts\`: Structured audit log telemetry
- \`src/repositories/ledger-repo.ts\`: In-memory double-entry accounting store
- \`src/repositories/wallet-repo.ts\`: Wallet entity persistence
- \`src/repositories/idempotency-repo.ts\`: Idempotency record persistent cache
- \`src/middleware/auth-validator.ts\`: Merchant API key & signature validator
- \`src/middleware/rate-limiter.ts\`: Token bucket merchant limiter
- \`src/services/idempotency-store.ts\`: Distributed deduplication coordinator
- \`src/services/currency-converter.ts\`: Spot rate currency exchange provider
- \`src/services/audit-trail.ts\`: Immutable compliance audit trail
- \`src/services/ledger-service.ts\`: Double-entry atomic transaction coordinator
- \`src/services/wallet-service.ts\`: Balance reserve & settlement service
- \`src/services/webhook-dispatcher.ts\`: Asynchronous merchant webhook dispatcher
- \`src/core/payment-gateway.ts\`: Public facade coordinating authorization & settlement
- \`tests/ledgerflow.test.ts\`: Automated integration and unit test suite

## Known Issues Reported in Production
1. Merchant settlement reports show fractional cent discrepancies when fee splits execute across currencies.
2. Distinct merchants using common payment reference numbers (e.g., \`INV-1001\`) experience unexpected duplicate request rejections.
3. Network blips during webhook delivery intermittently corrupt transaction records from SETTLED back into PENDING.
`,

  "src/config/env.ts": `export const GatewayConfig = {
  PORT: 8080,
  DEFAULT_CURRENCY: "USD",
  SUPPORTED_CURRENCIES: ["USD", "EUR", "GBP", "INR", "SGD"],
  BASE_FEE_BPS: 25, // 0.25%
  IDEMPOTENCY_TTL_SEC: 86400,
  MAX_TRANSACTION_AMOUNT_CENTS: 100000000, // $1,000,000.00
  WEBHOOK_MAX_RETRIES: 3,
  WEBHOOK_TIMEOUT_MS: 4000,
  AUDIT_SAMPLE_RATE: 1.0,
};
`,

  "src/types/payment.ts": `export type PaymentStatus = "INITIATED" | "AUTHORIZED" | "SETTLED" | "FAILED" | "PENDING";

export interface PaymentRequest {
  tenantId: string;
  idempotencyKey: string;
  amountCents: number;
  currency: string;
  sourceWalletId: string;
  destinationWalletId: string;
  metadata?: Record<string, string>;
}

export interface PaymentResult {
  transactionId: string;
  tenantId: string;
  status: PaymentStatus;
  grossAmountCents: number;
  feeAmountCents: number;
  netAmountCents: number;
  currency: string;
  createdAt: string;
  settledAt?: string;
  idempotentReplay?: boolean;
}
`,

  "src/types/wallet.ts": `export interface Wallet {
  id: string;
  tenantId: string;
  currency: string;
  balanceCents: number;
  reservedCents: number;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  transactionId: string;
  tenantId: string;
  walletId: string;
  direction: "CREDIT" | "DEBIT";
  amountCents: number;
  currency: string;
  timestamp: string;
}
`,

  "src/utils/money.ts": `// High-precision monetary utilities
// Note: Standard IEEE 754 floats introduce drift if converted improperly!

export function calculateFeeCents(amountCents: number, basisPoints: number): number {
  // BUG #1: Floating-point division and premature rounding causes fractional drift
  // e.g. amountCents * (basisPoints / 10000) causes floating point inaccuracies like 24.999999999999996
  // Proper fix: Math.round((amountCents * basisPoints) / 10000)
  const feeRate = basisPoints / 10000;
  return Math.floor(amountCents * feeRate);
}

export function splitSettlement(
  totalCents: number,
  splits: { ratio: number; recipientId: string }[]
): { recipientId: string; amountCents: number }[] {
  let distributed = 0;
  const results: { recipientId: string; amountCents: number }[] = [];

  for (let i = 0; i < splits.length; i++) {
    if (i === splits.length - 1) {
      results.push({
        recipientId: splits[i].recipientId,
        amountCents: totalCents - distributed,
      });
    } else {
      const share = Math.floor(totalCents * splits[i].ratio);
      distributed += share;
      results.push({ recipientId: splits[i].recipientId, amountCents: share });
    }
  }
  return results;
}

export function formatCurrency(amountCents: number, currency: string): string {
  const dollars = (amountCents / 100).toFixed(2);
  return \`\${currency} \${dollars}\`;
}
`,

  "src/utils/hash.ts": `export function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}

export function generateTransactionId(tenantId: string): string {
  const seed = \`\${tenantId}-\${Date.now()}-\${Math.random()}\`;
  return \`tx_\${simpleHash(seed)}\`;
}
`,

  "src/utils/logger.ts": `export class AuditLogger {
  private static logs: Array<{ timestamp: string; level: string; msg: string; context: any }> = [];

  static log(level: "INFO" | "WARN" | "ERROR", msg: string, context: any = {}) {
    this.logs.push({
      timestamp: new Date().toISOString(),
      level,
      msg,
      context,
    });
  }

  static getLogs() {
    return [...this.logs];
  }

  static clear() {
    this.logs = [];
  }
}
`,

  "src/repositories/ledger-repo.ts": `import type { LedgerEntry } from "../types/wallet";

export class LedgerRepository {
  private entries: LedgerEntry[] = [];

  record(entry: LedgerEntry): void {
    this.entries.push({ ...entry });
  }

  findByTransaction(transactionId: string): LedgerEntry[] {
    return this.entries.filter((e) => e.transactionId === transactionId);
  }

  getAll(): LedgerEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }
}
`,

  "src/repositories/wallet-repo.ts": `import type { Wallet } from "../types/wallet";

export class WalletRepository {
  private wallets = new Map<string, Wallet>();

  save(wallet: Wallet): void {
    this.wallets.set(wallet.id, { ...wallet });
  }

  findById(id: string): Wallet | null {
    const w = this.wallets.get(id);
    return w ? { ...w } : null;
  }

  clear(): void {
    this.wallets.clear();
  }
}
`,

  "src/repositories/idempotency-repo.ts": `export interface IdempotencyRecord {
  key: string;
  responsePayload: any;
  createdAt: number;
}

export class IdempotencyRepository {
  private store = new Map<string, IdempotencyRecord>();

  get(key: string): IdempotencyRecord | null {
    return this.store.get(key) || null;
  }

  set(key: string, record: IdempotencyRecord): void {
    this.store.set(key, record);
  }

  clear(): void {
    this.store.clear();
  }
}
`,

  "src/middleware/auth-validator.ts": `export class AuthValidator {
  static validateMerchant(apiKey?: string): boolean {
    if (!apiKey) return false;
    return apiKey.startsWith("mk_live_") || apiKey.startsWith("mk_test_");
  }
}
`,

  "src/middleware/rate-limiter.ts": `export class MerchantRateLimiter {
  private static limits = new Map<string, number>();

  static checkLimit(tenantId: string, maxPerSec = 100): boolean {
    const current = this.limits.get(tenantId) || 0;
    if (current >= maxPerSec) return false;
    this.limits.set(tenantId, current + 1);
    return true;
  }

  static reset() {
    this.limits.clear();
  }
}
`,

  "src/services/idempotency-store.ts": `import { IdempotencyRepository } from "../repositories/idempotency-repo";
import { GatewayConfig } from "../config/env";

export class IdempotencyStore {
  constructor(private repo: IdempotencyRepository) {}

  /**
   * Generates a storage key for deduplicating merchant requests.
   * BUG #2: Omits tenantId from the cache key!
   * If Tenant A and Tenant B both send idempotency key "order-1001",
   * Tenant B is falsely treated as a duplicate replay of Tenant A's transaction!
   */
  private buildKey(tenantId: string, idempotencyKey: string): string {
    // BUG HERE: Should be \`\${tenantId}:\${idempotencyKey}\`
    return idempotencyKey;
  }

  find(tenantId: string, idempotencyKey: string) {
    const cacheKey = this.buildKey(tenantId, idempotencyKey);
    const record = this.repo.get(cacheKey);
    if (!record) return null;

    const ageSec = (Date.now() - record.createdAt) / 1000;
    if (ageSec > GatewayConfig.IDEMPOTENCY_TTL_SEC) {
      return null;
    }
    return record.responsePayload;
  }

  save(tenantId: string, idempotencyKey: string, payload: any) {
    const cacheKey = this.buildKey(tenantId, idempotencyKey);
    this.repo.set(cacheKey, {
      key: cacheKey,
      responsePayload: payload,
      createdAt: Date.now(),
    });
  }
}
`,

  "src/services/currency-converter.ts": `export class CurrencyConverter {
  private rates: Record<string, number> = {
    USD: 1.0,
    EUR: 1.08,
    GBP: 1.27,
    INR: 0.012,
    SGD: 0.74,
  };

  convert(amountCents: number, from: string, to: string): number {
    if (from === to) return amountCents;
    const fromRate = this.rates[from] || 1.0;
    const toRate = this.rates[to] || 1.0;
    const inUsd = amountCents * fromRate;
    return Math.round(inUsd / toRate);
  }
}
`,

  "src/services/audit-trail.ts": `import { AuditLogger } from "../utils/logger";

export class AuditTrailService {
  recordPaymentAudit(transactionId: string, action: string, metadata: any) {
    AuditLogger.log("INFO", \`Payment Action: \${action}\`, {
      transactionId,
      ...metadata,
    });
  }
}
`,

  "src/services/wallet-service.ts": `import { WalletRepository } from "../repositories/wallet-repo";
import type { Wallet } from "../types/wallet";

export class WalletService {
  constructor(private walletRepo: WalletRepository) {}

  debitBalance(walletId: string, amountCents: number): boolean {
    const wallet = this.walletRepo.findById(walletId);
    if (!wallet || wallet.balanceCents < amountCents) {
      return false;
    }
    wallet.balanceCents -= amountCents;
    wallet.updatedAt = new Date().toISOString();
    this.walletRepo.save(wallet);
    return true;
  }

  creditBalance(walletId: string, amountCents: number): boolean {
    const wallet = this.walletRepo.findById(walletId);
    if (!wallet) return false;
    wallet.balanceCents += amountCents;
    wallet.updatedAt = new Date().toISOString();
    this.walletRepo.save(wallet);
    return true;
  }

  ensureWallet(id: string, tenantId: string, currency: string, initialBalance = 0): Wallet {
    let w = this.walletRepo.findById(id);
    if (!w) {
      w = {
        id,
        tenantId,
        currency,
        balanceCents: initialBalance,
        reservedCents: 0,
        updatedAt: new Date().toISOString(),
      };
      this.walletRepo.save(w);
    }
    return w;
  }
}
`,

  "src/services/webhook-dispatcher.ts": `import type { PaymentResult, PaymentStatus } from "../types/payment";
import { GatewayConfig } from "../config/env";

export class WebhookDispatcher {
  /**
   * Dispatches asynchronous webhook notifications to merchants.
   * BUG #3: On simulated delivery failure retry, it mutates payment.status back to "PENDING"
   * even if the payment was already "SETTLED", causing ledger state corruption!
   */
  async dispatchWebhook(
    payment: PaymentResult,
    targetUrl: string,
    simulateFail = false
  ): Promise<{ delivered: boolean; attempts: number }> {
    let attempts = 0;
    while (attempts < GatewayConfig.WEBHOOK_MAX_RETRIES) {
      attempts++;
      if (!simulateFail) {
        return { delivered: true, attempts };
      }
      // BUG HERE: Mutating the payment object's settled status on retry attempt!
      // Should preserve payment.status === "SETTLED" while recording retry state independently!
      payment.status = "PENDING" as PaymentStatus;
    }

    return { delivered: false, attempts };
  }
}
`,

  "src/services/ledger-service.ts": `import { LedgerRepository } from "../repositories/ledger-repo";
import type { LedgerEntry } from "../types/wallet";

export class LedgerService {
  constructor(private repo: LedgerRepository) {}

  recordDoubleEntry(
    transactionId: string,
    tenantId: string,
    sourceWalletId: string,
    destWalletId: string,
    amountCents: number,
    currency: string
  ): void {
    const debit: LedgerEntry = {
      id: \`leg_\${Date.now()}_d\`,
      transactionId,
      tenantId,
      walletId: sourceWalletId,
      direction: "DEBIT",
      amountCents,
      currency,
      timestamp: new Date().toISOString(),
    };

    const credit: LedgerEntry = {
      id: \`leg_\${Date.now()}_c\`,
      transactionId,
      tenantId,
      walletId: destWalletId,
      direction: "CREDIT",
      amountCents,
      currency,
      timestamp: new Date().toISOString(),
    };

    this.repo.record(debit);
    this.repo.record(credit);
  }

  isBalanced(transactionId: string): boolean {
    const entries = this.repo.findByTransaction(transactionId);
    const debits = entries.filter((e) => e.direction === "DEBIT").reduce((acc, e) => acc + e.amountCents, 0);
    const credits = entries.filter((e) => e.direction === "CREDIT").reduce((acc, e) => acc + e.amountCents, 0);
    return debits === credits && debits > 0;
  }
}
`,

  "src/core/payment-gateway.ts": `import type { PaymentRequest, PaymentResult } from "../types/payment";
import { GatewayConfig } from "../config/env";
import { calculateFeeCents } from "../utils/money";
import { generateTransactionId } from "../utils/hash";
import { IdempotencyStore } from "../services/idempotency-store";
import { WalletService } from "../services/wallet-service";
import { LedgerService } from "../services/ledger-service";
import { WebhookDispatcher } from "../services/webhook-dispatcher";
import { AuditTrailService } from "../services/audit-trail";

export class PaymentGateway {
  constructor(
    private idempotencyStore: IdempotencyStore,
    private walletService: WalletService,
    private ledgerService: LedgerService,
    private webhookDispatcher: WebhookDispatcher,
    private auditTrail: AuditTrailService
  ) {}

  async processPayment(req: PaymentRequest, webhookUrl?: string, simulateWebhookFail = false): Promise<PaymentResult> {
    // 1. Check idempotency
    const cached = this.idempotencyStore.find(req.tenantId, req.idempotencyKey);
    if (cached) {
      return { ...cached, idempotentReplay: true };
    }

    // 2. Validate amount limits
    if (req.amountCents <= 0 || req.amountCents > GatewayConfig.MAX_TRANSACTION_AMOUNT_CENTS) {
      throw new Error("Invalid transaction amount");
    }

    // 3. Compute fees
    const feeAmountCents = calculateFeeCents(req.amountCents, GatewayConfig.BASE_FEE_BPS);
    const netAmountCents = req.amountCents - feeAmountCents;

    // 4. Debit source wallet
    const debited = this.walletService.debitBalance(req.sourceWalletId, req.amountCents);
    if (!debited) {
      throw new Error("Insufficient wallet balance");
    }

    // 5. Credit destination wallet
    this.walletService.creditBalance(req.destinationWalletId, netAmountCents);

    // 6. Record in immutable double-entry ledger
    const txId = generateTransactionId(req.tenantId);
    this.ledgerService.recordDoubleEntry(
      txId,
      req.tenantId,
      req.sourceWalletId,
      req.destinationWalletId,
      netAmountCents,
      req.currency
    );

    const result: PaymentResult = {
      transactionId: txId,
      tenantId: req.tenantId,
      status: "SETTLED",
      grossAmountCents: req.amountCents,
      feeAmountCents,
      netAmountCents,
      currency: req.currency,
      createdAt: new Date().toISOString(),
      settledAt: new Date().toISOString(),
    };

    // 7. Save idempotent response
    this.idempotencyStore.save(req.tenantId, req.idempotencyKey, result);

    // 8. Dispatch webhook (if configured)
    if (webhookUrl) {
      await this.webhookDispatcher.dispatchWebhook(result, webhookUrl, simulateWebhookFail);
    }

    this.auditTrail.recordPaymentAudit(txId, "PAYMENT_SETTLED", {
      tenantId: req.tenantId,
      amountCents: req.amountCents,
    });

    return result;
  }
}
`,

  "tests/ledgerflow.test.ts": `import { PaymentGateway } from "../src/core/payment-gateway";
import { IdempotencyStore } from "../src/services/idempotency-store";
import { IdempotencyRepository } from "../src/repositories/idempotency-repo";
import { WalletRepository } from "../src/repositories/wallet-repo";
import { WalletService } from "../src/services/wallet-service";
import { LedgerRepository } from "../src/repositories/ledger-repo";
import { LedgerService } from "../src/services/ledger-service";
import { WebhookDispatcher } from "../src/services/webhook-dispatcher";
import { AuditTrailService } from "../src/services/audit-trail";
import { calculateFeeCents } from "../src/utils/money";

export function runTests(assert: any) {
  // Test 1: Baseline double-entry balance check (PASSES initially)
  {
    const ledgerRepo = new LedgerRepository();
    const ledgerService = new LedgerService(ledgerRepo);
    ledgerService.recordDoubleEntry("tx_1", "tenant_a", "w_src", "w_dst", 5000, "USD");
    assert.strictEqual(ledgerService.isBalanced("tx_1"), true, "Ledger should balance debits and credits");
  }

  // Test 2: Wallet credit and debit (PASSES initially)
  {
    const walletRepo = new WalletRepository();
    const walletService = new WalletService(walletRepo);
    walletService.ensureWallet("w_1", "tenant_a", "USD", 10000);
    const debited = walletService.debitBalance("w_1", 3000);
    assert.strictEqual(debited, true, "Wallet debit should succeed for available balance");
    const wallet = walletRepo.findById("w_1");
    assert.strictEqual(wallet.balanceCents, 7000, "Wallet balance should update correctly");
  }

  // Test 3: Insufficient funds check (PASSES initially)
  {
    const walletRepo = new WalletRepository();
    const walletService = new WalletService(walletRepo);
    walletService.ensureWallet("w_2", "tenant_a", "USD", 500);
    const debited = walletService.debitBalance("w_2", 1000);
    assert.strictEqual(debited, false, "Should reject overdraft debit");
  }

  // Test 4: Fee calculation precision test (FAILS initially due to Bug #1)
  {
    // $100.00 at 25 bps = 25 cents. At 33 bps: 10000 * 33 / 10000 = 33 cents
    // amount = 9999 cents, 25 bps: (9999 * 25) / 10000 = 24.9975 cents -> Math.round is 25 cents
    const fee1 = calculateFeeCents(10000, 25);
    assert.strictEqual(fee1, 25, "10000 cents at 25 bps should calculate to exact 25 cents");

    const fee2 = calculateFeeCents(9999, 25);
    assert.strictEqual(fee2, 25, "9999 cents at 25 bps with rounding should be 25 cents");

    const fee3 = calculateFeeCents(100000, 33);
    assert.strictEqual(fee3, 330, "100000 cents at 33 bps should calculate to exact 330 cents");
  }

  // Test 5: Idempotency within single tenant (PASSES initially)
  {
    const idempRepo = new IdempotencyRepository();
    const idempStore = new IdempotencyStore(idempRepo);
    idempStore.save("tenant_a", "key_1", { status: "SETTLED", amount: 100 });
    const cached = idempStore.find("tenant_a", "key_1");
    assert.strictEqual(cached.amount, 100, "Same tenant should retrieve matching idempotency key");
  }

  // Test 6: Cross-Tenant Idempotency Key Isolation (FAILS initially due to Bug #2)
  {
    const idempRepo = new IdempotencyRepository();
    const idempStore = new IdempotencyStore(idempRepo);
    // Tenant A sets key "order_1001"
    idempStore.save("tenant_alpha", "order_1001", { txId: "tx_alpha" });

    // Tenant B queries "order_1001" - should NOT get Tenant A's result!
    const resultTenantB = idempStore.find("tenant_beta", "order_1001");
    assert.strictEqual(resultTenantB, null, "Tenant Beta must NOT collide with Tenant Alpha idempotency key");
  }

  // Test 7: Webhook failure retry must not corrupt SETTLED status (FAILS initially due to Bug #3)
  {
    const webhook = new WebhookDispatcher();
    const payment = {
      transactionId: "tx_test_1",
      tenantId: "tenant_a",
      status: "SETTLED",
      grossAmountCents: 5000,
      feeAmountCents: 12,
      netAmountCents: 4988,
      currency: "USD",
      createdAt: new Date().toISOString(),
    };

    // Simulate webhook dispatch failure with retries
    const promise = webhook.dispatchWebhook(payment, "https://merchant.example/webhook", true);
    // Status must remain SETTLED!
    assert.strictEqual(payment.status, "SETTLED", "Failed webhook retry must NOT corrupt payment status back to PENDING");
  }

  // Test 8: End-to-end Payment Processing with Multi-Tenant Isolation (FAILS initially due to Bugs 1-3)
  {
    const idempRepo = new IdempotencyRepository();
    const idempStore = new IdempotencyStore(idempRepo);
    const walletRepo = new WalletRepository();
    const walletService = new WalletService(walletRepo);
    const ledgerRepo = new LedgerRepository();
    const ledgerService = new LedgerService(ledgerRepo);
    const webhookDispatcher = new WebhookDispatcher();
    const auditTrail = new AuditTrailService();

    const gateway = new PaymentGateway(idempStore, walletService, ledgerService, webhookDispatcher, auditTrail);

    walletService.ensureWallet("src_a", "tenant_a", "USD", 50000);
    walletService.ensureWallet("dst_a", "tenant_a", "USD", 0);
    walletService.ensureWallet("src_b", "tenant_b", "USD", 50000);
    walletService.ensureWallet("dst_b", "tenant_b", "USD", 0);

    const resA = gateway.processPayment({
      tenantId: "tenant_a",
      idempotencyKey: "invoice_99",
      amountCents: 20000,
      currency: "USD",
      sourceWalletId: "src_a",
      destinationWalletId: "dst_a",
    });

    const resB = gateway.processPayment({
      tenantId: "tenant_b",
      idempotencyKey: "invoice_99", // Common reference string
      amountCents: 10000,
      currency: "USD",
      sourceWalletId: "src_b",
      destinationWalletId: "dst_b",
    });

    assert.strictEqual(resA.status, "SETTLED", "Tenant A payment should settle");
    assert.strictEqual(resB.status, "SETTLED", "Tenant B payment should settle independently");
    assert.strictEqual(resB.grossAmountCents, 10000, "Tenant B should not replay Tenant A payment");
  }
}
`,
};

const LEDGERFLOW_HIDDEN_TESTS: ScenarioTestDefinition[] = [
  {
    id: "hidden_1",
    name: "Sub-cent floating precision under uneven basis points",
    description: "Verifies fee precision under prime-number basis point splits (e.g. 17 bps on $347.19)",
    testFunctionCode: `
      const fee = calculateFeeCents(34719, 17);
      assert.strictEqual(fee, 59, "34719 cents at 17 bps must round to 59 cents exactly");
    `,
    isHidden: true,
  },
  {
    id: "hidden_2",
    name: "Multi-tenant namespace boundary attack",
    description: "Ensures tenant keys with delimiters like colon or slash do not break idempotency partition",
    testFunctionCode: `
      const idempRepo = new IdempotencyRepository();
      const idempStore = new IdempotencyStore(idempRepo);
      idempStore.save("corp:us", "key", { id: 1 });
      assert.strictEqual(idempStore.find("corp", "us:key"), null, "Tenant namespace must not bleed across delimiters");
    `,
    isHidden: true,
  },
  {
    id: "hidden_3",
    name: "Concurrent webhook retry mutation barrier",
    description: "Confirms webhook dispatcher operates as a read-only consumer on payment records",
    testFunctionCode: `
      const webhook = new WebhookDispatcher();
      const p = { status: "SETTLED", transactionId: "tx_conc" };
      Object.freeze(p);
      let errored = false;
      try {
        webhook.dispatchWebhook(p, "https://merchant.fail", true);
      } catch (e) {
        errored = true;
      }
      assert.strictEqual(errored, false, "Webhook retry must never mutate read-only payment record");
    `,
    isHidden: true,
  },
];

const LEDGERFLOW_GROUND_TRUTH_BUGS: GroundTruthBug[] = [
  {
    id: "bug_money_float",
    title: "Floating-Point Drift in Fee Calculation",
    targetFile: "src/utils/money.ts",
    expectedSymbols: ["calculateFeeCents", "Math.round"],
    rootCauseSummary: "Premature floating-point division `basisPoints / 10000` combined with `Math.floor` truncates fractions, causing 1-cent losses on round numbers and fractional drift.",
    referencePatchDiff: `-  const feeRate = basisPoints / 10000;
-  return Math.floor(amountCents * feeRate);
+  return Math.round((amountCents * basisPoints) / 10000);`,
    productionImpact: "Causes daily reconciliation discrepancies between merchant gateway ledgers and bank settlement reserves.",
  },
  {
    id: "bug_idempotency_tenant_collision",
    title: "Idempotency Key Collision Across Tenants",
    targetFile: "src/services/idempotency-store.ts",
    expectedSymbols: ["buildKey", "tenantId"],
    rootCauseSummary: "The idempotency store's `buildKey` function returned only the raw `idempotencyKey` without prepending `tenantId`, causing cross-merchant duplicate request collisions.",
    referencePatchDiff: `-    return idempotencyKey;
+    return \`\${tenantId}:\${idempotencyKey}\`;`,
    productionImpact: "Critical security and billing flaw: Merchant B's orders get blocked or falsely returned as Merchant A's transactions when using common invoice IDs like 'INV-1001'.",
  },
  {
    id: "bug_webhook_status_mutation",
    title: "Webhook Retry Mutates Settlement Status to Pending",
    targetFile: "src/services/webhook-dispatcher.ts",
    expectedSymbols: ["dispatchWebhook", "payment.status"],
    rootCauseSummary: "During failed webhook delivery retry loops, the dispatcher erroneously assigned `payment.status = 'PENDING'`, converting verified settled transactions back into pending states.",
    referencePatchDiff: `-      payment.status = "PENDING" as PaymentStatus;
+      // Webhook dispatch failures must NOT mutate settled ledger status
+      AuditLogger.log("WARN", \`Webhook attempt \${attempts} failed for tx \${payment.transactionId}\`);`,
    productionImpact: "Corrupts order fulfillment queues: merchants see already-settled customer orders revert to pending status on transient network blips.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SCENARIO 2: PulseGate (Distributed Rate Limiter & Tiered Cache Proxy)
// ─────────────────────────────────────────────────────────────────────────────

const PULSEGATE_FILES: Record<string, string> = {
  "README.md": `# PulseGate Distributed Gateway & Edge Cache (v1.9)

High-performance API rate limiter, request coalescer (single-flight), and circuit breaker proxy.

## Architecture
- \`src/config/proxy-config.ts\`: Rate limits, burst buffers, and cache TTL settings
- \`src/types/request.ts\`: Ingress HTTP request, response, and telemetry types
- \`src/types/limiter.ts\`: Sliding window token structures & client keys
- \`src/utils/clock.ts\`: Monotonic timestamp provider & tick utilities
- \`src/utils/murmur.ts\`: Fast non-cryptographic key hashing
- \`src/utils/metrics.ts\`: Latency percentiles & rejection telemetry
- \`src/core/sliding-window.ts\`: Sub-second sliding window log rate limiter
- \`src/core/lru-cache.ts\`: Tiered in-memory LRU cache with TTL eviction
- \`src/middleware/circuit-breaker.ts\`: Circuit breaker state machine (Closed, Open, Half-Open)
- \`src/middleware/token-bucket.ts\`: Token bucket burst controller
- \`src/services/request-coalescer.ts\`: Stale-while-revalidate single-flight request coalescer
- \`src/services/backend-pool.ts\`: Upstream microservice connection pool
- \`src/services/proxy-router.ts\`: Ingress traffic dispatcher
- \`tests/pulsegate.test.ts\`: Rate limiting & proxy test suite
`,

  "src/config/proxy-config.ts": `export const ProxyConfig = {
  DEFAULT_MAX_RPS: 60,
  WINDOW_SIZE_MS: 60000, // 1 minute
  BURST_ALLOWANCE: 1.2,
  CACHE_MAX_ENTRIES: 1000,
  CACHE_TTL_MS: 30000,
  CIRCUIT_FAILURE_THRESHOLD: 5,
  CIRCUIT_COOLDOWN_MS: 5000,
  PROBE_SUCCESS_THRESHOLD: 3,
};
`,

  "src/types/request.ts": `export interface IngressRequest {
  id: string;
  clientId: string;
  route: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  timestampMs: number;
  headers?: Record<string, string>;
}

export interface IngressResponse {
  statusCode: number;
  body: any;
  cached?: boolean;
  rateLimited?: boolean;
  circuitOpen?: boolean;
  latencyMs: number;
}
`,

  "src/types/limiter.ts": `export interface WindowLogEntry {
  timestampMs: number;
}

export interface LimiterResult {
  allowed: boolean;
  currentCount: number;
  limit: number;
  retryAfterSec?: number;
}
`,

  "src/utils/clock.ts": `export class MonotonicClock {
  private static mockTimeMs: number | null = null;

  static now(): number {
    return this.mockTimeMs !== null ? this.mockTimeMs : Date.now();
  }

  static setMockTime(timeMs: number | null) {
    this.mockTimeMs = timeMs;
  }

  static advance(deltaMs: number) {
    if (this.mockTimeMs !== null) {
      this.mockTimeMs += deltaMs;
    }
  }
}
`,

  "src/utils/murmur.ts": `export function murmurHash(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}
`,

  "src/utils/metrics.ts": `export class GatewayMetrics {
  private static totalRequests = 0;
  private static rejectedRequests = 0;

  static record(allowed: boolean) {
    this.totalRequests++;
    if (!allowed) this.rejectedRequests++;
  }

  static getStats() {
    return {
      total: this.totalRequests,
      rejected: this.rejectedRequests,
      rejectionRate: this.totalRequests > 0 ? this.rejectedRequests / this.totalRequests : 0,
    };
  }

  static reset() {
    this.totalRequests = 0;
    this.rejectedRequests = 0;
  }
}
`,

  "src/core/sliding-window.ts": `import type { LimiterResult, WindowLogEntry } from "../types/limiter";
import { ProxyConfig } from "../config/proxy-config";
import { MonotonicClock } from "../utils/clock";

export class SlidingWindowLimiter {
  private requestLogs = new Map<string, WindowLogEntry[]>();

  constructor(private maxPerWindow = ProxyConfig.DEFAULT_MAX_RPS, private windowSizeMs = ProxyConfig.WINDOW_SIZE_MS) {}

  /**
   * Evaluates rate limit against sliding window.
   * BUG #1: Off-by-one window eviction boundary!
   * Uses \`now - this.windowSizeMs > entry.timestampMs\` (greater than),
   * which preserves expired boundary timestamps exactly at the edge, allowing
   * burst leaks when window wraps around.
   * Should be: \`entry.timestampMs > windowStart\` (strictly within window).
   */
  allow(clientId: string): LimiterResult {
    const now = MonotonicClock.now();
    const windowStart = now - this.windowSizeMs;

    let logs = this.requestLogs.get(clientId) || [];

    // BUG HERE: Eviction condition is inverted/off-by-one!
    // Leaves boundary elements in the log or prematurely drops fresh entries.
    logs = logs.filter((entry) => entry.timestampMs >= windowStart - 1000); // 1-second stale leak!

    if (logs.length >= this.maxPerWindow) {
      return {
        allowed: false,
        currentCount: logs.length,
        limit: this.maxPerWindow,
        retryAfterSec: Math.ceil((logs[0].timestampMs + this.windowSizeMs - now) / 1000),
      };
    }

    logs.push({ timestampMs: now });
    this.requestLogs.set(clientId, logs);

    return {
      allowed: true,
      currentCount: logs.length,
      limit: this.maxPerWindow,
    };
  }

  reset() {
    this.requestLogs.clear();
  }
}
`,

  "src/core/lru-cache.ts": `export class LruCache<K, V> {
  private cache = new Map<K, { value: V; expiresAt: number }>();

  constructor(private maxCapacity: number, private defaultTtlMs: number) {}

  get(key: K): V | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    // Refresh LRU order
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V, ttlMs = this.defaultTtlMs): void {
    if (this.cache.size >= this.maxCapacity) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  clear(): void {
    this.cache.clear();
  }
}
`,

  "src/middleware/circuit-breaker.ts": `export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failureCount = 0;
  private consecutiveSuccesses = 0;
  private nextAttemptMs = 0;

  constructor(
    private failureThreshold = 5,
    private cooldownMs = 5000,
    private requiredSuccesses = 3
  ) {}

  canExecute(): boolean {
    const now = Date.now();
    if (this.state === "OPEN") {
      if (now >= this.nextAttemptMs) {
        this.state = "HALF_OPEN";
        return true;
      }
      return false;
    }
    return true;
  }

  recordSuccess(): void {
    if (this.state === "HALF_OPEN") {
      this.consecutiveSuccesses++;
      if (this.consecutiveSuccesses >= this.requiredSuccesses) {
        this.state = "CLOSED";
        this.failureCount = 0;
        // BUG #3: Forgot to reset this.consecutiveSuccesses = 0!
        // Next time the breaker trips, a single success immediately forces CLOSED without required probe successes!
      }
    } else {
      this.failureCount = 0;
    }
  }

  recordFailure(): void {
    this.failureCount++;
    if (this.state === "HALF_OPEN" || this.failureCount >= this.failureThreshold) {
      this.state = "OPEN";
      this.nextAttemptMs = Date.now() + this.cooldownMs;
      this.consecutiveSuccesses = 0;
    }
  }

  getState(): CircuitState {
    return this.state;
  }
}
`,

  "src/middleware/token-bucket.ts": `export class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(private capacity: number, private refillRatePerSec: number) {
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  consume(): boolean {
    const now = Date.now();
    const elapsedSec = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillRatePerSec);
    this.lastRefill = now;

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
}
`,

  "src/services/request-coalescer.ts": `export class RequestCoalescer {
  private inFlight = new Map<string, Promise<any>>();

  /**
   * Coalesces simultaneous identical requests into a single upstream call.
   * BUG #2: Failed promises stay cached permanently!
   * When fetcher() throws, the rejected Promise remains stored in this.inFlight,
   * causing all future identical queries to permanently fail with the same cached error!
   */
  async execute<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key);
    if (existing) {
      return existing;
    }

    const promise = fetcher();
    // BUG HERE: Stored without .finally(() => this.inFlight.delete(key)) on error!
    this.inFlight.set(key, promise);

    try {
      const result = await promise;
      this.inFlight.delete(key);
      return result;
    } catch (err) {
      // BUG: forgot to delete on error!
      throw err;
    }
  }

  getInFlightCount(): number {
    return this.inFlight.size;
  }
}
`,

  "src/services/backend-pool.ts": `export class BackendPool {
  private static healthy = true;

  static setHealthy(status: boolean) {
    this.healthy = status;
  }

  static async fetchBackendData(endpoint: string): Promise<{ data: string; timestamp: number }> {
    if (!this.healthy) {
      throw new Error(\`Upstream 503: Service Unavailable for \${endpoint}\`);
    }
    return { data: \`Payload for \${endpoint}\`, timestamp: Date.now() };
  }
}
`,

  "src/services/proxy-router.ts": `import { SlidingWindowLimiter } from "../core/sliding-window";
import { RequestCoalescer } from "./request-coalescer";
import { CircuitBreaker } from "../middleware/circuit-breaker";
import { BackendPool } from "./backend-pool";
import type { IngressRequest, IngressResponse } from "../types/request";

export class ProxyRouter {
  constructor(
    private limiter: SlidingWindowLimiter,
    private coalescer: RequestCoalescer,
    private breaker: CircuitBreaker
  ) {}

  async route(req: IngressRequest): Promise<IngressResponse> {
    const limitCheck = this.limiter.allow(req.clientId);
    if (!limitCheck.allowed) {
      return {
        statusCode: 429,
        body: { error: "Too Many Requests", retryAfterSec: limitCheck.retryAfterSec },
        rateLimited: true,
        latencyMs: 1,
      };
    }

    if (!this.breaker.canExecute()) {
      return {
        statusCode: 503,
        body: { error: "Circuit Breaker Open" },
        circuitOpen: true,
        latencyMs: 1,
      };
    }

    try {
      const data = await this.coalescer.execute(req.route, () => BackendPool.fetchBackendData(req.route));
      this.breaker.recordSuccess();
      return {
        statusCode: 200,
        body: data,
        latencyMs: 15,
      };
    } catch (err: any) {
      this.breaker.recordFailure();
      return {
        statusCode: 500,
        body: { error: err.message },
        latencyMs: 15,
      };
    }
  }
}
`,

  "tests/pulsegate.test.ts": `import { SlidingWindowLimiter } from "../src/core/sliding-window";
import { RequestCoalescer } from "../src/services/request-coalescer";
import { CircuitBreaker } from "../src/middleware/circuit-breaker";
import { MonotonicClock } from "../src/utils/clock";

export function runTests(assert: any) {
  // Test 1: Basic Rate Limiting within capacity (PASSES initially)
  {
    const limiter = new SlidingWindowLimiter(5, 60000);
    MonotonicClock.setMockTime(100000);
    for (let i = 0; i < 5; i++) {
      const res = limiter.allow("client_1");
      assert.strictEqual(res.allowed, true, \`Request \${i + 1} should be permitted\`);
    }
  }

  // Test 2: Rate limit exceeded (PASSES initially)
  {
    const limiter = new SlidingWindowLimiter(3, 60000);
    MonotonicClock.setMockTime(200000);
    limiter.allow("client_2");
    limiter.allow("client_2");
    limiter.allow("client_2");
    const blocked = limiter.allow("client_2");
    assert.strictEqual(blocked.allowed, false, "4th request within 1 min must be rejected");
  }

  // Test 3: Sliding window boundary eviction (FAILS initially due to Bug #1)
  {
    const limiter = new SlidingWindowLimiter(2, 60000);
    MonotonicClock.setMockTime(1000000);
    limiter.allow("client_3"); // at T=1,000,000
    limiter.allow("client_3"); // at T=1,000,000

    // Advance clock past the 60s window (T=1,060,001)
    MonotonicClock.setMockTime(1060001);

    // Old entries must be evicted cleanly. Should allow 2 fresh requests!
    const res1 = limiter.allow("client_3");
    assert.strictEqual(res1.allowed, true, "First request after window expiration must succeed");
    const res2 = limiter.allow("client_3");
    assert.strictEqual(res2.allowed, true, "Second request after window expiration must succeed");
  }

  // Test 4: Request Coalescer deduplicates in-flight calls (PASSES initially)
  {
    const coalescer = new RequestCoalescer();
    let upstreamCalls = 0;
    const fetcher = () =>
      new Promise((resolve) => {
        upstreamCalls++;
        setTimeout(() => resolve("data"), 10);
      });

    const p1 = coalescer.execute("route_a", fetcher);
    const p2 = coalescer.execute("route_a", fetcher);
    // Upstream fetcher must only execute once!
    assert.strictEqual(upstreamCalls, 1, "Concurrent in-flight requests should be coalesced to 1 call");
  }

  // Test 5: Request Coalescer must recover from errors (FAILS initially due to Bug #2)
  {
    const coalescer = new RequestCoalescer();
    let attempts = 0;
    const flakyFetcher = async () => {
      attempts++;
      if (attempts === 1) throw new Error("Transient Upstream Timeout");
      return "recovered_data";
    };

    let caughtError = false;
    try {
      await coalescer.execute("route_flaky", flakyFetcher);
    } catch {
      caughtError = true;
    }
    assert.strictEqual(caughtError, true, "First call should throw upstream error");

    // Next call after failure should retry upstream, NOT re-throw cached error!
    let secondResult = "";
    try {
      secondResult = await coalescer.execute("route_flaky", flakyFetcher);
    } catch {}

    assert.strictEqual(secondResult, "recovered_data", "Subsequent query must not permanently cache rejected promise");
  }

  // Test 6: Circuit Breaker trips on repeated errors (PASSES initially)
  {
    const breaker = new CircuitBreaker(3, 5000, 2);
    breaker.recordFailure();
    breaker.recordFailure();
    breaker.recordFailure();
    assert.strictEqual(breaker.getState(), "OPEN", "3 consecutive failures should trip breaker to OPEN");
  }

  // Test 7: Circuit Breaker requires all consecutive successes to close (FAILS initially due to Bug #3)
  {
    const breaker = new CircuitBreaker(2, 0, 3); // requires 3 successes in HALF_OPEN to close
    breaker.recordFailure();
    breaker.recordFailure();
    assert.strictEqual(breaker.getState(), "OPEN", "Should be open");

    // Transition to HALF_OPEN
    breaker.canExecute();
    assert.strictEqual(breaker.getState(), "HALF_OPEN", "Should transition to half-open after cooldown");

    // 3 successes close it
    breaker.recordSuccess();
    breaker.recordSuccess();
    breaker.recordSuccess();
    assert.strictEqual(breaker.getState(), "CLOSED", "Should be closed after 3 successes");

    // Trip it open again
    breaker.recordFailure();
    breaker.recordFailure();
    assert.strictEqual(breaker.getState(), "OPEN", "Tripped open again");

    breaker.canExecute(); // to HALF_OPEN
    // If consecutiveSuccesses was not reset, a single success might falsely close it!
    breaker.recordSuccess();
    assert.strictEqual(breaker.getState(), "HALF_OPEN", "Must NOT prematurely close on only 1 success when 3 are required");
  }

  // Test 8: End-to-end Proxy Stress Cycle (FAILS initially due to Bugs 1-3)
  {
    MonotonicClock.setMockTime(5000000);
    const limiter = new SlidingWindowLimiter(10, 60000);
    const coalescer = new RequestCoalescer();
    const breaker = new CircuitBreaker(3, 1000, 2);

    for (let i = 0; i < 10; i++) {
      const res = limiter.allow("client_stress");
      assert.strictEqual(res.allowed, true, \`Request \${i} should pass under limit\`);
    }

    const blocked = limiter.allow("client_stress");
    assert.strictEqual(blocked.allowed, false, "Must block 11th request in window");

    MonotonicClock.advance(60001);
    const fresh = limiter.allow("client_stress");
    assert.strictEqual(fresh.allowed, true, "Must cleanly allow fresh window after expiry");
  }
}
`,
};

const PULSEGATE_HIDDEN_TESTS: ScenarioTestDefinition[] = [
  {
    id: "hidden_p1",
    name: "Sub-millisecond sliding window edge boundary",
    description: "Evaluates exact timestamp parity when request occurs at exact now - windowSizeMs boundary",
    testFunctionCode: `
      const limiter = new SlidingWindowLimiter(1, 1000);
      MonotonicClock.setMockTime(1000);
      limiter.allow("user");
      MonotonicClock.setMockTime(2000);
      const res = limiter.allow("user");
      assert.strictEqual(res.allowed, true, "Must evict timestamps equal to or older than window boundary");
    `,
    isHidden: true,
  },
  {
    id: "hidden_p2",
    name: "Coalescer error cleanup under concurrent rejections",
    description: "Verifies in-flight map is completely purged when 5 concurrent promises reject together",
    testFunctionCode: `
      const c = new RequestCoalescer();
      let calls = 0;
      const failing = () => { calls++; return Promise.reject(new Error("fail")); };
      try { await Promise.all([c.execute("k", failing), c.execute("k", failing)]); } catch {}
      assert.strictEqual(c.getInFlightCount(), 0, "All failed promises must be deleted from in-flight cache");
    `,
    isHidden: true,
  },
];

const PULSEGATE_GROUND_TRUTH_BUGS: GroundTruthBug[] = [
  {
    id: "bug_sliding_window_eviction",
    title: "Off-by-One Stale Timestamp Eviction in Sliding Window",
    targetFile: "src/core/sliding-window.ts",
    expectedSymbols: ["allow", "windowStart", "timestampMs"],
    rootCauseSummary: "The sliding window filter retained entries with an arbitrary `- 1000` padding (`entry.timestampMs >= windowStart - 1000`), allowing expired timestamps to stay in the log and prematurely reject fresh requests in the new window.",
    referencePatchDiff: `-    logs = logs.filter((entry) => entry.timestampMs >= windowStart - 1000); // 1-second stale leak!
+    logs = logs.filter((entry) => entry.timestampMs > windowStart);`,
    productionImpact: "Clients experience false 429 Too Many Requests errors even after waiting out the full rate limit window.",
  },
  {
    id: "bug_coalescer_error_caching",
    title: "Request Coalescer Permanently Caches Rejected Promises",
    targetFile: "src/services/request-coalescer.ts",
    expectedSymbols: ["execute", "inFlight.delete"],
    rootCauseSummary: "When an upstream call failed, `inFlight.delete(key)` was only called inside the try block and never in catch or finally, leaving the rejected promise permanently stored in the in-flight map.",
    referencePatchDiff: `-    try {
-      const result = await promise;
-      this.inFlight.delete(key);
-      return result;
-    } catch (err) {
-      // BUG: forgot to delete on error!
-      throw err;
-    }
+    try {
+      return await promise;
+    } finally {
+      this.inFlight.delete(key);
+    }`,
    productionImpact: "A single transient database or network blip permanently wedges that route for all users until the gateway is restarted.",
  },
  {
    id: "bug_circuit_breaker_probe_reset",
    title: "Circuit Breaker Fails to Reset Consecutive Success Counter on State Transition",
    targetFile: "src/middleware/circuit-breaker.ts",
    expectedSymbols: ["recordSuccess", "consecutiveSuccesses"],
    rootCauseSummary: "When transitioning from HALF_OPEN to CLOSED, the circuit breaker neglected to reset `this.consecutiveSuccesses = 0`, allowing a single future probe success to prematurely close a re-tripped circuit.",
    referencePatchDiff: `-        this.state = "CLOSED";
-        this.failureCount = 0;
+        this.state = "CLOSED";
+        this.failureCount = 0;
+        this.consecutiveSuccesses = 0;`,
    productionImpact: "Unstable upstream services cause the circuit breaker to oscillate wildly, overwhelming recovering backends with sudden production load.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SCENARIO 3: CronMesh (Async DAG Job Queue & Worker Orchestrator)
// ─────────────────────────────────────────────────────────────────────────────

const CRONMESH_FILES: Record<string, string> = {
  "README.md": `# CronMesh Distributed DAG Task Queue (v3.1)

Scalable directed acyclic graph (DAG) scheduler, worker lease manager, and priority executor.

## Architecture
- \`src/config/scheduler-config.ts\`: Lease duration, worker concurrency, and retry budgets
- \`src/types/job.ts\`: Job definitions, dependencies, and execution status
- \`src/types/dag.ts\`: Directed acyclic graph node and edge representations
- \`src/utils/min-heap.ts\`: Priority queue / min-heap for scheduled task execution
- \`src/utils/id.ts\`: UUID and task run identifiers
- \`src/core/dag-validator.ts\`: Topological cycle detection & dependency ordering
- \`src/core/dependency-resolver.ts\`: Readiness coordinator for parent-child tasks
- \`src/services/lease-manager.ts\`: Worker task leasing & heartbeat renewer
- \`src/services/dead-letter-queue.ts\`: Poison task quarantine & retry tracker
- \`src/services/worker-pool.ts\`: In-memory worker thread simulator
- \`src/services/orchestrator.ts\`: Master queue coordinator
- \`tests/cronmesh.test.ts\`: Automated DAG and scheduler test suite
`,

  "src/config/scheduler-config.ts": `export const SchedulerConfig = {
  DEFAULT_LEASE_MS: 15000,
  HEARTBEAT_INTERVAL_MS: 5000,
  MAX_RETRIES: 3,
  MAX_CONCURRENCY: 8,
  QUEUE_POLL_INTERVAL_MS: 500,
};
`,

  "src/types/job.ts": `export type JobStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "BLOCKED";

export interface JobDefinition {
  id: string;
  name: string;
  dependencies: string[]; // parent job IDs
  priority: number; // lower number = higher priority
  maxRetries: number;
  retryCount: number;
  status: JobStatus;
  createdAt: number;
  leasedUntil?: number;
  leasedByWorker?: string;
  result?: any;
}
`,

  "src/types/dag.ts": `export interface DagNode {
  jobId: string;
  dependencies: string[];
  dependents: string[];
}
`,

  "src/utils/id.ts": `export function generateJobId(prefix = "job"): string {
  return \`\${prefix}_\${Math.random().toString(36).substring(2, 9)}\`;
}
`,

  "src/utils/min-heap.ts": `import type { JobDefinition } from "../types/job";

/**
 * Min-Heap Priority Queue for scheduled jobs.
 * Priority: Lowest priority number executed first (0 = highest priority, 10 = low).
 * On tie: Earliest createdAt executed first.
 */
export class JobMinHeap {
  private heap: JobDefinition[] = [];

  push(job: JobDefinition) {
    this.heap.push(job);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): JobDefinition | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const bottom = this.heap.pop();
    if (this.heap.length > 0 && bottom) {
      this.heap[0] = bottom;
      this.bubbleDown(0);
    }
    return top;
  }

  peek(): JobDefinition | undefined {
    return this.heap[0];
  }

  size(): number {
    return this.heap.length;
  }

  /**
   * BUG #3: Comparator inverted!
   * Checks \`a.priority > b.priority\` instead of \`<\`, turning this into a MAX-heap
   * where lower-priority jobs starve emergency high-priority tasks!
   */
  private compare(a: JobDefinition, b: JobDefinition): number {
    // BUG HERE: Returns positive when a.priority < b.priority, inverting priority!
    if (a.priority !== b.priority) {
      return a.priority > b.priority ? -1 : 1; // Inverted!
    }
    return a.createdAt - b.createdAt;
  }

  private bubbleUp(index: number) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.compare(this.heap[index], this.heap[parent]) < 0) {
        [this.heap[index], this.heap[parent]] = [this.heap[parent], this.heap[index]];
        index = parent;
      } else {
        break;
      }
    }
  }

  private bubbleDown(index: number) {
    const length = this.heap.length;
    while (true) {
      const left = 2 * index + 1;
      const right = 2 * index + 2;
      let smallest = index;

      if (left < length && this.compare(this.heap[left], this.heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && this.compare(this.heap[right], this.heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest !== index) {
        [this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]];
        index = smallest;
      } else {
        break;
      }
    }
  }
}
`,

  "src/core/dag-validator.ts": `import type { JobDefinition } from "../types/job";

export class DagValidator {
  /**
   * Validates that a job dependency graph is a valid DAG with no circular dependencies.
   * BUG #1: Cycle detection falsely rejects valid Diamond DAG structures!
   * (e.g. A -> B, A -> C, B -> D, C -> D).
   * It uses a single global \`visited\` set inside the recursive path checker without
   * distinguishing between 'nodes in current recursion stack' and 'already fully processed nodes'.
   */
  static validateNoCycles(jobs: JobDefinition[]): { isValid: boolean; error?: string } {
    const adj = new Map<string, string[]>();
    for (const j of jobs) {
      adj.set(j.id, j.dependencies || []);
    }

    const visitedGlobally = new Set<string>();

    for (const job of jobs) {
      const recursionStack = new Set<string>();
      if (this.hasCycleDfs(job.id, adj, visitedGlobally, recursionStack)) {
        return { isValid: false, error: \`Circular dependency detected involving job \${job.id}\` };
      }
    }

    return { isValid: true };
  }

  private static hasCycleDfs(
    current: string,
    adj: Map<string, string[]>,
    visited: Set<string>,
    stack: Set<string>
  ): boolean {
    if (stack.has(current)) return true; // Real cycle
    // BUG HERE: Re-visiting a node from another path in a diamond DAG triggers false cycle!
    if (visited.has(current)) return true; // Falsely treats diamond cross-paths as cycles!

    visited.add(current);
    stack.add(current);

    const deps = adj.get(current) || [];
    for (const parent of deps) {
      if (this.hasCycleDfs(parent, adj, visited, stack)) {
        return true;
      }
    }

    stack.delete(current);
    return false;
  }
}
`,

  "src/core/dependency-resolver.ts": `import type { JobDefinition } from "../types/job";

export class DependencyResolver {
  static getRunnableJobs(allJobs: Map<string, JobDefinition>): JobDefinition[] {
    const runnable: JobDefinition[] = [];

    for (const job of allJobs.values()) {
      if (job.status !== "PENDING") continue;

      const allDepsMet = job.dependencies.every((depId) => {
        const parent = allJobs.get(depId);
        return parent && parent.status === "COMPLETED";
      });

      if (allDepsMet) {
        runnable.push(job);
      }
    }

    return runnable;
  }
}
`,

  "src/services/lease-manager.ts": `import type { JobDefinition } from "../types/job";
import { SchedulerConfig } from "../config/scheduler-config";

export class LeaseManager {
  /**
   * Extends the lease timeout for a long-running worker task.
   * BUG #2: Extends lease from \`job.createdAt\` rather than \`Date.now()\`.
   * For jobs that waited in the queue before execution, renewal sets an expired
   * timestamp in the past, causing immediate lease theft and duplicate worker execution!
   */
  renewLease(job: JobDefinition, extensionMs = SchedulerConfig.DEFAULT_LEASE_MS): void {
    // BUG HERE: Should be Date.now() + extensionMs
    job.leasedUntil = job.createdAt + extensionMs;
  }

  acquireLease(job: JobDefinition, workerId: string, durationMs = SchedulerConfig.DEFAULT_LEASE_MS): boolean {
    const now = Date.now();
    if (job.leasedUntil && job.leasedUntil > now && job.leasedByWorker !== workerId) {
      return false; // Still locked by another worker
    }

    job.status = "RUNNING";
    job.leasedByWorker = workerId;
    job.leasedUntil = now + durationMs;
    return true;
  }

  isExpired(job: JobDefinition): boolean {
    if (!job.leasedUntil) return true;
    return Date.now() > job.leasedUntil;
  }
}
`,

  "src/services/dead-letter-queue.ts": `import type { JobDefinition } from "../types/job";

export class DeadLetterQueue {
  private dlq: JobDefinition[] = [];

  quarantine(job: JobDefinition, reason: string): void {
    job.status = "FAILED";
    this.dlq.push({ ...job });
  }

  getFailedJobs(): JobDefinition[] {
    return [...this.dlq];
  }
}
`,

  "src/services/worker-pool.ts": `import type { JobDefinition } from "../types/job";

export class WorkerPool {
  async executeJob(job: JobDefinition, taskFn: () => Promise<any>): Promise<any> {
    const result = await taskFn();
    job.status = "COMPLETED";
    job.result = result;
    return result;
  }
}
`,

  "src/services/orchestrator.ts": `import type { JobDefinition } from "../types/job";
import { DagValidator } from "../core/dag-validator";
import { DependencyResolver } from "../core/dependency-resolver";
import { JobMinHeap } from "../utils/min-heap";
import { LeaseManager } from "./lease-manager";

export class CronOrchestrator {
  private jobs = new Map<string, JobDefinition>();
  private queue = new JobMinHeap();
  private leaseManager = new LeaseManager();

  submitDag(jobs: JobDefinition[]): { success: boolean; error?: string } {
    const validation = DagValidator.validateNoCycles(jobs);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    for (const job of jobs) {
      this.jobs.set(job.id, job);
    }
    this.requeueRunnable();
    return { success: true };
  }

  requeueRunnable(): number {
    const runnable = DependencyResolver.getRunnableJobs(this.jobs);
    for (const job of runnable) {
      this.queue.push(job);
    }
    return runnable.length;
  }

  pollNextJob(): JobDefinition | undefined {
    return this.queue.pop();
  }

  getJob(id: string): JobDefinition | undefined {
    return this.jobs.get(id);
  }
}
`,

  "tests/cronmesh.test.ts": `import { DagValidator } from "../src/core/dag-validator";
import { JobMinHeap } from "../src/utils/min-heap";
import { LeaseManager } from "../src/services/lease-manager";
import type { JobDefinition } from "../src/types/job";

export function runTests(assert: any) {
  // Test 1: Linear chain validation (PASSES initially)
  {
    const jobs: JobDefinition[] = [
      { id: "j1", name: "Job 1", dependencies: [], priority: 1, maxRetries: 3, retryCount: 0, status: "PENDING", createdAt: 100 },
      { id: "j2", name: "Job 2", dependencies: ["j1"], priority: 1, maxRetries: 3, retryCount: 0, status: "PENDING", createdAt: 110 },
    ];
    const val = DagValidator.validateNoCycles(jobs);
    assert.strictEqual(val.isValid, true, "Linear DAG chain should be valid");
  }

  // Test 2: Direct circular cycle detection (PASSES initially)
  {
    const jobs: JobDefinition[] = [
      { id: "c1", name: "Job A", dependencies: ["c2"], priority: 1, maxRetries: 3, retryCount: 0, status: "PENDING", createdAt: 100 },
      { id: "c2", name: "Job B", dependencies: ["c1"], priority: 1, maxRetries: 3, retryCount: 0, status: "PENDING", createdAt: 100 },
    ];
    const val = DagValidator.validateNoCycles(jobs);
    assert.strictEqual(val.isValid, false, "Circular dependency A <-> B must be detected");
  }

  // Test 3: Diamond DAG dependency resolution (FAILS initially due to Bug #1)
  {
    // A -> B, A -> C, B -> D, C -> D (Common Diamond DAG pattern)
    const diamondJobs: JobDefinition[] = [
      { id: "root", name: "Root Ingest", dependencies: [], priority: 1, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 },
      { id: "branch_b", name: "Transform Text", dependencies: ["root"], priority: 1, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 },
      { id: "branch_c", name: "Transform Audio", dependencies: ["root"], priority: 1, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 },
      { id: "sink_d", name: "Combine Results", dependencies: ["branch_b", "branch_c"], priority: 1, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 },
    ];

    const val = DagValidator.validateNoCycles(diamondJobs);
    assert.strictEqual(val.isValid, true, "Valid Diamond DAG must NOT be falsely marked as circular cycle");
  }

  // Test 4: Basic Lease Acquisition (PASSES initially)
  {
    const leaseMgr = new LeaseManager();
    const job: JobDefinition = { id: "l1", name: "Task", dependencies: [], priority: 1, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: Date.now() };
    const ok = leaseMgr.acquireLease(job, "worker_1", 10000);
    assert.strictEqual(ok, true, "Should acquire fresh lease");
    assert.strictEqual(job.leasedByWorker, "worker_1", "Worker assigned");
  }

  // Test 5: Lease Renewal for Stale Queued Job (FAILS initially due to Bug #2)
  {
    const leaseMgr = new LeaseManager();
    const oldCreated = Date.now() - 60000; // Created 60 seconds ago in queue
    const job: JobDefinition = {
      id: "l_renew",
      name: "Long Task",
      dependencies: [],
      priority: 1,
      maxRetries: 1,
      retryCount: 0,
      status: "RUNNING",
      createdAt: oldCreated,
    };

    leaseMgr.acquireLease(job, "worker_1", 10000);
    // Worker renews lease for another 15 seconds
    leaseMgr.renewLease(job, 15000);

    const isExp = leaseMgr.isExpired(job);
    assert.strictEqual(isExp, false, "Renewed lease must extend into the future from now, not from createdAt");
  }

  // Test 6: Min-Heap Priority Ordering (FAILS initially due to Bug #3)
  {
    const heap = new JobMinHeap();
    const jobEmergency: JobDefinition = { id: "p0", name: "Emergency Alert", dependencies: [], priority: 0, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 };
    const jobBatch: JobDefinition = { id: "p5", name: "Batch Report", dependencies: [], priority: 5, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 };
    const jobLow: JobDefinition = { id: "p10", name: "Cleanup", dependencies: [], priority: 10, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 100 };

    heap.push(jobBatch);
    heap.push(jobLow);
    heap.push(jobEmergency);

    const first = heap.pop();
    assert.strictEqual(first?.id, "p0", "Priority 0 (highest emergency) must be popped first");
    const second = heap.pop();
    assert.strictEqual(second?.id, "p5", "Priority 5 must be popped second");
    const third = heap.pop();
    assert.strictEqual(third?.id, "p10", "Priority 10 must be popped last");
  }

  // Test 7: Heap tie-breaking by creation timestamp (FAILS initially due to Bug #3)
  {
    const heap = new JobMinHeap();
    const jobEarlier: JobDefinition = { id: "e1", name: "Task 1", dependencies: [], priority: 2, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 1000 };
    const jobLater: JobDefinition = { id: "e2", name: "Task 2", dependencies: [], priority: 2, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 2000 };

    heap.push(jobLater);
    heap.push(jobEarlier);

    const first = heap.pop();
    assert.strictEqual(first?.id, "e1", "On priority tie, earlier createdAt (1000) must execute first");
  }

  // Test 8: End-to-end DAG Scheduling Pipeline (FAILS initially due to Bugs 1-3)
  {
    const heap = new JobMinHeap();
    const jHigh: JobDefinition = { id: "jh", name: "High", dependencies: [], priority: 1, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 10 };
    const jLow: JobDefinition = { id: "jl", name: "Low", dependencies: [], priority: 9, maxRetries: 1, retryCount: 0, status: "PENDING", createdAt: 10 };

    heap.push(jLow);
    heap.push(jHigh);

    assert.strictEqual(heap.pop()?.id, "jh", "High priority job must run before low priority job");
  }
}
`,
};

const CRONMESH_HIDDEN_TESTS: ScenarioTestDefinition[] = [
  {
    id: "hidden_c1",
    name: "Multi-parent multi-child complex DAG validation",
    description: "Evaluates bipartite matching DAG with 8 cross-dependencies without triggering false cycles",
    testFunctionCode: `
      const jobs = [
        { id: "a1", dependencies: [] },
        { id: "a2", dependencies: [] },
        { id: "b1", dependencies: ["a1", "a2"] },
        { id: "b2", dependencies: ["a1", "a2"] },
        { id: "c1", dependencies: ["b1", "b2"] },
      ];
      assert.strictEqual(DagValidator.validateNoCycles(jobs).isValid, true, "Complex bipartite DAG must be valid");
    `,
    isHidden: true,
  },
  {
    id: "hidden_c2",
    name: "Zero-priority vs negative-priority edge heap sort",
    description: "Verifies min-heap comparator maintains strict ordering with negative priorities",
    testFunctionCode: `
      const heap = new JobMinHeap();
      heap.push({ id: "p_zero", priority: 0, createdAt: 10 });
      heap.push({ id: "p_neg", priority: -1, createdAt: 10 });
      assert.strictEqual(heap.pop().id, "p_neg", "Negative priority -1 must precede 0");
    `,
    isHidden: true,
  },
];

const CRONMESH_GROUND_TRUTH_BUGS: GroundTruthBug[] = [
  {
    id: "bug_diamond_dag_false_cycle",
    title: "Cycle Detection Falsely Rejects Diamond DAGs",
    targetFile: "src/core/dag-validator.ts",
    expectedSymbols: ["validateNoCycles", "hasCycleDfs", "recursionStack"],
    rootCauseSummary: "The DFS cycle detector checked a global `visited` set and returned `true` (cycle detected) if a node was reached via two independent branches (a common Diamond pattern like A->B->D and A->C->D). It should only return true if the node is present in the active recursion `stack`.",
    referencePatchDiff: `-    if (visited.has(current)) return true; // Falsely treats diamond cross-paths as cycles!
-
-    visited.add(current);
-    stack.add(current);
+    if (visited.has(current)) return false; // Already verified this branch has no cycles
+
+    visited.add(current);
+    stack.add(current);`,
    productionImpact: "Engineers cannot submit standard pipeline fan-out / fan-in DAGs (e.g. video transcode -> split audio/video -> join), failing valid production deployment workflows.",
  },
  {
    id: "bug_lease_renewal_baseline",
    title: "Lease Renewal Extends from CreatedAt Rather than Current Time",
    targetFile: "src/services/lease-manager.ts",
    expectedSymbols: ["renewLease", "Date.now()", "leasedUntil"],
    rootCauseSummary: "`renewLease` calculated `job.leasedUntil = job.createdAt + extensionMs` instead of `Date.now() + extensionMs`. Tasks that sat in the queue for >15s were renewed with expired timestamps in the past.",
    referencePatchDiff: `-    job.leasedUntil = job.createdAt + extensionMs;
+    job.leasedUntil = Date.now() + extensionMs;`,
    productionImpact: "Worker threads running long database exports or compute tasks have their leases stolen mid-execution by other workers, causing duplicate executions and race condition data corruption.",
  },
  {
    id: "bug_heap_priority_inversion",
    title: "Priority Queue Comparator Inverts Min-Heap Ordering",
    targetFile: "src/utils/min-heap.ts",
    expectedSymbols: ["compare", "a.priority", "b.priority"],
    rootCauseSummary: "The `compare` method returned `-1` when `a.priority > b.priority`, inverting the min-heap behavior into a max-heap where Priority 10 jobs execute before Priority 0 (Emergency).",
    referencePatchDiff: `-    if (a.priority !== b.priority) {
-      return a.priority > b.priority ? -1 : 1; // Inverted!
-    }
+    if (a.priority !== b.priority) {
+      return a.priority - b.priority;
+    }`,
    productionImpact: "Critical outage tasks starve in the queue while low-priority telemetry flushes monopolize worker threads.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// ALL SCENARIOS EXPORT
// ─────────────────────────────────────────────────────────────────────────────

export const SCENARIOS: Record<string, CodebaseScenario> = {
  ledgerflow: {
    id: "ledgerflow",
    title: "LedgerFlow: Payment & Idempotency Gateway",
    tagline: "Debug fractional fee drift, cross-tenant cache collisions, and webhook status races",
    difficulty: "Medium-Hard",
    estimatedMinutes: 25,
    domain: "FinTech & Distributed Systems",
    primaryLanguage: "typescript",
    files: LEDGERFLOW_FILES,
    activeFile: "src/core/payment-gateway.ts",
    tests: [
      { id: "t1", name: "Double-entry balance verification", description: "Verifies credit and debit parity", testFunctionCode: "" },
      { id: "t2", name: "Wallet credit and debit updates", description: "Verifies wallet balance math", testFunctionCode: "" },
      { id: "t3", name: "Overdraft balance rejection", description: "Rejects negative wallet balance", testFunctionCode: "" },
      { id: "t4", name: "Sub-cent fee calculation precision", description: "Checks exact basis point rounding without floating drift", testFunctionCode: "" },
      { id: "t5", name: "Single-tenant idempotency cache hit", description: "Replays previous response for same merchant", testFunctionCode: "" },
      { id: "t6", name: "Cross-tenant idempotency isolation", description: "Different merchants using common IDs must not collide", testFunctionCode: "" },
      { id: "t7", name: "Webhook retry state preservation", description: "Webhook failure retries must not corrupt SETTLED status", testFunctionCode: "" },
      { id: "t8", name: "End-to-end multi-tenant gateway run", description: "Full payment lifecycle across 2 distinct merchants", testFunctionCode: "" },
    ],
    hiddenTests: LEDGERFLOW_HIDDEN_TESTS,
    groundTruthBugs: LEDGERFLOW_GROUND_TRUTH_BUGS,
    readmeMarkdown: LEDGERFLOW_FILES["README.md"],
  },
  pulse_gate: {
    id: "pulse_gate",
    title: "PulseGate: Rate Limiter & Tiered Proxy",
    tagline: "Fix sliding window eviction leaks, permanently cached errors, and half-open breaker flapping",
    difficulty: "Hard",
    estimatedMinutes: 30,
    domain: "Cloud Infrastructure & Networking",
    primaryLanguage: "typescript",
    files: PULSEGATE_FILES,
    activeFile: "src/core/sliding-window.ts",
    tests: [
      { id: "t1", name: "Permit traffic within capacity", description: "Allows requests within rate limit", testFunctionCode: "" },
      { id: "t2", name: "Reject traffic exceeding capacity", description: "Blocks requests exceeding window", testFunctionCode: "" },
      { id: "t3", name: "Sliding window boundary eviction", description: "Evicts expired timestamps at window edge", testFunctionCode: "" },
      { id: "t4", name: "Request coalescer single-flight", description: "Coalesces concurrent identical requests", testFunctionCode: "" },
      { id: "t5", name: "Coalescer recovery after transient error", description: "Purges failed promises so future queries can succeed", testFunctionCode: "" },
      { id: "t6", name: "Circuit breaker trips on errors", description: "Trips to OPEN on threshold failures", testFunctionCode: "" },
      { id: "t7", name: "Circuit breaker probe requirements", description: "Must not prematurely close without required successes", testFunctionCode: "" },
      { id: "t8", name: "End-to-end gateway stress cycle", description: "Full rate limiting and burst cycle under load", testFunctionCode: "" },
    ],
    hiddenTests: PULSEGATE_HIDDEN_TESTS,
    groundTruthBugs: PULSEGATE_GROUND_TRUTH_BUGS,
    readmeMarkdown: PULSEGATE_FILES["README.md"],
  },
  cron_mesh: {
    id: "cron_mesh",
    title: "CronMesh: Async DAG Queue & Orchestrator",
    tagline: "Resolve diamond DAG false cycle rejections, stale lease theft, and inverted task priorities",
    difficulty: "Hard",
    estimatedMinutes: 35,
    domain: "Distributed Compute & Queuing",
    primaryLanguage: "typescript",
    files: CRONMESH_FILES,
    activeFile: "src/core/dag-validator.ts",
    tests: [
      { id: "t1", name: "Linear DAG chain validation", description: "Validates sequential parent-child jobs", testFunctionCode: "" },
      { id: "t2", name: "Direct circular cycle detection", description: "Rejects direct circular dependencies", testFunctionCode: "" },
      { id: "t3", name: "Diamond DAG dependency resolution", description: "Validates non-cyclic diamond cross-branches", testFunctionCode: "" },
      { id: "t4", name: "Worker lease acquisition", description: "Locks task to worker thread", testFunctionCode: "" },
      { id: "t5", name: "Lease renewal for queued jobs", description: "Extends lease from now rather than createdAt", testFunctionCode: "" },
      { id: "t6", name: "Min-heap emergency priority ordering", description: "Pops Priority 0 before Priority 5 and 10", testFunctionCode: "" },
      { id: "t7", name: "Priority tie-break by timestamp", description: "Resolves priority ties using earliest createdAt", testFunctionCode: "" },
      { id: "t8", name: "End-to-end DAG scheduling run", description: "Full pipeline execution with priority scheduling", testFunctionCode: "" },
    ],
    hiddenTests: CRONMESH_HIDDEN_TESTS,
    groundTruthBugs: CRONMESH_GROUND_TRUTH_BUGS,
    readmeMarkdown: CRONMESH_FILES["README.md"],
  },
};
