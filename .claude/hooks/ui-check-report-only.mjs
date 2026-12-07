/**
 * Claude Code PreToolUse hook for the ui-check subagent (`.claude/agents/ui-check.md`): its Write
 * may only save its report, `.playwright-mcp/ui-check-report.md`, so a later session can read it.
 * Claude Code can't limit a subagent's Write to one file through its tool list, so this hook
 * checks each path before the write and denies the rest.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const REPORT = path.resolve(root, ".playwright-mcp", "ui-check-report.md");

const target = String(input.tool_input?.file_path ?? "");
if (path.resolve(root, target) !== REPORT) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Blocked by .claude/hooks/ui-check-report-only.mjs: ui-check may only write its report, ${REPORT}, not ${target}.`,
      },
    }),
  );
}
process.exit(0);
