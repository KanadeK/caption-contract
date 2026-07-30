import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseSubtitle } from "./parser.js";
import { RULE_DEFINITIONS } from "./rules.js";
import {
  fingerprint,
  graphemeLength,
  inferLanguage,
  matchesGlob,
  relativePath,
  SEVERITY_RANK,
  sortFindings,
  visibleText
} from "./util.js";
import { thresholdsForLanguage } from "./config.js";

function markupIsBalanced(text) {
  const supported = new Set(["b", "c", "i", "lang", "u", "v"]);
  const stack = [];
  let cursor = 0;
  while (cursor < text.length) {
    const start = text.indexOf("<", cursor);
    if (start === -1) {
      break;
    }
    const end = text.indexOf(">", start + 1);
    if (end === -1) {
      break;
    }
    const tag = text.slice(start + 1, end);
    const closing = tag.startsWith("/");
    let nameEnd = closing ? 1 : 0;
    while (nameEnd < tag.length) {
      const code = tag.charCodeAt(nameEnd);
      const isAsciiLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
      if (!isAsciiLetter) {
        break;
      }
      nameEnd += 1;
    }
    const name = tag.slice(closing ? 1 : 0, nameEnd).toLowerCase();
    cursor = end + 1;
    if (!supported.has(name)) {
      continue;
    }
    if (closing) {
      if (stack.pop() !== name) {
        return false;
      }
    } else {
      stack.push(name);
    }
  }
  return stack.length === 0;
}

function ignored(config, ruleId, file) {
  return config.ignore.some((entry) => {
    return (entry.rule === ruleId || entry.rule === "*") &&
      (!entry.file || matchesGlob(file, entry.file));
  });
}

export function createFinding(ruleId, data, context) {
  const definition = RULE_DEFINITIONS[ruleId];
  if (!definition) {
    throw new Error(`Unknown rule: ${ruleId}`);
  }
  const severity = context.config.rules[ruleId] || definition.defaultSeverity;
  if (severity === "off" || ignored(context.config, ruleId, context.file)) {
    return undefined;
  }
  const stableKey = data.stableKey ?? `${data.line ?? 0}:${data.cueIndex ?? 0}`;
  return {
    ruleId,
    title: definition.title,
    severity,
    severityRank: SEVERITY_RANK[severity],
    message: data.message,
    suggestion: data.suggestion || definition.fix,
    file: context.file,
    absoluteFile: context.absoluteFile,
    line: data.line,
    cueIndex: data.cueIndex,
    startMs: data.startMs,
    endMs: data.endMs,
    metrics: data.metrics,
    fingerprint: fingerprint([ruleId, context.file, stableKey])
  };
}

function pushFinding(findings, ruleId, data, context) {
  const finding = createFinding(ruleId, data, context);
  if (finding) {
    findings.push(finding);
  }
}

export function analyzeDocument(document, config, options = {}) {
  const cwd = path.resolve(options.cwd || process.cwd());
  const absoluteFile = path.resolve(document.file);
  const file = relativePath(cwd, absoluteFile);
  const language = options.language || inferLanguage(file);
  const thresholds = thresholdsForLanguage(config, language);
  const context = { config, file, absoluteFile };
  const findings = [];

  for (const item of document.diagnostics) {
    pushFinding(findings, item.ruleId, {
      line: item.line,
      message: item.message,
      stableKey: `${item.line}:${item.ruleId}`
    }, context);
  }

  let previous;
  for (const cue of document.cues) {
    const durationMs = cue.endMs - cue.startMs;
    const text = visibleText(cue.text);
    const cueKey = `${cue.startMs}:${cue.endMs}:${text.toLowerCase()}`;
    const base = {
      line: cue.line,
      cueIndex: cue.index,
      startMs: cue.startMs,
      endMs: cue.endMs,
      stableKey: cueKey
    };

    if (document.format === "srt" && cue.rawIndex !== undefined &&
        Number(cue.rawIndex) !== cue.index) {
      pushFinding(findings, "structure/non-sequential-index", {
        ...base,
        line: Math.max(1, cue.line - 1),
        message: `Expected SRT index ${cue.index}, found ${cue.rawIndex}.`
      }, context);
    }
    if (durationMs <= 0) {
      pushFinding(findings, "timing/non-positive-duration", {
        ...base,
        message: `Cue ends at ${cue.endMs} ms but starts at ${cue.startMs} ms.`,
        metrics: { durationMs }
      }, context);
    } else {
      if (durationMs < thresholds.minDurationMs) {
        pushFinding(findings, "timing/duration-short", {
          ...base,
          message: `Cue duration ${durationMs} ms is below ${thresholds.minDurationMs} ms.`,
          metrics: { durationMs, minimumMs: thresholds.minDurationMs }
        }, context);
      }
      if (durationMs > thresholds.maxDurationMs) {
        pushFinding(findings, "timing/duration-long", {
          ...base,
          message: `Cue duration ${durationMs} ms exceeds ${thresholds.maxDurationMs} ms.`,
          metrics: { durationMs, maximumMs: thresholds.maxDurationMs }
        }, context);
      }
      const characterCount = graphemeLength(text, language);
      const cps = characterCount / (durationMs / 1000);
      if (cps > thresholds.maxCps) {
        pushFinding(findings, "readability/reading-speed", {
          ...base,
          message: `Reading speed ${cps.toFixed(1)} CPS exceeds ${thresholds.maxCps} CPS.`,
          metrics: { cps: Number(cps.toFixed(2)), maximumCps: thresholds.maxCps, characterCount }
        }, context);
      }
    }

    if (!text) {
      pushFinding(findings, "content/empty", {
        ...base,
        line: cue.textLine,
        message: "Cue has no visible text."
      }, context);
    }
    if (cue.textLines.length > thresholds.maxLines) {
      pushFinding(findings, "readability/line-count", {
        ...base,
        line: cue.textLine,
        message: `Cue has ${cue.textLines.length} lines; maximum is ${thresholds.maxLines}.`,
        metrics: { lines: cue.textLines.length, maximumLines: thresholds.maxLines }
      }, context);
    }

    const lineLengths = cue.textLines.map((line) => graphemeLength(visibleText(line), language));
    lineLengths.forEach((length, index) => {
      if (length > thresholds.maxCharsPerLine) {
        pushFinding(findings, "readability/line-length", {
          ...base,
          line: cue.textLine + index,
          stableKey: `${cueKey}:line:${index}`,
          message: `Line has ${length} graphemes; maximum is ${thresholds.maxCharsPerLine}.`,
          metrics: { length, maximumLength: thresholds.maxCharsPerLine }
        }, context);
      }
    });
    if (lineLengths.length === 2 && Math.max(...lineLengths) > 0) {
      const balance = Math.min(...lineLengths) / Math.max(...lineLengths);
      if (balance < thresholds.minLineBalance) {
        pushFinding(findings, "readability/line-balance", {
          ...base,
          line: cue.textLine,
          message: `Line balance ${balance.toFixed(2)} is below ${thresholds.minLineBalance}.`,
          metrics: { balance: Number(balance.toFixed(3)), minimumBalance: thresholds.minLineBalance }
        }, context);
      }
    }
    cue.textLines.forEach((line, index) => {
      if (line.endsWith(" ") || line.endsWith("\t")) {
        pushFinding(findings, "content/trailing-whitespace", {
          ...base,
          line: cue.textLine + index,
          stableKey: `${cueKey}:whitespace:${index}`,
          message: "Caption line has trailing whitespace."
        }, context);
      }
    });
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(cue.text)) {
      pushFinding(findings, "content/control-character", {
        ...base,
        line: cue.textLine,
        message: "Caption text contains a non-printing control character."
      }, context);
    }
    if (!markupIsBalanced(cue.text)) {
      pushFinding(findings, "content/unbalanced-markup", {
        ...base,
        line: cue.textLine,
        message: "Inline caption markup is not balanced."
      }, context);
    }

    if (previous) {
      const previousText = visibleText(previous.text).toLocaleLowerCase(language);
      if (cue.startMs < previous.startMs) {
        pushFinding(findings, "timing/out-of-order", {
          ...base,
          message: `Cue starts before cue ${previous.index}.`
        }, context);
      }
      const gapMs = cue.startMs - previous.endMs;
      if (gapMs < 0) {
        pushFinding(findings, "timing/overlap", {
          ...base,
          message: `Cue overlaps cue ${previous.index} by ${Math.abs(gapMs)} ms.`,
          metrics: { overlapMs: Math.abs(gapMs) }
        }, context);
      } else if (gapMs < thresholds.minGapMs) {
        pushFinding(findings, "timing/min-gap", {
          ...base,
          message: `Gap after cue ${previous.index} is ${gapMs} ms; minimum is ${thresholds.minGapMs} ms.`,
          metrics: { gapMs, minimumGapMs: thresholds.minGapMs }
        }, context);
      }
      if (text && text.toLocaleLowerCase(language) === previousText) {
        pushFinding(findings, "content/duplicate-consecutive", {
          ...base,
          line: cue.textLine,
          message: `Cue repeats the visible text from cue ${previous.index}.`
        }, context);
      }
    }
    previous = cue;
  }

  return sortFindings(findings);
}

export async function analyzeFiles(files, config, options = {}) {
  const documents = [];
  const findings = [];
  for (const file of files) {
    const source = await readFile(file, "utf8");
    const document = parseSubtitle(source, { file });
    documents.push(document);
    findings.push(...analyzeDocument(document, config, options));
  }
  return { documents, findings: sortFindings(findings) };
}
