# Rules

The default profile is a conservative starting point. A delivery owner should
review thresholds for the language, audience, platform, and program type.

Use `caption-contract explain <rule-id>` to print the same description and
repair guidance from the installed version.

## Default thresholds

| Setting | Default | Meaning |
| --- | ---: | --- |
| `maxCps` | 20 | Maximum visible graphemes per second |
| `maxCharsPerLine` | 42 | Maximum visible graphemes on one line |
| `maxLines` | 2 | Maximum lines in one cue |
| `minDurationMs` | 833 | Minimum positive cue duration |
| `maxDurationMs` | 7000 | Maximum cue duration |
| `minGapMs` | 80 | Preferred gap between non-overlapping cues |
| `minLineBalance` | 0.25 | Shorter-line length divided by longer-line length |
| `minCoverage` | 0.8 | Source time covered by aligned target cues |
| `maxTimingDriftMs` | 500 | Maximum outer boundary drift |
| `maxCueCountDrift` | 0.25 | Maximum absolute cue-count ratio |

Inline markup is removed before length and speed measurements. Whitespace is
collapsed for total reading speed. `Intl.Segmenter` counts grapheme clusters.

## parse/invalid-timestamp

**Default:** error

The timing line does not match the supported SRT or WebVTT timestamp shape.
Correct the timestamp before any formatting. Caption Contract does not guess a
replacement because one typo can move a cue by minutes or hours.

## parse/malformed-cue

**Default:** error

A block has no timing line or has unexpected content around it. Restore the
cue structure manually. The formatter refuses this file to avoid data loss.

## parse/missing-webvtt-header

**Default:** error

A `.vtt` file must start with `WEBVTT`. Add the header and a blank line. This
rule checks structure; it does not claim full browser conformance.

## structure/missing-index

**Default:** warning

An SRT cue starts with a timing line and has no numeric index. If every cue can
still be parsed, `caption-contract format --write` can regenerate indices.

## structure/non-numeric-index

**Default:** warning

The SRT index contains non-numeric content. Inspect unexpected extra lines,
then use the safe formatter when parsing is otherwise clean.

## structure/non-sequential-index

**Default:** warning

The SRT index differs from its one-based position. The formatter can repair
this without changing text or timing.

## timing/non-positive-duration

**Default:** error

The cue ends at or before its start. Review the audio and set a positive
duration. This is never auto-fixed.

## timing/out-of-order

**Default:** error

Cue start times move backward in file order. Correct the timestamp or reorder
the cue block after checking intent.

## timing/overlap

**Default:** error

The cue begins before the previous cue ends. Overlap can be intentional in
some positioned or multi-speaker formats; disable or lower the rule only when
the delivery format and player support that behavior.

## timing/min-gap

**Default:** info

Two non-overlapping cues have less than `minGapMs` between them. This is
profile-dependent and may be disabled. It never duplicates an overlap error.

## timing/duration-short

**Default:** warning

The positive duration is below `minDurationMs`. Extend the cue only after
checking adjacent boundaries.

## timing/duration-long

**Default:** warning

The duration exceeds `maxDurationMs`. Human review should decide whether to
split, shorten, or retain the cue.

## readability/reading-speed

**Default:** warning

Visible grapheme count divided by positive duration in seconds exceeds
`maxCps`. Language overrides are recommended. This metric cannot judge the
complexity or familiarity of the wording.

## readability/line-length

**Default:** warning

One visible line exceeds `maxCharsPerLine`. Add a linguistically sound line
break or revise the text. The formatter intentionally does neither.

## readability/line-count

**Default:** error

The cue contains more than `maxLines`. Some positioning formats allow more
lines; configure the project rather than accepting an accidental export.

## readability/line-balance

**Default:** info

For exactly two lines, the shorter-to-longer length ratio is below
`minLineBalance`. A balanced line is not automatically a good linguistic
break, so this remains informational by default.

## content/empty

**Default:** error

The cue has no visible text after markup removal. Add the intended content or
remove the cue.

## content/trailing-whitespace

**Default:** info

One text line ends in spaces or tabs. The safe formatter can remove it.

## content/control-character

**Default:** error

Text contains a non-printing C0 or DEL character other than legal line breaks.
Remove the hidden byte and save the file as UTF-8.

## content/unbalanced-markup

**Default:** warning

Supported inline tags such as `<b>`, `<i>`, `<u>`, `<c>`, `<v>`, or `<lang>`
are closed in an inconsistent order or left open. Review the source because
different players recover malformed markup differently.

## content/duplicate-consecutive

**Default:** warning

Adjacent cues contain the same normalized visible text. Repetition may be
intentional, but it is also a common transcription or export artifact.

## track/missing-coverage

**Default:** error

The union of target-cue intersections covers less than `minCoverage` of a
source cue. Cue numbers are not compared; legitimate splits and merges work.

## track/timing-drift

**Default:** warning

The first aligned target start or last aligned target end differs from the
source boundary by more than `maxTimingDriftMs`.

## track/cue-count-drift

**Default:** warning

The absolute target/source cue-count ratio exceeds `maxCueCountDrift`. This is
a coarse signal; actual matching still uses temporal coverage.

## track/orphan-cue

**Default:** warning

A target cue has no positive temporal intersection with any source cue.
Confirm whether it is a legitimate language-specific addition or a stray cue.

## track/numeric-token-loss

**Default:** warning

A number, percentage, currency amount, or URL from a source cue is absent from
the combined aligned target text. Currency symbols and localized unit words do
not need to match; the numeric value does. The rule cannot determine whether a
different number is a correct localization, so human review is required.

## Severity and ignores

Change severity by stable rule ID:

```json
{
  "rules": {
    "timing/min-gap": "off",
    "readability/line-length": "error"
  }
}
```

Narrow, reviewed ignores accept a rule and optional file glob:

```json
{
  "ignore": [
    {
      "rule": "timing/overlap",
      "file": "captions/karaoke/**/*.vtt"
    }
  ]
}
```

Prefer a baseline for temporary legacy debt and a rule override for an
intentional project-wide standard.
