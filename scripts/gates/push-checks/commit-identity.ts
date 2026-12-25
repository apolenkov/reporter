/**
 * Who signs the new commits: author, committer and co-authors. The repository is public, so only
 * GitHub noreply addresses and the listed agent addresses pass.
 *
 *   --commits <range>   the commits of the range (pre-push)
 *   --unpublished       the commits of HEAD that no remote has (pre-push without origin/main)
 *   --message <file>    the co-authors of a commit message (commit-msg)
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const GIT_BIN = "/usr/bin/git";
const BOT_ADDRESSES: ReadonlySet<string> = new Set(["noreply@anthropic.com", "noreply@openai.com"]);
const GITHUB_ADDRESS = /^[^\s<>@]+@users\.noreply\.github\.com$/u;
// GitHub commits merges and web edits under this address.
const GITHUB_COMMITTER = "noreply@github.com";
// Any line of the message counts, not only the trailer block Git recognises.
const CO_AUTHOR_LINE = /^co-authored-by\s*:\s*/iu;
const ADDRESS_IN_BRACKETS = /^[^<>]*<([^<>]*)>$/u;
const SCISSORS = /^\S+ -{24} >8 -{24}$/mu;
const RECORD = "\u001E";
const FIELD = "\0";
const OBJECT_ID = /^[\da-f]{40,64}$/u;
const ERROR_EXIT = 2;
const SHORT_SHA = 9;

// Lowercase %ae and %ce are the stored addresses, without mailmap.
const LOG_FORMAT = "%x1e%H%x00%ae%x00%ce%x00%B";

const git = (args: readonly string[], input?: string): string => {
  const result = spawnSync(GIT_BIN, args, {
    encoding: "utf8",
    input,
    maxBuffer: 67_108_864,
  });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  return result.stdout;
};

const emailOf = (value: string): string => {
  const trimmed = value.trim();
  return ADDRESS_IN_BRACKETS.exec(trimmed)?.[1] ?? trimmed;
};

const coAuthorProblems = (message: string): readonly string[] =>
  message
    .split("\n")
    .filter((line) => CO_AUTHOR_LINE.test(line))
    .map((line) => emailOf(line.replace(CO_AUTHOR_LINE, "")))
    .filter((email) => !BOT_ADDRESSES.has(email) && !GITHUB_ADDRESS.test(email))
    .map((email) => `co-author ${JSON.stringify(email)}`);

const commitProblems = (record: string): readonly string[] => {
  const [sha = "", author = "", committer = "", message = ""] = record.split(FIELD);
  if (!OBJECT_ID.test(sha)) throw new Error("git log returned an unreadable commit record");
  const problems = [
    ...(GITHUB_ADDRESS.test(author) ? [] : [`author ${JSON.stringify(author)}`]),
    ...(GITHUB_ADDRESS.test(committer) || committer === GITHUB_COMMITTER
      ? []
      : [`committer ${JSON.stringify(committer)}`]),
    ...coAuthorProblems(message),
  ];
  return problems.map((problem) => `commit ${sha.slice(0, SHORT_SHA)}: ${problem}`);
};

const rangeProblems = (revisions: readonly string[]): readonly string[] =>
  git([
    "--no-replace-objects",
    "log",
    "--no-show-signature",
    `--format=${LOG_FORMAT}`,
    ...revisions,
    "--",
  ])
    .split(RECORD)
    .filter((record) => record !== "")
    .flatMap((record) => commitProblems(record));

const messageProblems = (file: string): readonly string[] => {
  const [message = ""] = readFileSync(file, "utf8").split(SCISSORS);
  return coAuthorProblems(git(["stripspace", "--strip-comments"], message));
};

const WITH_VALUE: Readonly<Record<string, ((value: string) => readonly string[]) | undefined>> = {
  "--commits": (range) => rangeProblems([range]),
  "--message": messageProblems,
};

const problemsFor = (args: readonly string[]): readonly string[] => {
  const [mode = "", value = "", ...rest] = args;
  if (mode === "--unpublished" && args.length === 1) {
    return rangeProblems(["HEAD", "--not", "--remotes"]);
  }
  const run = value !== "" && rest.length === 0 ? WITH_VALUE[mode] : undefined;
  if (run === undefined) {
    throw new Error("usage: --commits <range> | --unpublished | --message <file>");
  }
  return run(value);
};

try {
  const problems = problemsFor(process.argv.slice(2));
  if (problems.length > 0) {
    console.error(
      [
        "commit identity: these addresses are not allowed",
        ...problems,
        `allowed: GitHub noreply addresses, and ${[...BOT_ADDRESSES].join(", ")} as co-authors`,
      ].join("\n"),
    );
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`commit identity: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = ERROR_EXIT;
}
