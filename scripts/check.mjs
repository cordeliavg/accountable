/**
 * `npm run check`: formatting, linting (with a cyclomatic complexity of at most 15 per
 * function), type checking, a secrets scan and every test suite with coverage. Every step
 * runs even when an earlier one fails; it exits with 1 if any failed.
 * `npm run check:quick` (`--quick`) runs the same without the end-to-end tests.
 */
import { runSteps, TEST_SUITES } from "./run-steps.mjs";

const quick = process.argv.includes("--quick");

const STEPS = [
  { name: "Frontend formatting (Prettier)", script: "format:check:frontend" },
  { name: "Frontend lint (ESLint)", script: "lint:frontend" },
  { name: "Backend formatting (ruff format)", script: "format:check:backend" },
  { name: "Backend lint (ruff check)", script: "lint:backend" },
  { name: "Frontend types (tsc)", script: "typecheck" },
  { name: "Backend types (ty)", script: "typecheck:backend" },
  { name: "Secrets (gitleaks)", script: "secrets" },
  ...TEST_SUITES.filter((suite) => !(quick && suite.script === "test:e2e")),
];

runSteps(quick ? "npm run check:quick" : "npm run check", STEPS);
