# Failure and repair guide

Start with the exit code and the first failing stage. Do not regenerate a
baseline, disable a rule, or reinstall dependencies until the category is
known.

## Exit code map

| Exit | Meaning | First action |
| ---: | --- | --- |
| `0` | Contract passed | Continue the delivery pipeline |
| `1` | Findings crossed the gate or formatting drift exists | Read rule IDs and source lines |
| `2` | Usage, config, input, parser, or environment failure | Fix command/config/input before reviewing quality |

## Caption findings: exit 1

1. Re-run one file in terminal form:

   ```bash
   caption-contract lint path/to/file.srt --no-color
   ```

2. Explain the first rule:

   ```bash
   caption-contract explain timing/overlap
   ```

3. Open the exact reported source line in a subtitle editor.
4. For timing, translation, line breaking, or content rules, review audio and
   video before editing.
5. Re-run the same command and then the full project command.

Only `structure/*` index findings and `content/trailing-whitespace` are normally
repairable by `format --write`. Formatter checks do not fix time or dialogue.

## Parser failures

Run:

```bash
caption-contract lint file.srt --format json
```

Common repairs:

- `parse/invalid-timestamp`: use `HH:MM:SS,mmm` for SRT and a legal dot
  timestamp for WebVTT.
- `parse/malformed-cue`: restore the index/identifier, timing line, and text
  block; remove unexpected lines between them.
- `parse/missing-webvtt-header`: add `WEBVTT`, then a blank line.

Do not run `format --write` until parser diagnostics are gone. The refusal is a
data-loss guard.

## Suspected false positive

1. Confirm the project configuration being used; JSON output reports its path.
2. Check filename-based language inference or pass `--lang`.
3. Compare the metric in JSON with the project delivery standard.
4. Reproduce with a minimal synthetic cue.
5. If the behavior is project-specific, use a severity override or narrow
   ignore with a comment in version control.
6. If the rule is generally wrong, open an issue with the synthetic cue,
   command, version, expected metric, and authoritative guidance.

Never attach confidential client or unreleased dialogue to a public issue.

## Baseline problems

If a baseline cannot be read, validate that it is JSON with:

```json
{
  "schemaVersion": 1,
  "fingerprints": []
}
```

If previously suppressed findings reappear, inspect whether the file path,
timing, or cue text changed. That identity change is intentional. Repair the
cue or review and regenerate the baseline:

```bash
caption-contract baseline captions --output baseline.next.json
git diff --no-index .caption-contract-baseline.json baseline.next.json
```

Replace the committed baseline only after reviewing that diff. Never generate
a baseline in CI merely to make CI green.

## Formatter recovery

Use check mode first:

```bash
caption-contract format captions --check
```

Before write mode, commit or copy irreplaceable files. If the result is not
wanted, restore only those subtitle files using your version-control workflow;
do not reset unrelated work.

The formatter is idempotent. A successful write followed by `--check` should
exit `0`. If it does not, file an issue with a synthetic reproducer.

## Configuration exit 2

Caption Contract rejects unknown keys and invalid numeric ranges.

```bash
node -e "JSON.parse(require('fs').readFileSync('.caption-contract.json','utf8'))"
caption-contract lint captions --config .caption-contract.json
```

Check:

- the JSON parses;
- `profile` is `default`, `broadcast`, or `short-form`;
- severities are `error`, `warning`, `info`, or `off`;
- percentage-like compare settings are between zero and one;
- every rule ID exists in `docs/rules.md`;
- glob paths use forward slashes in configuration.

## Node or install failure

```bash
node --version
npm --version
npm ci --ignore-scripts
node bin/caption-contract.js --version
```

Node must be 20 or newer. The project has no runtime dependencies, so a
registry outage should not affect an installed Release artifact. For source
development, `npm ci` verifies the committed lockfile.

On Windows PowerShell, execution policy can block `npm.ps1`. Call `npm.cmd`
interactively or invoke npm through its CLI JavaScript. Project scripts invoke
child Node commands with `process.execPath` and do not shell out to `npm.cmd`.

## CI failure

1. Open the first failed matrix job, not only the aggregate badge.
2. Reproduce its Node version locally when possible.
3. Run `npm ci --ignore-scripts`, then `npm run verify`.
4. If the local Action step fails, run its equivalent CLI command.
5. If Windows alone fails, check path separators, shell assumptions, and line
   endings; do not skip the job.
6. If CodeQL fails before analysis, inspect workflow permissions and current
   supported action major.

The CI matrix covers Node 20 and 24 on Ubuntu and Windows. The full gate also
tests the committed Action and release-shaped package.

## Packaging failure

```bash
npm run package
npm run package:determinism
npm run package:smoke
```

Expected files:

- `dist/caption-contract-0.1.1.tgz`
- `dist/caption-contract-v0.1.1.zip`
- `dist/release-manifest.json`
- `dist/SHA256SUMS.txt`

If determinism fails:

1. compare the two checksum lists printed by the script;
2. inspect newly packaged files for timestamps, absolute paths, random IDs, or
   unordered directory traversal;
3. verify that `dist/`, `artifacts/`, and coverage output are excluded;
4. fix the producer rather than accepting a second hash.

The check deliberately waits 1.3 seconds between builds so same-second
timestamps cannot hide nondeterminism.

## Release check failure

Run from a committed, clean worktree:

```bash
git status --short
git shortlog -sne HEAD
git log --format=fuller
git log --format=%B | findstr /i "Co-authored-by"
npm run release:check
```

All author and committer identities must be
`KanadeK <121669563+KanadeK@users.noreply.github.com>`, and release history must
not contain `Co-authored-by` trailers.

When running on a tag, `vX.Y.Z` must equal the package version.

## GitHub authentication or publication failure

Local green checks do not prove a public release.

```bash
gh auth status
gh auth login -h github.com
gh auth status
```

After authentication:

1. push the exact clean commit;
2. wait for CI and CodeQL;
3. push the annotated version tag;
4. wait for the Release workflow;
5. download every Release asset;
6. verify `SHA256SUMS.txt`;
7. inspect public repository visibility, topics, license, contributor list, tag,
   release notes, and Action files.

If push fails with a transient Git Smart HTTP TLS error, retry the same commit
with an explicitly supported HTTP version only after confirming the remote.
Do not move an already public immutable version tag; issue a patch version.

## Security report

Do not open a public issue for a vulnerability or leaked subtitle content.
Follow [SECURITY.md](../SECURITY.md). If a credential appears in a report or
history, revoke it before cleaning history; deleting the visible file is not
sufficient.
