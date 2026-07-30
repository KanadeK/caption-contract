import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  escapeHtml,
  escapeWorkflowCommand,
  fingerprint,
  formatTimestamp,
  globToRegExp,
  graphemeLength,
  inferLanguage,
  isSubtitleFile,
  matchesGlob,
  normalizePath,
  relativePath,
  sha256,
  shouldFail,
  sortFindings,
  stripMarkup,
  summarizeFindings,
  visibleText
} from "../src/util.js";

test("normalizes and matches paths and subtitle extensions", () => {
  assert.equal(normalizePath("one\\two\\file.srt"), "one/two/file.srt");
  assert.equal(relativePath(process.cwd(), path.join(process.cwd(), "a", "b.srt")), "a/b.srt");
  assert.equal(isSubtitleFile("CAPTION.VTT"), true);
  assert.equal(isSubtitleFile("caption.txt"), false);
  assert.equal(matchesGlob("captions/en/demo.srt", "captions/**/*.srt"), true);
  assert.equal(matchesGlob("captions/demo.vtt", "**/*.srt"), false);
  assert.equal(globToRegExp("a/?/x.*").test("a/b/x.srt"), true);
});

test("measures visible graphemes and infers languages", () => {
  assert.equal(stripMarkup("<i>Hello</i> &amp; {\\an8}world"), "Hello x world");
  assert.equal(stripMarkup("<<script>alert(1)</script>"), "alert(1)");
  assert.equal(stripMarkup(`${"<".repeat(50_000)}>safe`), "safe");
  assert.equal(stripMarkup("literal < remains"), "literal < remains");
  assert.equal(visibleText("<i>Hello</i>\n world"), "Hello world");
  assert.equal(graphemeLength("你好", "zh"), 2);
  assert.equal(inferLanguage("episode.zh-Hans.srt"), "zh-hans");
  assert.equal(inferLanguage("episode-en.srt"), "en");
  assert.equal(inferLanguage("episode.final.srt"), undefined);
});

test("formats timestamps and stable hashes", () => {
  assert.equal(formatTimestamp(3_661_007, ","), "01:01:01,007");
  assert.equal(formatTimestamp(-1), "00:00:00.000");
  assert.equal(sha256("same"), sha256("same"));
  assert.equal(fingerprint(["a", 1]), fingerprint(["a", 1]));
  assert.notEqual(fingerprint(["a", 1]), fingerprint(["a", 2]));
});

test("sorts, summarizes, and gates findings", () => {
  const findings = [
    { file: "b", line: 1, severity: "warning", severityRank: 1, ruleId: "b" },
    { file: "a", line: 2, severity: "error", severityRank: 2, ruleId: "a" },
    { file: "a", line: 3, severity: "info", severityRank: 0, ruleId: "c" }
  ];
  assert.equal(sortFindings(findings)[0].ruleId, "a");
  assert.deepEqual(summarizeFindings(findings, 2), {
    error: 1,
    warning: 1,
    info: 1,
    total: 3,
    suppressed: 2
  });
  assert.equal(shouldFail(findings, "error"), true);
  assert.equal(shouldFail(findings.slice(0, 1), "error"), false);
  assert.equal(shouldFail(findings.slice(0, 1), "none"), false);
  assert.equal(shouldFail(findings.slice(0, 1), "error", 0), true);
});

test("escapes HTML and GitHub workflow command data", () => {
  assert.equal(escapeHtml('<a x="y">&'), "&lt;a x=&quot;y&quot;&gt;&amp;");
  assert.equal(escapeWorkflowCommand("a:b,c%\n"), "a%3Ab%2Cc%25%0A");
});
