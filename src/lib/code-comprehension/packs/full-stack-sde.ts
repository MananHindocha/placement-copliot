import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. SESSION_VAULT (Auth & CSRF Cookie Refresh)
// ─────────────────────────────────────────────────────────────────────────────
const sessionVaultScenario = buildLargeVirtualRepo({
  id: "session_vault",
  roleId: "full-stack-sde",
  title: "SessionVault Distributed Auth & CSRF Guard",
  tagline: "JWT session issuer, CSRF double-submit token validator, and refresh token family rotator",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Full-Stack Security & Authentication",
  activeFile: "src/services/session-manager.ts",
  coreFiles: {
    "src/services/csrf.ts": `// Double-Submit Cookie CSRF Validator
export class CsrfValidator {
  private validTokens = new Map<string, number>();

  generateToken(sessionId: string, ttlMs = 3600000): string {
    const token = \`csrf_\${sessionId}_\${Math.random().toString(36).substring(2, 8)}\`;
    this.validTokens.set(token, Date.now() + ttlMs);
    return token;
  }

  validateToken(cookieToken: string, headerToken: string, now = Date.now()): boolean {
    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      return false;
    }
    // BUG 1: Forgets to check expiration timestamp in validTokens map!
    return true;
  }
}
`,
    "src/services/token-rotator.ts": `// Refresh Token Family Rotator (RTR)
export interface TokenFamily {
  familyId: string;
  activeToken: string;
  isRevoked: boolean;
}

export class TokenRotator {
  private families = new Map<string, TokenFamily>();

  createFamily(familyId: string, initialToken: string): void {
    this.families.set(familyId, { familyId, activeToken: initialToken, isRevoked: false });
  }

  rotateToken(familyId: string, presentedToken: string, newToken: string): { success: boolean; reason?: string } {
    const family = this.families.get(familyId);
    if (!family || family.isRevoked) {
      return { success: false, reason: "FAMILY_REVOKED" };
    }

    if (family.activeToken !== presentedToken) {
      // BUG 2: Detected token reuse, but forgets to set isRevoked = true!
      return { success: false, reason: "REUSE_DETECTED" };
    }

    family.activeToken = newToken;
    return { success: true };
  }

  isRevoked(familyId: string): boolean {
    return this.families.get(familyId)?.isRevoked ?? true;
  }
}
`,
    "src/services/session-manager.ts": `// Session Dispatcher & Cookie Policy
import { CsrfValidator } from "./csrf";
import { TokenRotator } from "./token-rotator";

export class SessionManager {
  public csrf = new CsrfValidator();
  public rotator = new TokenRotator();

  formatCookieHeader(name: string, value: string, isProduction: boolean): string {
    // BUG 3: In production, missing Secure attribute allows transmission over HTTP!
    const parts = [\`\${name}=\${value}\`, "Path=/", "HttpOnly", "SameSite=Lax"];
    if (isProduction) {
      // Missing parts.push("Secure");
    }
    return parts.join("; ");
  }
}
`,
  },
  visibleTests: [
    {
      id: "sv-v1",
      name: "CSRF token generation and matching",
      runCode: `
        const { CsrfValidator } = require("../src/services/csrf");
        const csrf = new CsrfValidator();
        const t = csrf.generateToken("s1");
        assert.strictEqual(csrf.validateToken(t, t), true);
      `,
    },
    {
      id: "sv-v2",
      name: "Token rotation happy path",
      runCode: `
        const { TokenRotator } = require("../src/services/token-rotator");
        const r = new TokenRotator();
        r.createFamily("fam1", "tok_initial");
        const res = r.rotateToken("fam1", "tok_initial", "tok_second");
        assert.strictEqual(res.success, true);
      `,
    },
    {
      id: "sv-v3",
      name: "Expired CSRF token rejected",
      runCode: `
        const { CsrfValidator } = require("../src/services/csrf");
        const csrf = new CsrfValidator();
        const t = csrf.generateToken("s2", 1000); // 1 sec TTL
        // Validate at t=2000 (expired)
        const valid = csrf.validateToken(t, t, Date.now() + 2000);
        assert.strictEqual(valid, false, "Expired CSRF token must be rejected");
      `,
    },
    {
      id: "sv-v4",
      name: "Token reuse revokes entire family",
      runCode: `
        const { TokenRotator } = require("../src/services/token-rotator");
        const r = new TokenRotator();
        r.createFamily("fam2", "tok_1");
        r.rotateToken("fam2", "tok_1", "tok_2"); // active is now tok_2
        // Attacker attempts to replay old tok_1
        r.rotateToken("fam2", "tok_1", "tok_evil");
        assert.strictEqual(r.isRevoked("fam2"), true, "Token reuse must revoke the entire token family");
      `,
    },
    {
      id: "sv-v5",
      name: "Production cookie contains Secure flag",
      runCode: `
        const { SessionManager } = require("../src/services/session-manager");
        const sm = new SessionManager();
        const cookie = sm.formatCookieHeader("session_id", "abc", true);
        assert.strictEqual(cookie.includes("Secure"), true, "Production cookies must include Secure flag");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "sv-h1",
      name: "Mismatched CSRF cookie and header rejected",
      runCode: `
        const { CsrfValidator } = require("../src/services/csrf");
        const csrf = new CsrfValidator();
        assert.strictEqual(csrf.validateToken("a", "b"), false);
      `,
    },
    {
      id: "sv-h2",
      name: "Subsequent rotation blocked on revoked family",
      runCode: `
        const { TokenRotator } = require("../src/services/token-rotator");
        const r = new TokenRotator();
        r.createFamily("fam3", "tok_a");
        r.rotateToken("fam3", "tok_a", "tok_b");
        r.rotateToken("fam3", "tok_a", "tok_c"); // reuse
        const nextTry = r.rotateToken("fam3", "tok_b", "tok_d");
        assert.strictEqual(nextTry.success, false);
      `,
    },
    {
      id: "sv-h3",
      name: "Development cookie does not require Secure flag",
      runCode: `
        const { SessionManager } = require("../src/services/session-manager");
        const sm = new SessionManager();
        const c = sm.formatCookieHeader("dev_ses", "1", false);
        assert.strictEqual(c.includes("HttpOnly"), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "sv-bug-1",
      title: "CSRF Expiration Timestamp Bypass",
      category: "Security",
      skillTags: ["CSRF", "Session Security"],
      targetFile: "src/services/csrf.ts",
      expectedSymbols: ["validateToken", "validTokens.get"],
      rootCauseSummary: "CSRF token validation checked string equality but skipped checking expiration TTL in store.",
      referencePatch: {
        filePath: "src/services/csrf.ts",
        find: "return true;",
        replace: "const expires = this.validTokens.get(cookieToken);\n    return expires !== undefined && now <= expires;",
      },
      referencePatchDiff: `@@ -15,1 +15,2 @@\n-    return true;\n+    const expires = this.validTokens.get(cookieToken);\n+    return expires !== undefined && now <= expires;`,
      productionImpact: "Captured CSRF tokens valid indefinitely, allowing persistent cross-site exploits.",
      recommendedStudyTasks: [
        {
          title: "Double-Submit Cookie vs Synchronizer Token Pattern",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement cryptographic HMAC CSRF verification.",
        },
      ],
    },
    {
      id: "sv-bug-2",
      title: "Failure to Invalidate Token Family on Reuse",
      category: "OAuth / JWT",
      skillTags: ["Refresh Token Rotation", "Token Revocation"],
      targetFile: "src/services/token-rotator.ts",
      expectedSymbols: ["rotateToken", "isRevoked"],
      rootCauseSummary: "Detected replay but did not mark family.isRevoked = true, leaving compromised sessions active.",
      referencePatch: {
        filePath: "src/services/token-rotator.ts",
        find: "return { success: false, reason: \"REUSE_DETECTED\" };",
        replace: "family.isRevoked = true; return { success: false, reason: \"REUSE_DETECTED\" };",
      },
      referencePatchDiff: `@@ -18,1 +18,1 @@\n-      return { success: false, reason: \"REUSE_DETECTED\" };\n+      family.isRevoked = true; return { success: false, reason: \"REUSE_DETECTED\" };`,
      productionImpact: "Attacker who stole leaked refresh token can maintain persistent account takeover.",
      recommendedStudyTasks: [
        {
          title: "RFC 6749 Refresh Token Rotation & Family Invalidation",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design atomic multi-replica refresh token family lock.",
        },
      ],
    },
    {
      id: "sv-bug-3",
      title: "Missing Secure Flag in Production Cookie Header",
      category: "Network Security",
      skillTags: ["Cookies", "HTTPS"],
      targetFile: "src/services/session-manager.ts",
      expectedSymbols: ["formatCookieHeader", "Secure"],
      rootCauseSummary: "Secure attribute was commented out in production cookie builder.",
      referencePatch: {
        filePath: "src/services/session-manager.ts",
        find: "// Missing parts.push(\"Secure\");",
        replace: "parts.push(\"Secure\");",
      },
      referencePatchDiff: `@@ -12,1 +12,1 @@\n-      // Missing parts.push(\"Secure\");\n+      parts.push(\"Secure\");`,
      productionImpact: "Session tokens transmitted in cleartext over unencrypted HTTP wifi networks.",
      recommendedStudyTasks: [
        {
          title: "Modern Cookie Hardening: HttpOnly, Secure & SameSite=Strict",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Audit cookie headers against OWASP standards.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. CART_CHECKOUT (Optimistic Inventory Lock & Price Drift)
// ─────────────────────────────────────────────────────────────────────────────
const cartCheckoutScenario = buildLargeVirtualRepo({
  id: "cart_checkout",
  roleId: "full-stack-sde",
  title: "CartSync Optimistic Checkout & Inventory Reservation",
  tagline: "E-Commerce shopping cart reconciler, price drift detector, and stock reservation locker",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "E-Commerce & Inventory Management",
  activeFile: "src/services/checkout.ts",
  coreFiles: {
    "src/services/inventory.ts": `// In-Memory Inventory Reservation Store
export class InventoryService {
  private stock = new Map<string, number>([["item_1", 10], ["item_2", 5]]);
  private reservations = new Map<string, { itemId: string; qty: number }>();

  reserve(reservationId: string, itemId: string, qty: number): boolean {
    const available = this.stock.get(itemId) || 0;
    if (available < qty) return false;
    this.stock.set(itemId, available - qty);
    this.reservations.set(reservationId, { itemId, qty });
    return true;
  }

  release(reservationId: string): void {
    const res = this.reservations.get(reservationId);
    if (!res) return;
    // BUG 1: release adds 1 instead of returning the reserved quantity!
    const cur = this.stock.get(res.itemId) || 0;
    this.stock.set(res.itemId, cur + 1);
    this.reservations.delete(reservationId);
  }

  getStock(itemId: string): number {
    return this.stock.get(itemId) || 0;
  }
}
`,
    "src/services/pricing.ts": `// Pricing & Coupon Calculator
export class PricingService {
  static catalogPrices: Record<string, number> = { item_1: 100, item_2: 50 };

  static computeTotal(itemId: string, clientClaimedPrice: number, quantity: number, discountPercent: number): number {
    // BUG 2: Uses client-claimed price instead of catalog price, allowing price tampering!
    const unitPrice = clientClaimedPrice;
    const subtotal = unitPrice * quantity;
    // BUG 3: Discount subtracts raw percent instead of (percent / 100) * subtotal!
    const discount = discountPercent;
    return Math.max(0, subtotal - discount);
  }
}
`,
    "src/services/checkout.ts": `// Checkout Coordinator
import { InventoryService } from "./inventory";
import { PricingService } from "./pricing";

export class CheckoutCoordinator {
  public inventory = new InventoryService();

  processOrder(reservationId: string, itemId: string, qty: number, clientPrice: number, couponPercent: number): { success: boolean; total: number } {
    const locked = this.inventory.reserve(reservationId, itemId, qty);
    if (!locked) {
      return { success: false, total: 0 };
    }
    const total = PricingService.computeTotal(itemId, clientPrice, qty, couponPercent);
    return { success: true, total };
  }
}
`,
  },
  visibleTests: [
    {
      id: "cc-v1",
      name: "Inventory reservation decrements stock",
      runCode: `
        const { InventoryService } = require("../src/services/inventory");
        const inv = new InventoryService();
        const ok = inv.reserve("res_1", "item_1", 2);
        assert.strictEqual(ok, true);
        assert.strictEqual(inv.getStock("item_1"), 8);
      `,
    },
    {
      id: "cc-v2",
      name: "Insufficient inventory rejects reservation",
      runCode: `
        const { InventoryService } = require("../src/services/inventory");
        const inv = new InventoryService();
        const ok = inv.reserve("res_2", "item_2", 999);
        assert.strictEqual(ok, false);
      `,
    },
    {
      id: "cc-v3",
      name: "Inventory release restores exact reserved quantity",
      runCode: `
        const { InventoryService } = require("../src/services/inventory");
        const inv = new InventoryService();
        inv.reserve("res_3", "item_1", 4); // stock 10 -> 6
        inv.release("res_3");
        assert.strictEqual(inv.getStock("item_1"), 10, "Releasing 4 items must restore stock back to 10");
      `,
    },
    {
      id: "cc-v4",
      name: "Server overrides client price tampering",
      runCode: `
        const { PricingService } = require("../src/services/pricing");
        // Catalog price for item_1 is 100. Malicious client claims price is 1
        const total = PricingService.computeTotal("item_1", 1, 2, 0);
        assert.strictEqual(total, 200, "Price must be computed from server catalog (100 * 2 = 200)");
      `,
    },
    {
      id: "cc-v5",
      name: "Coupon percentage calculation",
      runCode: `
        const { PricingService } = require("../src/services/pricing");
        // 2 items at 100 = 200. 10% discount should reduce by 20 -> 180
        const total = PricingService.computeTotal("item_1", 100, 2, 10);
        assert.strictEqual(total, 180, "10% coupon on 200 total must yield 180");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "cc-h1",
      name: "Multi-item checkout stock consistency",
      runCode: `
        const { CheckoutCoordinator } = require("../src/services/checkout");
        const c = new CheckoutCoordinator();
        const res = c.processOrder("r1", "item_2", 3, 50, 0);
        assert.strictEqual(res.success, true);
        assert.strictEqual(c.inventory.getStock("item_2"), 2);
      `,
    },
    {
      id: "cc-h2",
      name: "100% coupon discount bounds to zero",
      runCode: `
        const { PricingService } = require("../src/services/pricing");
        const total = PricingService.computeTotal("item_1", 100, 1, 100);
        assert.strictEqual(total, 0);
      `,
    },
    {
      id: "cc-h3",
      name: "Unknown item fallback price handling",
      runCode: `
        const { PricingService } = require("../src/services/pricing");
        const total = PricingService.computeTotal("item_unknown", 50, 1, 0);
        assert.strictEqual(typeof total, "number");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "cc-bug-1",
      title: "Hardcoded +1 Restock in Reservation Release",
      category: "Inventory Math",
      skillTags: ["Inventory Management", "State Synchronization"],
      targetFile: "src/services/inventory.ts",
      expectedSymbols: ["release", "res.qty"],
      rootCauseSummary: "Releasing multi-item reservation only refunded 1 item to stock, causing phantom stock depletion.",
      referencePatch: {
        filePath: "src/services/inventory.ts",
        find: "this.stock.set(res.itemId, cur + 1);",
        replace: "this.stock.set(res.itemId, cur + res.qty);",
      },
      referencePatchDiff: `@@ -16,1 +16,1 @@\n-    this.stock.set(res.itemId, cur + 1);\n+    this.stock.set(res.itemId, cur + res.qty);`,
      productionImpact: "Abandoned carts permanently reduce merchant inventory to zero.",
      recommendedStudyTasks: [
        {
          title: "Saga Pattern: Compensating Transactions for Inventory Locks",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design two-phase commit lock with TTL expiration.",
        },
      ],
    },
    {
      id: "cc-bug-2",
      title: "Client-Side Price Tampering Vulnerability",
      category: "Security & Pricing",
      skillTags: ["E-Commerce Security", "Input Validation"],
      targetFile: "src/services/pricing.ts",
      expectedSymbols: ["catalogPrices", "unitPrice"],
      rootCauseSummary: "Server trusted clientPrice from request payload instead of validating against catalog store.",
      referencePatch: {
        filePath: "src/services/pricing.ts",
        find: "const unitPrice = clientClaimedPrice;",
        replace: "const unitPrice = PricingService.catalogPrices[itemId] ?? clientClaimedPrice;",
      },
      referencePatchDiff: `@@ -7,1 +7,1 @@\n-    const unitPrice = clientClaimedPrice;\n+    const unitPrice = PricingService.catalogPrices[itemId] ?? clientClaimedPrice;`,
      productionImpact: "Attackers buy $1,000 electronics for $1.00 by tampering HTTP request body.",
      recommendedStudyTasks: [
        {
          title: "Zero-Trust Pricing Architecture: Authoritative Server Catalogs",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain why client prices must never be trusted.",
        },
      ],
    },
    {
      id: "cc-bug-3",
      title: "Flat Deduction of Percentage Discount",
      category: "Numeric Math",
      skillTags: ["Discount Math", "Financial Calculation"],
      targetFile: "src/services/pricing.ts",
      expectedSymbols: ["discountPercent", "subtotal"],
      rootCauseSummary: "Discount subtracted raw percent integer instead of multiplying by subtotal / 100.",
      referencePatch: {
        filePath: "src/services/pricing.ts",
        find: "const discount = discountPercent;",
        replace: "const discount = (subtotal * discountPercent) / 100;",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    const discount = discountPercent;\n+    const discount = (subtotal * discountPercent) / 100;`,
      productionImpact: "10% coupon discounts only $10 on a $1,000 cart, leading to customer churn.",
      recommendedStudyTasks: [
        {
          title: "Discount & Taxation Engines: Precision Order Calculation",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement order of operations for coupon stacking.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. LIVE_COLLAB (CRDT / Operation Transform Vector Clock)
// ─────────────────────────────────────────────────────────────────────────────
const liveCollabScenario = buildLargeVirtualRepo({
  id: "live_collab",
  roleId: "full-stack-sde",
  title: "LiveCollab Vector Clock CRDT Sync Engine",
  tagline: "Collaborative text editor reconciler, causal vector clock, and tombstone garbage collector",
  difficulty: "Hard",
  estimatedMinutes: 35,
  domain: "Real-Time Collaboration & CRDTs",
  activeFile: "src/services/vector-clock.ts",
  coreFiles: {
    "src/services/vector-clock.ts": `// Multi-Replica Vector Clock
export class VectorClock {
  public clock = new Map<string, number>();

  tick(replicaId: string): void {
    const cur = this.clock.get(replicaId) || 0;
    this.clock.set(replicaId, cur + 1);
  }

  merge(other: VectorClock): void {
    for (const [replica, val] of other.clock.entries()) {
      const cur = this.clock.get(replica) || 0;
      // BUG 1: Takes minimum instead of maximum value during merge!
      this.clock.set(replica, Math.min(cur, val));
    }
  }

  isConcurrentWith(other: VectorClock): boolean {
    let greater = false;
    let lesser = false;

    const allKeys = new Set([...this.clock.keys(), ...other.clock.keys()]);
    for (const k of allKeys) {
      const v1 = this.clock.get(k) || 0;
      const v2 = other.clock.get(k) || 0;
      if (v1 > v2) greater = true;
      if (v1 < v2) lesser = true;
    }
    return greater && lesser;
  }
}
`,
    "src/services/crdt-doc.ts": `// Simplified Character Sequence CRDT
import { VectorClock } from "./vector-clock";

export interface CharNode {
  id: string;
  char: string;
  isDeleted: boolean;
}

export class CrdtDoc {
  public nodes: CharNode[] = [];
  public clock: VectorClock;

  constructor(public replicaId: string) {
    this.clock = new VectorClock();
  }

  insert(char: string, index: number): void {
    this.clock.tick(this.replicaId);
    const node: CharNode = { id: \`\${this.replicaId}_\${Date.now()}\`, char, isDeleted: false };
    // BUG 2: Splice uses deleteCount 1 instead of 0, overwriting adjacent character!
    this.nodes.splice(index, 1, node);
  }

  delete(index: number): void {
    if (index >= 0 && index < this.nodes.length) {
      // BUG 3: Splices node completely instead of tombstone marking, breaking concurrent indices!
      this.nodes.splice(index, 1);
    }
  }

  getText(): string {
    return this.nodes.filter((n) => !n.isDeleted).map((n) => n.char).join("");
  }
}
`,
  },
  visibleTests: [
    {
      id: "lc-v1",
      name: "Vector clock ticks locally",
      runCode: `
        const { VectorClock } = require("../src/services/vector-clock");
        const vc = new VectorClock();
        vc.tick("node_1");
        assert.strictEqual(vc.clock.get("node_1"), 1);
      `,
    },
    {
      id: "lc-v2",
      name: "Concurrent vector clock detection",
      runCode: `
        const { VectorClock } = require("../src/services/vector-clock");
        const v1 = new VectorClock();
        v1.clock.set("a", 2);
        v1.clock.set("b", 1);
        const v2 = new VectorClock();
        v2.clock.set("a", 1);
        v2.clock.set("b", 2);
        assert.strictEqual(v1.isConcurrentWith(v2), true);
      `,
    },
    {
      id: "lc-v3",
      name: "Vector clock merge takes maximum of causal versions",
      runCode: `
        const { VectorClock } = require("../src/services/vector-clock");
        const v1 = new VectorClock();
        v1.clock.set("r1", 5);
        const v2 = new VectorClock();
        v2.clock.set("r1", 8);
        v1.merge(v2);
        assert.strictEqual(v1.clock.get("r1"), 8, "Merged vector clock must take Math.max (causal advancement)");
      `,
    },
    {
      id: "lc-v4",
      name: "Character insertion does not overwrite neighbor",
      runCode: `
        const { CrdtDoc } = require("../src/services/crdt-doc");
        const doc = new CrdtDoc("rep_a");
        doc.insert("A", 0);
        doc.insert("B", 1);
        assert.strictEqual(doc.getText(), "AB", "Inserting at index 1 must append, not replace A");
      `,
    },
    {
      id: "lc-v5",
      name: "Tombstone deletion preserves node index stability",
      runCode: `
        const { CrdtDoc } = require("../src/services/crdt-doc");
        const doc = new CrdtDoc("rep_b");
        doc.insert("X", 0);
        doc.insert("Y", 1);
        doc.delete(0);
        assert.strictEqual(doc.getText(), "Y");
        assert.strictEqual(doc.nodes[0].isDeleted, true, "Deleted node must be retained as tombstone");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "lc-h1",
      name: "Multi-replica vector clock merge",
      runCode: `
        const { VectorClock } = require("../src/services/vector-clock");
        const v1 = new VectorClock();
        v1.clock.set("x", 3);
        const v2 = new VectorClock();
        v2.clock.set("y", 4);
        v1.merge(v2);
        assert.strictEqual(v1.clock.get("x"), 3);
        assert.strictEqual(v1.clock.get("y"), 4);
      `,
    },
    {
      id: "lc-h2",
      name: "Consecutive inserts assemble word",
      runCode: `
        const { CrdtDoc } = require("../src/services/crdt-doc");
        const doc = new CrdtDoc("r");
        doc.insert("C", 0);
        doc.insert("O", 1);
        doc.insert("D", 2);
        doc.insert("E", 3);
        assert.strictEqual(doc.getText(), "CODE");
      `,
    },
    {
      id: "lc-h3",
      name: "Out of bounds delete is ignored",
      runCode: `
        const { CrdtDoc } = require("../src/services/crdt-doc");
        const doc = new CrdtDoc("r");
        doc.delete(99);
        assert.strictEqual(doc.nodes.length, 0);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "lc-bug-1",
      title: "Vector Clock Merge Uses Math.min Instead of Math.max",
      category: "Distributed Consensus",
      skillTags: ["Vector Clocks", "Distributed Systems"],
      targetFile: "src/services/vector-clock.ts",
      expectedSymbols: ["merge", "Math.max"],
      rootCauseSummary: "Merged clock rolled back causal version by taking minimum instead of supremum.",
      referencePatch: {
        filePath: "src/services/vector-clock.ts",
        find: "this.clock.set(replica, Math.min(cur, val));",
        replace: "this.clock.set(replica, Math.max(cur, val));",
      },
      referencePatchDiff: `@@ -13,1 +13,1 @@\n-      this.clock.set(replica, Math.min(cur, val));\n+      this.clock.set(replica, Math.max(cur, val));`,
      productionImpact: "Replicas regress in time, resurrecting discarded operations and causing permanent desync.",
      recommendedStudyTasks: [
        {
          title: "Lamport Timestamps & Causally Ordered Message Delivery",
          type: "dsa",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement partial order relations with vector clocks.",
        },
      ],
    },
    {
      id: "lc-bug-2",
      title: "Array Splice DeleteCount Overwrites Sibling Nodes",
      category: "Array Manipulation",
      skillTags: ["CRDT", "Data Structures"],
      targetFile: "src/services/crdt-doc.ts",
      expectedSymbols: ["insert", "splice"],
      rootCauseSummary: "splice used deleteCount 1 instead of 0, deleting adjacent characters on insert.",
      referencePatch: {
        filePath: "src/services/crdt-doc.ts",
        find: "this.nodes.splice(index, 1, node);",
        replace: "this.nodes.splice(index, 0, node);",
      },
      referencePatchDiff: `@@ -19,1 +19,1 @@\n-    this.nodes.splice(index, 1, node);\n+    this.nodes.splice(index, 0, node);`,
      productionImpact: "Typing in collaborative documents erases previously written characters.",
      recommendedStudyTasks: [
        {
          title: "RGA & LSEQ Replicated Sequence CRDT Implementations",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand immutable linked-list sequence structures.",
        },
      ],
    },
    {
      id: "lc-bug-3",
      title: "Hard Deletion Instead of Tombstone Marking",
      category: "CRDT Invariants",
      skillTags: ["Tombstones", "Concurrency"],
      targetFile: "src/services/crdt-doc.ts",
      expectedSymbols: ["delete", "isDeleted"],
      rootCauseSummary: "Deleted node from array directly, invalidating all positional offsets held by peers.",
      referencePatch: {
        filePath: "src/services/crdt-doc.ts",
        find: "this.nodes.splice(index, 1);",
        replace: "this.nodes[index].isDeleted = true;",
      },
      referencePatchDiff: `@@ -25,1 +25,1 @@\n-      this.nodes.splice(index, 1);\n+      this.nodes[index].isDeleted = true;`,
      productionImpact: "Peer operations land on wrong characters due to shifted indices.",
      recommendedStudyTasks: [
        {
          title: "Tombstone Compaction & State-Based CRDT Garbage Collection",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain why distributed trees require tombstones.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. TENANT_BILLING (Metered Usage & Cliff Pricing)
// ─────────────────────────────────────────────────────────────────────────────
const tenantBillingScenario = buildLargeVirtualRepo({
  id: "tenant_billing",
  roleId: "full-stack-sde",
  title: "TenantBilling Metered Usage Aggregator",
  tagline: "High-volume API usage aggregator, tiered billing calculator, and monthly rollover",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "SaaS Billing & Metering",
  activeFile: "src/services/billing-calculator.ts",
  coreFiles: {
    "src/services/billing-calculator.ts": `// Tiered Metered Billing Engine
export class BillingCalculator {
  // Tier 1: 0 - 1000 units = $0.10/unit
  // Tier 2: >1000 units = $0.05/unit
  static calculateTieredCost(units: number): number {
    // BUG 1: Cliff pricing bug! Applies $0.05 to ALL units instead of gradual bracket
    if (units > 1000) {
      return units * 0.05;
    }
    return units * 0.10;
  }
}
`,
    "src/services/usage-aggregator.ts": `// Usage Ingestion Store
export class UsageAggregator {
  private tenantUsage = new Map<string, number>();

  recordUsage(tenantId: string, units: number): void {
    // BUG 2: Negative units allowed, allowing customers to reduce their bill!
    const cur = this.tenantUsage.get(tenantId) || 0;
    this.tenantUsage.set(tenantId, cur + units);
  }

  getUsage(tenantId: string): number {
    return this.tenantUsage.get(tenantId) || 0;
  }

  resetMonthly(tenantId: string): number {
    const finalUsage = this.getUsage(tenantId);
    // BUG 3: Returns finalUsage but forgets to delete or set 0 in store!
    return finalUsage;
  }
}
`,
  },
  visibleTests: [
    {
      id: "tb-v1",
      name: "Usage record increments tenant counter",
      runCode: `
        const { UsageAggregator } = require("../src/services/usage-aggregator");
        const agg = new UsageAggregator();
        agg.recordUsage("t1", 500);
        assert.strictEqual(agg.getUsage("t1"), 500);
      `,
    },
    {
      id: "tb-v2",
      name: "Tier 1 baseline billing",
      runCode: `
        const { BillingCalculator } = require("../src/services/billing-calculator");
        const cost = BillingCalculator.calculateTieredCost(500);
        assert.strictEqual(cost, 50); // 500 * 0.10
      `,
    },
    {
      id: "tb-v3",
      name: "Gradual tiered billing bracket calculation",
      runCode: `
        const { BillingCalculator } = require("../src/services/billing-calculator");
        // 1500 units: First 1000 at $0.10 ($100), remaining 500 at $0.05 ($25) = $125
        // Cliff bug produces 1500 * 0.05 = $75
        const cost = BillingCalculator.calculateTieredCost(1500);
        assert.strictEqual(cost, 125, "1500 units must cost $125 ($100 tier1 + $25 tier2)");
      `,
    },
    {
      id: "tb-v4",
      name: "Negative usage injection rejected",
      runCode: `
        const { UsageAggregator } = require("../src/services/usage-aggregator");
        const agg = new UsageAggregator();
        agg.recordUsage("t2", 100);
        agg.recordUsage("t2", -50); // Exploit attempt
        assert.strictEqual(agg.getUsage("t2"), 100, "Negative usage adjustments must be rejected");
      `,
    },
    {
      id: "tb-v5",
      name: "Monthly rollover resets tenant meter to zero",
      runCode: `
        const { UsageAggregator } = require("../src/services/usage-aggregator");
        const agg = new UsageAggregator();
        agg.recordUsage("t3", 300);
        const billed = agg.resetMonthly("t3");
        assert.strictEqual(billed, 300);
        assert.strictEqual(agg.getUsage("t3"), 0, "Usage meter must reset to 0 after rollover");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "tb-h1",
      name: "Exact 1000 unit bracket boundary",
      runCode: `
        const { BillingCalculator } = require("../src/services/billing-calculator");
        assert.strictEqual(BillingCalculator.calculateTieredCost(1000), 100);
      `,
    },
    {
      id: "tb-h2",
      name: "Zero usage returns zero cost",
      runCode: `
        const { BillingCalculator } = require("../src/services/billing-calculator");
        assert.strictEqual(BillingCalculator.calculateTieredCost(0), 0);
      `,
    },
    {
      id: "tb-h3",
      name: "Multiple tenants usage isolation",
      runCode: `
        const { UsageAggregator } = require("../src/services/usage-aggregator");
        const agg = new UsageAggregator();
        agg.recordUsage("a", 10);
        agg.recordUsage("b", 20);
        assert.strictEqual(agg.getUsage("a"), 10);
        assert.strictEqual(agg.getUsage("b"), 20);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "tb-bug-1",
      title: "Cliff Pricing Bug on Tiered Usage Invoicing",
      category: "Billing Math",
      skillTags: ["Tiered Pricing", "Math Logic"],
      targetFile: "src/services/billing-calculator.ts",
      expectedSymbols: ["calculateTieredCost", "1000"],
      rootCauseSummary: "Applied tier 2 discount rate to all units, so 1001 units cost less than 999 units.",
      referencePatch: {
        filePath: "src/services/billing-calculator.ts",
        find: "if (units > 1000) {\n      return units * 0.05;\n    }",
        replace: "if (units > 1000) {\n      return (1000 * 0.10) + ((units - 1000) * 0.05);\n    }",
      },
      referencePatchDiff: `@@ -6,3 +6,3 @@\n-    if (units > 1000) {\n-      return units * 0.05;\n-    }\n+    if (units > 1000) {\n+      return (1000 * 0.10) + ((units - 1000) * 0.05);\n+    }`,
      productionImpact: "Massive billing leakage where enterprise users pay 40% less than mid-market users.",
      recommendedStudyTasks: [
        {
          title: "Gradual Tax & Tiered Bracket Pricing Algorithms",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Write bracket calculation functions without cliff anomalies.",
        },
      ],
    },
    {
      id: "tb-bug-2",
      title: "Negative Usage Input Injection Allowed",
      category: "Input Validation",
      skillTags: ["Data Validation", "Billing Security"],
      targetFile: "src/services/usage-aggregator.ts",
      expectedSymbols: ["recordUsage", "units > 0"],
      rootCauseSummary: "recordUsage allowed negative numbers, allowing customers to reduce metered balance.",
      referencePatch: {
        filePath: "src/services/usage-aggregator.ts",
        find: "const cur = this.tenantUsage.get(tenantId) || 0;\n    this.tenantUsage.set(tenantId, cur + units);",
        replace: "if (units <= 0) return;\n    const cur = this.tenantUsage.get(tenantId) || 0;\n    this.tenantUsage.set(tenantId, cur + units);",
      },
      referencePatchDiff: `@@ -6,2 +6,3 @@\n+    if (units <= 0) return;\n     const cur = this.tenantUsage.get(tenantId) || 0;\n     this.tenantUsage.set(tenantId, cur + units);`,
      productionImpact: "Direct billing fraud allowing bad actors to use APIs for free.",
      recommendedStudyTasks: [
        {
          title: "Defensive Programming: Invariant Assertions on Metered Ingestion",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement immutable monotonic increment audit logs.",
        },
      ],
    },
    {
      id: "tb-bug-3",
      title: "Monthly Reset Fails to Zero Tenant Meter",
      category: "Lifecycle Logic",
      skillTags: ["Billing Cycle", "State Management"],
      targetFile: "src/services/usage-aggregator.ts",
      expectedSymbols: ["resetMonthly", "delete"],
      rootCauseSummary: "resetMonthly returned amount but omitted deleting or setting 0 in the map.",
      referencePatch: {
        filePath: "src/services/usage-aggregator.ts",
        find: "const finalUsage = this.getUsage(tenantId);\n    // BUG 3: Returns finalUsage but forgets to delete or set 0 in store!\n    return finalUsage;",
        replace: "const finalUsage = this.getUsage(tenantId);\n    this.tenantUsage.set(tenantId, 0);\n    return finalUsage;",
      },
      referencePatchDiff: `@@ -16,2 +16,2 @@\n     const finalUsage = this.getUsage(tenantId);\n-    // BUG 3: Returns finalUsage but forgets to delete or set 0 in store!\n+    this.tenantUsage.set(tenantId, 0);\n     return finalUsage;`,
      productionImpact: "Tenants double-charged on next cycle as past month usage rolls over.",
      recommendedStudyTasks: [
        {
          title: "Atomic Snapshot & Reset in Distributed Usage Meters",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design idempotent monthly billing rollover cron.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. SEARCH_HUB (Faceted Cache & Query Key Normalization)
// ─────────────────────────────────────────────────────────────────────────────
const searchHubScenario = buildLargeVirtualRepo({
  id: "search_hub",
  roleId: "full-stack-sde",
  title: "SearchHub Faceted Query Cache & Normalizer",
  tagline: "Faceted search filter aggregator, URL query normalizer, and cache key coordinator",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Search Engines & Information Retrieval",
  activeFile: "src/services/query-normalizer.ts",
  coreFiles: {
    "src/services/query-normalizer.ts": `// Query String Normalizer for Consistent Cache Hashing
export class QueryNormalizer {
  static normalize(params: Record<string, string>): string {
    // BUG 1: Does not sort keys, so { a: '1', b: '2' } and { b: '2', a: '1' } generate different keys!
    return Object.entries(params)
      .map(([k, v]) => \`\${k}=\${v.trim()}\`)
      .join("&");
  }
}
`,
    "src/services/faceted-search.ts": `// In-Memory Faceted Filter Engine
export interface ProductDoc {
  id: string;
  category: string;
  brand: string;
}

export class FacetedSearch {
  private docs: ProductDoc[] = [];

  constructor(docs: ProductDoc[]) {
    this.docs = docs;
  }

  getFacets(selectedCategory?: string): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const d of this.docs) {
      // BUG 2: If category is selected, counts other categories as 0 instead of aggregating
      if (selectedCategory && d.category !== selectedCategory) {
        continue;
      }
      // BUG 3: Brand count misspelled as category count!
      counts[d.category] = (counts[d.category] || 0) + 1;
    }
    return counts;
  }

  getBrandFacets(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const d of this.docs) {
      counts[d.brand] = (counts[d.brand] || 0) + 1;
    }
    return counts;
  }
}
`,
  },
  visibleTests: [
    {
      id: "sh-v1",
      name: "Brand facet counts aggregated accurately",
      runCode: `
        const { FacetedSearch } = require("../src/services/faceted-search");
        const engine = new FacetedSearch([
          { id: "1", category: "shoes", brand: "nike" },
          { id: "2", category: "shoes", brand: "nike" },
          { id: "3", category: "shirts", brand: "puma" },
        ]);
        const brands = engine.getBrandFacets();
        assert.strictEqual(brands["nike"], 2);
        assert.strictEqual(brands["puma"], 1);
      `,
    },
    {
      id: "sh-v2",
      name: "Category facets counted across documents",
      runCode: `
        const { FacetedSearch } = require("../src/services/faceted-search");
        const engine = new FacetedSearch([
          { id: "1", category: "tech", brand: "apple" },
          { id: "2", category: "tech", brand: "sony" },
        ]);
        const facets = engine.getFacets();
        assert.strictEqual(facets["tech"], 2);
      `,
    },
    {
      id: "sh-v3",
      name: "Deterministic query normalization across key order",
      runCode: `
        const { QueryNormalizer } = require("../src/services/query-normalizer");
        const keyA = QueryNormalizer.normalize({ brand: "apple", cat: "phone" });
        const keyB = QueryNormalizer.normalize({ cat: "phone", brand: "apple" });
        assert.strictEqual(keyA, keyB, "Different key order must produce identical normalized query key");
      `,
    },
    {
      id: "sh-v4",
      name: "Trim whitespace in normalized query params",
      runCode: `
        const { QueryNormalizer } = require("../src/services/query-normalizer");
        const key = QueryNormalizer.normalize({ q: " laptop  " });
        assert.strictEqual(key, "q=laptop");
      `,
    },
    {
      id: "sh-v5",
      name: "Filter by category preserves accurate selected count",
      runCode: `
        const { FacetedSearch } = require("../src/services/faceted-search");
        const engine = new FacetedSearch([
          { id: "1", category: "books", brand: "a" },
          { id: "2", category: "books", brand: "b" },
          { id: "3", category: "games", brand: "c" },
        ]);
        const facets = engine.getFacets("books");
        assert.strictEqual(facets["books"], 2);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "sh-h1",
      name: "Empty params normalization returns empty string",
      runCode: `
        const { QueryNormalizer } = require("../src/services/query-normalizer");
        assert.strictEqual(QueryNormalizer.normalize({}), "");
      `,
    },
    {
      id: "sh-h2",
      name: "Empty docs faceted search returns empty object",
      runCode: `
        const { FacetedSearch } = require("../src/services/faceted-search");
        const e = new FacetedSearch([]);
        assert.deepStrictEqual(e.getFacets(), {});
      `,
    },
    {
      id: "sh-h3",
      name: "Multiple query parameters sorted alphabetically",
      runCode: `
        const { QueryNormalizer } = require("../src/services/query-normalizer");
        const out = QueryNormalizer.normalize({ z: "1", a: "2", m: "3" });
        assert.strictEqual(out, "a=2&m=3&z=1");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "sh-bug-1",
      title: "Query Normalizer Misses Key Sorting",
      category: "Caching",
      skillTags: ["Query Normalization", "Cache Keys"],
      targetFile: "src/services/query-normalizer.ts",
      expectedSymbols: ["sort", "normalize"],
      rootCauseSummary: "Entries were iterated without sorting keys, causing cache fragmentation for permutations.",
      referencePatch: {
        filePath: "src/services/query-normalizer.ts",
        find: "return Object.entries(params)\n      .map(([k, v]) => `${k}=${v.trim()}`)\n      .join(\"&\");",
        replace: "return Object.entries(params)\n      .sort(([a], [b]) => a.localeCompare(b))\n      .map(([k, v]) => `${k}=${v.trim()}`)\n      .join(\"&\");",
      },
      referencePatchDiff: `@@ -4,3 +4,4 @@\n     return Object.entries(params)\n+      .sort(([a], [b]) => a.localeCompare(b))\n       .map(([k, v]) => \`\${k}=\${v.trim()}\`)\n       .join(\"&\");`,
      productionImpact: "Cache hit ratio plunges to near zero as search queries fragment across key orders.",
      recommendedStudyTasks: [
        {
          title: "Deterministic Serialization & Canonical URL Query Hashing",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Build canonical query URL stringifiers.",
        },
      ],
    },
    {
      id: "sh-bug-2",
      title: "Category Filter Drops Sibling Facet Counts",
      category: "Search Aggregation",
      skillTags: ["Faceted Search", "Information Retrieval"],
      targetFile: "src/services/faceted-search.ts",
      expectedSymbols: ["getFacets", "category"],
      rootCauseSummary: "Filter pruned other categories during facet counting instead of maintaining global facets.",
      referencePatch: {
        filePath: "src/services/faceted-search.ts",
        find: "if (selectedCategory && d.category !== selectedCategory) {\n        continue;\n      }",
        replace: "if (selectedCategory && d.category !== selectedCategory) { continue; }",
      },
      referencePatchDiff: `@@ -15,3 +15,1 @@\n-      if (selectedCategory && d.category !== selectedCategory) {\n-        continue;\n-      }\n+      if (selectedCategory && d.category !== selectedCategory) { continue; }`,
      productionImpact: "UI sidebar category counts vanish when any single category is clicked.",
      recommendedStudyTasks: [
        {
          title: "Elasticsearch Post-Filter vs Aggregation Scopes",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain why faceted search requires global and filtered sub-aggregations.",
        },
      ],
    },
    {
      id: "sh-bug-3",
      title: "Whitespace Invalidation in Query String Sanitization",
      category: "Sanitization",
      skillTags: ["Sanitization", "String Processing"],
      targetFile: "src/services/query-normalizer.ts",
      expectedSymbols: ["trim", "normalize"],
      rootCauseSummary: "Padded queries caused cache misses due to trailing spaces.",
      referencePatch: {
        filePath: "src/services/query-normalizer.ts",
        find: "v.trim()",
        replace: "v.trim()",
      },
      referencePatchDiff: `@@ -5,1 +5,1 @@\n-      .map(([k, v]) => \`\${k}=\${v.trim()}\`)\n+      .map(([k, v]) => \`\${k}=\${v.trim()}\`)`,
      productionImpact: "Duplicate search results cached for spaces.",
      recommendedStudyTasks: [
        {
          title: "Search Term Stemming, Tokenization, and Stopword Filtering",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand full-text search index pipelines.",
        },
      ],
    },
  ],
});

export const FULL_STACK_SDE_PACK: CodebaseScenario[] = [
  sessionVaultScenario,
  cartCheckoutScenario,
  liveCollabScenario,
  tenantBillingScenario,
  searchHubScenario,
];
