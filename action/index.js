import { appendFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { escapeWorkflowCommand } from "../src/util.js";

const actionDirectory = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(actionDirectory, "..", "bin", "caption-contract.js");

function input(name, environment) {
  return environment[`INPUT_${name.toUpperCase().replaceAll("-", "_")}`]?.trim();
}

function appendSummary(file, value) {
  if (!file) {
    return;
  }
  appendFileSync(file, `${value}\n`, "utf8");
}

function annotation(finding) {
  const command = finding.severity === "error" ? "error" :
    finding.severity === "warning" ? "warning" : "notice";
  const file = escapeWorkflowCommand(finding.file);
  const title = escapeWorkflowCommand(`${finding.ruleId}: ${finding.title}`);
  const message = escapeWorkflowCommand(`${finding.message} Repair: ${finding.suggestion}`);
  return `::${command} file=${file},line=${Math.max(1, finding.line || 1)},title=${title}::${message}\n`;
}

function stepSummary(report) {
  const rows = report.findings.slice(0, 50).map((finding) => {
    return `| ${finding.severity} | \`${finding.file}:${finding.line || 1}\` | ` +
      `\`${finding.ruleId}\` | ${finding.message.replaceAll("|", "\\|")} |`;
  });
  const truncated = report.findings.length > 50
    ? `\nOnly the first 50 of ${report.findings.length} findings are shown here.`
    : "";
  return `## Caption Contract

Checked **${report.files.length}** file(s): **${report.summary.error}** errors, ` +
    `**${report.summary.warning}** warnings, **${report.summary.info}** info, and ` +
    `**${report.summary.suppressed}** baseline suppressions.

| Severity | Location | Rule | Finding |
| --- | --- | --- | --- |
${rows.length > 0 ? rows.join("\n") : "| pass | — | — | No active findings. |"}
${truncated}
`;
}

export function runAction(environment = process.env) {
  const workspace = environment.GITHUB_WORKSPACE || process.cwd();
  const paths = (input("paths", environment) || ".")
    .split(/\r?\n/u)
    .map((value) => value.trim())
    .filter(Boolean);
  const args = ["lint", ...paths, "--format", "json", "--no-color"];

  for (const [inputName, optionName] of [
    ["config", "--config"],
    ["baseline", "--baseline"],
    ["fail-on", "--fail-on"],
    ["max-warnings", "--max-warnings"]
  ]) {
    const value = input(inputName, environment);
    if (value) {
      args.push(optionName, value);
    }
  }

  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: workspace,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    env: { ...environment, NO_COLOR: "1" }
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status === 2) {
    process.stderr.write(result.stderr || "Caption Contract could not run.\n");
    return 2;
  }

  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch (error) {
    process.stderr.write(result.stderr || "");
    process.stderr.write(`Cannot parse Caption Contract JSON output: ${error.message}\n`);
    return 2;
  }

  for (const finding of report.findings) {
    process.stdout.write(annotation(finding));
  }
  appendSummary(environment.GITHUB_STEP_SUMMARY, stepSummary(report));
  if (environment.GITHUB_OUTPUT) {
    appendFileSync(
      environment.GITHUB_OUTPUT,
      `errors=${report.summary.error}\nwarnings=${report.summary.warning}\n` +
        `findings=${report.summary.total}\nsuppressed=${report.summary.suppressed}\n`,
      "utf8"
    );
  }
  return result.status ?? 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = runAction();
  } catch (error) {
    process.stderr.write(`Caption Contract action failed: ${error.message}\n`);
    process.exitCode = 2;
  }
}
