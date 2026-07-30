import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCommand, runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const requiredFiles = [
  "README.md",
  "README.zh-CN.md",
  "LICENSE",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "docs/architecture.md",
  "docs/rules.md",
  "docs/repair.md",
  ".github/workflows/ci.yml",
  ".github/workflows/codeql.yml",
  ".github/workflows/release.yml",
  "action.yml"
];

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) {
  throw new Error(`Node.js 20+ is required; found ${process.versions.node}.`);
}
if (!/^\d+\.\d+\.\d+$/u.test(packageJson.version)) {
  throw new Error(`Package version is not semantic: ${packageJson.version}`);
}
for (const relative of requiredFiles) {
  await access(path.join(root, relative));
}

runNode(["scripts/verify.js"], { cwd: root });
runNode(["scripts/security-scan.js"], { cwd: root });
runNode(["scripts/determinism-check.js"], { cwd: root });
runNode(["scripts/package-smoke.js"], { cwd: root });

const identities = runCommand(
  "git",
  ["log", "-z", "--format=%an%x09%ae%x09%cn%x09%ce", "HEAD"],
  { cwd: root }
);
if (!identities.stdout.trim()) {
  throw new Error("Release history is empty.");
}
const bodies = runCommand("git", ["log", "--format=%B", "HEAD"], { cwd: root });
if (/co-authored-by:/iu.test(bodies.stdout)) {
  throw new Error("Release history contains a Co-authored-by trailer.");
}
for (const rawRecord of identities.stdout.split("\0").filter((record) => record.trim())) {
  const record = rawRecord.trimStart();
  const [authorName, authorEmail, committerName, committerEmail] = record.split("\t");
  const expectedEmail = "121669563+KanadeK@users.noreply.github.com";
  if (authorName !== "KanadeK" || committerName !== "KanadeK" ||
      authorEmail !== expectedEmail || committerEmail !== expectedEmail) {
    throw new Error(
      `Unexpected author/committer identity: ${authorName} <${authorEmail}> / ` +
        `${committerName} <${committerEmail}>`
    );
  }
}

const ref = process.env.GITHUB_REF;
if (ref?.startsWith("refs/tags/") && ref.slice("refs/tags/".length) !== `v${packageJson.version}`) {
  throw new Error(`Tag ${ref} does not match package version ${packageJson.version}.`);
}

const status = runCommand("git", ["status", "--porcelain"], { cwd: root });
if (status.stdout.trim()) {
  throw new Error(`Release worktree is not clean:\n${status.stdout}`);
}
const shortlog = runCommand("git", ["shortlog", "-sne", "HEAD"], { cwd: root });
process.stdout.write(`Contributor history:\n${shortlog.stdout}`);
process.stdout.write(`Release check passed for ${packageJson.name} v${packageJson.version}.\n`);
