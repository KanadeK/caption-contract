import { formatTimestamp } from "./util.js";

function cleanTextLines(lines) {
  return lines.map((line) => line.trimEnd());
}

function serializeSrt(document) {
  return `${document.cues.map((cue, index) => {
    const text = cleanTextLines(cue.textLines).join("\n");
    return `${index + 1}\n${formatTimestamp(cue.startMs, ",")} --> ` +
      `${formatTimestamp(cue.endMs, ",")}\n${text}`;
  }).join("\n\n")}\n`;
}

function serializeVtt(document) {
  const header = document.header.length > 0
    ? document.header.map((line) => line.trimEnd())
    : ["WEBVTT"];
  const serializedBlocks = document.blocks.map((block) => {
    if (block.type === "raw") {
      return block.lines.map((line) => line.trimEnd()).join("\n");
    }
    const { cue } = block;
    const identifier = cue.id ? `${cue.id.trimEnd()}\n` : "";
    const settings = cue.settings ? ` ${cue.settings.trim()}` : "";
    const text = cleanTextLines(cue.textLines).join("\n");
    return `${identifier}${formatTimestamp(cue.startMs)} --> ${formatTimestamp(cue.endMs)}` +
      `${settings}\n${text}`;
  });
  return `${header.join("\n")}\n\n${serializedBlocks.join("\n\n")}\n`;
}

export function formatDocument(document) {
  const fatal = document.diagnostics.filter((item) => item.ruleId.startsWith("parse/"));
  if (fatal.length > 0) {
    throw new Error(
      `Refusing to format ${document.file}: fix ${fatal.length} parse diagnostic(s) first.`
    );
  }
  return document.format === "vtt" ? serializeVtt(document) : serializeSrt(document);
}

export function needsFormatting(document) {
  const current = document.source.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n");
  return formatDocument(document) !== current;
}
