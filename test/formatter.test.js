import test from "node:test";
import assert from "node:assert/strict";
import { formatDocument, needsFormatting } from "../src/formatter.js";
import { parseSubtitle } from "../src/parser.js";

test("canonicalizes SRT indices, separators, whitespace, and line endings", () => {
  const source = "\uFEFF8\r\n00:00:01.000 --> 00:00:02.000\r\nHello  \r\n";
  const document = parseSubtitle(source, { file: "sample.srt" });
  assert.equal(needsFormatting(document), true);
  assert.equal(
    formatDocument(document),
    "1\n00:00:01,000 --> 00:00:02,000\nHello\n"
  );
});

test("preserves WebVTT metadata, identifiers, settings, and notes", () => {
  const source = `WEBVTT
Language: en

intro
00:01.000 --> 00:02.000 align:middle
Hello\u0020\u0020

NOTE retained
second line
`;
  const formatted = formatDocument(parseSubtitle(source, { file: "sample.vtt" }));
  assert.match(formatted, /^WEBVTT\nLanguage: en\n\nintro\n/u);
  assert.match(formatted, /00:00:01\.000 --> 00:00:02\.000 align:middle/u);
  assert.match(formatted, /NOTE retained\nsecond line/u);
  assert.doesNotMatch(formatted, /Hello  /u);
});

test("refuses to format documents with parse diagnostics", () => {
  const document = parseSubtitle("bad block\n", { file: "bad.srt" });
  assert.throws(() => formatDocument(document), /Refusing to format/);
});

test("recognizes already canonical SRT input", () => {
  const source = "1\n00:00:01,000 --> 00:00:02,000\nHello\n";
  assert.equal(needsFormatting(parseSubtitle(source, { file: "ok.srt" })), false);
});
