export function publicFinding(finding) {
  const {
    absoluteFile: _absoluteFile,
    severityRank: _severityRank,
    ...publicFields
  } = finding;
  return publicFields;
}

export function publicReport(report) {
  return {
    schemaVersion: 1,
    tool: report.tool,
    command: report.command,
    generatedAt: report.generatedAt,
    files: report.files,
    summary: report.summary,
    findings: report.findings.map(publicFinding),
    metadata: report.metadata || {}
  };
}

export function renderJson(report) {
  return `${JSON.stringify(publicReport(report), null, 2)}\n`;
}
