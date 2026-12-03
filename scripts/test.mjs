/**
 * `npm test`: runs every test suite (pytest, Vitest, Playwright) even when an earlier
 * one fails, then prints a summary and exits with 1 if any suite failed. The unit test
 * suites also fail when their coverage is under 80%.
 */
import { runSteps, TEST_SUITES } from "./run-steps.mjs";

runSteps("npm test", TEST_SUITES);
