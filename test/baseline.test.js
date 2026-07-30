import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  applyBaseline,
  baselineDocument,
  readBaseline,
  writeBaseline
} from "../src/baseline.js";
import { withTempDirectory } from "./helpers.js";

const FINDINGS = [
  { fingerprint: "bbb", file: "b.srt", line: 2, severityRank: 1, ruleId: "b" },
  { fingerprint: "aaa", file: "a.srt", line: 1, severityRank: 2, ruleId: "a" },
  { fingerprint: "aaa", file: "a.srt", line: 1, severityRank: 2, ruleId: "a" }
];

test("creates a sorted and deduplicated baseline document", () => {
  const baseline = baselineDocument(FINDINGS, {
    cwd: "/work/project",
    generatedAt: "2026-01-01T00:00:00.000Z"
  });
  assert.equal(baseline.project, "project");
  assert.equal(baseline.findingCount, 2);
  assert.deepEqual(baseline.fingerprints, ["aaa", "bbb"]);
});

test("writes, reads, and applies a baseline", async () => {
  await withTempDirectory(async (directory) => {
    const result = await writeBaseline("baseline.json", FINDINGS, {
      cwd: directory,
      generatedAt: "2026-01-01T00:00:00.000Z"
    });
    assert.equal(result.output, path.join(directory, "baseline.json"));
    const baseline = await readBaseline("baseline.json", { cwd: directory });
    const applied = applyBaseline([
      { ...FINDINGS[0], fingerprint: "bbb" },
      { ...FINDINGS[1], fingerprint: "new" }
    ], baseline);
    assert.equal(applied.suppressed, 1);
    assert.equal(applied.findings[0].fingerprint, "new");
  });
});

test("rejects missing and malformed baselines", async () => {
  await withTempDirectory(async (directory) => {
    await assert.rejects(
      readBaseline("missing.json", { cwd: directory }),
      /Cannot read baseline/
    );
    await writeFile(path.join(directory, "bad.json"), JSON.stringify({
      schemaVersion: 2,
      fingerprints: []
    }));
    await assert.rejects(readBaseline("bad.json", { cwd: directory }), /Unsupported/);
  });
});
