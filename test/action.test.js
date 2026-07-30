import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { runAction } from "../action/index.js";
import { HEALTHY_SRT, withTempDirectory } from "./helpers.js";

test("GitHub Action writes outputs and a Markdown summary on success", async () => {
  await withTempDirectory(async (directory) => {
    await writeFile(path.join(directory, "healthy.srt"), HEALTHY_SRT);
    const output = path.join(directory, "github-output.txt");
    const summary = path.join(directory, "summary.md");
    const status = runAction({
      ...process.env,
      GITHUB_WORKSPACE: directory,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      INPUT_PATHS: "healthy.srt",
      INPUT_FAIL_ON: "warning"
    });
    assert.equal(status, 0);
    assert.match(await readFile(output, "utf8"), /findings=0/u);
    assert.match(await readFile(summary, "utf8"), /Caption Contract/u);
  });
});

test("GitHub Action returns one for contract findings", async () => {
  await withTempDirectory(async (directory) => {
    await writeFile(path.join(directory, "broken.srt"), `1
00:00:01,000 --> 00:00:01,100
This is much too fast.
`);
    const status = runAction({
      ...process.env,
      GITHUB_WORKSPACE: directory,
      INPUT_PATHS: "broken.srt",
      INPUT_FAIL_ON: "warning"
    });
    assert.equal(status, 1);
  });
});
