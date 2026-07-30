import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCommand } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tracked = runCommand("git", ["ls-files", "-z"], {
  cwd: root,
  allowFailure: true
});
if (tracked.status !== 0) {
  throw new Error(`Cannot list tracked files: ${tracked.stderr}`);
}

const patterns = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/u],
  ["GitHub classic token", /gh[pousr]_[A-Za-z0-9]{30,}/u],
  ["GitHub fine-grained token", /github_pat_[A-Za-z0-9_]{40,}/u],
  ["AWS access key", /AKIA[0-9A-Z]{16}/u],
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/u],
  ["Slack token", /xox[baprs]-[0-9A-Za-z-]{20,}/u]
];
const files = tracked.stdout.split("\0").filter(Boolean);
const findings = [];

for (const relative of files) {
  const file = path.join(root, relative);
  let source;
  try {
    source = await readFile(file, "utf8");
  } catch {
    continue;
  }
  for (const [label, pattern] of patterns) {
    if (pattern.test(source)) {
      findings.push(`${relative}: possible ${label}`);
    }
  }
}

if (findings.length > 0) {
  process.stderr.write(`Secret scan failed:\n${findings.map((item) => `  ${item}`).join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Secret scan passed for ${files.length} tracked file(s).\n`);
}
