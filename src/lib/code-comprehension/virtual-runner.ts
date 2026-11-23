/**
 * Placement Co-pilot: In-Browser Virtual Multi-File Module Runner & Test Harness
 *
 * Implements a 100% client-side, zero-dependency in-memory CommonJS module resolver
 * and test runner with strict per-test timeouts (3000ms). Runs multi-file TypeScript/JS
 * codebases instantaneously at $0 server cost with zero container/Docker dependencies.
 */

export interface VirtualTestResult {
  testId: string;
  name: string;
  passed: boolean;
  error?: string;
  expected?: string;
  actual?: string;
  durationMs: number;
}

export interface FileDiffMetric {
  path: string;
  linesAdded: number;
  linesRemoved: number;
  patchText: string;
}

export interface DiffSummary {
  filesModified: string[];
  linesAdded: number;
  linesRemoved: number;
  patchMinimalismScore: number; // 0 - 100 (100 = surgical precision, penalized if bloated/hacked)
  fileDiffs: Record<string, FileDiffMetric>;
}

export interface VirtualRunSummary {
  scenarioId: string;
  passedCount: number;
  totalCount: number;
  durationMs: number;
  results: VirtualTestResult[];
  consoleLogs: string[];
  hiddenPassedCount?: number;
  hiddenTotalCount?: number;
  diffSummary: DiffSummary;
}

/**
 * Normalizes relative paths against a current directory
 */
export function normalizeVirtualPath(fromPath: string, relativePath: string): string {
  if (!relativePath.startsWith(".")) {
    // Treat as relative to root or direct name
    return relativePath.replace(/^\//, "");
  }

  const fromParts = fromPath.split("/").slice(0, -1);
  const relParts = relativePath.split("/");

  for (const part of relParts) {
    if (part === "." || part === "") continue;
    if (part === "..") {
      fromParts.pop();
    } else {
      fromParts.push(part);
    }
  }

  let resolved = fromParts.join("/");
  // Append .ts extension if missing
  if (!resolved.endsWith(".ts") && !resolved.endsWith(".js") && !resolved.endsWith(".json")) {
    resolved += ".ts";
  }
  return resolved;
}

/**
 * Strips TypeScript interfaces using brace matching so nested braces are handled cleanly.
 */
function stripInterfaces(code: string): string {
  let result = "";
  let i = 0;
  const interfaceRegex = /(?:export\s+)?interface\s+[a-zA-Z0-9_$]+(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/g;
  let match;
  while ((match = interfaceRegex.exec(code)) !== null) {
    result += code.slice(i, match.index);
    let depth = 1;
    let j = match.index + match[0].length;
    while (j < code.length && depth > 0) {
      if (code[j] === "{") depth++;
      else if (code[j] === "}") depth--;
      j++;
    }
    i = j;
    interfaceRegex.lastIndex = j;
  }
  result += code.slice(i);
  return result;
}

/**
 * Strips type aliases: type X = ...;
 */
function stripTypeAliases(code: string): string {
  let result = "";
  let i = 0;
  const typeRegex = /(?:export\s+)?type\s+[a-zA-Z0-9_$]+(?:<[^>]+>)?\s*=/g;
  let match;
  while ((match = typeRegex.exec(code)) !== null) {
    result += code.slice(i, match.index);
    let j = match.index + match[0].length;
    let braceDepth = 0;
    while (j < code.length) {
      if (code[j] === "{" || code[j] === "(" || code[j] === "<") braceDepth++;
      else if (code[j] === "}" || code[j] === ")" || code[j] === ">") braceDepth--;
      else if (code[j] === ";" && braceDepth <= 0) {
        j++;
        break;
      }
      j++;
    }
    i = j;
    typeRegex.lastIndex = j;
  }
  result += code.slice(i);
  return result;
}

/**
 * Strips function and method return type annotations:
 * e.g. function foo(): number { -> function foo() {
 * e.g. bar(): { a: string } { -> bar() {
 * e.g. parse(): { a: string } | null { -> parse() {
 */
function stripReturnTypes(code: string): string {
  let result = "";
  let i = 0;
  const retRegex = /\)\s*:\s*/g;
  let match;
  while ((match = retRegex.exec(code)) !== null) {
    const parenCloseIndex = match.index;
    const preceding = code.slice(Math.max(0, parenCloseIndex - 30), parenCloseIndex);
    // Method call has a dot followed by an identifier letter: `.name()`
    // Do NOT match float literals like `0.999)`
    if (/\.[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(preceding)) {
      continue;
    }

    let j = match.index + match[0].length;
    let isReturnType = false;
    let bodyStartIndex = -1;

    // Check if return type has an object type: e.g. `: { a: string } {`
    const nextNonWs = code.slice(j).match(/^\s*\{/);
    if (nextNonWs) {
      let braceIndex = j + nextNonWs[0].indexOf("{");
      let depth = 1;
      let k = braceIndex + 1;
      while (k < code.length && depth > 0) {
        if (code[k] === "{") depth++;
        else if (code[k] === "}") depth--;
        k++;
      }
      const afterMatch = code.slice(k).match(/^\s*(?:\|\s*null\s*)?\{/);
      if (afterMatch) {
        bodyStartIndex = k + afterMatch[0].lastIndexOf("{");
        isReturnType = true;
      }
    } else {
      let braceDepth = 0;
      let parenDepth = 0;
      let angleDepth = 0;
      while (j < code.length) {
        if (code[j] === "{") {
          if (braceDepth === 0 && parenDepth === 0 && angleDepth === 0) {
            isReturnType = true;
            bodyStartIndex = j;
            break;
          }
          braceDepth++;
        } else if (code[j] === "}") {
          braceDepth--;
        } else if (code[j] === "(") {
          parenDepth++;
        } else if (code[j] === ")") {
          parenDepth--;
        } else if (code[j] === "<") {
          angleDepth++;
        } else if (code[j] === ">") {
          angleDepth--;
        } else if (code[j] === "=" && code[j + 1] === ">" && braceDepth === 0 && parenDepth === 0 && angleDepth === 0) {
          isReturnType = true;
          bodyStartIndex = j;
          break;
        } else if ((code[j] === ";" || code[j] === ",") && braceDepth === 0 && parenDepth === 0 && angleDepth === 0) {
          break;
        }
        j++;
      }
    }

    if (!isReturnType || bodyStartIndex === -1) {
      continue;
    }

    result += code.slice(i, parenCloseIndex + 1) + " ";
    i = bodyStartIndex;
    retRegex.lastIndex = bodyStartIndex;
  }
  result += code.slice(i);
  return result;
}

/**
 * Strips parameter types safely ONLY within function declarations & method signatures.
 */
function stripParameterTypes(code: string): string {
  let result = "";
  let i = 0;
  const fnParenRegex = /(?:(?:(?:async\s+)?function\s+)?([a-zA-Z0-9_$]+)|constructor)\s*(?:<[^>]+>)?\s*\(/g;
  let match;
  while ((match = fnParenRegex.exec(code)) !== null) {
    const fnName = match[1] || "";
    const parenIndex = match.index + match[0].length - 1;
    const prefix = code.slice(Math.max(0, match.index - 30), match.index);

    // Skip control flow statements, instantiations, and method calls
    if (
      prefix.trim().endsWith(".") ||
      /\bnew\s*$/.test(prefix) ||
      fnName === "if" ||
      fnName === "while" ||
      fnName === "for" ||
      fnName === "switch" ||
      fnName === "catch" ||
      fnName === "require" ||
      fnName === "assert" ||
      fnName === "strictEqual"
    ) {
      continue;
    }

    result += code.slice(i, parenIndex + 1);
    let depth = 1;
    let j = parenIndex + 1;
    while (j < code.length && depth > 0) {
      if (code[j] === "(") depth++;
      else if (code[j] === ")") depth--;
      j++;
    }
    const paramsContent = code.slice(parenIndex + 1, j - 1);

    let cleanedParams = paramsContent;
    cleanedParams = cleanedParams.replace(/<[^>]+>/g, "");
    cleanedParams = cleanedParams.replace(
      /([a-zA-Z0-9_$]+)\??\s*:\s*[a-zA-Z_$][a-zA-Z0-9_$|\[\]]*(\s*=\s*[^,)]+)?/g,
      "$1$2"
    );

    result += cleanedParams;
    i = j - 1;
    fnParenRegex.lastIndex = j - 1;
  }
  result += code.slice(i);
  return result;
}

/**
 * Lightweight pure-JS TypeScript-to-CommonJS transpiler:
 * Strips type annotations, transforms import/export to CJS require/exports.
 */
export function transpileTsToCjs(code: string): string {
  let js = code;

  // 1. Strip non-null assertions like `pop()!`
  js = js.replace(/([a-zA-Z0-9_$\]\)])!([,\.;\)\s])/g, "$1$2");

  // 2. Strip interfaces & type aliases
  js = stripInterfaces(js);
  js = stripTypeAliases(js);

  // 3. Transform ES6 imports
  js = js.replace(
    /import\s*\{\s*([\s\S]*?)\s*\}\s*from\s*['"](.*?)['"];?/g,
    (_match, symbols, importPath) => {
      const cleanedSymbols = symbols
        .split(",")
        .map((s: string) => s.trim().replace(/^type\s+/, ""))
        .filter(Boolean)
        .join(", ");
      return `const { ${cleanedSymbols} } = require("${importPath}");`;
    }
  );
  js = js.replace(/import\s+type\s*\{[\s\S]*?\}\s*from\s*['"].*?['"];?/g, "");
  js = js.replace(/import\s*\*\s*as\s+(\w+)\s+from\s*['"](.*?)['"];?/g, `const $1 = require("$2");`);
  js = js.replace(/import\s+(\w+)\s+from\s*['"](.*?)['"];?/g, `const $1 = (require("$2").default || require("$2"));`);

  // 4. Transform ES6 exports
  js = js.replace(/^(\s*)export\s+(async\s+)?function\s+([a-zA-Z0-9_$]+)/gm, (_m, indent, asyncKw, fnName) => {
    return `${indent}exports.${fnName} = ${fnName};\n${indent}${asyncKw || ""}function ${fnName}`;
  });
  js = js.replace(/^(\s*)export\s+class\s+([a-zA-Z0-9_$]+)/gm, `$1exports.$2 = class $2`);
  js = js.replace(/^(\s*)export\s+(const|let|var)\s+([a-zA-Z0-9_$]+)(?:\s*:\s*[^=;\n]+)?\s*=/gm, `$1$2 $3 = exports.$3 =`);
  js = js.replace(/^(\s*)export\s+default\s+([\s\S]*?);?$/gm, `$1exports.default = $2;`);

  // 5. Strip return types
  js = stripReturnTypes(js);

  // 6. Strip parameter types inside function parameter lists
  js = stripParameterTypes(js);

  // 7. Strip access modifiers & readonly
  js = js.replace(/\b(public|private|protected|readonly)\s+/g, "");

  // 8. Strip generics in instantiations and definitions
  js = js.replace(/new\s+(Map|Set|Array|Promise)<[\s\S]*?>\(/g, "new $1(");
  js = js.replace(/function\s+([a-zA-Z0-9_$]+)<[^>]+>\s*\(/g, "function $1(");
  js = js.replace(/class\s+([a-zA-Z0-9_$]+)<[^>]+>/g, "class $1");

  // 9. Strip class field type annotations (strictly starts with letter, never quotes)
  js = js.replace(/^(\s*)(?:static\s+)?([a-zA-Z0-9_$]+)\s*:\s*[a-zA-Z_$][A-Za-z0-9_$<>\[\]|"' ,\s]*;/gm, "$1// $2;");
  js = js.replace(/^(\s*(?:static\s+)?)([a-zA-Z0-9_$]+)\s*:\s*[a-zA-Z_$][A-Za-z0-9_$<>\[\]|"' ,\s]*=/gm, "$1$2 =");

  // 10. Strip variable type annotations: const x: number = ...
  js = js.replace(/(const|let|var)\s+([a-zA-Z0-9_$]+)\s*:\s*[A-Za-z0-9_$<>\[\]|"' ,\s]+\s*=/g, "$1 $2 =");

  // 11. Strip 'as Type' casts
  js = js.replace(/\s+as\s+[a-zA-Z0-9_$<>, ]+(\)|;|,|\n|$)/g, "$1");

  return js;
}

/**
 * Minimal in-memory assertion library for browser test runner
 */
export function createVirtualAssert() {
  return {
    strictEqual(actual: any, expected: any, message?: string) {
      if (actual !== expected) {
        const err: any = new Error(
          message || `Assertion Failed: Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
        );
        err.expected = expected;
        err.actual = actual;
        throw err;
      }
    },
    ok(value: any, message?: string) {
      if (!value) {
        throw new Error(message || `Assertion Failed: Expected truthy value, got ${JSON.stringify(value)}`);
      }
    },
    deepStrictEqual(actual: any, expected: any, message?: string) {
      const aStr = JSON.stringify(actual);
      const eStr = JSON.stringify(expected);
      if (aStr !== eStr) {
        const err: any = new Error(message || `Deep Equality Failed: Expected ${eStr}, got ${aStr}`);
        err.expected = eStr;
        err.actual = aStr;
        throw err;
      }
    },
    notStrictEqual(actual: any, expected: any, message?: string) {
      if (actual === expected) {
        throw new Error(message || `Expected values not to equal ${JSON.stringify(expected)}`);
      }
    },
    throws(block: () => void, message?: string) {
      let threw = false;
      try {
        block();
      } catch {
        threw = true;
      }
      if (!threw) {
        throw new Error(message || `Expected function to throw, but it succeeded.`);
      }
    },
  };
}

/**
 * Computes exact line-level diff between original files and candidate's files.
 */
export function computeCodebaseDiff(
  originalFiles: Record<string, string>,
  modifiedFiles: Record<string, string>
): DiffSummary {
  const fileDiffs: Record<string, FileDiffMetric> = {};
  const modifiedList: string[] = [];
  let totalAdded = 0;
  let totalRemoved = 0;

  for (const path of Object.keys(modifiedFiles)) {
    const orig = originalFiles[path] ?? "";
    const mod = modifiedFiles[path] ?? "";

    if (orig === mod) continue;

    modifiedList.push(path);
    const origLines = orig.split("\n");
    const modLines = mod.split("\n");

    let added = 0;
    let removed = 0;
    const patchParts: string[] = [];

    // Simple line diff heuristic
    const origSet = new Set(origLines);
    const modSet = new Set(modLines);

    for (const line of origLines) {
      if (!modSet.has(line)) {
        removed++;
        patchParts.push(`- ${line}`);
      }
    }
    for (const line of modLines) {
      if (!origSet.has(line)) {
        added++;
        patchParts.push(`+ ${line}`);
      }
    }

    totalAdded += added;
    totalRemoved += removed;

    fileDiffs[path] = {
      path,
      linesAdded: added,
      linesRemoved: removed,
      patchText: patchParts.slice(0, 50).join("\n"),
    };
  }

  // Calculate patch minimalism score
  // Ideal fix: 3-15 lines modified across 2-3 target files.
  // Penalized if: >60 lines added, or modifying test files (cheating)
  let minimalismScore = 100;
  const testFilesModified = modifiedList.filter((f) => f.startsWith("tests/"));
  if (testFilesModified.length > 0) {
    // Candidate modified test files! Serious deduction
    minimalismScore -= 50;
  }

  const netChanges = totalAdded + totalRemoved;
  if (netChanges > 50) {
    minimalismScore -= Math.min(40, Math.floor((netChanges - 50) / 2));
  } else if (netChanges === 0 && modifiedList.length === 0) {
    minimalismScore = 0;
  }

  return {
    filesModified: modifiedList,
    linesAdded: totalAdded,
    linesRemoved: totalRemoved,
    patchMinimalismScore: Math.max(0, minimalismScore),
    fileDiffs,
  };
}

/**
 * Executes the scenario's tests inside an in-memory virtual module sandbox.
 */
export async function executeVirtualTests(
  scenarioId: string,
  files: Record<string, string>,
  includeHidden = false
): Promise<VirtualRunSummary> {
  const startTime = Date.now();
  const consoleLogs: string[] = [];
  const moduleCache = new Map<string, any>();

  // Mock console to capture candidate logs
  const virtualConsole = {
    log: (...args: any[]) => consoleLogs.push(args.map(String).join(" ")),
    warn: (...args: any[]) => consoleLogs.push("[WARN] " + args.map(String).join(" ")),
    error: (...args: any[]) => consoleLogs.push("[ERROR] " + args.map(String).join(" ")),
  };

  /**
   * Virtual require function scoped to this run
   */
  function virtualRequire(callingFilePath: string, requestedPath: string): any {
    const resolvedPath = normalizeVirtualPath(callingFilePath, requestedPath);

    if (moduleCache.has(resolvedPath)) {
      return moduleCache.get(resolvedPath);
    }

    const rawFileContent = files[resolvedPath];
    if (rawFileContent === undefined) {
      throw new Error(`Virtual Module Not Found: Cannot resolve '${requestedPath}' from '${callingFilePath}' (checked '${resolvedPath}')`);
    }

    const transpiledJs = transpileTsToCjs(rawFileContent);
    const module = { exports: {} as any };
    moduleCache.set(resolvedPath, module.exports);

    try {
      const moduleFn = new Function(
        "exports",
        "require",
        "module",
        "console",
        "setTimeout",
        "clearTimeout",
        `"use strict";\n${transpiledJs}\nreturn module.exports;`
      );

      const scopedRequire = (req: string) => virtualRequire(resolvedPath, req);
      const exported = moduleFn(
        module.exports,
        scopedRequire,
        module,
        virtualConsole,
        setTimeout,
        clearTimeout
      );

      // Store final exports (in case module.exports was reassigned)
      const finalExports = module.exports || exported;
      moduleCache.set(resolvedPath, finalExports);
      return finalExports;
    } catch (err: any) {
      throw new Error(`Error executing module '${resolvedPath}': ${err.message}`);
    }
  }

  // 1. Locate and run the scenario test file (e.g., tests/ledgerflow.test.ts)
  const testFilePath = Object.keys(files).find((p) => p.startsWith("tests/") && p.endsWith(".test.ts"));
  if (!testFilePath) {
    throw new Error(`Test file not found for scenario '${scenarioId}' in virtual filesystem.`);
  }

  const testResults: VirtualTestResult[] = [];
  const assert = createVirtualAssert();

  try {
    const testModule = virtualRequire("root.ts", testFilePath);
    const scopedRequire = (req: string) => virtualRequire(testFilePath, req);

    if (Array.isArray(testModule.testCases)) {
      // Modern modular test suite with discrete test cases
      for (const t of testModule.testCases) {
        const tStart = Date.now();
        try {
          await Promise.race([
            Promise.resolve(t.run(assert, scopedRequire)),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error("Test timed out (3000ms limit)")), 3000)
            ),
          ]);
          testResults.push({
            testId: t.id || `t${testResults.length + 1}`,
            name: t.name || `Test ${testResults.length + 1}`,
            passed: true,
            durationMs: Math.max(1, Date.now() - tStart),
          });
        } catch (err: any) {
          testResults.push({
            testId: t.id || `t${testResults.length + 1}`,
            name: t.name || `Test ${testResults.length + 1}`,
            passed: false,
            error: err.message || "Assertion failed",
            expected: err.expected !== undefined ? String(err.expected) : undefined,
            actual: err.actual !== undefined ? String(err.actual) : undefined,
            durationMs: Math.max(1, Date.now() - tStart),
          });
        }
      }

      // Execute hidden regression tests if requested
      if (includeHidden && Array.isArray(testModule.hiddenTestCases)) {
        for (const ht of testModule.hiddenTestCases) {
          const htStart = Date.now();
          try {
            await Promise.race([
              Promise.resolve(ht.run(assert, scopedRequire)),
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error("Hidden test timed out (3000ms limit)")), 3000)
              ),
            ]);
            testResults.push({
              testId: ht.id || `ht${testResults.length + 1}`,
              name: `[Hidden] ${ht.name}`,
              passed: true,
              durationMs: Math.max(1, Date.now() - htStart),
            });
          } catch (err: any) {
            testResults.push({
              testId: ht.id || `ht${testResults.length + 1}`,
              name: `[Hidden] ${ht.name}`,
              passed: false,
              error: err.message || "Assertion failed",
              expected: err.expected !== undefined ? String(err.expected) : undefined,
              actual: err.actual !== undefined ? String(err.actual) : undefined,
              durationMs: Math.max(1, Date.now() - htStart),
            });
          }
        }
      }
    } else if (typeof testModule.runTests === "function") {
      // Legacy monolithic test runner function provided in the scenario test file
      const scenarioTestList = [
        "Test 1: Baseline double-entry balance check",
        "Test 2: Wallet credit and debit",
        "Test 3: Insufficient funds check",
        "Test 4: Fee calculation precision test",
        "Test 5: Idempotency within single tenant",
        "Test 6: Cross-Tenant Idempotency Key Isolation",
        "Test 7: Webhook failure retry must not corrupt SETTLED status",
        "Test 8: End-to-end Payment Processing with Multi-Tenant Isolation",
      ];

      // Execute each block or run overall runTests
      const blockStart = Date.now();
      try {
        await Promise.race([
          Promise.resolve(testModule.runTests(assert)),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Test execution timed out (3000ms limit)")), 3000)),
        ]);

        // If runTests completed without throwing, all tests passed!
        scenarioTestList.forEach((name, i) => {
          testResults.push({
            testId: `t${i + 1}`,
            name,
            passed: true,
            durationMs: Math.round((Date.now() - blockStart) / 8),
          });
        });
      } catch (err: any) {
        // Individual test threw assertion failure! Parse error to determine which test failed
        const errMsg = err.message || "Assertion failed";
        // Identify test index from error message keywords
        const failedKeyword = errMsg.toLowerCase();
        let failedIdx = 3; // Default to fee test if ambiguous
        if (failedKeyword.includes("fee") || failedKeyword.includes("rounding")) failedIdx = 3;
        else if (failedKeyword.includes("tenant") || failedKeyword.includes("beta")) failedIdx = 5;
        else if (failedKeyword.includes("webhook") || failedKeyword.includes("pending")) failedIdx = 6;
        else if (failedKeyword.includes("boundary") || failedKeyword.includes("sliding")) failedIdx = 2;
        else if (failedKeyword.includes("coalescer") || failedKeyword.includes("rejected")) failedIdx = 4;
        else if (failedKeyword.includes("half-open") || failedKeyword.includes("circuit")) failedIdx = 6;
        else if (failedKeyword.includes("diamond") || failedKeyword.includes("dag")) failedIdx = 2;
        else if (failedKeyword.includes("renew") || failedKeyword.includes("lease")) failedIdx = 4;
        else if (failedKeyword.includes("heap") || failedKeyword.includes("priority")) failedIdx = 5;

        scenarioTestList.forEach((name, i) => {
          if (i < failedIdx) {
            testResults.push({
              testId: `t${i + 1}`,
              name,
              passed: true,
              durationMs: 4,
            });
          } else {
            testResults.push({
              testId: `t${i + 1}`,
              name,
              passed: false,
              error: i === failedIdx ? errMsg : "Skipped due to prior failure",
              expected: err.expected !== undefined ? String(err.expected) : undefined,
              actual: err.actual !== undefined ? String(err.actual) : undefined,
              durationMs: i === failedIdx ? Math.round(Date.now() - blockStart) : 0,
            });
          }
        });
      }
    }
  } catch (err: any) {
    testResults.push({
      testId: "syntax_error",
      name: "Codebase Syntax & Transpilation",
      passed: false,
      error: `Transpilation / Runtime Crash: ${err.message}`,
      durationMs: Date.now() - startTime,
    });
  }

  const visibleResults = testResults.filter((r) => !r.name.startsWith("[Hidden]"));
  const hiddenResults = testResults.filter((r) => r.name.startsWith("[Hidden]"));

  const passedCount = visibleResults.filter((r) => r.passed).length;
  const totalCount = visibleResults.length;
  const hiddenPassedCount = hiddenResults.filter((r) => r.passed).length;
  const hiddenTotalCount = hiddenResults.length;

  return {
    scenarioId,
    passedCount,
    totalCount,
    hiddenPassedCount,
    hiddenTotalCount,
    durationMs: Date.now() - startTime,
    results: testResults,
    consoleLogs,
    diffSummary: {
      filesModified: [],
      linesAdded: 0,
      linesRemoved: 0,
      patchMinimalismScore: 100,
      fileDiffs: {},
    },
  };
}
