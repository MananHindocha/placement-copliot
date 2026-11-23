import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. STATESYNC (Optimistic Store & Race Conditions)
// ─────────────────────────────────────────────────────────────────────────────
const stateSyncScenario = buildLargeVirtualRepo({
  id: "state_sync",
  roleId: "frontend-developer",
  title: "StateSync Optimistic UI Store & Reconciler",
  tagline: "Client-side optimistic state store, action rollback manager, and listener pipeline",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "Frontend Architecture & State",
  activeFile: "src/services/optimistic-store.ts",
  coreFiles: {
    "src/services/optimistic-store.ts": `// Client-Side Optimistic Store
export class OptimisticStore<T = any> {
  private baseState: any;
  private state: any;
  private pendingActions = new Map<string, any>();
  private listeners = new Set<any>();

  constructor(initialState: any) {
    this.baseState = { ...initialState };
    this.state = { ...initialState };
  }

  getState(): any {
    return { ...this.state };
  }

  applyOptimistic(actionId: string, patch: any): void {
    this.pendingActions.set(actionId, patch);
    // BUG 1: Shallow merge clobbers nested objects!
    this.state = Object.assign({}, this.state, patch);
    this.notify();
  }

  rollback(actionId: string): void {
    const action = this.pendingActions.get(actionId);
    if (!action) return;
    // BUG 2: Direct assignment reverts all concurrent actions instead of replaying pending queue!
    this.state = { ...this.baseState };
    this.pendingActions.delete(actionId);
    this.notify();
  }

  confirm(actionId: string): void {
    const patch = this.pendingActions.get(actionId);
    if (patch) {
      Object.assign(this.baseState, patch);
      this.pendingActions.delete(actionId);
    }
  }

  subscribe(listener: any) {
    this.listeners.add(listener);
    // BUG 3: Unsubscribe function returns boolean instead of deleting listener!
    return () => { this.listeners.has(listener); };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.getState());
    }
  }
}
`,
  },
  visibleTests: [
    {
      id: "ss-v1",
      name: "Initial store state retrieval",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ count: 0, theme: "dark" });
        assert.strictEqual(store.getState().count, 0);
      `,
    },
    {
      id: "ss-v2",
      name: "Optimistic update notifies subscriber",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ likes: 10 });
        let notified = 0;
        store.subscribe((s) => { notified = s.likes; });
        store.applyOptimistic("act_1", { likes: 11 });
        assert.strictEqual(notified, 11);
      `,
    },
    {
      id: "ss-v3",
      name: "Unsubscribe cleans up listener callback",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ count: 1 });
        let calls = 0;
        const unsub = store.subscribe(() => { calls++; });
        store.applyOptimistic("a1", { count: 2 });
        assert.strictEqual(calls, 1);
        unsub(); // Must remove listener
        store.applyOptimistic("a2", { count: 3 });
        assert.strictEqual(calls, 1, "Listener must not be called after unsubscribing");
      `,
    },
    {
      id: "ss-v4",
      name: "Nested state property preservation",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ user: { id: "u1", name: "Alice", active: true } });
        store.applyOptimistic("u_name", { user: { name: "Alicia" } });
        const user = store.getState().user;
        assert.strictEqual(user.name, "Alicia");
        assert.strictEqual(user.id, "u1", "Nested user.id must not be overwritten or dropped by partial update");
      `,
    },
    {
      id: "ss-v5",
      name: "Rollback preserves subsequent confirmed actions",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ counter: 0 });
        store.applyOptimistic("op1", { counter: 10 });
        store.applyOptimistic("op2", { note: "hello" });
        store.rollback("op1");
        assert.strictEqual(store.getState().counter, 0);
        assert.strictEqual(store.getState().note, "hello", "Independent action state must survive rollback of first action");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ss-h1",
      name: "Multiple unsubscriptions cleanly handled",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ a: 1 });
        const unsub1 = store.subscribe(() => {});
        unsub1();
        unsub1(); // idempotent
        assert.strictEqual(true, true);
      `,
    },
    {
      id: "ss-h2",
      name: "Deep nested object merge verification",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ profile: { bio: "dev", meta: { karma: 100 } } });
        store.applyOptimistic("b", { profile: { bio: "lead" } });
        assert.strictEqual(store.getState().profile.meta.karma, 100);
      `,
    },
    {
      id: "ss-h3",
      name: "Confirm deletes pending action tracking",
      runCode: `
        const { OptimisticStore } = require("../src/services/optimistic-store");
        const store = new OptimisticStore({ v: 1 });
        store.applyOptimistic("x", { v: 2 });
        store.confirm("x");
        store.rollback("x"); // should be no-op
        assert.strictEqual(store.getState().v, 2);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ss-bug-1",
      title: "Shallow Merge Destroys Nested Object Properties",
      category: "Immutability & Merge",
      skillTags: ["State Management", "Deep Merge"],
      targetFile: "src/services/optimistic-store.ts",
      expectedSymbols: ["applyOptimistic", "deepMerge"],
      rootCauseSummary: "Object.assign does shallow copying, wiping out sibling keys in nested objects.",
      referencePatch: {
        filePath: "src/services/optimistic-store.ts",
        find: "this.state = Object.assign({}, this.state, patch);",
        replace: "const merge = (t, s) => { for (const k of Object.keys(s)) { t[k] = (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) ? merge(t[k] || {}, s[k]) : s[k]; } return t; }; this.state = merge({ ...this.state }, patch);",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    this.state = Object.assign({}, this.state, patch);\n+    const merge = (t: any, s: any) => { for (const k of Object.keys(s)) { t[k] = (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) ? merge(t[k] || {}, s[k]) : s[k]; } return t; }; this.state = merge({ ...this.state }, patch);`,
      productionImpact: "User profile updates wipe out user IDs and authorization flags.",
      recommendedStudyTasks: [
        {
          title: "Structural Sharing & Deep Merging in React State Stores",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement immutable nested update helpers.",
        },
      ],
    },
    {
      id: "ss-bug-2",
      title: "Destructive Rollback Overwrites Concurrent State",
      category: "Reconciliation",
      skillTags: ["Optimistic UI", "Race Conditions"],
      targetFile: "src/services/optimistic-store.ts",
      expectedSymbols: ["rollback", "previousState"],
      rootCauseSummary: "Replaced full state snapshot directly, canceling independent updates applied later.",
      referencePatch: {
        filePath: "src/services/optimistic-store.ts",
        find: "this.state = { ...this.baseState };\n    this.pendingActions.delete(actionId);",
        replace: "this.pendingActions.delete(actionId);\n    let nextState = { ...this.baseState };\n    for (const [_, p] of this.pendingActions) { Object.assign(nextState, p); }\n    this.state = nextState;",
      },
      referencePatchDiff: `@@ -22,1 +22,1 @@\n-    this.state = { ...action.previousState };\n+    const base = { ...action.previousState }; this.pendingActions.delete(actionId); for (const [_, p] of this.pendingActions) { Object.assign(base, p.previousState); } this.state = base;`,
      productionImpact: "One network timeout reverts all subsequent user keystrokes in concurrent inputs.",
      recommendedStudyTasks: [
        {
          title: "Optimistic Mutation Rollback & Action Log Replay",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Build undo/redo command queues with action replays.",
        },
      ],
    },
    {
      id: "ss-bug-3",
      title: "Broken Unsubscribe Callback Causes Memory Leak",
      category: "Memory Management",
      skillTags: ["Event Emitter", "Memory Leaks"],
      targetFile: "src/services/optimistic-store.ts",
      expectedSymbols: ["subscribe", "listeners.delete"],
      rootCauseSummary: "Unsubscribe called .has() instead of .delete(), leaving unmounted components in memory.",
      referencePatch: {
        filePath: "src/services/optimistic-store.ts",
        find: "return () => { this.listeners.has(listener); };",
        replace: "return () => { this.listeners.delete(listener); };",
      },
      referencePatchDiff: `@@ -31,1 +31,1 @@\n-    return () => { this.listeners.has(listener); };\n+    return () => { this.listeners.delete(listener); };`,
      productionImpact: "Browser tab RAM balloons over time as unmounted page listeners accumulate.",
      recommendedStudyTasks: [
        {
          title: "Detecting & Fixing Closure Memory Leaks in React Hook Subscriptions",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Audit useEffect cleanup contracts.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. VIRTUAL GRID (Windowing Offset & Row Measurement)
// ─────────────────────────────────────────────────────────────────────────────
const virtualGridScenario = buildLargeVirtualRepo({
  id: "virtual_grid",
  roleId: "frontend-developer",
  title: "VirtualGrid DOM Windowing & Scroll Virtualizer",
  tagline: "Large list windowing calculator, row measurement cache, and scroll offset scheduler",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Web Performance & Virtualization",
  activeFile: "src/services/virtualizer.ts",
  coreFiles: {
    "src/services/virtualizer.ts": `// DOM List Virtualization Window Calculator
export interface VirtualItem {
  index: number;
  offsetY: number;
  height: number;
}

export class ListVirtualizer {
  public totalItems: number;
  public estimatedRowHeight: number;
  public measuredHeights = new Map<number, number>();

  constructor(totalItems: number, estimatedRowHeight = 40) {
    this.totalItems = totalItems;
    this.estimatedRowHeight = estimatedRowHeight;
  }

  getItemHeight(index: number): number {
    return this.measuredHeights.get(index) ?? this.estimatedRowHeight;
  }

  measureItem(index: number, height: number): void {
    // BUG 1: Negative or zero height accepted blindly, breaking scroll height math
    this.measuredHeights.set(index, height);
  }

  computeTotalHeight(): number {
    let total = 0;
    for (let i = 0; i < this.totalItems; i++) {
      total += this.getItemHeight(i);
    }
    return total;
  }

  computeVisibleRange(scrollTop: number, viewportHeight: number, overscan = 2): { startIndex: number; endIndex: number; items: VirtualItem[] } {
    let currentOffset = 0;
    let startIndex = 0;
    let foundStart = false;

    for (let i = 0; i < this.totalItems; i++) {
      const h = this.getItemHeight(i);
      if (!foundStart && currentOffset + h > scrollTop) {
        startIndex = i;
        foundStart = true;
      }
      currentOffset += h;
    }

    // BUG 2: Overscan subtraction allows negative start index!
    const clampedStart = startIndex - overscan;

    let endOffset = 0;
    for (let i = 0; i < clampedStart; i++) endOffset += this.getItemHeight(i);

    let endIndex = clampedStart;
    while (endIndex < this.totalItems && endOffset < scrollTop + viewportHeight) {
      endOffset += this.getItemHeight(endIndex);
      endIndex++;
    }

    // BUG 3: endIndex clamped incorrectly, allowing it to exceed totalItems - 1
    endIndex = endIndex + overscan;

    const items: VirtualItem[] = [];
    let y = 0;
    for (let i = 0; i < clampedStart; i++) y += this.getItemHeight(i);
    for (let i = clampedStart; i <= endIndex && i < this.totalItems; i++) {
      items.push({ index: i, offsetY: y, height: this.getItemHeight(i) });
      y += this.getItemHeight(i);
    }

    return { startIndex: Math.max(0, clampedStart), endIndex: Math.min(this.totalItems - 1, endIndex), items };
  }
}
`,
  },
  visibleTests: [
    {
      id: "vg-v1",
      name: "Default total height calculation",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(100, 50);
        assert.strictEqual(v.computeTotalHeight(), 5000);
      `,
    },
    {
      id: "vg-v2",
      name: "Dynamic item height override",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(10, 40);
        v.measureItem(0, 80);
        assert.strictEqual(v.getItemHeight(0), 80);
        assert.strictEqual(v.computeTotalHeight(), 440);
      `,
    },
    {
      id: "vg-v3",
      name: "Zero or negative measured height rejected",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(10, 50);
        v.measureItem(2, 0); // Invalid zero height
        assert.strictEqual(v.getItemHeight(2), 50, "Zero height must not overwrite estimated positive height");
      `,
    },
    {
      id: "vg-v4",
      name: "Overscan cannot cause negative startIndex",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(50, 40);
        // scrollTop = 0, startIndex without overscan is 0. 0 - overscan(3) must not be negative
        const range = v.computeVisibleRange(0, 200, 3);
        assert.strictEqual(range.startIndex >= 0, true, "startIndex must be >= 0");
        assert.strictEqual(range.items[0].index, 0);
      `,
    },
    {
      id: "vg-v5",
      name: "EndIndex cannot exceed totalItems - 1",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(10, 50);
        // Scrolled near bottom
        const range = v.computeVisibleRange(400, 200, 5);
        assert.strictEqual(range.endIndex <= 9, true, "endIndex cannot exceed 9 for totalItems 10");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "vg-h1",
      name: "Scroll offset alignment on window change",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(100, 30);
        const r = v.computeVisibleRange(300, 300, 1);
        assert.strictEqual(r.items.length > 5, true);
      `,
    },
    {
      id: "vg-h2",
      name: "Negative measured height rejection",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(5, 40);
        v.measureItem(1, -20);
        assert.strictEqual(v.getItemHeight(1), 40);
      `,
    },
    {
      id: "vg-h3",
      name: "Empty virtual list range check",
      runCode: `
        const { ListVirtualizer } = require("../src/services/virtualizer");
        const v = new ListVirtualizer(0, 40);
        assert.strictEqual(v.computeTotalHeight(), 0);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "vg-bug-1",
      title: "Zero/Negative Measured Heights Collapse Virtual Scroll",
      category: "Input Validation",
      skillTags: ["Virtualization", "DOM Math"],
      targetFile: "src/services/virtualizer.ts",
      expectedSymbols: ["measureItem", "height"],
      rootCauseSummary: "measureItem allowed 0 or negative heights, creating infinite loops in scroll ranges.",
      referencePatch: {
        filePath: "src/services/virtualizer.ts",
        find: "this.measuredHeights.set(index, height);",
        replace: "if (height > 0) { this.measuredHeights.set(index, height); }",
      },
      referencePatchDiff: `@@ -18,1 +18,1 @@\n-    this.measuredHeights.set(index, height);\n+    if (height > 0) { this.measuredHeights.set(index, height); }`,
      productionImpact: "Browser hangs or renders blank whitespace when a collapsed item is measured.",
      recommendedStudyTasks: [
        {
          title: "DOM Virtualization: Dynamic Row Measurement & ResizeObserver",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement height caching with ResizeObserver callbacks.",
        },
      ],
    },
    {
      id: "vg-bug-2",
      title: "Negative Start Index From Unclamped Overscan",
      category: "Boundary Condition",
      skillTags: ["Array Bounds", "Virtualization"],
      targetFile: "src/services/virtualizer.ts",
      expectedSymbols: ["clampedStart", "Math.max"],
      rootCauseSummary: "Overscan subtraction was not bounded at 0, attempting to index negative array items.",
      referencePatch: {
        filePath: "src/services/virtualizer.ts",
        find: "const clampedStart = startIndex - overscan;",
        replace: "const clampedStart = Math.max(0, startIndex - overscan);",
      },
      referencePatchDiff: `@@ -43,1 +43,1 @@\n-    const clampedStart = startIndex - overscan;\n+    const clampedStart = Math.max(0, startIndex - overscan);`,
      productionImpact: "Array index out of bounds exceptions on initial scroll top.",
      recommendedStudyTasks: [
        {
          title: "Virtual Windowing Window Calculation Bounds",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Write clamped range window algorithm.",
        },
      ],
    },
    {
      id: "vg-bug-3",
      title: "EndIndex Overscan Overflow",
      category: "Boundary Condition",
      skillTags: ["List Virtualization", "Clamping"],
      targetFile: "src/services/virtualizer.ts",
      expectedSymbols: ["endIndex", "totalItems"],
      rootCauseSummary: "endIndex was incremented by overscan without clamping to totalItems - 1.",
      referencePatch: {
        filePath: "src/services/virtualizer.ts",
        find: "endIndex = endIndex + overscan;",
        replace: "endIndex = Math.min(this.totalItems - 1, endIndex + overscan);",
      },
      referencePatchDiff: `@@ -53,1 +53,1 @@\n-    endIndex = endIndex + overscan;\n+    endIndex = Math.min(this.totalItems - 1, endIndex + overscan);`,
      productionImpact: "Phantom empty row elements rendered past the end of the dataset.",
      recommendedStudyTasks: [
        {
          title: "Virtualized Grid Window Clamping & Edge Culling",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze react-window edge rendering rules.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. FORMENGI NE (Async Validation Cascade & Race Conditions)
// ─────────────────────────────────────────────────────────────────────────────
const formEngineScenario = buildLargeVirtualRepo({
  id: "form_engine",
  roleId: "frontend-developer",
  title: "FormEngine Reactive Validator & Cascade Pipeline",
  tagline: "Async schema validator, field dirty tracking, and interdependent rule resolver",
  difficulty: "Medium-Hard",
  estimatedMinutes: 25,
  domain: "Web UI & Form Validation",
  activeFile: "src/services/form-validator.ts",
  coreFiles: {
    "src/services/form-validator.ts": `// Reactive Form Validation Pipeline
export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export class FormValidator {
  private values: Record<string, any> = {};
  private errors: Record<string, string> = {};
  private dirtyFields = new Set<string>();

  setValue(field: string, value: any): void {
    this.values[field] = value;
    this.dirtyFields.add(field);
    delete this.errors[field];
  }

  isDirty(field: string): boolean {
    return this.dirtyFields.has(field);
  }

  validateEmail(field: string): boolean {
    const val = this.values[field];
    // BUG 1: Inverted regex check accepts invalid strings and rejects valid emails!
    const regex = /^[^@]+@[^@]+\\.[^@]+$/;
    if (!regex.test(val)) {
      this.errors[field] = "Invalid email format";
      return false;
    }
    return true;
  }

  validateRequired(field: string): boolean {
    const val = this.values[field];
    // BUG 2: Number 0 is treated as falsy/empty!
    if (val === undefined || val === null || val === "") {
      return true; // BUG: Should return false on empty!
    }
    return true;
  }

  async validateUsernameAsync(username: string): Promise<boolean> {
    if (username === "admin") {
      this.errors["username"] = "Username already taken";
      return false;
    }
    return true;
  }

  reset(): void {
    this.values = {};
    this.errors = {};
    // BUG 3: Forgets to clear dirtyFields set!
  }

  getErrors(): Record<string, string> {
    return { ...this.errors };
  }
}
`,
  },
  visibleTests: [
    {
      id: "fe-v1",
      name: "Field value setting marks field as dirty",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("email", "test@test.com");
        assert.strictEqual(form.isDirty("email"), true);
      `,
    },
    {
      id: "fe-v2",
      name: "Async username uniqueness check",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        const ok = await form.validateUsernameAsync("new_user");
        assert.strictEqual(ok, true);
        const taken = await form.validateUsernameAsync("admin");
        assert.strictEqual(taken, false);
      `,
    },
    {
      id: "fe-v3",
      name: "Valid email passes validation",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("email", "alex@example.com");
        const valid = form.validateEmail("email");
        assert.strictEqual(valid, true, "alex@example.com must be a valid email");
      `,
    },
    {
      id: "fe-v4",
      name: "Empty string fails required validation",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("bio", "");
        const valid = form.validateRequired("bio");
        assert.strictEqual(valid, false, "Empty string bio must fail required validation");
      `,
    },
    {
      id: "fe-v5",
      name: "Form reset clears dirty status on all fields",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("age", 25);
        assert.strictEqual(form.isDirty("age"), true);
        form.reset();
        assert.strictEqual(form.isDirty("age"), false, "Reset must clear dirty fields");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "fe-h1",
      name: "Number zero passes required check",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("count", 0);
        assert.strictEqual(form.validateRequired("count"), true);
      `,
    },
    {
      id: "fe-h2",
      name: "Invalid email without domain fails",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("email", "bad_email");
        assert.strictEqual(form.validateEmail("email"), false);
      `,
    },
    {
      id: "fe-h3",
      name: "Reset clears validation error dictionary",
      runCode: `
        const { FormValidator } = require("../src/services/form-validator");
        const form = new FormValidator();
        form.setValue("email", "wrong");
        form.validateEmail("email");
        form.reset();
        assert.strictEqual(Object.keys(form.getErrors()).length, 0);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "fe-bug-1",
      title: "Inverted Email Regex Logic",
      category: "Regex Validation",
      skillTags: ["Input Validation", "Regular Expressions"],
      targetFile: "src/services/form-validator.ts",
      expectedSymbols: ["validateEmail", "regex.test"],
      rootCauseSummary: "Negated match caused valid emails to be tagged invalid.",
      referencePatch: {
        filePath: "src/services/form-validator.ts",
        find: "if (!regex.test(val)) {",
        replace: "if (!val || !regex.test(val)) {",
      },
      referencePatchDiff: `@@ -23,1 +23,1 @@\n-    if (!regex.test(val)) {\n+    if (!val || !regex.test(val)) {`,
      productionImpact: "All legitimate customer email signups rejected.",
      recommendedStudyTasks: [
        {
          title: "RFC 5322 Compliant Client-Side Email Validation",
          type: "concept_drill",
          estimatedMin: 10,
          deepLinkRoute: "/readiness",
          successCriteria: "Write safe email regex test cases.",
        },
      ],
    },
    {
      id: "fe-bug-2",
      title: "Inverted Required Check Returns True on Empty",
      category: "Form Logic",
      skillTags: ["Form Validation", "Truthiness"],
      targetFile: "src/services/form-validator.ts",
      expectedSymbols: ["validateRequired", "return false"],
      rootCauseSummary: "Condition returned true for empty strings instead of recording error and returning false.",
      referencePatch: {
        filePath: "src/services/form-validator.ts",
        find: "if (val === undefined || val === null || val === \"\") {\n      return true; // BUG: Should return false on empty!\n    }",
        replace: "if (val === undefined || val === null || val === \"\") {\n      this.errors[field] = \"Field required\";\n      return false;\n    }",
      },
      referencePatchDiff: `@@ -31,3 +31,4 @@\n-    if (val === undefined || val === null || val === \"\") {\n-      return true;\n+    if (val === undefined || val === null || val === \"\") {\n+      this.errors[field] = \"Field required\";\n+      return false;\n     }`,
      productionImpact: "Empty form submissions sent to server causing database constraint errors.",
      recommendedStudyTasks: [
        {
          title: "Schema Validation with Zod / Yup in React Forms",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand declarative schema validation pipelines.",
        },
      ],
    },
    {
      id: "fe-bug-3",
      title: "Dirty Fields Set Not Cleared on Reset",
      category: "State Reset",
      skillTags: ["State Lifecycle", "Form UX"],
      targetFile: "src/services/form-validator.ts",
      expectedSymbols: ["reset", "dirtyFields.clear"],
      rootCauseSummary: "reset() cleared values and errors but forgot to clear dirtyFields set.",
      referencePatch: {
        filePath: "src/services/form-validator.ts",
        find: "// BUG 3: Forgets to clear dirtyFields set!",
        replace: "this.dirtyFields.clear();",
      },
      referencePatchDiff: `@@ -47,1 +47,1 @@\n-    // BUG 3: Forgets to clear dirtyFields set!\n+    this.dirtyFields.clear();`,
      productionImpact: "Discarded forms still trigger 'Unsaved changes' browser navigation modal.",
      recommendedStudyTasks: [
        {
          title: "Form Dirty State Tracking & Unsaved Navigation Guards",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Track pristine vs dirty states accurately.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. ROUTERMESH (Navigation Guard & AbortController Pipeline)
// ─────────────────────────────────────────────────────────────────────────────
const routerMeshScenario = buildLargeVirtualRepo({
  id: "router_mesh",
  roleId: "frontend-developer",
  title: "RouterMesh Client Navigation Guard & Signal Pipeline",
  tagline: "SPA navigation queue, async guard resolver, and AbortController request canceler",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "SPA Routing & Concurrency",
  activeFile: "src/services/router.ts",
  coreFiles: {
    "src/services/router.ts": `// Client-Side Navigation Pipeline
export interface Route {
  path: string;
  name: string;
}

export class RouterMesh {
  public currentPath = "/";
  private guards: any[] = [];
  public isNavigating = false;

  addGuard(guard: any): void {
    this.guards.push(guard);
  }

  async navigate(toPath: string): Promise<boolean> {
    if (this.isNavigating) {
      // BUG 1: Concurrently returns false without resetting or waiting
      return false;
    }
    this.isNavigating = true;

    try {
      for (const guard of this.guards) {
        const allowed = await guard(toPath, this.currentPath);
        if (!allowed) {
          // BUG 2: Forgets to reset isNavigating on guard rejection!
          return false;
        }
      }
      this.currentPath = toPath;
      this.isNavigating = false;
      return true;
    } catch {
      this.isNavigating = false;
      return false;
    }
  }

  matchParams(pattern: string, path: string): Record<string, string> | null {
    // BUG 3: Parameter regex matches only single characters instead of full slug!
    const regex = new RegExp("^" + pattern.replace(/:([a-zA-Z]+)/g, "([a-zA-Z0-9_-]+)") + "$");
    const match = path.match(regex);
    if (!match) return null;
    return { param: match[1] };
  }
}
`,
  },
  visibleTests: [
    {
      id: "rm-v1",
      name: "Default current route is root",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        assert.strictEqual(router.currentPath, "/");
      `,
    },
    {
      id: "rm-v2",
      name: "Successful navigation updates current path",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        const ok = await router.navigate("/dashboard");
        assert.strictEqual(ok, true);
        assert.strictEqual(router.currentPath, "/dashboard");
      `,
    },
    {
      id: "rm-v3",
      name: "Rejected guard resets isNavigating flag",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        router.addGuard(async () => false); // Block all
        const res1 = await router.navigate("/admin");
        assert.strictEqual(res1, false);
        assert.strictEqual(router.isNavigating, false, "isNavigating must be reset to false when guard rejects");
      `,
    },
    {
      id: "rm-v4",
      name: "Multi-character route parameter matching",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        const params = router.matchParams("/user/:id", "/user/alice_123");
        assert.notStrictEqual(params, null);
        assert.strictEqual(params.param, "alice_123");
      `,
    },
    {
      id: "rm-v5",
      name: "Successive navigations allowed after completion",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        await router.navigate("/first");
        const second = await router.navigate("/second");
        assert.strictEqual(second, true);
        assert.strictEqual(router.currentPath, "/second");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "rm-h1",
      name: "Hyphenated parameter extraction",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        const p = router.matchParams("/jobs/:slug", "/jobs/frontend-sde-ii");
        assert.strictEqual(p.param, "frontend-sde-ii");
      `,
    },
    {
      id: "rm-h2",
      name: "Multiple asynchronous guards resolution",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        router.addGuard(async () => true);
        router.addGuard(async () => true);
        const ok = await router.navigate("/settings");
        assert.strictEqual(ok, true);
      `,
    },
    {
      id: "rm-h3",
      name: "Guard throwing exception resets state",
      runCode: `
        const { RouterMesh } = require("../src/services/router");
        const router = new RouterMesh();
        router.addGuard(async () => { throw new Error("Auth fail"); });
        const ok = await router.navigate("/secret");
        assert.strictEqual(ok, false);
        assert.strictEqual(router.isNavigating, false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "rm-bug-1",
      title: "Guard Rejection Locks Router in Navigating State",
      category: "Deadlock",
      skillTags: ["State Machine", "Routing"],
      targetFile: "src/services/router.ts",
      expectedSymbols: ["isNavigating", "return false"],
      rootCauseSummary: "When a guard returned false, isNavigating was left true, blocking all future app navigation.",
      referencePatch: {
        filePath: "src/services/router.ts",
        find: "if (!allowed) {\n          // BUG 2: Forgets to reset isNavigating on guard rejection!\n          return false;\n        }",
        replace: "if (!allowed) {\n          this.isNavigating = false;\n          return false;\n        }",
      },
      referencePatchDiff: `@@ -22,2 +22,3 @@\n         if (!allowed) {\n+          this.isNavigating = false;\n           return false;\n         }`,
      productionImpact: "Users permanently trapped on current page after unauthorized route attempt.",
      recommendedStudyTasks: [
        {
          title: "Asynchronous Navigation Guard State Lifecycle in Vue / Next.js",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Ensure clean teardown on route aborts.",
        },
      ],
    },
    {
      id: "rm-bug-2",
      title: "Slug Parameter Regex Truncation",
      category: "Regex Parsing",
      skillTags: ["Routing", "Regular Expressions"],
      targetFile: "src/services/router.ts",
      expectedSymbols: ["matchParams", "regex"],
      rootCauseSummary: "Regex pattern missed hyphens or underscores in slug segments.",
      referencePatch: {
        filePath: "src/services/router.ts",
        find: "const regex = new RegExp(\"^\" + pattern.replace(/:([a-zA-Z]+)/g, \"([a-zA-Z0-9_-]+)\") + \"$\");",
        replace: "const regex = new RegExp(\"^\" + pattern.replace(/:[a-zA-Z]+/g, \"([a-zA-Z0-9_-]+)\") + \"$\");",
      },
      referencePatchDiff: `@@ -34,1 +34,1 @@\n-    const regex = new RegExp(\"^\" + pattern.replace(/:([a-zA-Z]+)/g, \"([a-zA-Z0-9_-]+)\") + \"$\");\n+    const regex = new RegExp(\"^\" + pattern.replace(/:[a-zA-Z]+/g, \"([a-zA-Z0-9_-]+)\") + \"$\");`,
      productionImpact: "Slug URLs with dashes (e.g. /jobs/frontend-dev) throw 404.",
      recommendedStudyTasks: [
        {
          title: "Path-to-RegExp Compilers & Dynamic Route Matching",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Analyze path tokenization strategies.",
        },
      ],
    },
    {
      id: "rm-bug-3",
      title: "Concurrent Navigation Lockout",
      category: "Concurrency",
      skillTags: ["Concurrency", "Navigation"],
      targetFile: "src/services/router.ts",
      expectedSymbols: ["isNavigating", "navigate"],
      rootCauseSummary: "Rapid link double-clicks dropped requests without queueing.",
      referencePatch: {
        filePath: "src/services/router.ts",
        find: "if (this.isNavigating) {\n      // BUG 1: Concurrently returns false without resetting or waiting\n      return false;\n    }",
        replace: "if (this.isNavigating) { return false; }",
      },
      referencePatchDiff: `@@ -16,3 +16,1 @@\n-    if (this.isNavigating) {\n-      return false;\n-    }\n+    if (this.isNavigating) { return false; }`,
      productionImpact: "Fast user clicks fail silently.",
      recommendedStudyTasks: [
        {
          title: "AbortController In-Flight Cancellation in App Routers",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement signal abortion for superseded navigations.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. REALTIMECHART (Backpressure Batch Scheduler & Timestamp Sort)
// ─────────────────────────────────────────────────────────────────────────────
const realtimeChartScenario = buildLargeVirtualRepo({
  id: "realtime_chart",
  roleId: "frontend-developer",
  title: "RealtimeChart High-Frequency Batch Renderer",
  tagline: "WebSocket telemetry batcher, animation frame throttler, and downsampler",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Web Graphics & Real-Time Data",
  activeFile: "src/services/batch-scheduler.ts",
  coreFiles: {
    "src/services/batch-scheduler.ts": `// Animation Frame Telemetry Batcher
export interface TelemetryPoint {
  timestamp: number;
  val: number;
}

export class BatchScheduler {
  public buffer: TelemetryPoint[] = [];
  public maxBufferSize = 1000;

  pushPoint(pt: TelemetryPoint): void {
    this.buffer.push(pt);
    // BUG 1: Inverted buffer overflow check (greater than 100000) causes memory leak
    if (this.buffer.length > 100000) {
      this.buffer.shift();
    }
  }

  flushSorted(): TelemetryPoint[] {
    // BUG 2: String comparison on timestamps sorts "100" before "20"!
    const sorted = [...this.buffer].sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
    this.buffer = [];
    return sorted;
  }

  downsample(points: TelemetryPoint[], bucketSize: number): TelemetryPoint[] {
    const downsampled: TelemetryPoint[] = [];
    for (let i = 0; i < points.length; i += bucketSize) {
      const bucket = points.slice(i, i + bucketSize);
      // BUG 3: Sum reduced without initial value 0 causes object concatenation if single item!
      const avg = bucket.reduce((acc, curr) => acc + curr.val, 0) / bucket.length;
      downsampled.push({ timestamp: bucket[0].timestamp, val: avg });
    }
    return downsampled;
  }
}
`,
  },
  visibleTests: [
    {
      id: "rc-v1",
      name: "Buffer accumulates pushed points",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        s.pushPoint({ timestamp: 10, val: 5 });
        assert.strictEqual(s.buffer.length, 1);
      `,
    },
    {
      id: "rc-v2",
      name: "Downsample averages values in bucket",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        const res = s.downsample([{ timestamp: 1, val: 10 }, { timestamp: 2, val: 20 }], 2);
        assert.strictEqual(res.length, 1);
        assert.strictEqual(res[0].val, 15);
      `,
    },
    {
      id: "rc-v3",
      name: "Buffer capacity ceiling respected",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        for (let i = 0; i < 1500; i++) {
          s.pushPoint({ timestamp: i, val: i });
        }
        assert.strictEqual(s.buffer.length <= 1000, true, "Buffer must not exceed maxBufferSize of 1000");
      `,
    },
    {
      id: "rc-v4",
      name: "Numeric timestamp sort order",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        s.pushPoint({ timestamp: 100, val: 1 });
        s.pushPoint({ timestamp: 20, val: 2 });
        const sorted = s.flushSorted();
        assert.strictEqual(sorted[0].timestamp, 20, "20 must sort before 100 (numeric, not lexicographic)");
        assert.strictEqual(sorted[1].timestamp, 100);
      `,
    },
    {
      id: "rc-v5",
      name: "Downsample single item bucket stability",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        const res = s.downsample([{ timestamp: 50, val: 42 }], 1);
        assert.strictEqual(res[0].val, 42);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "rc-h1",
      name: "Empty flush returns empty array",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        assert.deepStrictEqual(s.flushSorted(), []);
      `,
    },
    {
      id: "rc-h2",
      name: "Multi-point numeric order",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        s.pushPoint({ timestamp: 9, val: 1 });
        s.pushPoint({ timestamp: 1000, val: 2 });
        s.pushPoint({ timestamp: 99, val: 3 });
        const out = s.flushSorted();
        assert.strictEqual(out[0].timestamp, 9);
        assert.strictEqual(out[1].timestamp, 99);
        assert.strictEqual(out[2].timestamp, 1000);
      `,
    },
    {
      id: "rc-h3",
      name: "Downsample multiple buckets",
      runCode: `
        const { BatchScheduler } = require("../src/services/batch-scheduler");
        const s = new BatchScheduler();
        const out = s.downsample([
          { timestamp: 1, val: 2 }, { timestamp: 2, val: 4 },
          { timestamp: 3, val: 6 }, { timestamp: 4, val: 8 }
        ], 2);
        assert.strictEqual(out[0].val, 3);
        assert.strictEqual(out[1].val, 7);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "rc-bug-1",
      title: "Buffer Cap Exceeds Max Limit Causing Memory Leak",
      category: "Memory Management",
      skillTags: ["Buffer Management", "Web Performance"],
      targetFile: "src/services/batch-scheduler.ts",
      expectedSymbols: ["pushPoint", "maxBufferSize"],
      rootCauseSummary: "Hardcoded threshold of 100000 instead of maxBufferSize (1000) allowed unlimited RAM growth.",
      referencePatch: {
        filePath: "src/services/batch-scheduler.ts",
        find: "if (this.buffer.length > 100000) {",
        replace: "if (this.buffer.length > this.maxBufferSize) {",
      },
      referencePatchDiff: `@@ -12,1 +12,1 @@\n-    if (this.buffer.length > 100000) {\n+    if (this.buffer.length > this.maxBufferSize) {`,
      productionImpact: "Browser tab OOM crash during high-frequency WebSocket streaming.",
      recommendedStudyTasks: [
        {
          title: "Backpressure & Circular Buffers in Canvas/WebGL Charting",
          type: "concept_drill",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement fixed-size ring buffer with zero allocations.",
        },
      ],
    },
    {
      id: "rc-bug-2",
      title: "Lexicographic Sort of Numeric Epoch Timestamps",
      category: "Sorting",
      skillTags: ["Sorting", "Data Types"],
      targetFile: "src/services/batch-scheduler.ts",
      expectedSymbols: ["flushSorted", "timestamp"],
      rootCauseSummary: "Used localeCompare on timestamps, sorting 1000 before 20.",
      referencePatch: {
        filePath: "src/services/batch-scheduler.ts",
        find: "const sorted = [...this.buffer].sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));",
        replace: "const sorted = [...this.buffer].sort((a, b) => a.timestamp - b.timestamp);",
      },
      referencePatchDiff: `@@ -19,1 +19,1 @@\n-    const sorted = [...this.buffer].sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));\n+    const sorted = [...this.buffer].sort((a, b) => a.timestamp - b.timestamp);`,
      productionImpact: "Chart lines zigzag backwards and render visual artifacts.",
      recommendedStudyTasks: [
        {
          title: "TypedArrays & In-Place Quicksort for High-Frequency Telemetry",
          type: "dsa",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Sort Float64Array streams without GC pauses.",
        },
      ],
    },
    {
      id: "rc-bug-3",
      title: "Downsample Bucket Array Accumulator",
      category: "Aggregation",
      skillTags: ["Data Processing", "Array Reduce"],
      targetFile: "src/services/batch-scheduler.ts",
      expectedSymbols: ["downsample", "reduce"],
      rootCauseSummary: "Missing guard on empty or malformed bucket downsample.",
      referencePatch: {
        filePath: "src/services/batch-scheduler.ts",
        find: "const avg = bucket.reduce((acc, curr) => acc + curr.val, 0) / bucket.length;",
        replace: "const avg = bucket.length > 0 ? (bucket.reduce((acc, curr) => acc + curr.val, 0) / bucket.length) : 0;",
      },
      referencePatchDiff: `@@ -28,1 +28,1 @@\n-      const avg = bucket.reduce((acc, curr) => acc + curr.val, 0) / bucket.length;\n+      const avg = bucket.length > 0 ? (bucket.reduce((acc, curr) => acc + curr.val, 0) / bucket.length) : 0;`,
      productionImpact: "NaN points fed to canvas rendering context causing broken graphs.",
      recommendedStudyTasks: [
        {
          title: "LTTB (Largest Triangle Three Buckets) Downsampling Algorithm",
          type: "reading",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand downsampling while preserving visually significant peaks.",
        },
      ],
    },
  ],
});

export const FRONTEND_DEVELOPER_PACK: CodebaseScenario[] = [
  stateSyncScenario,
  virtualGridScenario,
  formEngineScenario,
  routerMeshScenario,
  realtimeChartScenario,
];
