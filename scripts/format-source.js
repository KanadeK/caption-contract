import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ignored = new Set([".git", "artifacts", "coverage", "dist", "node_modules"]);
const textExtensions = new Set([
  ".js",
  ".json",
  ".md",
  ".srt",
  ".svg",
  ".vtt",
  ".yaml",
  ".yml"
]);
const textNames = new Set([
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
  ".npmrc",
  "LICENSE"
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
    } else if (
      entry.isFile() &&
      (textExtensions.has(path.extname(entry.name).toLowerCase()) || textNames.has(entry.name))
    ) {
      files.push(absolute);
    }
  }
}

await walk(root);
let changed = 0;
for (const file of files) {
  const source = await readFile(file, "utf8");
  const normalized = source
    .replace(/[ \t]+(?=\r?\n|$)/gu, "")
    .replace(/\r\n?/gu, "\n")
    .replace(/\n*$/u, "\n");
  if (normalized !== source) {
    await writeFile(file, normalized, "utf8");
    changed += 1;
  }
}

process.stdout.write(`Normalized ${changed} of ${files.length} source text file(s).\n`);
