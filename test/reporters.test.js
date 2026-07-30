import test from "node:test";
import assert from "node:assert/strict";
import {
  publicReport,
  renderHtml,
  renderJson,
  renderReport,
  renderSarif,
  renderStylish,
  toSarif
} from "../src/reporters/index.js";

function report(findings = []) {
  return {
    tool: { name: "caption-contract", version: "0.1.1" },
    command: "lint",
    generatedAt: "2026-01-01T00:00:00.000Z",
    files: ["captions/demo.srt"],
    summary: {
      error: findings.filter((item) => item.severity === "error").length,
      warning: findings.filter((item) => item.severity === "warning").length,
      info: findings.filter((item) => item.severity === "info").length,
      total: findings.length,
      suppressed: 2
    },
    findings,
    metadata: { title: "Demo <report>" }
  };
}

const FINDING = {
  ruleId: "timing/overlap",
  title: "Overlapping cues",
  severity: "error",
  severityRank: 2,
  message: "Cue overlaps by 50 ms.",
  suggestion: "Adjust the boundary.",
  file: "captions/demo.srt",
  absoluteFile: "/secret/demo.srt",
  line: 5,
  cueIndex: 2,
  startMs: 1000,
  endMs: 2000,
  metrics: { overlapMs: 50 },
  fingerprint: "abc123"
};

test("renders stylish pass and failure output", () => {
  assert.match(renderStylish(report()), /passed/);
  const output = renderStylish(report([FINDING]), { color: false });
  assert.match(output, /captions\/demo\.srt/);
  assert.match(output, /timing\/overlap/);
  assert.match(output, /1 error/);
});

test("renders public JSON without absolute paths or internal ranks", () => {
  const parsed = JSON.parse(renderJson(report([FINDING])));
  assert.equal(parsed.findings[0].absoluteFile, undefined);
  assert.equal(parsed.findings[0].severityRank, undefined);
  assert.equal(publicReport(report([FINDING])).schemaVersion, 1);
});

test("renders valid SARIF with fingerprints and locations", () => {
  const sarif = toSarif(report([FINDING]));
  assert.equal(sarif.version, "2.1.0");
  assert.equal(sarif.runs[0].results[0].ruleId, "timing/overlap");
  assert.equal(
    sarif.runs[0].results[0].partialFingerprints.captionContractFingerprint,
    "abc123"
  );
  assert.equal(JSON.parse(renderSarif(report([FINDING]))).runs.length, 1);
});

test("renders an escaped, standalone HTML report", () => {
  const html = renderHtml(report([FINDING]));
  assert.match(html, /^<!doctype html>/u);
  assert.match(html, /Demo &lt;report&gt;/u);
  assert.doesNotMatch(html, /\/secret\/demo/u);
  assert.match(renderHtml(report()), /No active findings/u);
});

test("routes known reporters and rejects unknown formats", () => {
  assert.match(renderReport(report(), "json"), /schemaVersion/u);
  assert.match(renderReport(report(), "sarif"), /2\.1\.0/u);
  assert.match(renderReport(report(), "html"), /<!doctype/u);
  assert.match(renderReport(report(), "stylish"), /passed/u);
  assert.throws(() => renderReport(report(), "xml"), /Unknown report format/);
});
