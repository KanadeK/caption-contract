import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { RULE_DEFINITIONS } from "./rules.js";

const PROFILE_OVERRIDES = Object.freeze({
  default: {},
  broadcast: {
    thresholds: {
      maxCps: 17,
      maxCharsPerLine: 42,
      maxLines: 2,
      minDurationMs: 1000,
      maxDurationMs: 7000,
      minGapMs: 80,
      minLineBalance: 0.25
    }
  },
  "short-form": {
    thresholds: {
      maxCps: 24,
      maxCharsPerLine: 36,
      maxLines: 2,
      minDurationMs: 600,
      maxDurationMs: 5000,
      minGapMs: 40,
      minLineBalance: 0.2
    }
  }
});

export const DEFAULT_CONFIG = Object.freeze({
  profile: "default",
  include: ["**/*.srt", "**/*.vtt"],
  exclude: ["node_modules/**", ".git/**", "dist/**", "artifacts/**"],
  failOn: "warning",
  maxWarnings: Infinity,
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
  rules: {},
  languages: {},
  ignore: []
});

const ALLOWED_TOP_LEVEL = new Set([
  "$schema",
  "profile",
  "include",
  "exclude",
  "failOn",
  "maxWarnings",
  "thresholds",
  "compare",
  "rules",
  "languages",
  "ignore"
]);
const ALLOWED_THRESHOLDS = new Set([
  "maxCps",
  "maxCharsPerLine",
  "maxLines",
  "minDurationMs",
  "maxDurationMs",
  "minGapMs",
  "minLineBalance"
]);
const ALLOWED_COMPARE = new Set([
  "minCoverage",
  "maxTimingDriftMs",
  "maxCueCountDrift"
]);

export class ConfigError extends Error {
  constructor(message, file) {
    super(file ? `${message} (${file})` : message);
    this.name = "ConfigError";
    this.file = file;
  }
}

function validateNumber(object, key, { min = 0, max = Infinity, integer = false } = {}, file) {
  if (object[key] === undefined) {
    return;
  }
  const value = object[key];
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max ||
      (integer && !Number.isInteger(value))) {
    throw new ConfigError(`"${key}" has an invalid numeric value`, file);
  }
}

function validateThresholds(thresholds, file) {
  if (thresholds === undefined) {
    return;
  }
  if (!thresholds || typeof thresholds !== "object" || Array.isArray(thresholds)) {
    throw new ConfigError('"thresholds" must be an object', file);
  }
  for (const key of Object.keys(thresholds)) {
    if (!ALLOWED_THRESHOLDS.has(key)) {
      throw new ConfigError(`Unknown threshold "${key}"`, file);
    }
  }
  validateNumber(thresholds, "maxCps", { min: Number.EPSILON }, file);
  validateNumber(thresholds, "maxCharsPerLine", { min: 1, integer: true }, file);
  validateNumber(thresholds, "maxLines", { min: 1, integer: true }, file);
  validateNumber(thresholds, "minDurationMs", { min: 0, integer: true }, file);
  validateNumber(thresholds, "maxDurationMs", { min: 1, integer: true }, file);
  validateNumber(thresholds, "minGapMs", { min: 0, integer: true }, file);
  validateNumber(thresholds, "minLineBalance", { min: 0, max: 1 }, file);
}

export function validateConfig(raw, file) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ConfigError("Configuration root must be an object", file);
  }

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_TOP_LEVEL.has(key)) {
      throw new ConfigError(`Unknown configuration key "${key}"`, file);
    }
  }
  if (raw.profile !== undefined && !Object.hasOwn(PROFILE_OVERRIDES, raw.profile)) {
    throw new ConfigError(`Unknown profile "${raw.profile}"`, file);
  }
  if (raw.failOn !== undefined && !["error", "warning", "info", "none"].includes(raw.failOn)) {
    throw new ConfigError('"failOn" must be error, warning, info, or none', file);
  }
  if (raw.maxWarnings !== undefined &&
      (!Number.isInteger(raw.maxWarnings) || raw.maxWarnings < 0)) {
    throw new ConfigError('"maxWarnings" must be a non-negative integer', file);
  }
  for (const key of ["include", "exclude"]) {
    if (raw[key] !== undefined &&
        (!Array.isArray(raw[key]) || raw[key].some((value) => typeof value !== "string"))) {
      throw new ConfigError(`"${key}" must be an array of strings`, file);
    }
  }

  validateThresholds(raw.thresholds, file);
  if (raw.compare !== undefined) {
    if (!raw.compare || typeof raw.compare !== "object" || Array.isArray(raw.compare)) {
      throw new ConfigError('"compare" must be an object', file);
    }
    for (const key of Object.keys(raw.compare)) {
      if (!ALLOWED_COMPARE.has(key)) {
        throw new ConfigError(`Unknown compare setting "${key}"`, file);
      }
    }
    validateNumber(raw.compare, "minCoverage", { min: 0, max: 1 }, file);
    validateNumber(raw.compare, "maxTimingDriftMs", { min: 0, integer: true }, file);
    validateNumber(raw.compare, "maxCueCountDrift", { min: 0, max: 1 }, file);
  }
  if (raw.rules !== undefined) {
    if (!raw.rules || typeof raw.rules !== "object" || Array.isArray(raw.rules)) {
      throw new ConfigError('"rules" must be an object', file);
    }
    for (const [ruleId, severity] of Object.entries(raw.rules)) {
      if (!Object.hasOwn(RULE_DEFINITIONS, ruleId)) {
        throw new ConfigError(`Unknown rule "${ruleId}"`, file);
      }
      if (!["error", "warning", "info", "off"].includes(severity)) {
        throw new ConfigError(`Invalid severity "${severity}" for ${ruleId}`, file);
      }
    }
  }
  if (raw.languages !== undefined) {
    if (!raw.languages || typeof raw.languages !== "object" || Array.isArray(raw.languages)) {
      throw new ConfigError('"languages" must be an object', file);
    }
    for (const [language, thresholds] of Object.entries(raw.languages)) {
      validateThresholds(thresholds, `${file || "configuration"}#languages.${language}`);
    }
  }
  if (raw.ignore !== undefined) {
    if (!Array.isArray(raw.ignore) || raw.ignore.some((entry) => {
      return !entry || typeof entry !== "object" || typeof entry.rule !== "string" ||
        (entry.file !== undefined && typeof entry.file !== "string");
    })) {
      throw new ConfigError('"ignore" must contain objects with rule and optional file strings', file);
    }
  }
  return raw;
}

function mergeConfiguration(raw, source) {
  const profileName = raw.profile || DEFAULT_CONFIG.profile;
  const profile = PROFILE_OVERRIDES[profileName];
  return {
    ...structuredClone(DEFAULT_CONFIG),
    ...profile,
    ...raw,
    profile: profileName,
    thresholds: {
      ...DEFAULT_CONFIG.thresholds,
      ...(profile.thresholds || {}),
      ...(raw.thresholds || {})
    },
    compare: {
      ...DEFAULT_CONFIG.compare,
      ...(profile.compare || {}),
      ...(raw.compare || {})
    },
    rules: { ...DEFAULT_CONFIG.rules, ...(profile.rules || {}), ...(raw.rules || {}) },
    languages: { ...DEFAULT_CONFIG.languages, ...(raw.languages || {}) },
    ignore: [...DEFAULT_CONFIG.ignore, ...(raw.ignore || [])],
    source
  };
}

export function findConfig(startDirectory) {
  let current = path.resolve(startDirectory);
  while (true) {
    for (const name of [".caption-contract.json", "caption-contract.config.json"]) {
      const candidate = path.join(current, name);
      if (existsSync(candidate)) {
        return candidate;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return undefined;
    }
    current = parent;
  }
}

export function loadConfig(options = {}) {
  const cwd = path.resolve(options.cwd || process.cwd());
  const source = options.configPath
    ? path.resolve(cwd, options.configPath)
    : findConfig(cwd);

  if (!source) {
    return mergeConfiguration({}, undefined);
  }
  if (!existsSync(source)) {
    throw new ConfigError("Configuration file does not exist", source);
  }

  let raw;
  try {
    raw = JSON.parse(readFileSync(source, "utf8"));
  } catch (error) {
    throw new ConfigError(`Cannot parse JSON: ${error.message}`, source);
  }
  validateConfig(raw, source);
  return mergeConfiguration(raw, source);
}

export function thresholdsForLanguage(config, language) {
  if (!language) {
    return config.thresholds;
  }
  const primary = language.toLowerCase().split("-")[0];
  return {
    ...config.thresholds,
    ...(config.languages[primary] || {}),
    ...(config.languages[language.toLowerCase()] || {})
  };
}
