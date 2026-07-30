import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeDocument, analyzeFiles } from "./analyze.js";
import { applyBaseline, readBaseline, writeBaseline } from "./baseline.js";
import { loadConfig } from "./config.js";
import { compareDocuments } from "./compare.js";
import { discoverFiles } from "./discover.js";
import { formatDocument } from "./formatter.js";
import { parseSubtitle } from "./parser.js";
import { renderReport } from "./reporters/index.js";
import { explainRule, RULE_DEFINITIONS } from "./rules.js";
import {
  relativePath,
  shouldFail,
  sortFindings,
  summarizeFindings
} from "./util.js";

const PACKAGE = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
);
const COMMANDS = new Set(["lint", "compare", "format", "baseline", "init", "explain", "help"]);
const VALUE_OPTIONS = new Set([
  "config",
  "format",
  "output",
  "fail-on",
  "max-warnings",
  "baseline",
  "lang",
  "source",
  "target",
  "title"
]);
const BOOLEAN_OPTIONS = new Set(["write", "check", "force", "color", "no-color", "help", "version"]);

const HELP = `Caption Contract v${PACKAGE.version}

Local-first quality gates for SRT and WebVTT captions.

Usage:
  caption-contract [lint] [paths...] [options]
  caption-contract compare <source> <target...> [options]
  caption-contract format [paths...] [--check | --write]
  caption-contract baseline [paths...] [--output FILE]
  caption-contract init [--output FILE]
  caption-contract explain <rule-id>

Options:
  --config FILE          Use an explicit JSON configuration file
  --format FORMAT        stylish, json, sarif, or html (default: stylish)
  --output FILE          Write the report or generated artifact to a file
  --fail-on LEVEL        error, warning, info, or none
  --max-warnings N       Fail when warning count exceeds N
  --baseline FILE        Suppress findings recorded in a baseline
  --lang CODE            Override filename-based language detection
  --source FILE          Source track for compare (positional form also works)
  --target FILE          Target track for compare; repeat for multiple tracks
  --write                Apply safe formatting changes
  --check                Check formatting without writing (default)
  --force                Allow init to replace an existing configuration
  --no-color             Disable terminal colors
  --help                 Show help
  --version              Show version

Exit codes:
  0  contract passed
  1  active findings or formatting drift crossed the configured gate
  2  invalid usage, configuration, or unreadable input
`;

const INIT_CONFIGURATION = {
  $schema: "https://raw.githubusercontent.com/KanadeK/caption-contract/main/schemas/config.schema.json",
  profile: "default",
  include: ["captions/**/*.srt", "captions/**/*.vtt"],
  exclude: ["node_modules/**", "dist/**"],
  failOn: "warning",
  thresholds: {
    maxCps: 20,
    maxCharsPerLine: 42,
    maxLines: 2,
    minDurationMs: 833,
    maxDurationMs: 7000,
    minGapMs: 80,
    minLineBalance: 0.25
  },
  compare: {
    minCoverage: 0.8,
    maxTimingDriftMs: 500,
    maxCueCountDrift: 0.25
  },
  languages: {
    zh: { maxCps: 12, maxCharsPerLine: 20 },
    ja: { maxCps: 12, maxCharsPerLine: 20 }
  }
};

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

function assignOption(options, key, value) {
  const camel = key.replace(/-([a-z])/gu, (_match, letter) => letter.toUpperCase());
  if (key === "target") {
    options.targets.push(value);
  } else {
    options[camel] = value;
  }
}

export function parseArguments(argv) {
  const args = [...argv];
  let command = "lint";
  if (args[0] && COMMANDS.has(args[0])) {
    command = args.shift();
  }
  const options = { inputs: [], targets: [] };
  let positionalOnly = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--") {
      positionalOnly = true;
      continue;
    }
    if (!positionalOnly && argument.startsWith("--")) {
      const equal = argument.indexOf("=");
      const key = argument.slice(2, equal === -1 ? undefined : equal);
      if (BOOLEAN_OPTIONS.has(key)) {
        if (equal !== -1) {
          throw new UsageError(`Boolean option --${key} does not accept a value.`);
        }
        assignOption(options, key, true);
        continue;
      }
      if (!VALUE_OPTIONS.has(key)) {
        throw new UsageError(`Unknown option: --${key}`);
      }
      const value = equal === -1 ? args[++index] : argument.slice(equal + 1);
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`Option --${key} requires a value.`);
      }
      assignOption(options, key, value);
      continue;
    }
    options.inputs.push(argument);
  }

  if (options.maxWarnings !== undefined) {
    const value = Number(options.maxWarnings);
    if (!Number.isInteger(value) || value < 0) {
      throw new UsageError("--max-warnings must be a non-negative integer.");
    }
    options.maxWarnings = value;
  }
  if (options.format && !["stylish", "json", "sarif", "html"].includes(options.format)) {
    throw new UsageError("--format must be stylish, json, sarif, or html.");
  }
  if (options.failOn && !["error", "warning", "info", "none"].includes(options.failOn)) {
    throw new UsageError("--fail-on must be error, warning, info, or none.");
  }
  if (options.write && options.check) {
    throw new UsageError("--write and --check cannot be used together.");
  }
  return { command, options };
}

function defaultIo() {
  return {
    cwd: process.cwd(),
    stdout: (value) => process.stdout.write(value),
    stderr: (value) => process.stderr.write(value),
    color: Boolean(process.stdout.isTTY && !process.env.NO_COLOR),
    now: () => new Date()
  };
}

function createReport({ command, cwd, files, findings, suppressed, metadata, now }) {
  return {
    tool: { name: PACKAGE.name, version: PACKAGE.version },
    command,
    generatedAt: now().toISOString(),
    files: files.map((file) => relativePath(cwd, file)),
    summary: summarizeFindings(findings, suppressed),
    findings: sortFindings(findings),
    metadata
  };
}

async function emit(value, options, io) {
  if (options.output) {
    const output = path.resolve(io.cwd, options.output);
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, value, "utf8");
    if (options.format === "stylish" || !options.format) {
      io.stdout(`Report written to ${relativePath(io.cwd, output)}\n`);
    }
    return output;
  }
  io.stdout(value);
  return undefined;
}

function runtimeConfiguration(options, io) {
  const config = loadConfig({ cwd: io.cwd, configPath: options.config });
  if (options.failOn) {
    config.failOn = options.failOn;
  }
  if (options.maxWarnings !== undefined) {
    config.maxWarnings = options.maxWarnings;
  }
  return config;
}

async function applyOptionalBaseline(findings, options, io) {
  if (!options.baseline) {
    return { findings, suppressed: 0 };
  }
  const baseline = await readBaseline(options.baseline, { cwd: io.cwd });
  return applyBaseline(findings, baseline);
}

async function runLint(options, io) {
  const config = runtimeConfiguration(options, io);
  const files = await discoverFiles(options.inputs, {
    cwd: io.cwd,
    include: config.include,
    exclude: config.exclude
  });
  if (files.length === 0) {
    throw new UsageError("No .srt or .vtt files matched the requested paths.");
  }

  const analyzed = await analyzeFiles(files, config, { cwd: io.cwd, language: options.lang });
  const active = await applyOptionalBaseline(analyzed.findings, options, io);
  const report = createReport({
    command: "lint",
    cwd: io.cwd,
    files,
    findings: active.findings,
    suppressed: active.suppressed,
    metadata: {
      profile: config.profile,
      config: config.source ? relativePath(io.cwd, config.source) : null
    },
    now: io.now
  });
  const format = options.format || "stylish";
  const color = options.noColor ? false : (options.color ?? io.color);
  await emit(renderReport(report, format, { color }), options, io);
  return shouldFail(report.findings, config.failOn, config.maxWarnings) ? 1 : 0;
}

async function loadDocument(file, cwd) {
  const absolute = path.resolve(cwd, file);
  return parseSubtitle(await readFile(absolute, "utf8"), { file: absolute });
}

async function runCompare(options, io) {
  const config = runtimeConfiguration(options, io);
  const sourceInput = options.source || options.inputs[0];
  const targetInputs = [
    ...options.targets,
    ...options.inputs.slice(options.source ? 0 : 1)
  ];
  if (!sourceInput || targetInputs.length === 0) {
    throw new UsageError("compare requires one source track and at least one target track.");
  }

  const source = await loadDocument(sourceInput, io.cwd);
  const targets = await Promise.all(targetInputs.map((target) => loadDocument(target, io.cwd)));
  const findings = analyzeDocument(source, config, { cwd: io.cwd, language: options.lang });
  for (const target of targets) {
    findings.push(...analyzeDocument(target, config, { cwd: io.cwd, language: options.lang }));
    findings.push(...compareDocuments(source, target, config, { cwd: io.cwd }));
  }

  const active = await applyOptionalBaseline(sortFindings(findings), options, io);
  const files = [source.file, ...targets.map((target) => target.file)];
  const report = createReport({
    command: "compare",
    cwd: io.cwd,
    files,
    findings: active.findings,
    suppressed: active.suppressed,
    metadata: {
      profile: config.profile,
      source: relativePath(io.cwd, source.file),
      targets: targets.map((target) => relativePath(io.cwd, target.file)),
      title: options.title
    },
    now: io.now
  });
  const format = options.format || "stylish";
  const color = options.noColor ? false : (options.color ?? io.color);
  await emit(renderReport(report, format, { color }), options, io);
  return shouldFail(report.findings, config.failOn, config.maxWarnings) ? 1 : 0;
}

async function runFormat(options, io) {
  const config = runtimeConfiguration(options, io);
  const files = await discoverFiles(options.inputs, {
    cwd: io.cwd,
    include: config.include,
    exclude: config.exclude
  });
  if (files.length === 0) {
    throw new UsageError("No .srt or .vtt files matched the requested paths.");
  }

  const changed = [];
  for (const file of files) {
    const document = await loadDocument(file, io.cwd);
    const formatted = formatDocument(document);
    const current = document.source.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n");
    if (formatted !== current) {
      changed.push(file);
      if (options.write) {
        await writeFile(file, formatted, "utf8");
      }
    }
  }

  if (options.format === "json") {
    io.stdout(`${JSON.stringify({
      schemaVersion: 1,
      command: "format",
      mode: options.write ? "write" : "check",
      checked: files.length,
      changed: changed.map((file) => relativePath(io.cwd, file))
    }, null, 2)}\n`);
  } else if (changed.length === 0) {
    io.stdout(`✓ ${files.length} file(s) already use canonical formatting.\n`);
  } else if (options.write) {
    io.stdout(`Formatted ${changed.length} of ${files.length} file(s):\n` +
      `${changed.map((file) => `  ${relativePath(io.cwd, file)}`).join("\n")}\n`);
  } else {
    io.stdout(`${changed.length} of ${files.length} file(s) need formatting:\n` +
      `${changed.map((file) => `  ${relativePath(io.cwd, file)}`).join("\n")}\n` +
      "Run caption-contract format --write <paths...> to apply safe normalization.\n");
  }
  return changed.length > 0 && !options.write ? 1 : 0;
}

async function runBaseline(options, io) {
  const config = runtimeConfiguration(options, io);
  const files = await discoverFiles(options.inputs, {
    cwd: io.cwd,
    include: config.include,
    exclude: config.exclude
  });
  if (files.length === 0) {
    throw new UsageError("No .srt or .vtt files matched the requested paths.");
  }
  const analyzed = await analyzeFiles(files, config, { cwd: io.cwd, language: options.lang });
  const output = options.output || ".caption-contract-baseline.json";
  const written = await writeBaseline(output, analyzed.findings, { cwd: io.cwd });
  io.stdout(`Baseline recorded ${written.document.findingCount} finding(s) in ` +
    `${relativePath(io.cwd, written.output)}.\n`);
  return 0;
}

async function runInit(options, io) {
  const output = path.resolve(io.cwd, options.output || ".caption-contract.json");
  if (existsSync(output) && !options.force) {
    throw new UsageError(
      `${relativePath(io.cwd, output)} already exists; pass --force to replace it.`
    );
  }
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(INIT_CONFIGURATION, null, 2)}\n`, "utf8");
  io.stdout(`Created ${relativePath(io.cwd, output)}.\n`);
  return 0;
}

function runExplain(options, io) {
  const ruleId = options.inputs[0];
  if (!ruleId) {
    throw new UsageError("explain requires a rule ID.");
  }
  const explanation = explainRule(ruleId);
  if (!explanation) {
    const suggestions = Object.keys(RULE_DEFINITIONS)
      .filter((candidate) => candidate.includes(ruleId))
      .slice(0, 5);
    throw new UsageError(
      `Unknown rule "${ruleId}".${suggestions.length ? ` Did you mean: ${suggestions.join(", ")}?` : ""}`
    );
  }
  io.stdout(`${explanation.ruleId} [${explanation.defaultSeverity}]\n` +
    `${explanation.title}\n\n${explanation.description}\n\nRepair: ${explanation.fix}\n`);
  return 0;
}

export async function main(argv = process.argv.slice(2), overrides = {}) {
  const io = { ...defaultIo(), ...overrides };
  io.cwd = path.resolve(io.cwd);

  try {
    const { command, options } = parseArguments(argv);
    if (options.version) {
      io.stdout(`${PACKAGE.version}\n`);
      return 0;
    }
    if (options.help || command === "help") {
      io.stdout(HELP);
      return 0;
    }
    if (command === "lint") {
      return await runLint(options, io);
    }
    if (command === "compare") {
      return await runCompare(options, io);
    }
    if (command === "format") {
      return await runFormat(options, io);
    }
    if (command === "baseline") {
      return await runBaseline(options, io);
    }
    if (command === "init") {
      return await runInit(options, io);
    }
    if (command === "explain") {
      return runExplain(options, io);
    }
    throw new UsageError(`Unknown command: ${command}`);
  } catch (error) {
    const prefix = error instanceof UsageError ? "Usage error" : "Caption Contract failed";
    io.stderr(`${prefix}: ${error.message}\n`);
    if (error instanceof UsageError) {
      io.stderr("Run caption-contract --help for usage.\n");
    }
    return 2;
  }
}

export const version = PACKAGE.version;
export const packageRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
