import path from "node:path";
import { createFinding } from "./analyze.js";
import { relativePath, sortFindings, visibleText } from "./util.js";

function intersectionMs(left, right) {
  return Math.max(0, Math.min(left.endMs, right.endMs) - Math.max(left.startMs, right.startMs));
}

function overlapUnionMs(source, targets) {
  const intervals = targets
    .map((target) => [
      Math.max(source.startMs, target.startMs),
      Math.min(source.endMs, target.endMs)
    ])
    .filter(([start, end]) => end > start)
    .sort((left, right) => left[0] - right[0]);

  let total = 0;
  let current;
  for (const interval of intervals) {
    if (!current || interval[0] > current[1]) {
      total += interval[1] - interval[0];
      current = [...interval];
    } else if (interval[1] > current[1]) {
      total += interval[1] - current[1];
      current[1] = interval[1];
    }
  }
  return total;
}

function numericTokens(text) {
  const matches = visibleText(text).match(
    /https?:\/\/[^\s]+|(?:[$€£¥]\s*)?\d+(?:[.,]\d+)*(?:%|[a-z]+)?/giu
  ) || [];
  return matches.map((value) => {
    const compact = value.toLowerCase().replace(/\s+/gu, "");
    if (compact.startsWith("http")) {
      return compact.replace(/[.,;!?]+$/gu, "");
    }
    const number = compact.match(/\d+(?:[.,]\d+)*/u)?.[0]?.replace(",", ".");
    return `${number || compact}${compact.includes("%") ? "%" : ""}`;
  });
}

function normalizeTargetTokens(text) {
  return new Set(numericTokens(text));
}

function push(findings, ruleId, data, context) {
  const finding = createFinding(ruleId, data, context);
  if (finding) {
    findings.push(finding);
  }
}

export function compareDocuments(sourceDocument, targetDocument, config, options = {}) {
  const cwd = path.resolve(options.cwd || process.cwd());
  const absoluteFile = path.resolve(targetDocument.file);
  const file = relativePath(cwd, absoluteFile);
  const sourceFile = relativePath(cwd, path.resolve(sourceDocument.file));
  const context = { config, file, absoluteFile };
  const findings = [];
  const { minCoverage, maxTimingDriftMs, maxCueCountDrift } = config.compare;

  const countBase = Math.max(1, sourceDocument.cues.length);
  const cueCountDrift = Math.abs(targetDocument.cues.length - sourceDocument.cues.length) / countBase;
  if (cueCountDrift > maxCueCountDrift) {
    push(findings, "track/cue-count-drift", {
      line: 1,
      message: `${file} has ${targetDocument.cues.length} cues while ${sourceFile} has ` +
        `${sourceDocument.cues.length} (${(cueCountDrift * 100).toFixed(1)}% drift).`,
      metrics: {
        sourceCues: sourceDocument.cues.length,
        targetCues: targetDocument.cues.length,
        drift: Number(cueCountDrift.toFixed(3)),
        maximumDrift: maxCueCountDrift
      },
      stableKey: `count:${sourceFile}`
    }, context);
  }

  for (const sourceCue of sourceDocument.cues) {
    const aligned = targetDocument.cues.filter((targetCue) => intersectionMs(sourceCue, targetCue) > 0);
    const duration = Math.max(1, sourceCue.endMs - sourceCue.startMs);
    const coverage = overlapUnionMs(sourceCue, aligned) / duration;
    const stableKey = `${sourceFile}:${sourceCue.startMs}:${sourceCue.endMs}`;

    if (coverage < minCoverage) {
      push(findings, "track/missing-coverage", {
        line: aligned[0]?.line || 1,
        cueIndex: sourceCue.index,
        startMs: sourceCue.startMs,
        endMs: sourceCue.endMs,
        message: `Source cue ${sourceCue.index} is ${(coverage * 100).toFixed(1)}% covered by ${file}; ` +
          `minimum is ${(minCoverage * 100).toFixed(0)}%.`,
        metrics: { coverage: Number(coverage.toFixed(3)), minimumCoverage: minCoverage },
        stableKey
      }, context);
    }
    if (aligned.length === 0) {
      continue;
    }

    const first = aligned.reduce((best, cue) => cue.startMs < best.startMs ? cue : best);
    const last = aligned.reduce((best, cue) => cue.endMs > best.endMs ? cue : best);
    const driftMs = Math.max(
      Math.abs(first.startMs - sourceCue.startMs),
      Math.abs(last.endMs - sourceCue.endMs)
    );
    if (driftMs > maxTimingDriftMs) {
      push(findings, "track/timing-drift", {
        line: first.line,
        cueIndex: sourceCue.index,
        startMs: sourceCue.startMs,
        endMs: sourceCue.endMs,
        message: `Aligned boundary for source cue ${sourceCue.index} drifts by ${driftMs} ms; ` +
          `maximum is ${maxTimingDriftMs} ms.`,
        metrics: { driftMs, maximumDriftMs: maxTimingDriftMs },
        stableKey
      }, context);
    }

    const sourceTokens = numericTokens(sourceCue.text);
    if (sourceTokens.length > 0) {
      const targetTokens = normalizeTargetTokens(aligned.map((cue) => cue.text).join(" "));
      const missing = sourceTokens.filter((token) => {
        return !targetTokens.has(token);
      });
      if (missing.length > 0) {
        push(findings, "track/numeric-token-loss", {
          line: first.line,
          cueIndex: sourceCue.index,
          startMs: sourceCue.startMs,
          endMs: sourceCue.endMs,
          message: `Aligned target text is missing: ${missing.join(", ")}.`,
          metrics: { missing },
          stableKey: `${stableKey}:${missing.join("|")}`
        }, context);
      }
    }
  }

  for (const targetCue of targetDocument.cues) {
    const overlapsSource = sourceDocument.cues.some((sourceCue) => intersectionMs(sourceCue, targetCue) > 0);
    if (!overlapsSource) {
      push(findings, "track/orphan-cue", {
        line: targetCue.line,
        cueIndex: targetCue.index,
        startMs: targetCue.startMs,
        endMs: targetCue.endMs,
        message: `Target cue ${targetCue.index} has no temporal overlap with ${sourceFile}.`,
        stableKey: `${sourceFile}:${targetCue.startMs}:${targetCue.endMs}`
      }, context);
    }
  }

  return sortFindings(findings);
}
