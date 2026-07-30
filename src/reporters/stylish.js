const ANSI = Object.freeze({
  reset: "\u001B[0m",
  bold: "\u001B[1m",
  dim: "\u001B[2m",
  red: "\u001B[31m",
  yellow: "\u001B[33m",
  cyan: "\u001B[36m",
  green: "\u001B[32m"
});

function paint(value, color, enabled) {
  return enabled ? `${ANSI[color]}${value}${ANSI.reset}` : value;
}

function severityLabel(severity, color) {
  if (severity === "error") {
    return paint("error", "red", color);
  }
  if (severity === "warning") {
    return paint("warning", "yellow", color);
  }
  return paint("info", "cyan", color);
}

export function renderStylish(report, options = {}) {
  const color = Boolean(options.color);
  if (report.findings.length === 0) {
    const suppressed = report.summary.suppressed > 0
      ? ` (${report.summary.suppressed} baseline finding(s) suppressed)`
      : "";
    return `${paint("✓", "green", color)} ${report.files.length} file(s) passed${suppressed}.\n`;
  }

  const groups = new Map();
  for (const finding of report.findings) {
    if (!groups.has(finding.file)) {
      groups.set(finding.file, []);
    }
    groups.get(finding.file).push(finding);
  }

  const lines = [];
  for (const [file, findings] of groups) {
    lines.push(paint(file, "bold", color));
    for (const finding of findings) {
      const location = String(finding.line ?? 1).padStart(5, " ");
      const severity = severityLabel(finding.severity, color).padEnd(color ? 18 : 9, " ");
      lines.push(
        `  ${paint(location, "dim", color)}  ${severity}  ${finding.message}  ` +
        paint(finding.ruleId, "dim", color)
      );
    }
    lines.push("");
  }

  const summary = report.summary;
  const parts = [
    `${summary.total} finding(s)`,
    `${summary.error} error(s)`,
    `${summary.warning} warning(s)`,
    `${summary.info} info`
  ];
  if (summary.suppressed > 0) {
    parts.push(`${summary.suppressed} suppressed`);
  }
  lines.push(parts.join(", "));
  return `${lines.join("\n")}\n`;
}
