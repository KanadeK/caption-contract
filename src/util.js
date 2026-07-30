import { createHash } from "node:crypto";
import path from "node:path";

export const SEVERITY_RANK = Object.freeze({
  off: -1,
  info: 0,
  warning: 1,
  error: 2,
  none: 99
});

export function normalizePath(value) {
  return value.replaceAll("\\", "/");
}

export function relativePath(cwd, file) {
  const relative = path.relative(cwd, file);
  return normalizePath(relative || path.basename(file));
}

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function fingerprint(parts) {
  return sha256(parts.map((part) => String(part ?? "")).join("\u241f")).slice(0, 20);
}

function removeDelimited(value, opening, closing) {
  const chunks = [];
  let cursor = 0;
  while (cursor < value.length) {
    const start = value.indexOf(opening, cursor);
    if (start === -1) {
      break;
    }
    const end = value.indexOf(closing, start + opening.length);
    if (end === -1) {
      break;
    }
    chunks.push(value.slice(cursor, start));
    cursor = end + closing.length;
  }
  chunks.push(value.slice(cursor));
  return chunks.join("");
}

export function stripMarkup(value) {
  return removeDelimited(removeDelimited(value, "<", ">"), "{\\", "}")
    .replace(/&nbsp;/giu, " ")
    .replace(/&(?:amp|lt|gt|quot|apos);/giu, "x");
}

export function graphemeLength(value, language) {
  const clean = stripMarkup(value);
  try {
    return [...new Intl.Segmenter(language || "und", { granularity: "grapheme" }).segment(clean)]
      .length;
  } catch {
    return [...clean].length;
  }
}

export function visibleText(value) {
  return stripMarkup(value).replace(/\s+/gu, " ").trim();
}

export function inferLanguage(file) {
  const stem = path.basename(file).replace(/\.(?:srt|vtt)$/iu, "");
  const match = /(?:^|[._-])([a-z]{2,3}(?:-[A-Z][a-z]{3}|-[A-Z]{2}|-\d{3})?)$/u.exec(stem);
  if (match) {
    return match[1].toLowerCase();
  }
  return undefined;
}

export function isSubtitleFile(file) {
  return /\.(?:srt|vtt)$/iu.test(file);
}

export function globToRegExp(pattern) {
  const normalized = normalizePath(pattern).replace(/^\.\//u, "");
  let expression = "^";

  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === "*") {
      if (normalized[index + 1] === "*") {
        index += 1;
        if (normalized[index + 1] === "/") {
          index += 1;
          expression += "(?:.*/)?";
        } else {
          expression += ".*";
        }
      } else {
        expression += "[^/]*";
      }
    } else if (character === "?") {
      expression += "[^/]";
    } else if ("\\^$+.|()[]{}".includes(character)) {
      expression += `\\${character}`;
    } else {
      expression += character;
    }
  }

  expression += "$";
  return new RegExp(expression, "u");
}

export function matchesGlob(value, pattern) {
  return globToRegExp(pattern).test(normalizePath(value).replace(/^\.\//u, ""));
}

export function formatTimestamp(ms, separator = ".") {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const milliseconds = safe % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:` +
    `${String(seconds).padStart(2, "0")}${separator}${String(milliseconds).padStart(3, "0")}`;
}

export function sortFindings(findings) {
  return [...findings].sort((left, right) => {
    return left.file.localeCompare(right.file) ||
      (left.line ?? 0) - (right.line ?? 0) ||
      right.severityRank - left.severityRank ||
      left.ruleId.localeCompare(right.ruleId);
  });
}

export function summarizeFindings(findings, suppressed = 0) {
  const summary = { error: 0, warning: 0, info: 0, total: findings.length, suppressed };
  for (const finding of findings) {
    summary[finding.severity] += 1;
  }
  return summary;
}

export function shouldFail(findings, failOn, maxWarnings = Infinity) {
  if (failOn === "none") {
    return false;
  }
  const threshold = SEVERITY_RANK[failOn] ?? SEVERITY_RANK.warning;
  if (findings.some((finding) => finding.severityRank >= threshold)) {
    return true;
  }
  const warningCount = findings.filter((finding) => finding.severity === "warning").length;
  return warningCount > maxWarnings;
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function escapeWorkflowCommand(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A")
    .replaceAll(":", "%3A")
    .replaceAll(",", "%2C");
}
