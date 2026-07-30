import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cli = path.join(root, "bin", "caption-contract.js");
const artifacts = path.join(root, "artifacts");
await mkdir(artifacts, { recursive: true });

function demo(arguments_, expectedStatus) {
  const result = runNode([cli, ...arguments_], {
    cwd: root,
    allowFailure: true,
    env: { NO_COLOR: "1" }
  });
  if (result.status !== expectedStatus) {
    throw new Error(
      `Demo command ${arguments_.join(" ")} returned ${result.status}, expected ${expectedStatus}.`
    );
  }
}

demo([
  "lint",
  "examples/broken",
  "--format",
  "json",
  "--output",
  "artifacts/broken-report.json"
], 1);
demo([
  "compare",
  "examples/broken/interview.en.srt",
  "examples/broken/interview.zh.srt",
  "--format",
  "html",
  "--output",
  "artifacts/track-report.html"
], 1);
demo([
  "lint",
  "examples/healthy",
  "--format",
  "sarif",
  "--output",
  "artifacts/healthy.sarif"
], 0);

const json = JSON.parse(await readFile(path.join(artifacts, "broken-report.json"), "utf8"));
const sarif = JSON.parse(await readFile(path.join(artifacts, "healthy.sarif"), "utf8"));
const html = await readFile(path.join(artifacts, "track-report.html"), "utf8");
if (json.summary.total < 10 || sarif.version !== "2.1.0" || !html.startsWith("<!doctype html>")) {
  throw new Error("Demo artifacts did not contain the expected real analysis results.");
}
process.stdout.write(
  `Demo passed: ${json.summary.total} broken-caption findings plus JSON, HTML, and SARIF artifacts.\n`
);
