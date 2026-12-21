<div align="center">
  <img src="docs/assets/banner.svg" alt="Caption Contract — local caption quality gates" width="100%">
</div>

<div align="center">

[![CI](https://github.com/KanadeK/caption-contract/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/caption-contract/actions/workflows/ci.yml)
[![CodeQL](https://github.com/KanadeK/caption-contract/actions/workflows/codeql.yml/badge.svg)](https://github.com/KanadeK/caption-contract/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/KanadeK/caption-contract)](https://github.com/KanadeK/caption-contract/releases)
[![Coverage](https://img.shields.io/badge/coverage-97.70%25-brightgreen)](#acceptance)
[![Runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-70e1f5)](package.json)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

**Make caption quality regressions fail like tests—without uploading unreleased dialogue.**

[中文说明](README.zh-CN.md) · [Rules](docs/rules.md) · [Architecture](docs/architecture.md) · [Repair guide](docs/repair.md)

</div>

Caption Contract is a zero-runtime-dependency CLI, JavaScript library, and
GitHub Action for SRT and WebVTT quality assurance. It catches broken timing,
unreadable cues, malformed markup, and translation-track drift; records stable
baselines for legacy projects; and emits terminal, JSON, standalone HTML, or
SARIF reports.

It is a quality gate, not another subtitle editor. It does not transcribe,
translate, upload, or silently rewrite dialogue.

## Why this exists

Caption delivery often lives between video editors, localization vendors, web
builds, and accessibility review. A file can parse in one editor yet still
contain overlaps, 300 ms cues, missing translated segments, or an accidental
number change. Review is usually manual and regressions are hard to spot.

Existing tools tend to optimize for a different job:

| Tool category | Good at | Missing contract |
| --- | --- | --- |
| Desktop subtitle editors | Human timing and visual review | Reproducible CI gate and baseline |
| Format converters | SRT/VTT conversion | Readability and cross-track QA |
| One-shot auto-fixers | Reflowing one file | Team configuration, SARIF, regression control |
| Cloud caption checkers | Convenient browser UI | Private local processing and reviewable rules |
| Caption Contract | Deterministic QA and regression gating | Deliberately leaves creative edits to humans |

## What is real today

- Parses SRT and WebVTT, including WebVTT cue IDs, settings, header metadata,
  `NOTE`, `STYLE`, and `REGION` blocks.
- Reports exact source lines for malformed timestamps and cue structure.
- Checks duration, order, overlap, minimum gap, reading speed, grapheme-aware
  line length, line count, balance, duplicate text, hidden control characters,
  whitespace, and inline markup.
- Applies per-language thresholds inferred from names such as
  `episode.zh-Hans.srt`.
- Compares one source track with one or many target tracks for temporal
  coverage, outer-boundary drift, cue-count drift, orphan cues, and lost
  numbers, percentages, currencies, or URLs.
- Creates stable-fingerprint baselines so an existing catalog can reject only
  new debt while old findings are repaired.
- Emits stylish terminal output, machine-readable JSON, SARIF 2.1.0, and a
  self-contained local HTML report.
- Safely normalizes indices, timestamp separators, line endings, and trailing
  whitespace. It never guesses dialogue, line breaks, or timing.
- Runs as a committed JavaScript action with no install step and no network
  access to subtitle content.

## Install

Caption Contract is distributed through immutable GitHub Releases.

```bash
# Install directly from the tagged GitHub source
npm install --global github:KanadeK/caption-contract#v0.1.1

# Or download caption-contract-0.1.1.tgz from Releases, then:
npm install --global ./caption-contract-0.1.1.tgz
```

Node.js 20 or newer is required. The package has no runtime dependencies.

For repository development:

```bash
git clone https://github.com/KanadeK/caption-contract.git
cd caption-contract
npm ci
npm run verify
```

## Sixty-second workflow

```bash
# Create a reviewed configuration
caption-contract init

# Check a file, directory, or quoted glob
caption-contract lint captions
caption-contract lint "captions/**/*.vtt" --fail-on warning

# Compare an English source with two localized tracks
caption-contract compare \
  captions/episode.en.srt \
  captions/episode.zh.srt \
  captions/episode.ja.srt

# Produce reports that stay on the machine
caption-contract lint captions --format html --output caption-report.html
caption-contract lint captions --format sarif --output caption-report.sarif
```

Exit code `0` means the configured contract passed, `1` means active findings
crossed the gate, and `2` means usage, configuration, parsing, or input failed.

## A failure is actionable

```text
captions/interview.en.srt
      6  error      Cue overlaps cue 1 by 100 ms.  timing/overlap
     11  error      Cue has 3 lines; maximum is 2.  readability/line-count
     21  warning    Cue repeats the visible text from cue 4.  content/duplicate-consecutive

3 finding(s), 2 error(s), 1 warning(s), 0 info
```

Every finding includes a stable rule ID, source line, severity, explanation,
repair guidance, and fingerprint. Use `caption-contract explain
timing/overlap` for rule-level help.

## Configuration

`caption-contract init` writes `.caption-contract.json`. Configuration is
strict: misspelled keys and unknown rules fail with exit code `2` rather than
being silently ignored.

```json
{
  "$schema": "https://raw.githubusercontent.com/KanadeK/caption-contract/main/schemas/config.schema.json",
  "profile": "default",
  "include": ["captions/**/*.srt", "captions/**/*.vtt"],
  "exclude": ["archive/**"],
  "failOn": "warning",
  "thresholds": {
    "maxCps": 20,
    "maxCharsPerLine": 42,
    "maxLines": 2,
    "minDurationMs": 833,
    "maxDurationMs": 7000,
    "minGapMs": 80,
    "minLineBalance": 0.25
  },
  "compare": {
    "minCoverage": 0.8,
    "maxTimingDriftMs": 500,
    "maxCueCountDrift": 0.25
  },
  "languages": {
    "zh": {
      "maxCps": 12,
      "maxCharsPerLine": 20
    }
  },
  "rules": {
    "timing/min-gap": "off",
    "readability/line-length": "error"
  }
}
```

The `default`, `broadcast`, and `short-form` profiles are starting points, not
claims of compliance with a particular platform. Delivery requirements vary;
review the thresholds with the people who own the final caption standard.

## Ratchet an existing catalog with a baseline

Do not turn the baseline into a permanent ignore file. Record the current debt,
fail on new findings, then regenerate the baseline only after review.

```bash
caption-contract baseline captions --output .caption-contract-baseline.json
caption-contract lint captions --baseline .caption-contract-baseline.json
```

Fingerprints use rule, relative path, timing identity, and cue identity. Moving
or materially changing a problematic cue intentionally makes it visible again.

## GitHub Action

```yaml
name: Caption quality

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  captions:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: KanadeK/caption-contract@v0.1.1
        with:
          paths: |
            captions/**/*.srt
            captions/**/*.vtt
          config: .caption-contract.json
          baseline: .caption-contract-baseline.json
          fail-on: warning
```

The action creates inline workflow annotations, a Markdown step summary, and
numeric outputs named `errors`, `warnings`, `findings`, and `suppressed`.
Pinning the exact release tag keeps the workflow immutable.

For GitHub Code Scanning, run the CLI with `--format sarif` and upload the
result with `github/codeql-action/upload-sarif@v4`.

## Safe formatting contract

```bash
caption-contract format captions --check
caption-contract format captions --write
```

The formatter may:

- renumber SRT cues sequentially;
- use comma milliseconds for SRT and dot milliseconds for WebVTT;
- normalize UTF-8 BOM, line endings, block spacing, and trailing whitespace;
- retain WebVTT header metadata, IDs, settings, and non-cue blocks.

It will not:

- alter start or end times;
- split, merge, translate, or paraphrase cues;
- invent missing content;
- format a file that still has parser-level diagnostics.

Use version control or a copy when writing to irreplaceable media assets.

## JavaScript API

```js
import {
  analyzeDocument,
  loadConfig,
  parseSubtitle
} from "caption-contract";

const document = parseSubtitle(sourceText, { file: "episode.en.srt" });
const config = loadConfig({ cwd: process.cwd() });
const findings = analyzeDocument(document, config, { cwd: process.cwd() });
```

All library operations are local and deterministic for the same source,
configuration, and relative path.

## Acceptance

These commands exercise success, expected failure, integration, reports,
packaging, security, and author hygiene:

```bash
npm ci
npm run verify

# Expected: exit 0
node bin/caption-contract.js lint examples/healthy --fail-on warning
node bin/caption-contract.js compare \
  examples/tracks/product-demo.en.srt \
  examples/tracks/product-demo.zh.srt \
  --fail-on warning

# Expected: exit 1 with real findings
node bin/caption-contract.js lint examples/broken --format json

# Time-separated byte comparison of release artifacts
npm run package:determinism
npm run package:smoke

# Run after committing, from a clean worktree
npm run release:check
```

The v0.1.1 gate contains 59 tests with 97.70% line, 88.89% branch, and 95.95%
function coverage, plus a spawned-CLI integration scenario.

If any command fails, follow the [repair guide](docs/repair.md). It separates
caption findings, parser failures, environment failures, CI failures, and
release/authentication failures instead of recommending a blind reinstall.

## Standards and scope

The WebVTT parser follows the structure defined by the
[W3C WebVTT specification](https://www.w3.org/TR/webvtt1/). Default
readability rules are conservative starting points informed by public
captioning guidance such as the
[DCMP Captioning Key](https://dcmp.org/captioningkey/print). WCAG explains why
captions must include meaningful non-dialogue audio, speaker identification,
and other equivalents; see
[Understanding WCAG 1.2.2](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html).

Caption Contract can detect measurable file defects. It cannot decide whether
a translation is accurate, a line break is linguistically ideal, sound effects
are complete, or captions visually obscure important action. Human review is
still part of delivery.

## Privacy and security

- Subtitle contents never leave the process.
- No telemetry, accounts, remote configuration, or runtime packages.
- Reports contain paths, metrics, and selected numeric tokens; inspect reports
  before sharing them outside the project.
- Security issues belong in the private process described in
  [SECURITY.md](SECURITY.md), not a public issue.

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md). Every rule change needs a
synthetic fixture, a false-positive argument, a deterministic expected result,
and a repair path.

Caption Contract is available under the [MITNC-1.0](LICENSE).
