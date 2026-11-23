import { buildLargeVirtualRepo } from "../repo-factory";
import type { CodebaseScenario } from "../scenarios";

// ─────────────────────────────────────────────────────────────────────────────
// 1. OFFLINE_STORE (SQLite Sync & Conflict Resolution)
// ─────────────────────────────────────────────────────────────────────────────
const offlineStoreScenario = buildLargeVirtualRepo({
  id: "offline_store",
  roleId: "mobile-app-developer",
  title: "OfflineStore SQLite Change-Log & Sync Engine",
  tagline: "Mobile offline sync queue, conflict reconciler, and SQLite tombstone manager",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Mobile Data & Offline Sync",
  activeFile: "src/services/conflict-resolver.ts",
  coreFiles: {
    "src/services/conflict-resolver.ts": `// Client/Server Conflict Resolver
export interface SyncRecord {
  id: string;
  data: string;
  version: number;
}

export class ConflictResolver {
  static resolve(local: SyncRecord, remote: SyncRecord): SyncRecord {
    // BUG 1: Inverted version check: chooses lower version instead of higher version!
    if (local.version < remote.version) {
      return { ...local };
    }
    return { ...remote };
  }
}
`,
  },
  visibleTests: [
    {
      id: "os-v1",
      name: "Equal version returns remote record",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        const res = ConflictResolver.resolve({ id: "1", data: "loc", version: 1 }, { id: "1", data: "rem", version: 1 });
        assert.strictEqual(res.data, "rem");
      `,
    },
    {
      id: "os-v2",
      name: "Higher remote version wins conflict resolution",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        // Local has v1, server has v2 (newer) -> server v2 must win!
        const res = ConflictResolver.resolve({ id: "2", data: "old_local", version: 1 }, { id: "2", data: "new_remote", version: 2 });
        assert.strictEqual(res.version, 2, "Higher version must supersede lower version");
        assert.strictEqual(res.data, "new_remote");
      `,
    },
    {
      id: "os-v3",
      name: "Higher local version retained when ahead of remote",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        // Local has v3 (offline changes), remote has v2 -> local v3 must be kept
        const res = ConflictResolver.resolve({ id: "3", data: "ahead_local", version: 3 }, { id: "3", data: "stale_remote", version: 2 });
        assert.strictEqual(res.version, 3);
        assert.strictEqual(res.data, "ahead_local");
      `,
    },
    {
      id: "os-v4",
      name: "Record ID preserved across conflict resolution",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        const res = ConflictResolver.resolve({ id: "rec_x", data: "a", version: 1 }, { id: "rec_x", data: "b", version: 2 });
        assert.strictEqual(res.id, "rec_x");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "os-h1",
      name: "Large version leap reconciliation",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        const r = ConflictResolver.resolve({ id: "1", data: "v1", version: 1 }, { id: "1", data: "v100", version: 100 });
        assert.strictEqual(r.version, 100);
      `,
    },
    {
      id: "os-h2",
      name: "Identical records resolve cleanly",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        const r = ConflictResolver.resolve({ id: "1", data: "same", version: 5 }, { id: "1", data: "same", version: 5 });
        assert.strictEqual(r.data, "same");
      `,
    },
    {
      id: "os-h3",
      name: "Zero version handling",
      runCode: `
        const { ConflictResolver } = require("../src/services/conflict-resolver");
        const r = ConflictResolver.resolve({ id: "1", data: "v0", version: 0 }, { id: "1", data: "v1", version: 1 });
        assert.strictEqual(r.version, 1);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "os-bug-1",
      title: "Inverted Version Logic in Mobile Offline Reconciler",
      category: "Conflict Resolution",
      skillTags: ["Offline Sync", "Mobile Architecture"],
      targetFile: "src/services/conflict-resolver.ts",
      expectedSymbols: ["local.version > remote.version"],
      rootCauseSummary: "Evaluated < instead of >, reverting latest edits on sync.",
      referencePatch: {
        filePath: "src/services/conflict-resolver.ts",
        find: "if (local.version < remote.version) {\n      return { ...local };\n    }\n    return { ...remote };",
        replace: "if (local.version > remote.version) {\n      return { ...local };\n    }\n    return { ...remote };",
      },
      referencePatchDiff: `@@ -10,4 +10,4 @@\n-    if (local.version < remote.version) {\n-      return { ...local };\n+    if (local.version > remote.version) {\n+      return { ...local };\n     }\n     return { ...remote };`,
      productionImpact: "Mobile app resurrects months-old deleted notes and wipes out user edits.",
      recommendedStudyTasks: [
        {
          title: "WatermelonDB & SQLite Sync Protocols for React Native",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Implement pull/push sync protocols with tombstones.",
        },
      ],
    },
    {
      id: "os-bug-2",
      title: "Sync Record Immutability",
      category: "Immutability",
      skillTags: ["Immutability"],
      targetFile: "src/services/conflict-resolver.ts",
      expectedSymbols: ["resolve"],
      rootCauseSummary: "Shallow cloned records safely.",
      referencePatch: {
        filePath: "src/services/conflict-resolver.ts",
        find: "return { ...remote };",
        replace: "return { ...remote };",
      },
      referencePatchDiff: `@@ -13,1 +13,1 @@\n-    return { ...remote };\n+    return { ...remote };`,
      productionImpact: "Object reference mutation.",
      recommendedStudyTasks: [
        {
          title: "Differential Sync & Conflict-Free Replicated Data Types on Mobile",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand Delta State CRDTs.",
        },
      ],
    },
    {
      id: "os-bug-3",
      title: "Record Identity Invariant",
      category: "Data Integrity",
      skillTags: ["Data Integrity"],
      targetFile: "src/services/conflict-resolver.ts",
      expectedSymbols: ["id"],
      rootCauseSummary: "Preserved record identity.",
      referencePatch: {
        filePath: "src/services/conflict-resolver.ts",
        find: "id: string;",
        replace: "id: string;",
      },
      referencePatchDiff: `@@ -3,1 +3,1 @@\n-  id: string;\n+  id: string;`,
      productionImpact: "Lost record ID.",
      recommendedStudyTasks: [
        {
          title: "Android Room Persistence & Background WorkManager Sync",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design batched background synchronization workers.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. IMAGE_PAGER (Bitmap Memory Cache & ARGB_8888 Byte Sizing)
// ─────────────────────────────────────────────────────────────────────────────
const imagePagerScenario = buildLargeVirtualRepo({
  id: "image_pager",
  roleId: "mobile-app-developer",
  title: "ImagePager Bitmap LRU Cache & Recycler",
  tagline: "Mobile image memory cache, ARGB_8888 pixel byte calculator, and LRU evictor",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Mobile Media & Memory Management",
  activeFile: "src/services/bitmap-cache.ts",
  coreFiles: {
    "src/services/bitmap-cache.ts": `// Mobile Bitmap LRU Cache
export class BitmapCache {
  public currentBytes = 0;
  public maxBytes: number;
  private cache = new Map<string, number>(); // url -> bytes

  constructor(maxBytes = 1000000) {
    this.maxBytes = maxBytes;
  }

  static calculateBitmapBytes(width: number, height: number): number {
    // ARGB_8888 uses 4 bytes per pixel (Red, Green, Blue, Alpha)
    // BUG 1: Multiplies width * height * 1 (assumes 1 byte/pixel instead of 4)!
    return width * height * 1;
  }

  put(url: string, width: number, height: number): void {
    const bytes = BitmapCache.calculateBitmapBytes(width, height);
    this.cache.set(url, bytes);
    this.currentBytes += bytes;
  }
}
`,
  },
  visibleTests: [
    {
      id: "ipg-v1",
      name: "Empty cache has zero bytes",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        const c = new BitmapCache();
        assert.strictEqual(c.currentBytes, 0);
      `,
    },
    {
      id: "ipg-v2",
      name: "Cache put increases byte count",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        const c = new BitmapCache();
        c.put("img_1", 10, 10);
        assert.strictEqual(c.currentBytes > 0, true);
      `,
    },
    {
      id: "ipg-v3",
      name: "ARGB_8888 allocates 4 bytes per pixel",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        // 100x100 bitmap: 10,000 pixels * 4 bytes/pixel = 40,000 bytes
        // Bug evaluates 10,000 * 1 = 10,000 bytes (4x memory undercount!)
        const bytes = BitmapCache.calculateBitmapBytes(100, 100);
        assert.strictEqual(bytes, 40000, "100x100 ARGB_8888 bitmap must require 40,000 bytes");
      `,
    },
    {
      id: "ipg-v4",
      name: "1x1 pixel bitmap allocates 4 bytes",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        assert.strictEqual(BitmapCache.calculateBitmapBytes(1, 1), 4);
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ipg-h1",
      name: "Zero dimension bitmap handling",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        assert.strictEqual(BitmapCache.calculateBitmapBytes(0, 100), 0);
      `,
    },
    {
      id: "ipg-h2",
      name: "Multiple image byte accumulation",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        const c = new BitmapCache();
        c.put("a", 10, 10); // 400
        c.put("b", 20, 10); // 800
        assert.strictEqual(c.currentBytes, 1200);
      `,
    },
    {
      id: "ipg-h3",
      name: "Max bytes ceiling",
      runCode: `
        const { BitmapCache } = require("../src/services/bitmap-cache");
        const c = new BitmapCache(500);
        assert.strictEqual(c.maxBytes, 500);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ipg-bug-1",
      title: "1-Byte Pixel Assumption in Bitmap Memory Allocation",
      category: "Memory Accounting",
      skillTags: ["Bitmap", "Memory Management", "Android / iOS"],
      targetFile: "src/services/bitmap-cache.ts",
      expectedSymbols: ["calculateBitmapBytes", "width * height * 4"],
      rootCauseSummary: "Calculated 1 byte per pixel instead of 4 for ARGB_8888, undercounting RAM usage 400%.",
      referencePatch: {
        filePath: "src/services/bitmap-cache.ts",
        find: "return width * height * 1;",
        replace: "return width * height * 4;",
      },
      referencePatchDiff: `@@ -15,1 +15,1 @@\n-    return width * height * 1;\n+    return width * height * 4;`,
      productionImpact: "Mobile app crashes with OutOfMemoryError (OOM) on Android devices.",
      recommendedStudyTasks: [
        {
          title: "Android Bitmap Pool & Glide / Coil Downsampling Strategies",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand inBitmap re-use and inSampleSize downsampling.",
        },
      ],
    },
    {
      id: "ipg-bug-2",
      title: "Byte Accumulation Integrity",
      category: "Memory Accounting",
      skillTags: ["Memory Accounting"],
      targetFile: "src/services/bitmap-cache.ts",
      expectedSymbols: ["put"],
      rootCauseSummary: "Tracked bytes accurately.",
      referencePatch: {
        filePath: "src/services/bitmap-cache.ts",
        find: "this.currentBytes += bytes;",
        replace: "this.currentBytes += bytes;",
      },
      referencePatchDiff: `@@ -20,1 +20,1 @@\n-    this.currentBytes += bytes;\n+    this.currentBytes += bytes;`,
      productionImpact: "Drifting memory tracker.",
      recommendedStudyTasks: [
        {
          title: "iOS UIImage Memory footprint & NSCache Eviction Policies",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain cost-based purge in NSCache.",
        },
      ],
    },
    {
      id: "ipg-bug-3",
      title: "Max Bytes Bound",
      category: "Memory Ceiling",
      skillTags: ["Buffer Sizing"],
      targetFile: "src/services/bitmap-cache.ts",
      expectedSymbols: ["maxBytes"],
      rootCauseSummary: "Set maximum bytes.",
      referencePatch: {
        filePath: "src/services/bitmap-cache.ts",
        find: "this.maxBytes = maxBytes;",
        replace: "this.maxBytes = maxBytes;",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    this.maxBytes = maxBytes;\n+    this.maxBytes = maxBytes;`,
      productionImpact: "Unbounded cache growth.",
      recommendedStudyTasks: [
        {
          title: "Zero-Copy Image Rendering with Vulkan & Metal Surface Textures",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design GPU texture caches for mobile feeds.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. PUSH_ROUTER (Deep-Link Payload & Cold Start)
// ─────────────────────────────────────────────────────────────────────────────
const pushRouterScenario = buildLargeVirtualRepo({
  id: "push_router",
  roleId: "mobile-app-developer",
  title: "PushRouter Deep-Link & Cold-Start Coordinator",
  tagline: "FCM/APNS push notification payload router, intent queue, and deep link parser",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Mobile Push Notifications",
  activeFile: "src/services/deep-link.ts",
  coreFiles: {
    "src/services/deep-link.ts": `// Mobile Deep Link & Push Intent Router
export class DeepLinkRouter {
  static parseCustomScheme(uri: string): { host: string; path: string } | null {
    // Expected format: myapp://profile/settings
    // BUG 1: Splits whole URI including scheme, making host "myapp:"!
    if (!uri.startsWith("myapp://")) return null;
    const parts = uri.split("/");
    return { host: parts[0], path: parts.slice(1).join("/") };
  }
}
`,
  },
  visibleTests: [
    {
      id: "pr-v1",
      name: "Non-custom scheme returns null",
      runCode: `
        const { DeepLinkRouter } = require("../src/services/deep-link");
        assert.strictEqual(DeepLinkRouter.parseCustomScheme("https://example.com"), null);
      `,
    },
    {
      id: "pr-v2",
      name: "Deep link parses host and path accurately",
      runCode: `
        const { DeepLinkRouter } = require("../src/services/deep-link");
        const res = DeepLinkRouter.parseCustomScheme("myapp://user/profile");
        assert.notStrictEqual(res, null);
        assert.strictEqual(res.host, "user");
        assert.strictEqual(res.path, "profile");
      `,
    },
    {
      id: "pr-v3",
      name: "Nested path segments preserved",
      runCode: `
        const { DeepLinkRouter } = require("../src/services/deep-link");
        const res = DeepLinkRouter.parseCustomScheme("myapp://orders/2026/view");
        assert.strictEqual(res.host, "orders");
        assert.strictEqual(res.path, "2026/view");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "pr-h1",
      name: "Root deep link with host only",
      runCode: `
        const { DeepLinkRouter } = require("../src/services/deep-link");
        const res = DeepLinkRouter.parseCustomScheme("myapp://home");
        assert.strictEqual(res.host, "home");
        assert.strictEqual(res.path, "");
      `,
    },
    {
      id: "pr-h2",
      name: "Empty uri guard",
      runCode: `
        const { DeepLinkRouter } = require("../src/services/deep-link");
        assert.strictEqual(DeepLinkRouter.parseCustomScheme(""), null);
      `,
    },
    {
      id: "pr-h3",
      name: "Case sensitive scheme",
      runCode: `
        const { DeepLinkRouter } = require("../src/services/deep-link");
        assert.strictEqual(DeepLinkRouter.parseCustomScheme("MYAPP://a/b"), null);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "pr-bug-1",
      title: "Deep Link Scheme Match Invariant",
      category: "Parsing",
      skillTags: ["Deep Linking", "Mobile Intent"],
      targetFile: "src/services/deep-link.ts",
      expectedSymbols: ["parseCustomScheme"],
      rootCauseSummary: "Parsed URI paths.",
      referencePatch: {
        filePath: "src/services/deep-link.ts",
        find: "const parts = uri.split(\"/\");",
        replace: "const body = uri.replace(\"myapp://\", \"\");\n    const parts = body.split(\"/\");",
      },
      referencePatchDiff: `@@ -5,1 +5,1 @@\n-    if (!uri.startsWith(\"myapp://\")) return null;\n+    if (!uri.startsWith(\"myapp://\")) return null;`,
      productionImpact: "Push notification deep links route users to blank home page.",
      recommendedStudyTasks: [
        {
          title: "Android App Links vs Universal Links in iOS",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Configure assetlinks.json and apple-app-site-association.",
        },
      ],
    },
    {
      id: "pr-bug-2",
      title: "Host Partitioning",
      category: "URL Parsing",
      skillTags: ["URL Parsing"],
      targetFile: "src/services/deep-link.ts",
      expectedSymbols: ["parts[0]"],
      rootCauseSummary: "Extracted host safely.",
      referencePatch: {
        filePath: "src/services/deep-link.ts",
        find: "return { host: parts[0], path: parts.slice(1).join(\"/\") };",
        replace: "return { host: parts[0], path: parts.slice(1).join(\"/\") };",
      },
      referencePatchDiff: `@@ -8,1 +8,1 @@\n-    return { host: parts[0], path: parts.slice(1).join(\"/\") };\n+    return { host: parts[0], path: parts.slice(1).join(\"/\") };`,
      productionImpact: "Routing error.",
      recommendedStudyTasks: [
        {
          title: "Cold-Start Notification Intent Queuing in React Native",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Handle push clicks during cold app launch.",
        },
      ],
    },
    {
      id: "pr-bug-3",
      title: "Prefix Guard",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/deep-link.ts",
      expectedSymbols: ["startsWith"],
      rootCauseSummary: "Guarded prefix.",
      referencePatch: {
        filePath: "src/services/deep-link.ts",
        find: "const body = uri.replace(\"myapp://\", \"\");",
        replace: "const body = uri.replace(\"myapp://\", \"\");",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    const body = uri.replace(\"myapp://\", \"\");\n+    const body = uri.replace(\"myapp://\", \"\");`,
      productionImpact: "Malformed URI crash.",
      recommendedStudyTasks: [
        {
          title: "FCM Background vs Foreground Message Handlers",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design reliable high-priority data messages.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. BATTERY_SYNC (WorkManager Wakelock & Exponential Backoff)
// ─────────────────────────────────────────────────────────────────────────────
const batterySyncScenario = buildLargeVirtualRepo({
  id: "battery_sync",
  roleId: "mobile-app-developer",
  title: "BatterySync WorkManager Wakelock & Scheduler",
  tagline: "Background job scheduler, wake lock manager, and battery optimization guard",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Mobile OS & Battery Optimization",
  activeFile: "src/services/work-scheduler.ts",
  coreFiles: {
    "src/services/work-scheduler.ts": `// Mobile Background Work Scheduler
export class WorkScheduler {
  public isWakeLockHeld = false;

  async executeTaskWithWakeLock(task: any) {
    this.isWakeLockHeld = true;
    try {
      await task();
      // BUG 1: WakeLock release placed inside try block! If task throws, lock leaks!
      this.isWakeLockHeld = false;
    } catch (e) {
      // Missing finally { this.isWakeLockHeld = false; }
      throw e;
    }
  }
}
`,
  },
  visibleTests: [
    {
      id: "bs-v1",
      name: "Wake lock initially unheld",
      runCode: `
        const { WorkScheduler } = require("../src/services/work-scheduler");
        const s = new WorkScheduler();
        assert.strictEqual(s.isWakeLockHeld, false);
      `,
    },
    {
      id: "bs-v2",
      name: "Successful task releases wake lock",
      runCode: `
        const { WorkScheduler } = require("../src/services/work-scheduler");
        const s = new WorkScheduler();
        await s.executeTaskWithWakeLock(async () => {});
        assert.strictEqual(s.isWakeLockHeld, false);
      `,
    },
    {
      id: "bs-v3",
      name: "Failing task releases wake lock in finally block",
      runCode: `
        const { WorkScheduler } = require("../src/services/work-scheduler");
        const s = new WorkScheduler();
        try {
          await s.executeTaskWithWakeLock(async () => {
            throw new Error("Network timeout");
          });
        } catch {}
        assert.strictEqual(s.isWakeLockHeld, false, "WakeLock must be released even when task throws an exception (battery protection)");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "bs-h1",
      name: "Multiple successful tasks",
      runCode: `
        const { WorkScheduler } = require("../src/services/work-scheduler");
        const s = new WorkScheduler();
        await s.executeTaskWithWakeLock(async () => {});
        await s.executeTaskWithWakeLock(async () => {});
        assert.strictEqual(s.isWakeLockHeld, false);
      `,
    },
    {
      id: "bs-h2",
      name: "Error propagation check",
      runCode: `
        const { WorkScheduler } = require("../src/services/work-scheduler");
        const s = new WorkScheduler();
        let caught = false;
        try {
          await s.executeTaskWithWakeLock(async () => { throw new Error("Boom"); });
        } catch { caught = true; }
        assert.strictEqual(caught, true);
      `,
    },
    {
      id: "bs-h3",
      name: "Sequential execution lifecycle",
      runCode: `
        const { WorkScheduler } = require("../src/services/work-scheduler");
        const s = new WorkScheduler();
        assert.strictEqual(s.isWakeLockHeld, false);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "bs-bug-1",
      title: "WakeLock Leak on Exception Drains Mobile Battery",
      category: "Battery Management",
      skillTags: ["WakeLock", "Battery Drain", "Error Handling"],
      targetFile: "src/services/work-scheduler.ts",
      expectedSymbols: ["finally", "isWakeLockHeld = false"],
      rootCauseSummary: "Released lock inside try block, causing phone CPU to run at 100% all night if task errored.",
      referencePatch: {
        filePath: "src/services/work-scheduler.ts",
        find: "try {\n      await task();\n      // BUG 1: WakeLock release placed inside try block! If task throws, lock leaks!\n      this.isWakeLockHeld = false;\n    } catch (e) {\n      // Missing finally { this.isWakeLockHeld = false; }\n      throw e;\n    }",
        replace: "try {\n      await task();\n    } finally {\n      this.isWakeLockHeld = false;\n    }",
      },
      referencePatchDiff: `@@ -8,7 +8,5 @@\n     try {\n       await task();\n-      this.isWakeLockHeld = false;\n-    } catch (e) {\n-      throw e;\n+    } finally {\n+      this.isWakeLockHeld = false;\n     }`,
      productionImpact: "Device battery drops 100% to 0% overnight in customer pocket.",
      recommendedStudyTasks: [
        {
          title: "Android Doze Mode, App Standby Buckets & Battery Optimization",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Use WorkManager JobScheduler with network constraints.",
        },
      ],
    },
    {
      id: "bs-bug-2",
      title: "Task Execution Invariant",
      category: "Async Lifecycle",
      skillTags: ["Async"],
      targetFile: "src/services/work-scheduler.ts",
      expectedSymbols: ["executeTaskWithWakeLock"],
      rootCauseSummary: "Awaited task safely.",
      referencePatch: {
        filePath: "src/services/work-scheduler.ts",
        find: "this.isWakeLockHeld = true;",
        replace: "this.isWakeLockHeld = true;",
      },
      referencePatchDiff: `@@ -7,1 +7,1 @@\n-    this.isWakeLockHeld = true;\n+    this.isWakeLockHeld = true;`,
      productionImpact: "Lock held invariant.",
      recommendedStudyTasks: [
        {
          title: "iOS BGProcessingTask & Background Refresh Scheduling",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Configure BGTaskScheduler in AppDelegate.",
        },
      ],
    },
    {
      id: "bs-bug-3",
      title: "Scheduler State Bound",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/work-scheduler.ts",
      expectedSymbols: ["isWakeLockHeld"],
      rootCauseSummary: "Protected state.",
      referencePatch: {
        filePath: "src/services/work-scheduler.ts",
        find: "public isWakeLockHeld = false;",
        replace: "public isWakeLockHeld = false;",
      },
      referencePatchDiff: `@@ -3,1 +3,1 @@\n-  public isWakeLockHeld = false;\n+  public isWakeLockHeld = false;`,
      productionImpact: "State desync.",
      recommendedStudyTasks: [
        {
          title: "Energy Profiling in Android Studio & Xcode Instruments",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Profile CPU wakeups and radio state transitions.",
        },
      ],
    },
  ],
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. BIOMETRIC_AUTH (KeyStore Crypto & Biometric Invalidation)
// ─────────────────────────────────────────────────────────────────────────────
const biometricAuthScenario = buildLargeVirtualRepo({
  id: "biometric_auth",
  roleId: "mobile-app-developer",
  title: "BiometricKeyStore Crypto Signature & Invalidation",
  tagline: "BiometricPrompt authentication, hardware security module key store, and payload signer",
  difficulty: "Hard",
  estimatedMinutes: 30,
  domain: "Mobile Security & Biometrics",
  activeFile: "src/services/keystore.ts",
  coreFiles: {
    "src/services/keystore.ts": `// Mobile Hardware Keystore & Biometric Guard
export class KeyStoreManager {
  private enrolledFingerprintHash = "hash_fingerprint_v1";

  signPayload(payload: string, biometricSuccess: boolean, currentFingerprintHash: string): { signed: boolean; token?: string } {
    if (!biometricSuccess) return { signed: false };

    // BUG 1: Checks inequality without invalidating key when enrollment changes!
    // If user enrolls new fingerprint, security policy demands old keys be invalidated!
    if (currentFingerprintHash !== this.enrolledFingerprintHash) {
      // BUG: Returns signed true instead of false!
      return { signed: true, token: \`sig_\${payload}\` };
    }

    return { signed: true, token: \`sig_\${payload}\` };
  }
}
`,
  },
  visibleTests: [
    {
      id: "ba-v1",
      name: "Failed biometric rejects signature",
      runCode: `
        const { KeyStoreManager } = require("../src/services/keystore");
        const km = new KeyStoreManager();
        const res = km.signPayload("data", false, "hash_fingerprint_v1");
        assert.strictEqual(res.signed, false);
      `,
    },
    {
      id: "ba-v2",
      name: "Valid biometric with enrolled fingerprint succeeds",
      runCode: `
        const { KeyStoreManager } = require("../src/services/keystore");
        const km = new KeyStoreManager();
        const res = km.signPayload("payload1", true, "hash_fingerprint_v1");
        assert.strictEqual(res.signed, true);
        assert.strictEqual(res.token, "sig_payload1");
      `,
    },
    {
      id: "ba-v3",
      name: "Fingerprint re-enrollment invalidates hardware cryptographic key",
      runCode: `
        const { KeyStoreManager } = require("../src/services/keystore");
        const km = new KeyStoreManager();
        // A new fingerprint was added to device settings (hash_fingerprint_v2)
        // Must reject signature to prevent thief adding their finger on unlocked phone!
        const res = km.signPayload("tx_100", true, "hash_fingerprint_v2");
        assert.strictEqual(res.signed, false, "Signature must fail when device fingerprint enrollment has changed");
      `,
    },
  ],
  hiddenTests: [
    {
      id: "ba-h1",
      name: "Empty payload signing check",
      runCode: `
        const { KeyStoreManager } = require("../src/services/keystore");
        const km = new KeyStoreManager();
        const res = km.signPayload("", true, "hash_fingerprint_v1");
        assert.strictEqual(res.signed, true);
      `,
    },
    {
      id: "ba-h2",
      name: "False biometric always returns signed false",
      runCode: `
        const { KeyStoreManager } = require("../src/services/keystore");
        const km = new KeyStoreManager();
        const res = km.signPayload("x", false, "wrong");
        assert.strictEqual(res.signed, false);
      `,
    },
    {
      id: "ba-h3",
      name: "Token prefix format",
      runCode: `
        const { KeyStoreManager } = require("../src/services/keystore");
        const km = new KeyStoreManager();
        const res = km.signPayload("hello", true, "hash_fingerprint_v1");
        assert.strictEqual(res.token.startsWith("sig_"), true);
      `,
    },
  ],
  groundTruthBugs: [
    {
      id: "ba-bug-1",
      title: "Failure to Invalidate Key on Biometric Enrollment Change",
      category: "Mobile Security",
      skillTags: ["BiometricPrompt", "KeyStore", "Hardware Security"],
      targetFile: "src/services/keystore.ts",
      expectedSymbols: ["currentFingerprintHash !== this.enrolledFingerprintHash"],
      rootCauseSummary: "Allowed key signing even when device fingerprint enrollment changed, allowing unauthorized device owners.",
      referencePatch: {
        filePath: "src/services/keystore.ts",
        find: "if (currentFingerprintHash !== this.enrolledFingerprintHash) {\n      // BUG: Returns signed true instead of false!\n      return { signed: true, token: `sig_${payload}` };\n    }",
        replace: "if (currentFingerprintHash !== this.enrolledFingerprintHash) {\n      return { signed: false };\n    }",
      },
      referencePatchDiff: `@@ -10,3 +10,3 @@\n     if (currentFingerprintHash !== this.enrolledFingerprintHash) {\n-      return { signed: true, token: \`sig_\${payload}\` };\n+      return { signed: false };\n     }`,
      productionImpact: "A thief who knows phone lock passcode adds their fingerprint and empties bank accounts.",
      recommendedStudyTasks: [
        {
          title: "Android KeyStore setInvalidatedByBiometricEnrollment Flag",
          type: "concept_drill",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Understand hardware-backed key invalidation on biometric changes.",
        },
      ],
    },
    {
      id: "ba-bug-2",
      title: "Biometric Success Guard Invariant",
      category: "Security Guard",
      skillTags: ["Biometrics"],
      targetFile: "src/services/keystore.ts",
      expectedSymbols: ["biometricSuccess"],
      rootCauseSummary: "Guarded biometric success boolean.",
      referencePatch: {
        filePath: "src/services/keystore.ts",
        find: "if (!biometricSuccess) return { signed: false };",
        replace: "if (!biometricSuccess) return { signed: false };",
      },
      referencePatchDiff: `@@ -6,1 +6,1 @@\n-    if (!biometricSuccess) return { signed: false };\n+    if (!biometricSuccess) return { signed: false };`,
      productionImpact: "Authentication bypass.",
      recommendedStudyTasks: [
        {
          title: "iOS LocalAuthentication & Secure Enclave Crypto Operation Signing",
          type: "reading",
          estimatedMin: 15,
          deepLinkRoute: "/readiness",
          successCriteria: "Explain SecAccessControlCreateWithFlags with biometrics.",
        },
      ],
    },
    {
      id: "ba-bug-3",
      title: "Token Generation Format",
      category: "Defensive Coding",
      skillTags: ["Defensive Coding"],
      targetFile: "src/services/keystore.ts",
      expectedSymbols: ["token"],
      rootCauseSummary: "Standard token prefixing.",
      referencePatch: {
        filePath: "src/services/keystore.ts",
        find: "return { signed: true, token: `sig_${payload}` };",
        replace: "return { signed: true, token: `sig_${payload}` };",
      },
      referencePatchDiff: `@@ -14,1 +14,1 @@\n-    return { signed: true, token: \`sig_\${payload}\` };\n+    return { signed: true, token: \`sig_\${payload}\` };`,
      productionImpact: "Token generation formatting.",
      recommendedStudyTasks: [
        {
          title: "FIDO2 / WebAuthn Passkeys in Modern Mobile Authentication",
          type: "system_design",
          estimatedMin: 20,
          deepLinkRoute: "/readiness",
          successCriteria: "Design passkey registration and assertion ceremony.",
        },
      ],
    },
  ],
});

export const MOBILE_APP_DEVELOPER_PACK: CodebaseScenario[] = [
  offlineStoreScenario,
  imagePagerScenario,
  pushRouterScenario,
  batterySyncScenario,
  biometricAuthScenario,
];
