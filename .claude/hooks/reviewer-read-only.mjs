/**
 * Claude Code PreToolUse hook for the reviewer subagent (`.claude/agents/reviewer.md`): its Bash
 * may only run commands that read. Claude Code can't limit a subagent's Bash through its tool
 * list, so this hook checks each command before it runs and denies the rest.
 *
 * The command is split, outside quotes, on ; && || | & and new lines, and each $( ... ) and
 * <( ... ) is taken out, so each simple command is checked, including the ones inside a
 * substitution. Backticks are denied. Each must start with a program on the allowlist below, with no flag that
 * writes or runs something else (sed -i, find -exec, sort -o, rg --pre, git diff --output and
 * the like). git is limited to subcommands that read. Output may only be redirected to
 * /dev/null or to the other stream (2>&1). Heredocs, >( ... ) and VAR=value prefixes are denied.
 * This is pattern matching on a list of known readers, so anything it doesn't recognise is denied.
 */
import { readFileSync } from "node:fs";

const READERS = new Set([
  "cat",
  "head",
  "tail",
  "wc",
  "ls",
  "grep",
  "egrep",
  "fgrep",
  "rg",
  "find",
  "sed",
  "sort",
  "uniq",
  "cut",
  "tr",
  "diff",
  "cmp",
  "file",
  "stat",
  "jq",
  "echo",
  "printf",
  "pwd",
  "nl",
  "basename",
  "dirname",
  "realpath",
  "true",
  "git",
]);

const GIT_READERS = new Set([
  "diff",
  "log",
  "show",
  "grep",
  "status",
  "branch",
  "merge-base",
  "rev-parse",
  "rev-list",
  "ls-files",
  "ls-tree",
  "blame",
  "cat-file",
  "shortlog",
  "describe",
  "name-rev",
  "range-diff",
  "whatchanged",
  "stash",
]);

// Flags that make an otherwise reading program write a file or run another program.
const WRITING_FLAGS = {
  find: [/^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/],
  sed: [/^-[a-zA-Z]*i/, /^--in-place/],
  sort: [/^-[a-zA-Z]*o/, /^--output/],
  rg: [/^--pre(=|$)/],
  git: [/^--output(=|$)/, /^-O/, /^--open-files-in-pager/, /^--ext-diff$/],
};
// A sed script with a w, W or e command writes a file or runs a command.
const SED_WRITES = /(^|[;{}/\d$\s])[wWe](\s|$)/;
const BRANCH_CHANGES =
  /^(-d|-D|-m|-M|-c|-C|-f|-u|--delete|--move|--copy|--force|--set-upstream-to.*|--unset-upstream|--edit-description|--track|--no-track)$/;
const BRANCH_LISTS = /^(--list|-l|--contains|--no-contains|--merged|--no-merged|--points-at)$/;
const SAFE_REDIRECT = /^(\d?>>?\/dev\/null|&>\/dev\/null|\d?>&\d)$/;

/**
 * Splits a command into simple commands, outside single and double quotes. A $( ... ) or
 * <( ... ) is checked as a command of its own, and stands in its outer command as a word.
 * Returns null for a command it can't split safely: backticks, >( ... ), or an unclosed
 * quote or substitution.
 */
function splitCommands(command) {
  const parts = [];
  const outer = []; // the outer commands of the open substitutions, with their quote state
  let current = "";
  let quote = null;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    const two = command.slice(i, i + 2);
    if (quote === "'") {
      if (ch === "'") quote = null;
      current += ch;
      continue;
    }
    if (ch === "`") return null;
    if (two === "$(" || (two === "<(" && quote === null)) {
      outer.push({ current: `${current}SUBSTITUTION`, quote });
      current = "";
      quote = null;
      i += 1;
      continue;
    }
    if (ch === ")" && quote === null && outer.length > 0) {
      parts.push(current);
      ({ current, quote } = outer.pop());
      continue;
    }
    if (quote === '"') {
      if (ch === '"') quote = null;
      current += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (two === ">(") return null;
    if (two === "&&" || two === "||") {
      parts.push(current);
      current = "";
      i += 1;
      continue;
    }
    if (";|\n()".includes(ch) || (ch === "&" && command[i + 1] !== ">" && command[i - 1] !== ">")) {
      parts.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (quote !== null || outer.length > 0) return null;
  parts.push(current);
  return parts.map((p) => p.trim()).filter((p) => p !== "");
}

/** Words of a simple command, with quotes taken off and `2> file` joined into `2>file`. */
function wordsOf(simpleCommand) {
  const raw = simpleCommand.match(/'[^']*'|"[^"]*"|\S+/g) ?? [];
  const words = [];
  for (let i = 0; i < raw.length; i += 1) {
    const isOperator = /^(\d?>>?|&>|<)$/.test(raw[i]) && i + 1 < raw.length;
    words.push(isOperator ? raw[i] + raw[++i] : raw[i]);
  }
  return words.map((w) => w.replace(/^(['"])(.*)\1$/, "$2"));
}

function gitProblem(args) {
  const rest = [...args];
  while (rest[0] === "--no-pager" || rest[0] === "-C") rest.splice(0, rest[0] === "-C" ? 2 : 1);
  const [sub, ...subArgs] = rest;
  if (!GIT_READERS.has(sub ?? "")) return `git ${sub ?? ""} is not a git command that only reads`;
  if (sub === "stash" && !["list", "show"].includes(subArgs[0] ?? ""))
    return "only git stash list and git stash show read";
  if (sub === "branch") {
    if (subArgs.some((a) => BRANCH_CHANGES.test(a))) return "that git branch option changes branches";
    const positional = subArgs.filter((a) => !a.startsWith("-"));
    if (positional.length > 0 && !subArgs.some((a) => BRANCH_LISTS.test(a)))
      return "git branch with a name creates a branch";
  }
  return null;
}

function simpleCommandProblem(simpleCommand) {
  const words = wordsOf(simpleCommand);
  const redirects = words.filter((w) => /^\d?>|^&>|^</.test(w));
  for (const r of redirects) {
    if (r.startsWith("<<")) return "heredocs are not allowed";
    if (r.startsWith("<")) continue;
    if (!SAFE_REDIRECT.test(r)) return `output may only go to /dev/null (${r})`;
  }
  const [program = "", ...args] = words.filter((w) => !redirects.includes(w));
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(program)) return "VAR=value prefixes are not allowed";
  if (!READERS.has(program)) return `${program} is not on the reviewer's list of commands that only read`;
  const flag = args.find((a) => (WRITING_FLAGS[program] ?? []).some((re) => re.test(a)));
  if (flag) return `${program} ${flag} writes a file or runs another program`;
  if (program === "sed" && args.some((a) => !a.startsWith("-") && SED_WRITES.test(a)))
    return "a sed w, W or e command writes or runs";
  if (program === "uniq" && args.filter((a) => !a.startsWith("-")).length > 1)
    return "uniq with an output file writes it";
  if (program === "git") return gitProblem(args);
  return null;
}

export function problemWith(command) {
  const parts = splitCommands(command);
  if (parts === null) return "backticks, >( ... ) and unclosed quotes or substitutions are not allowed";
  for (const part of parts) {
    const problem = simpleCommandProblem(part);
    if (problem) return `${problem}, in: ${part}`;
  }
  return null;
}

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
if (input.tool_name === "Bash") {
  const problem = problemWith(String(input.tool_input?.command ?? ""));
  if (problem) {
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: `Blocked by .claude/hooks/reviewer-read-only.mjs: the reviewer only runs commands that read (${problem}). Use Read, or a command that reads, such as git diff, git log, git show or grep.`,
        },
      }),
    );
  }
}
process.exit(0);
