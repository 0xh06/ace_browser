#!/usr/bin/env node

/**
 * Wreck-it Test Script
 * Runs Playwright E2E tests 5 times consecutively.
 * Stops on first failure. Exits with code 0 only if all 5 runs pass.
 */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const MAX_RUNS = 5;
const TEST_COMMAND = 'npx playwright test';
const TEST_DIR = __dirname.replace('/scripts', '');
const RESULTS_DIR = path.join(TEST_DIR, 'wreck-it-results');

function log(message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

function runTest(runNumber) {
  log(`=== Wreck-it Test Run ${runNumber}/${MAX_RUNS} ===`);

  const result = spawnSync('npx', ['playwright', 'test', '--reporter=line'], {
    cwd: TEST_DIR,
    encoding: 'utf-8',
    stdio: 'pipe',
    timeout: 300000, // 5 minutes per run
    env: {
      ...process.env,
      CI: 'true',
      PLAYWRIGHT_HTML_REPORT: path.join(RESULTS_DIR, `run-${runNumber}`),
    },
  });

  const output = result.stdout + result.stderr;

  // Save run output
  fs.writeFileSync(
    path.join(RESULTS_DIR, `run-${runNumber}.log`),
    output
  );

  if (result.status === 0) {
    log(`✅ Run ${runNumber} PASSED`);
    return true;
  } else {
    log(`❌ Run ${runNumber} FAILED (exit code: ${result.status})`);
    log('--- Output ---');
    console.log(output);
    return false;
  }
}

function main() {
  log('Starting Wreck-it Testing (5 consecutive clean runs required)');
  log(`Results will be saved to: ${RESULTS_DIR}`);

  // Create results directory
  if (!fs.existsSync(RESULTS_DIR)) {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
  }

  // Clean previous results
  for (const file of fs.readdirSync(RESULTS_DIR)) {
    fs.unlinkSync(path.join(RESULTS_DIR, file));
  }

  let allPassed = true;

  for (let i = 1; i <= MAX_RUNS; i++) {
    const passed = runTest(i);
    if (!passed) {
      allPassed = false;
      log(`\n💥 WRECK-IT TEST FAILED on run ${i}/${MAX_RUNS}`);
      log('Stopping - need 5 consecutive clean runs');
      break;
    }

    // Small delay between runs
    if (i < MAX_RUNS) {
      log('Waiting 2 seconds before next run...');
      require('node:child_process').spawnSync('sleep', ['2']);
    }
  }

  // Generate summary
  const summary = {
    timestamp: new Date().toISOString(),
    totalRuns: MAX_RUNS,
    completedRuns: allPassed ? MAX_RUNS : MAX_RUNS - 1,
    allPassed,
    resultsDir: RESULTS_DIR,
  };

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'summary.json'),
    JSON.stringify(summary, null, 2)
  );

  if (allPassed) {
    log('\n🎉 SUCCESS: All 5 consecutive runs passed!');
    log('Wreck-it testing complete - browser is stable');
    process.exit(0);
  } else {
    log('\n💥 FAILURE: Did not achieve 5 consecutive clean runs');
    log(`Check logs in: ${RESULTS_DIR}`);
    process.exit(1);
  }
}

main();