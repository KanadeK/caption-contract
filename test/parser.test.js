import test from "node:test";
import assert from "node:assert/strict";
import {
  detectFormat,
  parseSubtitle,
  parseTimingLine
} from "../src/parser.js";

test("parses SRT cues, indices, and source lines", () => {
  const document = parseSubtitle(`1
00:00:01,250 --> 00:00:03,500
Hello
world

2
00:00:04,000 --> 00:00:05,000
Again
`, { file: "sample.srt" });
  assert.equal(document.format, "srt");
  assert.equal(document.cues.length, 2);
  assert.deepEqual(
    { start: document.cues[0].startMs, end: document.cues[0].endMs },
    { start: 1250, end: 3500 }
  );
  assert.equal(document.cues[0].textLine, 3);
  assert.equal(document.cues[0].text, "Hello\nworld");
});

test("normalizes UTF-8 BOM and CRLF input", () => {
  const document = parseSubtitle(
    "\uFEFF1\r\n00:00:00,000 --> 00:00:01,000\r\nHello\r\n",
    { file: "bom.srt" }
  );
  assert.equal(document.cues[0].text, "Hello");
  assert.equal(document.diagnostics.length, 0);
});

test("reports a missing SRT index without losing the cue", () => {
  const document = parseSubtitle(
    "00:00:00,000 --> 00:00:01,000\nHello\n",
    { file: "missing.srt" }
  );
  assert.equal(document.cues.length, 1);
  assert.equal(document.diagnostics[0].ruleId, "structure/missing-index");
});

test("reports non-numeric and unexpected SRT index content", () => {
  const document = parseSubtitle(
    "first\nextra\n00:00:00,000 --> 00:00:01,000\nHello\n",
    { file: "index.srt" }
  );
  assert.deepEqual(
    document.diagnostics.map((item) => item.ruleId),
    ["structure/non-numeric-index", "parse/malformed-cue"]
  );
});

test("reports blocks without a timing line", () => {
  const document = parseSubtitle("1\nHello only\n", { file: "bad.srt" });
  assert.equal(document.cues.length, 0);
  assert.equal(document.diagnostics[0].ruleId, "parse/malformed-cue");
});

test("reports invalid SRT timestamps", () => {
  const document = parseSubtitle(
    "1\n00:99:00,000 --> 00:00:01,000\nHello\n",
    { file: "bad-time.srt" }
  );
  assert.equal(document.cues.length, 0);
  assert.equal(document.diagnostics[0].ruleId, "parse/invalid-timestamp");
});

test("parses WebVTT identifiers, settings, header metadata, and notes", () => {
  const document = parseSubtitle(`WEBVTT
Language: en

intro
00:01.000 --> 00:03.500 align:middle line:90%
Hello

NOTE keep this
and this

00:04.000 --> 00:05.000
Again
`, { file: "sample.vtt" });
  assert.equal(document.format, "vtt");
  assert.equal(document.cues.length, 2);
  assert.equal(document.cues[0].id, "intro");
  assert.equal(document.cues[0].settings, "align:middle line:90%");
  assert.equal(document.cues[0].startMs, 1000);
  assert.equal(document.blocks[1].type, "raw");
  assert.deepEqual(document.header, ["WEBVTT", "Language: en"]);
});

test("reports a missing WebVTT header", () => {
  const document = parseSubtitle(
    "00:00.000 --> 00:01.000\nHello\n",
    { file: "missing.vtt" }
  );
  assert.equal(document.diagnostics[0].ruleId, "parse/missing-webvtt-header");
  assert.equal(document.cues.length, 1);
});

test("reports a missing blank line after the WebVTT header", () => {
  const document = parseSubtitle(
    "WEBVTT\n00:00.000 --> 00:01.000\nHello\n",
    { file: "joined.vtt" }
  );
  assert.equal(document.diagnostics[0].ruleId, "parse/malformed-cue");
  assert.equal(document.cues.length, 1);
});

test("reports malformed WebVTT cue blocks", () => {
  const document = parseSubtitle(
    "WEBVTT\n\none\ntwo\n00:00.000 --> 00:01.000\nHello\n",
    { file: "bad.vtt" }
  );
  assert.equal(document.diagnostics[0].ruleId, "parse/malformed-cue");
  assert.equal(document.blocks[0].type, "raw");
});

test("reports invalid WebVTT timestamps", () => {
  const document = parseSubtitle(
    "WEBVTT\n\n00:90.000 --> 00:01.000\nHello\n",
    { file: "bad.vtt" }
  );
  assert.equal(document.diagnostics[0].ruleId, "parse/invalid-timestamp");
});

test("detects formats from extension or header", () => {
  assert.equal(detectFormat("", "captions.SRT"), "srt");
  assert.equal(detectFormat("WEBVTT\n", "captions.txt"), "vtt");
  assert.equal(detectFormat("", "captions.txt"), undefined);
});

test("parses timing lines directly", () => {
  assert.deepEqual(parseTimingLine("00:00:01,000 --> 00:00:02,250", "srt"), {
    startMs: 1000,
    endMs: 2250,
    settings: "",
    startRaw: "00:00:01,000",
    endRaw: "00:00:02,250"
  });
  assert.equal(parseTimingLine("not a timing line", "srt"), undefined);
});

test("rejects unknown formats and non-string sources", () => {
  assert.throws(() => parseSubtitle("", { file: "unknown.txt" }), /Cannot detect/);
  assert.throws(() => parseSubtitle(42, { file: "bad.srt" }), TypeError);
});
