import { getAllScenariosList } from "../src/lib/code-comprehension/packs";
import { executeVirtualTests } from "../src/lib/code-comprehension/virtual-runner";

async function verifyAllPacks() {
  console.log("================================================================================");
  console.log("STARTING AUTOMATED SCENARIO VERIFICATION PROTOCOL (45 SCENARIOS)");
  console.log("================================================================================\n");

  const scenarios = await getAllScenariosList();
  console.log(`Loaded ${scenarios.length} scenarios across 9 canonical roles.\n`);

  let totalScenarios = scenarios.length;
  let passedScenarios = 0;
  let failedScenarios = 0;

  for (let i = 0; i < scenarios.length; i++) {
    const s = scenarios[i];
    process.stdout.write(`[${i + 1}/${totalScenarios}] Verifying '${s.id}' (${s.domain})... `);

    // 1. Run unmodified repo: must fail tests (bugs present)
    const initialRun = await executeVirtualTests(s.id, s.files, false);
    if (initialRun.passedCount === initialRun.totalCount) {
      console.log(`FAIL\n   Error: Initial repo passed all ${initialRun.totalCount} tests without any bug fixes!`);
      failedScenarios++;
      continue;
    }

    // 2. Apply reference patches
    const patchedFiles = { ...s.files };
    let patchApplicationFailed = false;

    for (const bug of s.groundTruthBugs) {
      if (!bug.referencePatch) {
        console.log(`FAIL\n   Error: Bug ${bug.id} missing referencePatch!`);
        patchApplicationFailed = true;
        break;
      }

      const { filePath, find, replace } = bug.referencePatch;
      const originalContent = patchedFiles[filePath];
      if (!originalContent) {
        console.log(`FAIL\n   Error: File '${filePath}' not found in virtual filesystem for bug ${bug.id}!`);
        patchApplicationFailed = true;
        break;
      }

      if (!originalContent.includes(find)) {
        console.log(`FAIL\n   Error: Find target not matched in '${filePath}' for bug ${bug.id}!\n   Find string: ${JSON.stringify(find)}`);
        patchApplicationFailed = true;
        break;
      }

      patchedFiles[filePath] = originalContent.replace(find, replace);
    }

    if (patchApplicationFailed) {
      failedScenarios++;
      continue;
    }

    // 3. Run patched repo: 100% of visible + hidden tests MUST pass
    const patchedRun = await executeVirtualTests(s.id, patchedFiles, true);
    const visibleFailed = patchedRun.results.filter((r) => !r.name.startsWith("[Hidden]") && !r.passed);
    const hiddenFailed = patchedRun.results.filter((r) => r.name.startsWith("[Hidden]") && !r.passed);

    if (visibleFailed.length > 0 || hiddenFailed.length > 0) {
      console.log(`FAIL`);
      if (visibleFailed.length > 0) {
        console.log(`   Visible test failures:`, visibleFailed.map((f) => `${f.name}: ${f.error}`).join(" | "));
      }
      if (hiddenFailed.length > 0) {
        console.log(`   Hidden test failures:`, hiddenFailed.map((f) => `${f.name}: ${f.error}`).join(" | "));
      }
      failedScenarios++;
      continue;
    }

    console.log(`PASS (Init: ${initialRun.passedCount}/${initialRun.totalCount} -> Patched: ${patchedRun.passedCount}/${patchedRun.totalCount} visible, ${patchedRun.hiddenPassedCount}/${patchedRun.hiddenTotalCount} hidden)`);
    passedScenarios++;
  }

  console.log("\n================================================================================");
  console.log(`VERIFICATION SUMMARY: ${passedScenarios}/${totalScenarios} PASSED, ${failedScenarios} FAILED`);
  console.log("================================================================================");

  if (failedScenarios > 0) {
    process.exit(1);
  }
}

verifyAllPacks().catch((err) => {
  console.error("Unhandled verification exception:", err);
  process.exit(1);
});
