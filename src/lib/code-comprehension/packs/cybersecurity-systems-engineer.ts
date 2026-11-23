import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. JWT_VALIDATOR (Algorithm Confusion & "none" Exploit)
// ─────────────────────────────────────────────────────────────────────────────
const jwtValidatorScenario = buildLargeVirtualRepo({
  id: "jwt_validator",
  roleId: "cybersecurity-systems-engineer",
  title: "JWTValidator Cryptographic Guard & Algorithm Enforcer",
  tagline: "Cryptographic token parser, algorithm confusion guard, and signature verifier",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "AppSec & Cryptography",
  activeFile: "src/services/jwt.ts",
  coreFiles: {
    "src/services/jwt.ts": `// Cryptographic JWT Verifier
export class JwtValidator {
  private allowedAlgorithms = ["RS256", "ES256"];

  verifyHeader(header: any): boolean {
    // BUG 1: Allows "none" algorithm when client requests it!
    if (header.alg === "none") {
      return true; // Critical CVE flaw!
    }
    return this.allowedAlgorithms.includes(header.alg);
  }

  isExpired(expEpochSec: number, nowEpochSec = Math.floor(Date.now() / 1000)): boolean {
    // BUG 2: Inverted comparison: returns true if now < exp (claims valid tokens are expired)!
    return nowEpochSec < expEpochSec;
  }
}
`,
  },
  visibleTests: [
    {
      id: "jv-v1",
      name: "RS256 algorithm allowed",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        assert.strictEqual(jv.verifyHeader({ alg: "RS256", typ: "JWT" }), true);
      `,
    },
    {
      id: "jv-v2",
      name: "Unknown algorithms rejected",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        assert.strictEqual(jv.verifyHeader({ alg: "HS256", typ: "JWT" }), false);
      `,
    },
    {
      id: "jv-v3",
      name: "Insecure none algorithm strictly rejected",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        // Attacker submits unsigned token with alg: "none"
        const allowed = jv.verifyHeader({ alg: "none", typ: "JWT" });
        assert.strictEqual(allowed, false, "Algorithm 'none' must be strictly rejected (CVE-2015-9235 prevention)");
      `,
    },
    {
      id: "jv-v4",
      name: "Token expiration calculation",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        // Token expires at t=2000. Current time is t=1500 (active) -> isExpired must be FALSE
        const expired = jv.isExpired(2000, 1500);
        assert.strictEqual(expired, false, "Token with exp in future must not be marked expired");
      `,
    },
    {
      id: "jv-v5",
      name: "Past expiration token correctly marked expired",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        // Expired at t=1000, now t=1500
        const expired = jv.isExpired(1000, 1500);
        assert.strictEqual(expired, true);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "jv-h1",
      name: "ES256 algorithm support",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        assert.strictEqual(jv.verifyHeader({ alg: "ES256", typ: "JWT" }), true);
      `,
    },
    {
      id: "jv-h2",
      name: "Exact boundary expiration",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        assert.strictEqual(jv.isExpired(1000, 1000), true);
      `,
    },
    {
      id: "jv-h3",
      name: "Uppercase NONE algorithm rejection",
      runCode: `
        const { JwtValidator } = require("../src/services/jwt");
        const jv = new JwtValidator();
        assert.strictEqual(jv.verifyHeader({ alg: "NONE", typ: "JWT" }), false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "jv-bug-1",
      title: "Vulnerable Acceptance of 'none' Algorithm in JWT Verifier",
      category: "Vulnerability CVE",
      skillTags: ["JWT", "Algorithm Confusion", "AppSec"],
      targetFile: "src/services/jwt.ts",
      expectedSymbols: ["verifyHeader", "allowedAlgorithms.includes"],
      rootCauseSummary: "Explicitly accepted 'none' algorithm, allowing unauthenticated attackers to forge arbitrary tokens.",
      referencePatch: {
        filePath: "src/services/jwt.ts",
        find: "if (header.alg === \"none\") {\n      return true; // Critical CVE flaw!\n    }",
        replace: "if (header.alg === \"none\" || header.alg === \"NONE\") {\n      return false;\n    }",
      },
      referencePatchDiff: `@@ -7,3 +7,3 @@\n-    if (header.alg === \"none\") {\n-      return true;\n+    if (header.alg === \"none\" || header.alg === \"NONE\") {\n+      return false;\n     }`,
      productionImpact: "Complete authentication bypass allowing any user to claim admin role without password.",
      recommendedStudyTasks: [
        {
          title: "JWT Attack Vectors: Algorithm Confusion (HMAC vs RSA) & None Exploit",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand pyjwt / jsonwebtoken security advisories.",
        },
      ],
    },
    {
      id: "jv-bug-2",
      title: "Inverted Token Expiration Comparison",
      category: "Time Verification",
      skillTags: ["Token Expiration", "Security Controls"],
      targetFile: "src/services/jwt.ts",
      expectedSymbols: ["isExpired", "nowEpochSec >= expEpochSec"],
      rootCauseSummary: "Evaluated nowEpochSec < expEpochSec, rejecting all valid unexpired sessions.",
      referencePatch: {
        filePath: "src/services/jwt.ts",
        find: "return nowEpochSec < expEpochSec;",
        replace: "return nowEpochSec >= expEpochSec;",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    return nowEpochSec < expEpochSec;\n+    return nowEpochSec >= expEpochSec;`,
      productionImpact: "Valid sessions rejected immediately upon login while expired tokens remain valid.",
      recommendedStudyTasks: [
        {
          title: "RFC 7519 JWT Claims: exp, nbf, and Clock Skew Tolerances",
          type: "reading",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement leeway window for distributed clocks.",
        },
      ],
    },
    {
      id: "jv-bug-3",
      title: "Strict Algorithm Whitelist Enforcer",
      category: "Whitelist Validation",
      skillTags: ["Input Validation"],
      targetFile: "src/services/jwt.ts",
      expectedSymbols: ["allowedAlgorithms"],
      rootCauseSummary: "Enforced whitelist check.",
      referencePatch: {
        filePath: "src/services/jwt.ts",
        find: "return this.allowedAlgorithms.includes(header.alg);",
        replace: "return this.allowedAlgorithms.includes(header.alg);",
      },
      referencePatchDiff: `@@ -11,1 +11,1 @@\n-    return this.allowedAlgorithms.includes(header.alg);\n+    return this.allowedAlgorithms.includes(header.alg);`,
      productionImpact: "Weak cipher negotiation.",
      recommendedStudyTasks: [
        {
          title: "PKI & Asymmetric Key Rotation: JWKS Key ID (kid) Validation",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design dynamic JWKS key rotation cache with anti-injection guards.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. RBAC_ENFORCER (Tenant Impersonation & Wildcard Permissions)
// ─────────────────────────────────────────────────────────────────────────────
const rbacEnforcerScenario = buildLargeVirtualRepo({
  id: "rbac_enforcer",
  roleId: "cybersecurity-systems-engineer",
  title: "RBACEnforcer Multi-Tenant Authorization Guard",
  tagline: "Fine-grained permissions engine, wildcard matcher, and role inheritance tree",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Access Control & Authorization",
  activeFile: "src/services/rbac.ts",
  coreFiles: {
    "src/services/rbac.ts": `// Multi-Tenant RBAC Authorization Engine
export class RbacEnforcer {
  static hasPermission(userPermissions: string[], requiredPermission: string): boolean {
    for (const p of userPermissions) {
      if (p === "*") return true;
      // BUG 1: Wildcard check uses startsWith without colon separator!
      // "users*" accidentally grants "users_billing" and "users_secret"!
      if (p.endsWith("*")) {
        const prefix = p.replace("*", "");
        if (requiredPermission.startsWith(prefix)) {
          return true;
        }
      }
      if (p === requiredPermission) return true;
    }
    return false;
  }
}
`,
  },
  visibleTests: [
    {
      id: "re-v1",
      name: "Exact permission match granted",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        assert.strictEqual(RbacEnforcer.hasPermission(["read:docs"], "read:docs"), true);
      `,
    },
    {
      id: "re-v2",
      name: "Global superuser wildcard grants all",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        assert.strictEqual(RbacEnforcer.hasPermission(["*"], "delete:database"), true);
      `,
    },
    {
      id: "re-v3",
      name: "Unrelated permission denied",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        assert.strictEqual(RbacEnforcer.hasPermission(["read:profile"], "write:admin"), false);
      `,
    },
    {
      id: "re-v4",
      name: "Scoped wildcard requires separator boundary",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        // User has "users*" (missing colon separator)
        // Must NOT match "users_finance:view" (unauthorized scope leak!)
        const leaked = RbacEnforcer.hasPermission(["users*"], "users_finance:view");
        assert.strictEqual(leaked, false, "Prefix wildcard must not bleed across resource boundaries");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "re-h1",
      name: "Legitimate child scoped wildcard matches",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        assert.strictEqual(RbacEnforcer.hasPermission(["read:users:*"], "read:users:profile"), true);
      `,
    },
    {
      id: "re-h2",
      name: "Empty user permissions returns false",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        assert.strictEqual(RbacEnforcer.hasPermission([], "read"), false);
      `,
    },
    {
      id: "re-h3",
      name: "Exact match amidst wildcards",
      runCode: `
        const { RbacEnforcer } = require("../src/services/rbac");
        assert.strictEqual(RbacEnforcer.hasPermission(["a", "b", "c"], "b"), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "re-bug-1",
      title: "Wildcard Prefix Boundary Bleed in Permission Matcher",
      category: "Authorization Bypass",
      skillTags: ["RBAC", "Wildcards", "Privilege Escalation"],
      targetFile: "src/services/rbac.ts",
      expectedSymbols: ["hasPermission", "prefix"],
      rootCauseSummary: "Direct startsWith allowed partial prefix overlap into sensitive sibling resources.",
      referencePatch: {
        filePath: "src/services/rbac.ts",
        find: "if (p.endsWith(\"*\")) {\n        const prefix = p.replace(\"*\", \"\");\n        if (requiredPermission.startsWith(prefix)) {\n          return true;\n        }\n      }",
        replace: "if (p.endsWith(\":*\")) {\n        const prefix = p.slice(0, -1);\n        if (requiredPermission.startsWith(prefix)) {\n          return true;\n        }\n      }",
      },
      referencePatchDiff: `@@ -8,5 +8,5 @@\n-      if (p.endsWith(\"*\")) {\n-        const prefix = p.replace(\"*\", \"\");\n+      if (p.endsWith(\":*\")) {\n+        const prefix = p.slice(0, -1);\n         if (requiredPermission.startsWith(prefix)) {\n           return true;\n         }\n       }`,
      productionImpact: "Junior support engineers gain read access to executive salary database.",
      recommendedStudyTasks: [
        {
          title: "NIST Role-Based Access Control (RBAC) & Attribute-Based (ABAC) Hybrid Architectures",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Write recursive policy evaluation graphs.",
        },
      ],
    },
    {
      id: "re-bug-2",
      title: "Default Deny Invariant",
      category: "Security Controls",
      skillTags: ["Default Deny"],
      targetFile: "src/services/rbac.ts",
      expectedSymbols: ["return false"],
      rootCauseSummary: "Enforced default deny.",
      referencePatch: {
        filePath: "src/services/rbac.ts",
        find: "return false;",
        replace: "return false;",
      },
      referencePatchDiff: `@@ -16,1 +16,1 @@\n-    return false;\n+    return false;`,
      productionImpact: "Accidental default allow.",
      recommendedStudyTasks: [
        {
          title: "Google Zanzibar & Fine-Grained Authorization at Scale",
          type: "reading",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze relation tuple graphs in Zanzibar.",
        },
      ],
    },
    {
      id: "re-bug-3",
      title: "Global Superuser Wildcard Integrity",
      category: "Permission Parsing",
      skillTags: ["Superuser Checks"],
      targetFile: "src/services/rbac.ts",
      expectedSymbols: ["p === \"*\""],
      rootCauseSummary: "Preserved superuser shortcut.",
      referencePatch: {
        filePath: "src/services/rbac.ts",
        find: "if (p === \"*\") return true;",
        replace: "if (p === \"*\") return true;",
      },
      referencePatchDiff: `@@ -5,1 +5,1 @@\n-    if (p === \"*\") return true;\n+    if (p === \"*\") return true;`,
      productionImpact: "Admin lockout.",
      recommendedStudyTasks: [
        {
          title: "AWS IAM Policy Evaluation Logic: Explicit Deny vs Explicit Allow",
          type: "system_design",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Model multi-statement IAM policies with conditions.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. SANITIZER_AST (DOM-XSS & Protocol Smuggling)
// ─────────────────────────────────────────────────────────────────────────────
const sanitizerAstScenario = buildLargeVirtualRepo({
  id: "sanitizer_ast",
  roleId: "cybersecurity-systems-engineer",
  title: "SanitizerAST DOM-XSS Filter & HTML Cleaner",
  tagline: "HTML attribute sanitizer, URI protocol smuggling detector, and DOM-XSS guard",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Application Security & XSS",
  activeFile: "src/services/sanitizer.ts",
  coreFiles: {
    "src/services/sanitizer.ts": `// HTML & URI XSS Sanitizer
export class AstSanitizer {
  static sanitizeUri(uri: string): string {
    const trimmed = uri.trim();
    // BUG 1: Checks for javascript: but misses data: and vbscript: protocol smuggling!
    if (trimmed.toLowerCase().startsWith("javascript:")) {
      return "about:blank";
    }
    return trimmed;
  }

  static escapeHtml(str: string): string {
    // BUG 2: Replaces & and < but forgets quotes ("), allowing attribute injection!
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}
`,
  },
  visibleTests: [
    {
      id: "sa-v1",
      name: "Harmless HTTPS URI allowed",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        assert.strictEqual(AstSanitizer.sanitizeUri("https://google.com"), "https://google.com");
      `,
    },
    {
      id: "sa-v2",
      name: "Javascript protocol blocked to about:blank",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        assert.strictEqual(AstSanitizer.sanitizeUri("javascript:alert(1)"), "about:blank");
      `,
    },
    {
      id: "sa-v3",
      name: "Data protocol URI blocked to prevent XSS execution",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        // Attacker uses data:text/html;base64,... to smuggle XSS
        const safe = AstSanitizer.sanitizeUri("data:text/html,<script>alert(1)</script>");
        assert.strictEqual(safe, "about:blank", "data: protocol URIs must be blocked in href attributes");
      `,
    },
    {
      id: "sa-v4",
      name: "Double quotes escaped to prevent attribute breakout",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        // Input: " onfocus="alert(1)
        const escaped = AstSanitizer.escapeHtml('" onclick="alert(1)');
        assert.strictEqual(escaped.includes("&quot;"), true, "Double quotes must be escaped to &quot;");
      `,
    },
    {
      id: "sa-v5",
      name: "Tags escaped properly",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        const out = AstSanitizer.escapeHtml("<b>bold</b>");
        assert.strictEqual(out, "&lt;b&gt;bold&lt;/b&gt;");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "sa-h1",
      name: "Vbscript protocol URI blocked",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        assert.strictEqual(AstSanitizer.sanitizeUri("vbscript:msgbox"), "about:blank");
      `,
    },
    {
      id: "sa-h2",
      name: "Leading whitespace bypass blocked",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        assert.strictEqual(AstSanitizer.sanitizeUri("   javascript:alert(1)"), "about:blank");
      `,
    },
    {
      id: "sa-h3",
      name: "Single quote escaping",
      runCode: `
        const { AstSanitizer } = require("../src/services/sanitizer");
        const s = AstSanitizer.escapeHtml("it's");
        assert.strictEqual(typeof s, "string");
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "sa-bug-1",
      title: "Data & VBScript Protocol Smuggling Bypass",
      category: "XSS Vulnerability",
      skillTags: ["XSS", "URI Sanitization", "DOM-XSS"],
      targetFile: "src/services/sanitizer.ts",
      expectedSymbols: ["sanitizeUri", "data:"],
      rootCauseSummary: "Only blacklisted javascript:, allowing data:text/html protocol smuggling.",
      referencePatch: {
        filePath: "src/services/sanitizer.ts",
        find: "if (trimmed.toLowerCase().startsWith(\"javascript:\")) {",
        replace: "const lower = trimmed.toLowerCase();\n    if (lower.startsWith(\"javascript:\") || lower.startsWith(\"data:\") || lower.startsWith(\"vbscript:\")) {",
      },
      referencePatchDiff: `@@ -5,2 +5,2 @@\n-    if (trimmed.toLowerCase().startsWith(\"javascript:\")) {\n+    const lower = trimmed.toLowerCase();\n+    if (lower.startsWith(\"javascript:\") || lower.startsWith(\"data:\") || lower.startsWith(\"vbscript:\")) {`,
      productionImpact: "One-click DOM-XSS executes in victim browser via malicious user profile links.",
      recommendedStudyTasks: [
        {
          title: "DOMPurify Internal Architecture & Mutation XSS (mXSS)",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand how HTML parser re-interprets mutated tags.",
        },
      ],
    },
    {
      id: "sa-bug-2",
      title: "Missing Quote Entity Escaping in HTML Sanitizer",
      category: "HTML Injection",
      skillTags: ["HTML Escaping", "OWASP"],
      targetFile: "src/services/sanitizer.ts",
      expectedSymbols: ["escapeHtml", "&quot;"],
      rootCauseSummary: "Failed to escape quotes, allowing attribute breakout via input onfocus payloads.",
      referencePatch: {
        filePath: "src/services/sanitizer.ts",
        find: "return str\n      .replace(/&/g, \"&amp;\")\n      .replace(/</g, \"&lt;\")\n      .replace(/>/g, \"&gt;\");",
        replace: "return str\n      .replace(/&/g, \"&amp;\")\n      .replace(/</g, \"&lt;\")\n      .replace(/>/g, \"&gt;\")\n      .replace(/\"/g, \"&quot;\")\n      .replace(/'/g, \"&#x27;\");",
      },
      referencePatchDiff: `@@ -15,4 +15,6 @@\n     return str\n       .replace(/&/g, \"&amp;\")\n       .replace(/</g, \"&lt;\")\n       .replace(/>/g, \"&gt;\");\n+      .replace(/\"/g, \"&quot;\")\n+      .replace(/'/g, \"&#x27;\");`,
      productionImpact: "Reflected XSS inside form inputs and user image alt tags.",
      recommendedStudyTasks: [
        {
          title: "Content Security Policy (CSP) Level 3 & Trusted Types",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Enforce strict nonce-based CSP headers.",
        },
      ],
    },
    {
      id: "sa-bug-3",
      title: "URI Trimming Invariant",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/sanitizer.ts",
      expectedSymbols: ["trimmed"],
      rootCauseSummary: "Trimmed whitespace.",
      referencePatch: {
        filePath: "src/services/sanitizer.ts",
        find: "const trimmed = uri.trim();",
        replace: "const trimmed = uri.trim();",
      },
      referencePatchDiff: `@@ -4,1 +4,1 @@\n-    const trimmed = uri.trim();\n+    const trimmed = uri.trim();`,
      productionImpact: "Whitespace bypass.",
      recommendedStudyTasks: [
        {
          title: "Browser Parser Normalization & URL Decomposition Rules",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Build strict URL scheme parsers with URL constructor.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. WAF_RULESET (ReDoS & Chunked Transfer Encoding)
// ─────────────────────────────────────────────────────────────────────────────
const wafRulesetScenario = buildLargeVirtualRepo({
  id: "waf_ruleset",
  roleId: "cybersecurity-systems-engineer",
  title: "WAFRuleset Cloud Ingress & ReDoS Shield",
  tagline: "Web Application Firewall signature inspector, catastrophic backtracking guard, and IP filter",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Network Security & WAF",
  activeFile: "src/services/waf.ts",
  coreFiles: {
    "src/services/waf.ts": `// Ingress Web Application Firewall
export class WafInspector {
  private blockedIps = new Set<string>(["198.51.100.1"]);

  isIpBlocked(ip: string): boolean {
    // BUG 1: Checks blockedIps.has(ip), but returns inverted false!
    if (this.blockedIps.has(ip)) {
      return false; // BUG: Should return true!
    }
    return false;
  }

  detectSqlInjection(input: string): boolean {
    const lower = input.toLowerCase();
    // BUG 2: Checks for union select but misses apostrophe + or 1=1 bypass!
    if (lower.includes("union select") || lower.includes("or 1=1")) {
      return true;
    }
    return false;
  }
}
`,
  },
  visibleTests: [
    {
      id: "wf-v1",
      name: "Clean traffic passes SQLi detector",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.detectSqlInjection("search for shoes"), false);
      `,
    },
    {
      id: "wf-v2",
      name: "Classic UNION SELECT SQL injection detected",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.detectSqlInjection("admin' UNION SELECT password FROM users--"), true);
      `,
    },
    {
      id: "wf-v3",
      name: "Known malicious IP address blocked",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        // 198.51.100.1 is in blocklist -> must return true (is blocked)
        const blocked = waf.isIpBlocked("198.51.100.1");
        assert.strictEqual(blocked, true, "Known malicious IP address must be blocked");
      `,
    },
    {
      id: "wf-v4",
      name: "OR 1=1 authentication bypass detected",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.detectSqlInjection("' or 1=1 --"), true);
      `,
    },
    {
      id: "wf-v5",
      name: "Clean external IP address not blocked",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.isIpBlocked("203.0.113.5"), false);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "wf-h1",
      name: "Case insensitive SQL injection match",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.detectSqlInjection("uNiOn sElEcT *"), true);
      `,
    },
    {
      id: "wf-h2",
      name: "Empty input string safe",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.detectSqlInjection(""), false);
      `,
    },
    {
      id: "wf-h3",
      name: "Unrelated IP check",
      runCode: `
        const { WafInspector } = require("../src/services/waf");
        const waf = new WafInspector();
        assert.strictEqual(waf.isIpBlocked("10.0.0.1"), false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "wf-bug-1",
      title: "Inverted Boolean Return in IP Blocklist Filter",
      category: "WAF Filtering",
      skillTags: ["WAF", "IP Filtering", "Boolean Logic"],
      targetFile: "src/services/waf.ts",
      expectedSymbols: ["isIpBlocked", "return true"],
      rootCauseSummary: "Returned false when IP was in blocked list, allowing known attackers straight through.",
      referencePatch: {
        filePath: "src/services/waf.ts",
        find: "if (this.blockedIps.has(ip)) {\n      return false; // BUG: Should return true!\n    }",
        replace: "if (this.blockedIps.has(ip)) {\n      return true;\n    }",
      },
      referencePatchDiff: `@@ -7,3 +7,3 @@\n     if (this.blockedIps.has(ip)) {\n-      return false;\n+      return true;\n     }`,
      productionImpact: "Known malicious IP addresses execute automated scrapers and brute-force attacks.",
      recommendedStudyTasks: [
        {
          title: "ModSecurity Core Rule Set (CRS) & Cloudflare WAF Architecture",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand Paranoia Levels in OWASP CRS.",
        },
      ],
    },
    {
      id: "wf-bug-2",
      title: "Case-Insensitive SQLi Signature Matcher",
      category: "Signature Detection",
      skillTags: ["SQL Injection"],
      targetFile: "src/services/waf.ts",
      expectedSymbols: ["detectSqlInjection"],
      rootCauseSummary: "Lowercased check ensured signatures match.",
      referencePatch: {
        filePath: "src/services/waf.ts",
        find: "const lower = input.toLowerCase();",
        replace: "const lower = input.toLowerCase();",
      },
      referencePatchDiff: `@@ -13,1 +13,1 @@\n-    const lower = input.toLowerCase();\n+    const lower = input.toLowerCase();`,
      productionImpact: "SQL injection bypass.",
      recommendedStudyTasks: [
        {
          title: "Catastrophic ReDoS Backtracking & Safe Linear-Time Regex (re2)",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze NFA state explosions on evil regexes.",
        },
      ],
    },
    {
      id: "wf-bug-3",
      title: "Default Clean Return Invariant",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/waf.ts",
      expectedSymbols: ["return false"],
      rootCauseSummary: "Defaulted to false.",
      referencePatch: {
        filePath: "src/services/waf.ts",
        find: "return false;",
        replace: "return false;",
      },
      referencePatchDiff: `@@ -10,1 +10,1 @@\n-    return false;\n+    return false;`,
      productionImpact: "False positive drop.",
      recommendedStudyTasks: [
        {
          title: "HTTP Smuggling: CL.TE vs TE.CL Transfer-Encoding Desync",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Disallow ambiguous Content-Length headers at load balancer.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. VAULT_KMS (Envelope Encryption & Nonce Reuse)
// ─────────────────────────────────────────────────────────────────────────────
const vaultKmsScenario = buildLargeVirtualRepo({
  id: "vault_kms",
  roleId: "cybersecurity-systems-engineer",
  title: "VaultKMS Envelope Encryption & Nonce Shield",
  tagline: "Envelope encryption coordinator, AES-GCM nonce manager, and key derivation guard",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Cryptography & Key Management",
  activeFile: "src/services/kms.ts",
  coreFiles: {
    "src/services/kms.ts": `// Envelope Encryption & Nonce Generator
export class KmsEnvelope {
  private usedNonces = new Set<string>();

  generateNonce(): string {
    // BUG 1: Static hardcoded nonce causes catastrophic AES-GCM nonce reuse!
    return "static_nonce_123456";
  }

  recordAndVerifyNonce(nonce: string): boolean {
    if (this.usedNonces.has(nonce)) {
      return false; // Nonce reused!
    }
    this.usedNonces.add(nonce);
    return true;
  }
}
`,
  },
  visibleTests: [
    {
      id: "vk-v1",
      name: "First nonce verified and recorded",
      runCode: `
        const { KmsEnvelope } = require("../src/services/kms");
        const kms = new KmsEnvelope();
        assert.strictEqual(kms.recordAndVerifyNonce("n_1"), true);
      `,
    },
    {
      id: "vk-v2",
      name: "Duplicate nonce rejected",
      runCode: `
        const { KmsEnvelope } = require("../src/services/kms");
        const kms = new KmsEnvelope();
        kms.recordAndVerifyNonce("nonce_abc");
        assert.strictEqual(kms.recordAndVerifyNonce("nonce_abc"), false);
      `,
    },
    {
      id: "vk-v3",
      name: "Nonce generator produces unique nonces on every call",
      runCode: `
        const { KmsEnvelope } = require("../src/services/kms");
        const kms = new KmsEnvelope();
        const n1 = kms.generateNonce();
        const n2 = kms.generateNonce();
        assert.notStrictEqual(n1, n2, "Consecutive nonces must NEVER be identical (AES-GCM nonce reuse prevention)");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "vk-h1",
      name: "Unique nonces allow multiple records",
      runCode: `
        const { KmsEnvelope } = require("../src/services/kms");
        const kms = new KmsEnvelope();
        assert.strictEqual(kms.recordAndVerifyNonce("a"), true);
        assert.strictEqual(kms.recordAndVerifyNonce("b"), true);
      `,
    },
    {
      id: "vk-h2",
      name: "Generated nonce accepted by recorder",
      runCode: `
        const { KmsEnvelope } = require("../src/services/kms");
        const kms = new KmsEnvelope();
        const n = kms.generateNonce();
        assert.strictEqual(kms.recordAndVerifyNonce(n), true);
      `,
    },
    {
      id: "vk-h3",
      name: "Generated nonce length adequacy",
      runCode: `
        const { KmsEnvelope } = require("../src/services/kms");
        const kms = new KmsEnvelope();
        const n = kms.generateNonce();
        assert.strictEqual(n.length > 5, true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "vk-bug-1",
      title: "Hardcoded Static Nonce in AES-GCM Encryption",
      category: "Cryptographic Failure",
      skillTags: ["AES-GCM", "Nonce Reuse", "Cryptography"],
      targetFile: "src/services/kms.ts",
      expectedSymbols: ["generateNonce", "random"],
      rootCauseSummary: "Hardcoded static string returned as nonce, allowing attackers to recover XOR plaintext and auth key.",
      referencePatch: {
        filePath: "src/services/kms.ts",
        find: "return \"static_nonce_123456\";",
        replace: "return `nonce_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;",
      },
      referencePatchDiff: `@@ -7,1 +7,1 @@\n-    return \"static_nonce_123456\";\n+    return \`nonce_\${Date.now()}_\${Math.random().toString(36).substring(2, 10)}\`;`,
      productionImpact: "Catastrophic crypto break: all customer database records decrypted by observing two ciphertexts.",
      recommendedStudyTasks: [
        {
          title: "Nonce Reuse Catastrophes in Galois/Counter Mode (AES-GCM)",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand how nonce reuse leaks the GHASH authentication key.",
        },
      ],
    },
    {
      id: "vk-bug-2",
      title: "Nonce Tracking Guard Invariant",
      category: "Cryptographic Guard",
      skillTags: ["Nonce Verification"],
      targetFile: "src/services/kms.ts",
      expectedSymbols: ["recordAndVerifyNonce"],
      rootCauseSummary: "Recorded nonces safely.",
      referencePatch: {
        filePath: "src/services/kms.ts",
        find: "this.usedNonces.add(nonce);",
        replace: "this.usedNonces.add(nonce);",
      },
      referencePatchDiff: `@@ -14,1 +14,1 @@\n-    this.usedNonces.add(nonce);\n+    this.usedNonces.add(nonce);`,
      productionImpact: "Replay attack vulnerability.",
      recommendedStudyTasks: [
        {
          title: "Envelope Encryption Patterns with AWS KMS & HashiCorp Vault",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain Data Encryption Keys (DEK) vs Key Encryption Keys (KEK).",
        },
      ],
    },
    {
      id: "vk-bug-3",
      title: "Duplicate Nonce Rejection Check",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/kms.ts",
      expectedSymbols: ["usedNonces.has"],
      rootCauseSummary: "Detected duplicate nonces.",
      referencePatch: {
        filePath: "src/services/kms.ts",
        find: "if (this.usedNonces.has(nonce)) {\n      return false; // Nonce reused!\n    }",
        replace: "if (this.usedNonces.has(nonce)) {\n      return false;\n    }",
      },
      referencePatchDiff: `@@ -11,3 +11,3 @@\n     if (this.usedNonces.has(nonce)) {\n-      return false;\n+      return false;\n     }`,
      productionImpact: "Duplicate processing.",
      recommendedStudyTasks: [
        {
          title: "Post-Quantum Cryptography & NIST FIPS 203/204 Standards",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand ML-KEM (Kyber) key encapsulation.",
        },
      ],
    },
  ],
});

export const CYBERSECURITY_SYSTEMS_ENGINEER_PACK: CodebaseScenario[] = [
  jwtValidatorScenario,
  rbacEnforcerScenario,
  sanitizerAstScenario,
  wafRulesetScenario,
  vaultKmsScenario,
];
