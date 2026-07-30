import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cli = path.join(root, "bin", "caption-contract.js");
const temporaryRoot = path.resolve(os.tmpdir());
const workspace = await mkdtemp(path.join(temporaryRoot, "caption-contract-integration-"));

function invoke(arguments_, expectedStatus) {
  const result = runNode([cli, ...arguments_], {
    cwd: workspace,
    allowFailure: true,
    env: { NO_COLOR: "1" }
  });
  assert.equal(
    result.status,
    expectedStatus,
    `Expected status ${expectedStatus} for ${arguments_.join(" ")}`
  );
  return result;
}

try {
  await writeFile(path.join(workspace, "good.en.srt"), `1
00:00:01,000 --> 00:00:03,000
Integration checks use the real CLI.
`);
  await writeFile(path.join(workspace, "bad.en.srt"), `8
00:00:01.000 --> 00:00:01.100
This exported caption is impossible to read quickly.\u0020\u0020
`);
  await writeFile(path.join(workspace, "target.zh.srt"), `1
00:00:01,000 --> 00:00:03,000
集成测试使用真实命令行。
`);

  invoke(["lint", "good.en.srt", "--fail-on", "warning"], 0);
  const failure = invoke(["lint", "bad.en.srt", "--format", "json"], 1);
  const failureReport = JSON.parse(failure.stdout);
  assert.ok(failureReport.findings.some((finding) => finding.ruleId === "readability/reading-speed"));

  invoke(["format", "bad.en.srt", "--check"], 1);
  invoke(["format", "bad.en.srt", "--write"], 0);
  invoke(["format", "bad.en.srt", "--check"], 0);

  invoke([
    "compare",
    "good.en.srt",
    "target.zh.srt",
    "--format",
    "sarif",
    "--output",
    "comparison.sarif",
    "--fail-on",
    "error"
  ], 0);
  const sarif = JSON.parse(await readFile(path.join(workspace, "comparison.sarif"), "utf8"));
  assert.equal(sarif.version, "2.1.0");

  invoke(["baseline", "bad.en.srt", "--output", "baseline.json"], 0);
  invoke([
    "lint",
    "bad.en.srt",
    "--baseline",
    "baseline.json",
    "--format",
    "html",
    "--output",
    "report.html"
  ], 0);
  assert.match(await readFile(path.join(workspace, "report.html"), "utf8"), /Caption Contract/u);
  process.stdout.write("Integration acceptance passed: pass, fail, format, compare, SARIF, baseline, HTML.\n");
} finally {
  const resolved = path.resolve(workspace);
  if (!resolved.startsWith(`${temporaryRoot}${path.sep}`)) {
    throw new Error(`Refusing to clean unexpected integration directory: ${resolved}`);
  }
  await rm(resolved, { recursive: true, force: true });
}
