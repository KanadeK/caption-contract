# Architecture

Caption Contract is deliberately small enough to audit and strict enough to
run in CI. The CLI, JavaScript API, and GitHub Action all call the same parser,
analysis, comparison, baseline, and reporter modules.

## Goals

- Deterministic results for the same bytes, configuration, and relative path.
- No subtitle uploads, telemetry, runtime packages, or dynamic rule downloads.
- Exact source locations and stable rule IDs.
- Useful failure behavior: exit `1` for contract findings and exit `2` for
  usage/configuration/input failures.
- Semantics-preserving formatting only.
- Testable core functions that do not call `process.exit`.

## Non-goals

- Speech recognition, translation, spelling correction, or generative review.
- Video rendering and visual occlusion detection.
- Automatic linguistic line breaking.
- Claiming compliance with every broadcaster or streaming platform.
- Replacing a final human accessibility and localization review.

## Data flow

```mermaid
flowchart LR
  input["SRT / WebVTT bytes"] --> parser["parser.js"]
  config["strict JSON config"] --> analysis["analyze.js"]
  parser --> document["normalized document model"]
  document --> analysis
  document --> compare["compare.js"]
  source["source track"] --> compare
  analysis --> findings["stable findings"]
  compare --> findings
  baseline["baseline fingerprints"] --> filter["baseline.js"]
  findings --> filter
  filter --> reporters["terminal / JSON / HTML / SARIF"]
  filter --> gate["exit-code gate"]
  document --> formatter["safe formatter"]
```

## Module boundaries

| Module | Responsibility | Important constraint |
| --- | --- | --- |
| `src/parser.js` | Parse SRT/WebVTT into cues and diagnostics | Never hides malformed blocks |
| `src/config.js` | Search, validate, profile, and merge JSON config | Unknown keys and rules fail |
| `src/discover.js` | Resolve files, directories, and simple globs | Skips symlinks and dependency/build trees |
| `src/analyze.js` | Apply single-track rules | Findings use one shared shape |
| `src/compare.js` | Compare source and target track timelines | Uses temporal coverage, not cue-number equality |
| `src/baseline.js` | Record and filter stable fingerprints | Baselines suppress exact identities only |
| `src/formatter.js` | Serialize canonical SRT/WebVTT | Refuses parser errors; never retimes |
| `src/reporters/*` | Produce four report formats | Public reports omit absolute paths |
| `src/cli.js` | Parse commands and map outcomes to exit codes | Core functions return; bin alone sets exit code |
| `action/index.js` | Invoke the real CLI and emit annotations | Uses `process.execPath`; no shell or package install |

## Document model

A parsed document contains:

```js
{
  file,
  format,       // "srt" or "vtt"
  source,       // normalized UTF-8 text
  header,       // WebVTT header lines
  blocks,       // cue and preserved raw WebVTT blocks
  cues: [{
    index,
    rawIndex,
    id,
    startMs,
    endMs,
    settings,
    textLines,
    text,
    line,
    textLine
  }],
  diagnostics
}
```

Time is represented as integer milliseconds. Text measurements use
`Intl.Segmenter` grapheme boundaries so surrogate pairs and combining marks are
not treated as arbitrary UTF-16 units.

## Finding identity

Every finding contains:

- `ruleId`, title, severity, message, and repair suggestion;
- relative file path and line;
- optional cue index, timing, and metrics;
- a 20-character SHA-256-derived fingerprint.

Cue findings fingerprint the rule, relative path, timing boundary, and
normalized visible cue text. Parser findings use rule and source line. This
makes unchanged debt suppressible while ensuring a moved or materially changed
problem is reviewed again.

Absolute paths exist only inside the in-process finding for local consumers.
JSON, SARIF, and HTML reporters remove them.

## Cross-track alignment

Source and target cue numbers are not required to match because translation can
legitimately split or merge cues. For every source cue, the comparison engine:

1. finds every target cue with positive temporal intersection;
2. unions those intersections so overlapping target cues are not double-counted;
3. divides covered time by source duration;
4. compares the outer aligned target boundaries with the source boundaries;
5. checks numeric and URL tokens across the combined aligned text.

Target cues with no source intersection are reported separately. A global cue
count ratio is a warning signal, not the alignment algorithm.

## Safe formatter invariants

The formatter is allowed to change only representation:

- SRT sequence indices;
- legal timestamp separators;
- line endings, block spacing, BOM, and trailing whitespace.

The following values must survive exactly:

- cue start and end milliseconds;
- visible text after trimming only trailing whitespace;
- WebVTT cue IDs and settings;
- WebVTT header metadata and raw `NOTE`, `STYLE`, or `REGION` blocks.

A parser diagnostic blocks formatting because serializing an incomplete model
could destroy data.

## GitHub Action

The committed action spawns `bin/caption-contract.js` with the same Node
executable that runs the action. It requests JSON output, converts findings to
workflow annotations, appends a Markdown summary, writes numeric outputs, and
returns the CLI status.

It does not invoke `npm`, a shell, or a remote API. Consumers can review every
runtime file at the pinned release tag.

## Packaging

`scripts/package-release.js` produces:

- an npm-compatible `.tgz`;
- a deterministic ZIP with normalized timestamp and file modes;
- `release-manifest.json`;
- `SHA256SUMS.txt`.

`scripts/determinism-check.js` builds twice with a 1.3-second separation and
compares checksums. This catches release inputs that accidentally embed the
current time.

## Adding a rule

1. Add a stable ID and documentation to `src/rules.js`.
2. Implement the measurable condition in `analyze.js` or `compare.js`.
3. Use `createFinding`; do not invent a second finding shape.
4. Add a healthy fixture, a failing fixture, boundary tests, and an ignore or
   severity-override test.
5. Document false-positive risk and a repair path in `docs/rules.md`.
6. Run `npm run verify`.

Rules that need audio, video frames, semantic translation judgment, or network
data are outside the v0 architecture.
