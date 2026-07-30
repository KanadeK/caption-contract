export const RULE_DEFINITIONS = Object.freeze({
  "parse/invalid-timestamp": {
    title: "Invalid timestamp",
    defaultSeverity: "error",
    description: "The cue timing line is not valid for its subtitle format.",
    fix: "Correct the timestamp shape, then rerun the linter."
  },
  "parse/malformed-cue": {
    title: "Malformed cue",
    defaultSeverity: "error",
    description: "A subtitle block cannot be interpreted as a cue.",
    fix: "Restore the cue index/identifier, timing line, and text block structure."
  },
  "parse/missing-webvtt-header": {
    title: "Missing WebVTT header",
    defaultSeverity: "error",
    description: "A .vtt file must begin with WEBVTT.",
    fix: "Add WEBVTT as the first line followed by a blank line."
  },
  "structure/missing-index": {
    title: "Missing SRT index",
    defaultSeverity: "warning",
    description: "An SRT cue has no numeric sequence index.",
    fix: "Run caption-contract format --write to regenerate sequential indices."
  },
  "structure/non-numeric-index": {
    title: "Non-numeric SRT index",
    defaultSeverity: "warning",
    description: "An SRT cue index contains non-numeric content.",
    fix: "Run caption-contract format --write to regenerate sequential indices."
  },
  "structure/non-sequential-index": {
    title: "Non-sequential SRT index",
    defaultSeverity: "warning",
    description: "SRT cue indices are not a continuous sequence starting at one.",
    fix: "Run caption-contract format --write to regenerate sequential indices."
  },
  "timing/non-positive-duration": {
    title: "Non-positive duration",
    defaultSeverity: "error",
    description: "A cue ends at or before its start time.",
    fix: "Adjust the end time so the cue has a positive duration."
  },
  "timing/out-of-order": {
    title: "Out-of-order cue",
    defaultSeverity: "error",
    description: "Cue start times move backward in the file.",
    fix: "Reorder the cues or correct the affected timestamp."
  },
  "timing/overlap": {
    title: "Overlapping cues",
    defaultSeverity: "error",
    description: "A cue starts before the previous cue ends.",
    fix: "Review the audio and adjust one boundary; Caption Contract never guesses this fix."
  },
  "timing/min-gap": {
    title: "Small cue gap",
    defaultSeverity: "info",
    description: "The gap between adjacent cues is smaller than the configured minimum.",
    fix: "Increase the gap when the delivery profile requires a visible pause."
  },
  "timing/duration-short": {
    title: "Cue duration is too short",
    defaultSeverity: "warning",
    description: "A cue is visible for less than the configured minimum duration.",
    fix: "Extend the cue while preserving a safe gap to adjacent cues."
  },
  "timing/duration-long": {
    title: "Cue duration is too long",
    defaultSeverity: "warning",
    description: "A cue remains visible longer than the configured maximum duration.",
    fix: "Split or retime the cue after reviewing the spoken phrase."
  },
  "readability/reading-speed": {
    title: "Reading speed is too high",
    defaultSeverity: "warning",
    description: "Visible graphemes per second exceed the language-aware threshold.",
    fix: "Shorten the text, split the cue, or give it more screen time."
  },
  "readability/line-length": {
    title: "Caption line is too long",
    defaultSeverity: "warning",
    description: "A visible caption line exceeds the configured grapheme limit.",
    fix: "Insert a linguistically sensible line break or shorten the wording."
  },
  "readability/line-count": {
    title: "Too many caption lines",
    defaultSeverity: "error",
    description: "A cue contains more visible lines than the delivery profile allows.",
    fix: "Split the cue at a natural phrase boundary."
  },
  "readability/line-balance": {
    title: "Unbalanced caption lines",
    defaultSeverity: "info",
    description: "One line is much shorter than the other line in the cue.",
    fix: "Consider a more natural, balanced break without separating grammatical units."
  },
  "content/empty": {
    title: "Empty cue",
    defaultSeverity: "error",
    description: "A cue contains no visible caption text.",
    fix: "Add the intended text or remove the cue."
  },
  "content/trailing-whitespace": {
    title: "Trailing whitespace",
    defaultSeverity: "info",
    description: "Caption text has trailing spaces or tabs.",
    fix: "Run caption-contract format --write for a semantics-preserving cleanup."
  },
  "content/control-character": {
    title: "Control character",
    defaultSeverity: "error",
    description: "Caption text contains a non-printing control character.",
    fix: "Remove the hidden character and save the file as UTF-8."
  },
  "content/unbalanced-markup": {
    title: "Unbalanced caption markup",
    defaultSeverity: "warning",
    description: "Supported inline caption tags are opened and closed inconsistently.",
    fix: "Balance or remove the affected inline formatting tags."
  },
  "content/duplicate-consecutive": {
    title: "Repeated consecutive caption",
    defaultSeverity: "warning",
    description: "Two adjacent cues contain the same visible text.",
    fix: "Confirm whether the repetition is intentional or an export artifact."
  },
  "track/missing-coverage": {
    title: "Source cue lacks target coverage",
    defaultSeverity: "error",
    description: "A source cue is not sufficiently covered by the translated track.",
    fix: "Add or retime the corresponding target-language cue."
  },
  "track/timing-drift": {
    title: "Track timing drift",
    defaultSeverity: "warning",
    description: "Aligned source and target cue boundaries drift beyond the configured limit.",
    fix: "Retain the translation while bringing its outer timing boundary closer to the source."
  },
  "track/cue-count-drift": {
    title: "Cue-count drift",
    defaultSeverity: "warning",
    description: "The source and target tracks have substantially different cue counts.",
    fix: "Review whether cues were accidentally dropped, duplicated, or over-segmented."
  },
  "track/orphan-cue": {
    title: "Orphan target cue",
    defaultSeverity: "warning",
    description: "A target cue has no temporal overlap with the source track.",
    fix: "Remove the stray cue or align it with its source segment."
  },
  "track/numeric-token-loss": {
    title: "Numeric token missing from translation",
    defaultSeverity: "warning",
    description: "A number, percentage, currency value, or URL in the source is absent from aligned target cues.",
    fix: "Verify the value in context and restore it if it was dropped."
  }
});

export function explainRule(ruleId) {
  const rule = RULE_DEFINITIONS[ruleId];
  if (!rule) {
    return undefined;
  }
  return { ruleId, ...rule };
}
