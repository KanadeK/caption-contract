import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { compareDocuments } from "../src/compare.js";
import { parseSubtitle } from "../src/parser.js";
import { testConfig } from "./helpers.js";

function document(source, name) {
  return parseSubtitle(source, { file: path.resolve(name) });
}

const SOURCE = `1
00:00:01,000 --> 00:00:03,000
The plan costs $12.

2
00:00:04,000 --> 00:00:06,000
Save 50% today.
`;

test("aligned translated tracks pass comparison", () => {
  const target = `1
00:00:01,000 --> 00:00:03,000
方案价格为 12 美元。

2
00:00:04,000 --> 00:00:06,000
今天可节省 50%。
`;
  const findings = compareDocuments(
    document(SOURCE, "source.en.srt"),
    document(target, "target.zh.srt"),
    testConfig(),
    { cwd: process.cwd() }
  );
  assert.deepEqual(findings, []);
});

test("detects missing coverage, timing drift, numeric loss, count drift, and orphan cues", () => {
  const target = `1
00:00:01,700 --> 00:00:02,900
方案价格未知。

2
00:00:08,000 --> 00:00:09,000
孤立字幕。
`;
  const findings = compareDocuments(
    document(SOURCE, "source.en.srt"),
    document(target, "target.zh.srt"),
    testConfig({ compare: { maxCueCountDrift: 0.1 } }),
    { cwd: process.cwd() }
  );
  const rules = new Set(findings.map((finding) => finding.ruleId));
  assert.ok(rules.has("track/missing-coverage"));
  assert.ok(rules.has("track/timing-drift"));
  assert.ok(rules.has("track/numeric-token-loss"));
  assert.ok(rules.has("track/orphan-cue"));
});

test("detects cue-count drift when a source track has no cues", () => {
  const source = document("", "empty.en.srt");
  const target = document(`1
00:00:01,000 --> 00:00:02,000
Extra
`, "target.en.srt");
  const findings = compareDocuments(source, target, testConfig({
    compare: { maxCueCountDrift: 0 }
  }), { cwd: process.cwd() });
  assert.ok(findings.some((finding) => finding.ruleId === "track/cue-count-drift"));
});

test("rule configuration can disable comparison findings", () => {
  const target = document(`1
00:00:08,000 --> 00:00:09,000
Extra
`, "target.srt");
  const config = testConfig({
    rules: {
      "track/missing-coverage": "off",
      "track/cue-count-drift": "off",
      "track/orphan-cue": "off"
    }
  });
  assert.deepEqual(
    compareDocuments(document(SOURCE, "source.srt"), target, config, { cwd: process.cwd() }),
    []
  );
});
