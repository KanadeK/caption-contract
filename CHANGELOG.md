# Changelog

All notable changes are documented here. The project follows Semantic
Versioning.

## [0.1.1] - 2026-07-30

### Fixed

- Replaced ambiguous markup and trailing-whitespace regular expressions with
  bounded linear scans, closing four CodeQL alerts for adversarial subtitle
  input.
- Upgraded the documented and CI action references to the current
  `actions/checkout@v7` and `actions/setup-node@v7` releases.

## [0.1.0] - 2026-07-30

### Added

- SRT and WebVTT parsing with source-line diagnostics.
- Configurable timing, readability, content, and structure rules.
- Source/translation track comparison for temporal coverage, timing drift,
  cue-count drift, orphan cues, and numeric token retention.
- Stable-fingerprint baselines for ratcheting down legacy findings.
- Stylish, JSON, SARIF 2.1.0, and standalone HTML reports.
- A safe formatter that normalizes structure without rewriting words or timing.
- A zero-runtime-dependency CLI, JavaScript API, and GitHub Action.
- Deterministic npm and ZIP release packaging with SHA-256 checksums.

[0.1.1]: https://github.com/KanadeK/caption-contract/releases/tag/v0.1.1
[0.1.0]: https://github.com/KanadeK/caption-contract/releases/tag/v0.1.0
