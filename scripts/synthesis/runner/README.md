# Synthesis translation runner (`claude -p`)

Snapshot of the scripts that drive the translation from a work directory outside the repo
(`$HOME/Documents/Tasks/work/0260-synthesis-translation/v6`). They expect that layout: the ledger in
`../v2/ledgers/hi.db`, batches in `batches/`, and the prompts (`system.md`, `review.md`, `repair.md`) beside `driver.js`.
Adjust the paths at the top of each script for another machine.

- `driver.js batch|run N|post`: batch pending entries, translate (N parts at once), apply review fixes.
  `limits.json` is re-read before each part (session, weekly, workers, pct_per_part); `PART_FILTER` selects parts.
- `session-run.sh LIMIT SLOT`: one run to LIMIT% of the 5-hour session, then ingest, build, validate, copy.
- `post-run.sh SLOT`: the wrap-up only, no model calls.
- `auto.sh`: cron entry that starts a run after each session window reset.
