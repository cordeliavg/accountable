/**
 * Claude Code PreToolUse hook: blocks any edit to a `.env` file (the git-ignored file of
 * local secrets). Edit, Write, MultiEdit and NotebookEdit are blocked on the file's name.
 * For Bash, it looks at each simple command (split on ; && || | and new lines, with heredoc
 * bodies left out, since they are data) and blocks one that redirects into a `.env` file
 * (`>` or `>>`), or that starts with a command that changes files (tee, sed -i, cp, mv, rm
 * and the like) and names a `.env` file. This is pattern matching, so a write built some
 * other way (say, a script that opens the file) gets past it.
 * `.env.example` and other names that only start with `.env` are not affected.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const FILE_TOOLS = ["Edit", "Write", "MultiEdit", "NotebookEdit"];
// A path to a file named exactly ".env", alone or at the end of a path, unquoted or quoted.
const ENV_PATH = /(?:^|[\s'"=/:])\.env(?=$|[\s'";|&)<>])/;
const REDIRECT_TO_ENV = /\d?>>?\s*['"]?(?:[^\s'"]*\/)?\.env(?=$|[\s'";|&)])/;
const WRITING_COMMANDS = new Set([
  "tee",
  "cp",
  "mv",
  "rm",
  "truncate",
  "touch",
  "dd",
  "install",
  "ln",
  "chmod",
  "unlink",
  "rsync",
]);

/** The command without heredoc bodies: the lines after `<<WORD` up to the line `WORD`. */
function withoutHeredocs(command) {
  const lines = command.split("\n");
  const kept = [];
  let terminator = null;
  for (const line of lines) {
    if (terminator !== null) {
      if (line.trim() === terminator) terminator = null;
      continue;
    }
    kept.push(line);
    const start = line.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
    if (start) terminator = start[1];
  }
  return kept.join("\n");
}

/** The program a simple command runs, after any VAR=value prefixes and sudo. */
function programOf(simpleCommand) {
  const words = simpleCommand.trim().split(/\s+/);
  while (words.length > 0 && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]) || words[0] === "sudo")) words.shift();
  return { program: path.basename(words[0] ?? ""), args: words.slice(1) };
}

function writesEnv(simpleCommand) {
  if (!ENV_PATH.test(simpleCommand)) return false;
  if (REDIRECT_TO_ENV.test(simpleCommand)) return true;
  const { program, args } = programOf(simpleCommand);
  if (WRITING_COMMANDS.has(program)) return true;
  const inPlace = args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith("--in-place"));
  return (program === "sed" || program === "perl") && inPlace;
}

function blockedReason(tool, args) {
  if (FILE_TOOLS.includes(tool)) {
    const file = args.file_path ?? args.notebook_path ?? "";
    return path.basename(file) === ".env" ? `${tool} on ${file}` : null;
  }
  if (tool === "Bash") {
    const command = String(args.command ?? "");
    const parts = withoutHeredocs(command).split(/&&|\|\||[;|\n]/);
    const culprit = parts.find(writesEnv);
    return culprit ? `the command: ${culprit.trim()}` : null;
  }
  return null;
}

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const reason = blockedReason(input.tool_name ?? "", input.tool_input ?? {});
if (reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Blocked by .claude/hooks/protect-env.mjs: .env holds local secrets and only its owner edits it (${reason}). Ask the owner to make this change.`,
      },
    }),
  );
}
process.exit(0);
