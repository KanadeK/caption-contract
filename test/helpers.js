import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export async function withTempDirectory(callback) {
  const root = path.resolve(os.tmpdir());
  const directory = await mkdtemp(path.join(root, "caption-contract-test-"));
  try {
    return await callback(directory);
  } finally {
    const resolved = path.resolve(directory);
    if (!resolved.startsWith(`${root}${path.sep}`)) {
      throw new Error(`Refusing to clean unexpected test directory: ${resolved}`);
    }
    await rm(resolved, { recursive: true, force: true });
  }
}

export function testConfig(overrides = {}) {
  return {
    profile: "default",
    include: ["**/*.srt", "**/*.vtt"],
    exclude: [],
    failOn: "warning",
    maxWarnings: Infinity,
    thresholds: {
      maxCps: 20,
      maxCharsPerLine: 42,
      maxLines: 2,
      minDurationMs: 833,
      maxDurationMs: 7000,
      minGapMs: 80,
      minLineBalance: 0.25,
      ...(overrides.thresholds || {})
    },
    compare: {
      minCoverage: 0.8,
      maxTimingDriftMs: 500,
      maxCueCountDrift: 0.25,
      ...(overrides.compare || {})
    },
    rules: { ...(overrides.rules || {}) },
    languages: { ...(overrides.languages || {}) },
    ignore: [...(overrides.ignore || [])],
    ...Object.fromEntries(
      Object.entries(overrides).filter(([key]) => !["thresholds", "compare", "rules", "languages", "ignore"].includes(key))
    )
  };
}

export const HEALTHY_SRT = `1
00:00:01,000 --> 00:00:03,000
Hello from the test.

2
00:00:03,200 --> 00:00:05,200
This cue is readable.
`;
