import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ignored = new Set([".git", "node_modules", "dist", "artifacts", "coverage"]);
const textExtensions = new Set([
  ".js",
  ".json",
  ".md",
  ".srt",
  ".svg",
  ".vtt",
  ".yml",
  ".yaml"
]);
const files = [];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    if (ignored.has(entry.name) || entry.isSymbolicLink()) {
      continue;
    }
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(absolute);
    } else if (entry.isFile() && textExtensions.has(path.extname(entry.name).toLowerCase())) {
      files.push(absolute);
    }
  }
}

await walk(root);
const failures = [];
for (const file of files) {
  const relative = path.relative(root, file).replaceAll("\\", "/");
  const source = await readFile(file, "utf8");
  if (source.includes("\r")) {
    failures.push(`${relative}: contains CR line endings`);
  }
  if (!source.endsWith("\n")) {
    failures.push(`${relative}: missing final newline`);
  }
  if (source.endsWith("\n\n")) {
    failures.push(`${relative}: more than one final newline`);
  }
  source.split("\n").forEach((line, index) => {
    if (/[ \t]+$/u.test(line)) {
      failures.push(`${relative}:${index + 1}: trailing whitespace`);
    }
    if (line.includes("\t")) {
      failures.push(`${relative}:${index + 1}: tab indentation`);
    }
  });
  if (file.endsWith(".json")) {
    try {
      JSON.parse(source);
    } catch (error) {
      failures.push(`${relative}: invalid JSON: ${error.message}`);
    }
  }
}

for (const file of files.filter((candidate) => candidate.endsWith(".js"))) {
  const result = runNode(["--check", file], { cwd: root, allowFailure: true });
  if (result.status !== 0) {
    failures.push(`${path.relative(root, file)}: JavaScript syntax check failed`);
  }
}

if (failures.length > 0) {
  process.stderr.write(`Source lint failed with ${failures.length} issue(s):\n`);
  process.stderr.write(`${failures.map((failure) => `  ${failure}`).join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Source lint passed for ${files.length} text file(s).\n`);
}
