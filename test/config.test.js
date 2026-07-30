import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  ConfigError,
  findConfig,
  loadConfig,
  thresholdsForLanguage,
  validateConfig
} from "../src/config.js";
import { withTempDirectory } from "./helpers.js";

test("loads and merges an explicit configuration and profile", async () => {
  await withTempDirectory(async (directory) => {
    const file = path.join(directory, "contract.json");
    await writeFile(file, JSON.stringify({
      profile: "broadcast",
      failOn: "error",
      thresholds: { maxCps: 18 },
      rules: { "timing/min-gap": "off" },
      languages: { zh: { maxCharsPerLine: 18 } }
    }));
    const config = loadConfig({ cwd: directory, configPath: file });
    assert.equal(config.profile, "broadcast");
    assert.equal(config.thresholds.maxCps, 18);
    assert.equal(config.thresholds.minDurationMs, 1000);
    assert.equal(config.rules["timing/min-gap"], "off");
    assert.equal(thresholdsForLanguage(config, "zh-Hans").maxCharsPerLine, 18);
  });
});

test("finds the nearest configuration while walking upward", async () => {
  await withTempDirectory(async (directory) => {
    const nested = path.join(directory, "one", "two");
    await mkdir(nested, { recursive: true });
    const file = path.join(directory, ".caption-contract.json");
    await writeFile(file, "{}");
    assert.equal(findConfig(nested), file);
    assert.equal(loadConfig({ cwd: nested }).source, file);
  });
});

test("uses defaults when no configuration exists", async () => {
  await withTempDirectory(async (directory) => {
    const config = loadConfig({ cwd: directory });
    assert.equal(config.profile, "default");
    assert.equal(config.thresholds.maxCps, 20);
    assert.equal(config.source, undefined);
  });
});

test("rejects missing, malformed, and unknown configuration", async () => {
  await withTempDirectory(async (directory) => {
    assert.throws(
      () => loadConfig({ cwd: directory, configPath: "missing.json" }),
      ConfigError
    );
    await writeFile(path.join(directory, "bad.json"), "{");
    assert.throws(
      () => loadConfig({ cwd: directory, configPath: "bad.json" }),
      /Cannot parse JSON/
    );
    assert.throws(() => validateConfig({ mystery: true }), /Unknown configuration key/);
    assert.throws(() => validateConfig({ profile: "mystery" }), /Unknown profile/);
    assert.throws(() => validateConfig({ failOn: "fatal" }), /failOn/);
    assert.throws(() => validateConfig({ maxWarnings: -1 }), /maxWarnings/);
  });
});

test("rejects invalid thresholds, rules, lists, and ignores", () => {
  assert.throws(() => validateConfig({ thresholds: { maxCps: 0 } }), /maxCps/);
  assert.throws(() => validateConfig({ thresholds: { maxCPM: 20 } }), /Unknown threshold/);
  assert.throws(() => validateConfig({ compare: { minCoverage: 2 } }), /minCoverage/);
  assert.throws(() => validateConfig({ compare: "strict" }), /compare/);
  assert.throws(() => validateConfig({ compare: { drift: 2 } }), /Unknown compare/);
  assert.throws(() => validateConfig({ rules: { unknown: "error" } }), /Unknown rule/);
  assert.throws(
    () => validateConfig({ rules: { "timing/overlap": "fatal" } }),
    /Invalid severity/
  );
  assert.throws(() => validateConfig({ include: "captions" }), /array of strings/);
  assert.throws(() => validateConfig({ rules: [] }), /rules/);
  assert.throws(() => validateConfig({ languages: [] }), /languages/);
  assert.throws(() => validateConfig({ ignore: [{ file: "*.srt" }] }), /ignore/);
  assert.throws(() => validateConfig([]), /root must be an object/);
});
