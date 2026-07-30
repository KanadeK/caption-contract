# Project research and differentiation

This note records the v0.1.0 selection boundary as of 2026-07-30. It is not a
promise that any open-source project will receive a particular number of stars.
Demand, distribution, maintenance, trust, and timing all matter.

## Candidate screen

Four practical, non-shell directions were compared against existing projects
and recent user discussions.

| Direction | Evidence of need | Existing-tool pressure | Decision |
| --- | --- | --- | --- |
| Browser extension security scanner | Real permission and update risk | Several recent scanners already combine unpacking, permissions, suspicious code, and diffing | Rejected as crowded |
| EPUB repair CLI | Authors report broken internal links and packaging failures | EPUBCheck, Calibre/Sigil workflows, and newer repair tools already cover broad validation/repair | Rejected as overlap-heavy |
| iCalendar validator/diff | RFC and timezone failures are real | A few validators and an Action exist, but the addressable workflow is narrower | Kept as a future-independent idea, not built here |
| Caption quality contract | Creators report timing, SRT/VTT conversion, privacy, multilingual drift, and manual correction pain | Editors and fixers exist; a local baseline-driven CI/SARIF contract is uncommon | Selected |

Examples inspected during research:

- [`yigitkonur/cli-subtitle-linter`](https://github.com/yigitkonur/cli-subtitle-linter)
  repairs and validates SRT files with fixed delivery assumptions.
- [`gsantiago/subtitle.js`](https://github.com/gsantiago/subtitle.js) is a
  useful SRT/WebVTT parsing and manipulation library.
- [`cawel/subtitles-validator`](https://github.com/cawel/subtitles-validator)
  checks two basic SRT timing conditions.
- [`faph/icalendar-validator`](https://github.com/faph/icalendar-validator)
  validates iCalendar files.
- [`codebruinc/ics-validator-action`](https://github.com/codebruinc/ics-validator-action)
  provides an ICS validation Action.
- [`ernestofgonzalez/epub-utils`](https://github.com/ernestofgonzalez/epub-utils)
  inspects EPUB files from a CLI.

Recent community discussions also show recurring subtitle workflow pain:

- creators still spend substantial time correcting alignment and segmentation
  after transcription;
- people avoid browser converters because unpublished files must be uploaded;
- multilingual SRT/VTT management remains a manual pipeline;
- overlap and drift failures often receive one-off scripts instead of reusable
  project gates.

Representative discussions:

- [Managing SRT/VTT files across multiple languages](https://www.reddit.com/r/editors/comments/1s2mgg1/managing_srtvtt_files_across_multiple_languages/)
- [A local subtitle toolbox motivated by upload privacy](https://www.reddit.com/r/SideProject/comments/1v52z7n/built_a_free_subtitle_tool_because_i_was_tired_of/)
- [Testing subtitle quality before archival](https://www.reddit.com/r/DataHoarder/comments/1txmrjs/dumb_thing_to_say_but_always_test_your_subtitles/)
- [Creator alignment and segmentation correction workload](https://www.reddit.com/r/DesiFounder/comments/1rmqs4g/update_working_on_a_subtitle_alignment_tool_for/)

## Deliberate differentiation

Caption Contract does not compete on transcription, visual editing, format
count, or aggressive auto-fixing. Its contract is:

1. local and deterministic;
2. shared by CLI, library, and Action;
3. configuration-driven and language-aware;
4. able to compare translated timelines without assuming equal cue numbers;
5. baseline-aware so established catalogs can ratchet quality;
6. reportable as SARIF for engineering workflows;
7. conservative about writes.

The nearest new SRT fixer rewrites long blocks and timings. Caption Contract
instead treats timing and dialogue as human-owned data, supports WebVTT, tracks
source locations, compares multiple language tracks, fingerprints debt, and
integrates with CI.

## Discoverability choices

The repository name is short, pronounceable, and describes the product model.
The description and topics use the terms people search for:

- SRT, WebVTT, subtitles, captions;
- accessibility and localization;
- linter, CI, SARIF, and GitHub Action.

The project also includes:

- a sixty-second quick start;
- synthetic success and failure data;
- a visible expected-failure command;
- bilingual documentation;
- zero-runtime-dependency installation;
- a committed Action;
- release assets with checksums;
- repair guidance rather than only feature claims.

These improve usefulness and trust. They do not justify manufactured stars,
spam, misleading benchmarks, or claims of platform certification.

## Standards boundary

Format and accessibility references are primary sources:

- [W3C WebVTT](https://www.w3.org/TR/webvtt1/)
- [W3C Understanding WCAG 1.2.2](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html)
- [DCMP Captioning Key](https://dcmp.org/captioningkey/print)

Thresholds remain configurable because public guidance differs by audience,
language, medium, and delivery organization.
