import path from "node:path";
import { fileURLToPath } from "node:url";
import { runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const steps = [
  ["scripts/lint.js"],
  [
    "--test",
    "--experimental-test-coverage",
    "--test-coverage-lines=90",
    "--test-coverage-functions=85",
    "--test-coverage-branches=80"
  ],
  ["scripts/integration-check.js"],
  ["bin/caption-contract.js", "lint", "--fail-on", "warning", "--no-color"],
  [
    "bin/caption-contract.js",
    "compare",
    "examples/tracks/product-demo.en.srt",
    "examples/tracks/product-demo.zh.srt",
    "--fail-on",
    "warning",
    "--no-color"
  ],
  ["scripts/demo.js"]
];

for (const arguments_ of steps) {
  runNode(arguments_, { cwd: root });
}
process.stdout.write(`Verification gate passed (${steps.length} stages).\n`);
