# Notes benchmark

How good are the generated class notes? Two yardsticks, run with `scripts/notes-benchmark.ts`:

1. **The built-in score** (`lib/notes/quality.ts`): figures and names checked against the class, coverage of every tenth of the class, shape, and a separate reviewer that lists the class's topics and marks each as covered, partly covered or missing.
2. **A hand-written reference**: Sagar's own Granola notes for the same two classes (Economics Mastery with Ronak, Session 1 on 5 Nov and Session 2 on 13 Nov). Every point of the reference is marked covered, partly covered or missing in the generated notes. This is the honest yardstick, because the reference was made by a person who was in the room.

The reference files are personal and kept out of the repo (`benchmarks/gold/`). Results of the runs are in `benchmarks/results/`.

## Results: share of the reference's points covered

| Session | First version | After rubric and writer fixes | With the slide deck |
|---|---|---|---|
| 1 (125 min, 41 reference points) | 63% | 78% | **84%** (30 full, 9 partial, 2 missing) |
| 2 (102 min, 49 reference points) | 76% | 82% | not measured (see below) |

## What the benchmark found

- **The first built-in score was far too generous.** Session 1 scored 97/100 while covering only 63% of the reference: the whole protein-snack negotiation exercise, with every company's numbers, was missing. The reviewer had been asked for one coverage mark, and it gave full marks.
- **Fixes that moved the numbers:** the reviewer now lists the class's topics first and marks each one (it can no longer give "covered" in general); the writer is told to give every exercise, simulation and case its own section with the real numbers and the outcome, to keep the instructor's framing of the course and what comes next, and to name every item in a list; recurring figures are checked against the notes.
- **The deck helps** with spelling of terms and with structure. Captions are automatic speech-to-text and mangle names ("parto" for "Pareto", "MOOWR" is not in Session 2's captions at all).
- **Some misses cannot be fixed from captions.** In Session 2, three of the reference's seven missed points (the 1-in-5 iPhones figure, the 500+ tariff rates, MOOWR vs SEZ) do not appear in the transcript in a usable form. Notes written from captions alone have a ceiling below 100%.
- **The built-in score still reads higher than the reference coverage** (96-97 against 78-84%). Read "Excellent" as "accurate, complete enough to learn from, well organised", not "as complete as a person's notes". The score is kept honest by a bar: under 60 is never shown, and under 80 is rewritten once or twice.
- **Where the notes go beyond the reference:** they also hold things the human notes left out (instructor background, extra definitions, the exact simulation parameters).

## Not measured

Session 2 with its deck was not re-run: the Gemini key is on the free plan and the day's allowance for every main model was used up by earlier benchmark runs. `lib/notes/ai.ts` moves to the next model when one is used up, but all of them were spent.

## Re-running

```bash
node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/notes-benchmark.ts https://youtube.com/live/VBkT6Z9RPcM \
  --course "Economics Mastery with Ronak" --instructor "Ronak Pol" --title "Session 2" --date 2026-11-13 \
  --deck "path/to/Lecture 2_Trade.pdf" --gold benchmarks/gold/economics-session-2.md \
  --out benchmarks/results/economics-session-2-deck.json
```
