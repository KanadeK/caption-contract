import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { main, parseArguments } from "../src/cli.js";
import { HEALTHY_SRT, withTempDirectory } from "./helpers.js";

function capture(directory) {
  const state = { stdout: "", stderr: "" };
  return {
    state,
    io: {
      cwd: directory,
      color: false,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
      stdout: (value) => {
        state.stdout += value;
      },
      stderr: (value) => {
        state.stderr += value;
      }
    }
  };
}

test("parses commands, repeated targets, values, and argument errors", () => {
  const parsed = parseArguments([
    "compare",
    "source.srt",
    "--target",
    "one.srt",
    "--target=two.srt",
    "--max-warnings",
    "0"
  ]);
  assert.equal(parsed.command, "compare");
  assert.deepEqual(parsed.options.targets, ["one.srt", "two.srt"]);
  assert.equal(parsed.options.maxWarnings, 0);
  assert.throws(() => parseArguments(["--unknown"]), /Unknown option/);
  assert.throws(() => parseArguments(["--format", "xml"]), /format/);
  assert.throws(() => parseArguments(["--fail-on", "fatal"]), /fail-on/);
  assert.throws(() => parseArguments(["--max-warnings", "-1"]), /non-negative/);
  assert.throws(() => parseArguments(["--config"]), /requires a value/);
  assert.throws(() => parseArguments(["--write=true"]), /does not accept/);
  assert.throws(() => parseArguments(["format", "--write", "--check"]), /cannot be used together/);
});

test("shows help, version, rule explanations, and usage failures", async () => {
  await withTempDirectory(async (directory) => {
    let output = capture(directory);
    assert.equal(await main(["--help"], output.io), 0);
    assert.match(output.state.stdout, /Usage:/);

    output = capture(directory);
    assert.equal(await main(["--version"], output.io), 0);
    assert.match(output.state.stdout, /^0\.1\.1/u);

    output = capture(directory);
    assert.equal(await main(["explain", "timing/overlap"], output.io), 0);
    assert.match(output.state.stdout, /Overlapping cues/);

    output = capture(directory);
    assert.equal(await main(["explain", "not-a-rule"], output.io), 2);
    assert.match(output.state.stderr, /Unknown rule/);

    output = capture(directory);
    assert.equal(await main(["lint", "missing"], output.io), 2);
    assert.match(output.state.stderr, /does not exist/);
  });
});

test("lints healthy and broken inputs with real exit codes and JSON", async () => {
  await withTempDirectory(async (directory) => {
    await writeFile(path.join(directory, "healthy.en.srt"), HEALTHY_SRT);
    await writeFile(path.join(directory, "broken.en.srt"), `1
00:00:01,000 --> 00:00:01,100
Far too much text for one tenth of a second.
`);

    let output = capture(directory);
    assert.equal(await main(["lint", "healthy.en.srt", "--fail-on", "warning"], output.io), 0);
    assert.match(output.state.stdout, /passed/);

    output = capture(directory);
    assert.equal(
      await main(["lint", "broken.en.srt", "--format", "json", "--no-color"], output.io),
      1
    );
    const report = JSON.parse(output.state.stdout);
    assert.ok(report.summary.warning > 0);
    assert.equal(report.generatedAt, "2026-01-01T00:00:00.000Z");
  });
});

test("writes reports and suppresses accepted findings with a baseline", async () => {
  await withTempDirectory(async (directory) => {
    await writeFile(path.join(directory, "broken.srt"), `1
00:00:01,000 --> 00:00:01,100
Too fast.
`);
    let output = capture(directory);
    assert.equal(
      await main(["baseline", "broken.srt", "--output", "baseline.json"], output.io),
      0
    );
    assert.match(output.state.stdout, /Baseline recorded/);

    output = capture(directory);
    assert.equal(
      await main([
        "lint",
        "broken.srt",
        "--baseline",
        "baseline.json",
        "--format",
        "html",
        "--output",
        "report.html"
      ], output.io),
      0
    );
    assert.match(await readFile(path.join(directory, "report.html"), "utf8"), /suppressed/u);
  });
});

test("checks and safely writes canonical formatting", async () => {
  await withTempDirectory(async (directory) => {
    const file = path.join(directory, "format.srt");
    await writeFile(file, "9\r\n00:00:01.000 --> 00:00:02.000\r\nHello  \r\n");

    let output = capture(directory);
    assert.equal(await main(["format", "format.srt", "--check"], output.io), 1);
    assert.match(output.state.stdout, /need formatting/);

    output = capture(directory);
    assert.equal(await main(["format", "format.srt", "--write"], output.io), 0);
    assert.equal(
      await readFile(file, "utf8"),
      "1\n00:00:01,000 --> 00:00:02,000\nHello\n"
    );

    output = capture(directory);
    assert.equal(await main(["format", "format.srt", "--format", "json"], output.io), 0);
    assert.equal(JSON.parse(output.state.stdout).changed.length, 0);
  });
});

test("compares tracks and supports source/target options", async () => {
  await withTempDirectory(async (directory) => {
    await writeFile(path.join(directory, "source.en.srt"), HEALTHY_SRT);
    await writeFile(path.join(directory, "target.zh.srt"), HEALTHY_SRT.replaceAll("Hello", "你好"));
    let output = capture(directory);
    assert.equal(
      await main([
        "compare",
        "--source",
        "source.en.srt",
        "--target",
        "target.zh.srt",
        "--fail-on",
        "error"
      ], output.io),
      0
    );

    output = capture(directory);
    assert.equal(await main(["compare", "source.en.srt"], output.io), 2);
    assert.match(output.state.stderr, /at least one target/);
  });
});

test("initializes configuration with overwrite protection", async () => {
  await withTempDirectory(async (directory) => {
    let output = capture(directory);
    assert.equal(await main(["init"], output.io), 0);
    const config = JSON.parse(await readFile(path.join(directory, ".caption-contract.json"), "utf8"));
    assert.equal(config.profile, "default");

    output = capture(directory);
    assert.equal(await main(["init"], output.io), 2);
    assert.match(output.state.stderr, /already exists/);

    output = capture(directory);
    assert.equal(await main(["init", "--force"], output.io), 0);
  });
});
