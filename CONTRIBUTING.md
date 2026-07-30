# Contributing

Thank you for helping make caption delivery more reliable.

## Before opening code

- Search existing issues.
- Remove confidential dialogue, client names, and unreleased media.
- Reduce parser or rule problems to synthetic SRT/WebVTT cues.
- Link an authoritative format or delivery source when proposing a standard.

## Development

```bash
git clone https://github.com/KanadeK/caption-contract.git
cd caption-contract
npm ci
npm run verify
```

Node.js 20+ is required. There are no runtime dependencies.

## Change contract

Every behavior change should include:

- a real input and deterministic expected output;
- at least one success path and one failure path;
- a false-positive analysis;
- stable rule IDs and source lines;
- user-facing repair guidance;
- documentation and changelog updates when appropriate.

Do not add a rule that merely emits a score without a repair decision. Rules
that require audio, video frames, network calls, or semantic translation
judgment need an architecture discussion before implementation.

## Tests

Useful focused commands:

```bash
node --test test/parser.test.js
node --test test/compare.test.js
node scripts/integration-check.js
node bin/caption-contract.js lint examples/healthy --fail-on warning
```

Full gate:

```bash
npm run verify
npm run package:determinism
```

Do not weaken coverage thresholds, skip a platform matrix, or convert an
expected failure to exit zero merely to make CI green.

## Commits and pull requests

- Keep commits scoped and reviewable.
- Do not commit generated `artifacts/`, `dist/`, coverage, or real subtitle
  assets.
- Explain user impact and false-positive risk.
- List exact validation commands.
- State whether configuration or output schemas change.

By participating, you agree to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
