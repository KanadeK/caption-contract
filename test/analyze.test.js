import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { analyzeDocument } from "../src/analyze.js";
import { parseSubtitle } from "../src/parser.js";
import { testConfig } from "./helpers.js";

function analyze(source, config = testConfig(), file = "captions.en.srt") {
  const absolute = path.resolve(file);
  return analyzeDocument(parseSubtitle(source, { file: absolute }), config, { cwd: process.cwd() });
}

test("healthy captions produce no findings", () => {
  const findings = analyze(`1
00:00:01,000 --> 00:00:03,000
Hello from this test.

2
00:00:03,200 --> 00:00:05,500
Everything remains readable.
`);
  assert.deepEqual(findings, []);
});

test("detects structural, timing, readability, and content failures", () => {
  const findings = analyze(`7
00:00:01,000 --> 00:00:01,200
This line is deliberately far too long to read in only two tenths of a second.\u0020\u0020

9
00:00:01,100 --> 00:00:09,500
<i>Repeated text
Repeated text
third line

10
00:00:10,000 --> 00:00:12,000
Same

11
00:00:12,010 --> 00:00:14,010
Same
`);
  const rules = new Set(findings.map((finding) => finding.ruleId));
  for (const expected of [
    "structure/non-sequential-index",
    "timing/duration-short",
    "readability/reading-speed",
    "readability/line-length",
    "content/trailing-whitespace",
    "timing/overlap",
    "timing/duration-long",
    "readability/line-count",
    "content/unbalanced-markup",
    "timing/min-gap",
    "content/duplicate-consecutive"
  ]) {
    assert.ok(rules.has(expected), `missing ${expected}`);
  }
});

test("detects non-positive duration and out-of-order cues", () => {
  const findings = analyze(`1
00:00:05,000 --> 00:00:05,000
Zero

2
00:00:04,000 --> 00:00:06,000
Backward
`);
  const rules = findings.map((finding) => finding.ruleId);
  assert.ok(rules.includes("timing/non-positive-duration"));
  assert.ok(rules.includes("timing/out-of-order"));
  assert.ok(rules.includes("timing/overlap"));
});

test("detects empty cues, control characters, and line imbalance", () => {
  const findings = analyze(`1
00:00:01,000 --> 00:00:03,000

2
00:00:03,200 --> 00:00:05,200
An intentionally long first line
x\u0007
`, testConfig({ thresholds: { minLineBalance: 0.5 } }));
  const rules = findings.map((finding) => finding.ruleId);
  assert.ok(rules.includes("content/empty"));
  assert.ok(rules.includes("content/control-character"));
  assert.ok(rules.includes("readability/line-balance"));
});

test("respects severity overrides, ignored findings, and language thresholds", () => {
  const config = testConfig({
    rules: { "readability/line-length": "error", "timing/min-gap": "off" },
    languages: { zh: { maxCharsPerLine: 4, maxCps: 50 } },
    ignore: [{ rule: "timing/duration-short", file: "*.zh.srt" }]
  });
  const findings = analyze(`1
00:00:01,000 --> 00:00:01,500
这是很长的一行
`, config, "sample.zh.srt");
  assert.equal(findings.find((item) => item.ruleId === "readability/line-length")?.severity, "error");
  assert.equal(findings.some((item) => item.ruleId === "timing/duration-short"), false);
});

test("converts parser diagnostics into stable findings", () => {
  const first = analyze("bad block\n", testConfig(), "bad.srt");
  const second = analyze("bad block\n", testConfig(), "bad.srt");
  assert.equal(first[0].ruleId, "parse/malformed-cue");
  assert.equal(first[0].fingerprint, second[0].fingerprint);
});

test("handles adversarial markup and trailing tabs without ambiguous regular expressions", () => {
  const findings = analyze(`1
00:00:01,000 --> 00:00:03,000
${"<".repeat(50_000)}>Readable

2
00:00:03,200 --> 00:00:05,200
<b>Still readable</b>\t
`);
  assert.ok(findings.some((finding) => finding.ruleId === "content/trailing-whitespace"));
  assert.equal(findings.some((finding) => finding.ruleId === "content/unbalanced-markup"), false);
});
