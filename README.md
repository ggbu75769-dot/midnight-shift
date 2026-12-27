# Midnight Shift

The pager rang at 01:30. The all-clear arrived at 01:30. Did the incident last zero minutes?

Look at [the returned excerpt](evidence/fold.json). The first reading is UTC−04:00, the second UTC−05:00. An hour passed. If a log drops both offsets, the honest answer changes to “we need the original timestamps”.

This is a six-card, offline Knolo pack for people building incident timelines. Each card has a question, two offset-bearing records, their UTC equivalents, and one concrete mistake to avoid. The data is invented. Nothing is read from a calendar, an account or a private log.

| Search phrase | Elapsed minutes | What breaks |
|---|---:|---|
| [Repeated hour](evidence/fold.txt) | 60 | Deduplication by wall time |
| [Skipped hour](evidence/gap.txt) | 10 | Subtracting local readings |
| [Half hour rollback](evidence/fraction.txt) | 10 | Assuming every rollback lasts an hour |
| [Calendar reversal](evidence/dateline.txt) | 30 | Ordering by local date |
| [Quarter hour offset](evidence/quarter.txt) | 15 | Rounding the offset |
| [Leap day boundary](evidence/leap.txt) | 1460 | Dropping a day between dates |

## Replay

With Node.js 25.2.1 and npm, run from the repository root:

    npm ci --ignore-scripts
    node smoke.mjs

Only installation needs a network connection. The script builds in a fresh temporary directory with an isolated home and a single files mount. It starts the pinned MCP server over stdio, searches each quoted phrase, checks the unique card and elapsed minutes, exports redacted receipts and runs verify and cite. It also rechecks the six shipped bundles against the shipped image. A failed assertion exits nonzero. To write a separate set of receipts, use a previously nonexistent directory: node smoke.mjs my-run.

To inspect one answer without rebuilding:

    npx --no-install knolo receipt verify evidence/fold.json --pack evidence/shift.v5
    npx --no-install knolo receipt cite evidence/fold.json --pack evidence/shift.v5

The .txt files contain the two CLI outputs in order. Receipt IDs and timing can vary. The image pin is:

    sha256     f7f3295610c1dd807525f8918023d0ba8ce65745eb4fcdc0a2e86c96a33da89f
    stateRoot  sha256-85480f75494a7e2ed2029b62dba1de9671978ee3b7b3f828841ddfc4f04c737f

A receipt checks which bytes answered the search. It cannot establish that the answer is true. The independent check here compares hand-set durations with JavaScript instant subtraction. This does not infer named time zones, model leap seconds or recover missing offsets.

Original synthetic fixtures and code made with OpenAI Codex. Tested on Windows. Apache-2.0. Built for [Knolo challenge #294, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294) using the project's [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).
