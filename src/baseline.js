import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { sortFindings } from "./util.js";

export function baselineDocument(findings, options = {}) {
  const fingerprints = [...new Set(findings.map((finding) => finding.fingerprint))].sort();
  return {
    schemaVersion: 1,
    project: options.project || path.basename(options.cwd || process.cwd()),
    generatedAt: options.generatedAt || new Date().toISOString(),
    findingCount: fingerprints.length,
    fingerprints
  };
}

export async function writeBaseline(file, findings, options = {}) {
  const output = path.resolve(options.cwd || process.cwd(), file);
  const document = baselineDocument(findings, options);
  await writeFile(output, `${JSON.stringify(document, null, 2)}\n`, "utf8");
  return { output, document };
}

export async function readBaseline(file, options = {}) {
  const input = path.resolve(options.cwd || process.cwd(), file);
  let parsed;
  try {
    parsed = JSON.parse(await readFile(input, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read baseline ${input}: ${error.message}`);
  }
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.fingerprints) ||
      parsed.fingerprints.some((value) => typeof value !== "string")) {
    throw new Error(`Unsupported or malformed baseline: ${input}`);
  }
  return parsed;
}

export function applyBaseline(findings, baseline) {
  const accepted = new Set(baseline?.fingerprints || []);
  const active = [];
  let suppressed = 0;
  for (const finding of findings) {
    if (accepted.has(finding.fingerprint)) {
      suppressed += 1;
    } else {
      active.push(finding);
    }
  }
  return { findings: sortFindings(active), suppressed };
}
