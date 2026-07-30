import path from "node:path";

const SRT_TIMESTAMP = /^(\d{1,3}):([0-5]\d):([0-5]\d)([,.])(\d{3})$/u;
const VTT_TIMESTAMP = /^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/u;

function timestampToMs(value, format) {
  const match = (format === "srt" ? SRT_TIMESTAMP : VTT_TIMESTAMP).exec(value.trim());
  if (!match) {
    return undefined;
  }

  if (format === "srt") {
    return Number(match[1]) * 3_600_000 +
      Number(match[2]) * 60_000 +
      Number(match[3]) * 1000 +
      Number(match[5]);
  }

  return Number(match[1] || 0) * 3_600_000 +
    Number(match[2]) * 60_000 +
    Number(match[3]) * 1000 +
    Number(match[4]);
}

export function parseTimingLine(line, format) {
  const arrowIndex = line.indexOf("-->");
  if (arrowIndex === -1) {
    return undefined;
  }

  const left = line.slice(0, arrowIndex).trim();
  const rightWithSettings = line.slice(arrowIndex + 3).trim();
  const [right, ...settings] = rightWithSettings.split(/\s+/u);
  const startMs = timestampToMs(left, format);
  const endMs = timestampToMs(right, format);
  if (startMs === undefined || endMs === undefined) {
    return undefined;
  }

  return {
    startMs,
    endMs,
    settings: settings.join(" "),
    startRaw: left,
    endRaw: right
  };
}

function diagnostic(ruleId, line, message, extra = {}) {
  return { ruleId, line, message, ...extra };
}

function splitBlocks(lines, startAt = 0) {
  const blocks = [];
  let index = startAt;

  while (index < lines.length) {
    while (index < lines.length && lines[index].trim() === "") {
      index += 1;
    }
    if (index >= lines.length) {
      break;
    }

    const start = index;
    while (index < lines.length && lines[index].trim() !== "") {
      index += 1;
    }
    blocks.push({ start, lines: lines.slice(start, index) });
  }

  return blocks;
}

function parseSrt(lines, source, file) {
  const diagnostics = [];
  const cues = [];
  const blocks = [];

  for (const block of splitBlocks(lines)) {
    const timingOffset = block.lines.findIndex((line) => line.includes("-->"));
    if (timingOffset === -1) {
      diagnostics.push(diagnostic(
        "parse/malformed-cue",
        block.start + 1,
        "Cue block does not contain a timing line."
      ));
      continue;
    }

    let rawIndex;
    if (timingOffset === 0) {
      diagnostics.push(diagnostic(
        "structure/missing-index",
        block.start + 1,
        "SRT cue is missing its numeric index."
      ));
    } else {
      rawIndex = block.lines[0].trim();
      if (!/^\d+$/u.test(rawIndex)) {
        diagnostics.push(diagnostic(
          "structure/non-numeric-index",
          block.start + 1,
          `SRT cue index "${rawIndex}" is not numeric.`
        ));
      }
      if (timingOffset > 1) {
        diagnostics.push(diagnostic(
          "parse/malformed-cue",
          block.start + 2,
          "Unexpected content appears between the cue index and timing line."
        ));
      }
    }

    const timingLine = block.lines[timingOffset];
    const timing = parseTimingLine(timingLine, "srt");
    if (!timing) {
      diagnostics.push(diagnostic(
        "parse/invalid-timestamp",
        block.start + timingOffset + 1,
        `Invalid SRT timing line: ${timingLine}`
      ));
      continue;
    }

    const textLines = block.lines.slice(timingOffset + 1);
    const cue = {
      format: "srt",
      index: cues.length + 1,
      rawIndex,
      id: undefined,
      ...timing,
      textLines,
      text: textLines.join("\n"),
      line: block.start + timingOffset + 1,
      textLine: block.start + timingOffset + 2
    };
    cues.push(cue);
    blocks.push({ type: "cue", cue });
  }

  return {
    file,
    format: "srt",
    source,
    cues,
    blocks,
    header: [],
    diagnostics
  };
}

function findVttBodyStart(lines, diagnostics) {
  const firstContent = lines.findIndex((line) => line.trim() !== "");
  if (firstContent === -1 || !lines[firstContent].trimStart().startsWith("WEBVTT")) {
    diagnostics.push(diagnostic(
      "parse/missing-webvtt-header",
      Math.max(1, firstContent + 1),
      "WebVTT files must begin with a WEBVTT header."
    ));
    return 0;
  }

  let index = firstContent + 1;
  while (index < lines.length && lines[index].trim() !== "") {
    if (lines[index].includes("-->")) {
      diagnostics.push(diagnostic(
        "parse/malformed-cue",
        index + 1,
        "WebVTT header must be separated from the first cue by a blank line."
      ));
      return index;
    }
    index += 1;
  }
  return index;
}

function parseVtt(lines, source, file) {
  const diagnostics = [];
  const cues = [];
  const blocks = [];
  const bodyStart = findVttBodyStart(lines, diagnostics);
  const header = lines.slice(0, bodyStart).map((line) => line.trimEnd());

  for (const block of splitBlocks(lines, bodyStart)) {
    const first = block.lines[0].trimStart();
    if (/^(?:NOTE(?:\s|$)|STYLE$|REGION$)/u.test(first)) {
      blocks.push({ type: "raw", lines: block.lines.map((line) => line.trimEnd()) });
      continue;
    }

    const timingOffset = block.lines.findIndex((line) => line.includes("-->"));
    if (timingOffset === -1 || timingOffset > 1) {
      diagnostics.push(diagnostic(
        "parse/malformed-cue",
        block.start + 1,
        "WebVTT cue must contain a timing line, optionally preceded by one identifier."
      ));
      blocks.push({ type: "raw", lines: block.lines });
      continue;
    }

    const id = timingOffset === 1 ? block.lines[0].trimEnd() : undefined;
    const timingLine = block.lines[timingOffset];
    const timing = parseTimingLine(timingLine, "vtt");
    if (!timing) {
      diagnostics.push(diagnostic(
        "parse/invalid-timestamp",
        block.start + timingOffset + 1,
        `Invalid WebVTT timing line: ${timingLine}`
      ));
      blocks.push({ type: "raw", lines: block.lines });
      continue;
    }

    const textLines = block.lines.slice(timingOffset + 1);
    const cue = {
      format: "vtt",
      index: cues.length + 1,
      rawIndex: undefined,
      id,
      ...timing,
      textLines,
      text: textLines.join("\n"),
      line: block.start + timingOffset + 1,
      textLine: block.start + timingOffset + 2
    };
    cues.push(cue);
    blocks.push({ type: "cue", cue });
  }

  return {
    file,
    format: "vtt",
    source,
    cues,
    blocks,
    header,
    diagnostics
  };
}

export function detectFormat(source, file = "") {
  if (/\.vtt$/iu.test(file) || source.replace(/^\uFEFF/u, "").trimStart().startsWith("WEBVTT")) {
    return "vtt";
  }
  if (/\.srt$/iu.test(file)) {
    return "srt";
  }
  return undefined;
}

export function parseSubtitle(source, options = {}) {
  if (typeof source !== "string") {
    throw new TypeError("Subtitle source must be a string.");
  }

  const file = options.file || "<memory>";
  const clean = source.replace(/^\uFEFF/u, "");
  const lines = clean.replace(/\r\n?/gu, "\n").split("\n");
  const format = options.format || detectFormat(clean, file);
  if (!format) {
    throw new Error(`Cannot detect subtitle format for ${path.basename(file)}.`);
  }

  return format === "vtt"
    ? parseVtt(lines, clean, file)
    : parseSrt(lines, clean, file);
}
