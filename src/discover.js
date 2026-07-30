import { lstat, readdir } from "node:fs/promises";
import path from "node:path";
import { isSubtitleFile, matchesGlob, normalizePath, relativePath } from "./util.js";

const ALWAYS_EXCLUDED_DIRECTORIES = new Set([".git", "node_modules", "dist", "artifacts"]);

async function walk(directory, files) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue;
    }
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ALWAYS_EXCLUDED_DIRECTORIES.has(entry.name)) {
        await walk(absolute, files);
      }
    } else if (entry.isFile() && isSubtitleFile(entry.name)) {
      files.push(absolute);
    }
  }
}

function hasWildcard(input) {
  return /[*?]/u.test(input);
}

function excluded(file, cwd, patterns) {
  const relative = relativePath(cwd, file);
  return patterns.some((pattern) => matchesGlob(relative, pattern));
}

export async function discoverFiles(inputs = [], options = {}) {
  const cwd = path.resolve(options.cwd || process.cwd());
  const exclude = options.exclude || [];
  const selectedInputs = inputs.length > 0 ? inputs : (options.include || ["."]);
  const found = new Set();

  for (const input of selectedInputs) {
    if (hasWildcard(input)) {
      const candidates = [];
      await walk(cwd, candidates);
      const pattern = normalizePath(input).replace(/^\.\//u, "");
      for (const candidate of candidates) {
        if (matchesGlob(relativePath(cwd, candidate), pattern)) {
          found.add(candidate);
        }
      }
      continue;
    }

    const absolute = path.resolve(cwd, input);
    let stats;
    try {
      stats = await lstat(absolute);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(`Input path does not exist: ${input}`);
      }
      throw error;
    }
    if (stats.isSymbolicLink()) {
      continue;
    }
    if (stats.isDirectory()) {
      const candidates = [];
      await walk(absolute, candidates);
      for (const candidate of candidates) {
        found.add(candidate);
      }
    } else if (stats.isFile()) {
      if (!isSubtitleFile(absolute)) {
        throw new Error(`Unsupported subtitle extension: ${input}`);
      }
      found.add(absolute);
    }
  }

  return [...found]
    .filter((file) => !excluded(file, cwd, exclude))
    .sort((left, right) => left.localeCompare(right));
}
