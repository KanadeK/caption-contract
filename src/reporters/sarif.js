import { RULE_DEFINITIONS } from "../rules.js";

const LEVEL = Object.freeze({
  error: "error",
  warning: "warning",
  info: "note"
});

export function toSarif(report) {
  const usedRuleIds = [...new Set(report.findings.map((finding) => finding.ruleId))].sort();
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "Caption Contract",
            informationUri: "https://github.com/KanadeK/caption-contract",
            semanticVersion: report.tool.version,
            rules: usedRuleIds.map((ruleId) => {
              const definition = RULE_DEFINITIONS[ruleId];
              return {
                id: ruleId,
                name: definition.title.replace(/\s+/gu, ""),
                shortDescription: { text: definition.title },
                fullDescription: { text: definition.description },
                help: {
                  text: definition.fix,
                  markdown: `${definition.description}\n\n**Repair:** ${definition.fix}`
                },
                helpUri: `https://github.com/KanadeK/caption-contract/blob/v${report.tool.version}/` +
                  `docs/rules.md#${ruleId.replace("/", "")}`,
                defaultConfiguration: {
                  level: LEVEL[definition.defaultSeverity]
                }
              };
            })
          }
        },
        results: report.findings.map((finding) => ({
          ruleId: finding.ruleId,
          level: LEVEL[finding.severity],
          message: {
            text: `${finding.message} ${finding.suggestion}`
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: {
                  uri: finding.file.replaceAll("\\", "/"),
                  uriBaseId: "%SRCROOT%"
                },
                region: {
                  startLine: Math.max(1, finding.line || 1)
                }
              }
            }
          ],
          partialFingerprints: {
            captionContractFingerprint: finding.fingerprint
          },
          properties: {
            cueIndex: finding.cueIndex,
            startMs: finding.startMs,
            endMs: finding.endMs,
            metrics: finding.metrics
          }
        })),
        invocations: [
          {
            executionSuccessful: report.summary.error === 0,
            properties: {
              command: report.command,
              suppressedFindings: report.summary.suppressed
            }
          }
        ]
      }
    ]
  };
}

export function renderSarif(report) {
  return `${JSON.stringify(toSarif(report), null, 2)}\n`;
}
