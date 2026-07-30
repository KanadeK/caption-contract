import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { discoverFiles } from "../src/discover.js";
import { withTempDirectory } from "./helpers.js";

async function createTree(directory) {
  await mkdir(path.join(directory, "captions", "nested"), { recursive: true });
  await mkdir(path.join(directory, "node_modules", "ignored"), { recursive: true });
  await writeFile(path.join(directory, "captions", "one.srt"), "");
  await writeFile(path.join(directory, "captions", "nested", "two.vtt"), "WEBVTT\n");
  await writeFile(path.join(directory, "captions", "readme.txt"), "");
  await writeFile(path.join(directory, "node_modules", "ignored", "three.srt"), "");
}

test("discovers directories, globs, includes, and exclusions deterministically", async () => {
  await withTempDirectory(async (directory) => {
    await createTree(directory);
    const directoryFiles = await discoverFiles(["captions"], { cwd: directory });
    assert.deepEqual(
      directoryFiles.map((file) => path.relative(directory, file).replaceAll("\\", "/")),
      ["captions/nested/two.vtt", "captions/one.srt"]
    );
    const globFiles = await discoverFiles(["captions/**/*.srt"], { cwd: directory });
    assert.equal(globFiles.length, 1);
    const included = await discoverFiles([], {
      cwd: directory,
      include: ["captions/**/*"],
      exclude: ["**/*.vtt"]
    });
    assert.equal(included.length, 1);
    assert.match(included[0], /one\.srt$/u);
  });
});

test("supports exact files and rejects missing or unsupported paths", async () => {
  await withTempDirectory(async (directory) => {
    await createTree(directory);
    const files = await discoverFiles(["captions/one.srt"], { cwd: directory });
    assert.equal(files.length, 1);
    await assert.rejects(
      discoverFiles(["captions/missing.srt"], { cwd: directory }),
      /does not exist/
    );
    await assert.rejects(
      discoverFiles(["captions/readme.txt"], { cwd: directory }),
      /Unsupported subtitle extension/
    );
  });
});
