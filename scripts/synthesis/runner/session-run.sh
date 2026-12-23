#!/bin/bash
# Usage: session-run.sh LIMIT SLOT   (one run per SLOT; safe to call repeatedly: cron + watchdog)
# Ingests/posts leftovers, batches send-backs, runs the driver to LIMIT% of the 5-hour session,
# then ingests, posts, rebuilds/validates the Hindi module and copies it to the output folder.
LIMIT=$1; SLOT=$2
export PATH=$HOME/.nvm/versions/node/v24.14.0/bin:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin HOME="${HOME:?}"
W=$HOME/Documents/Tasks/work/0260-synthesis-translation; V=$W/v6; R=$HOME/Documents/Tasks-worktrees/bible-scripts/0260-synthesis-translation
cd $V || exit 1
exec 9>$V/session-run.lock; flock -n 9 || { echo "$(date) $SLOT: already running" >> $V/schedule.log; exit 0; }
[ -e $V/slots/$SLOT.started ] && { echo "$(date) $SLOT: already started, skip" >> $V/schedule.log; exit 0; }
pgrep -f "driver.js run" >/dev/null && { echo "$(date) $SLOT: driver busy, skip" >> $V/schedule.log; exit 0; }
mkdir -p $V/slots; date > $V/slots/$SLOT.started
L=$V/logs-$SLOT.log; echo "$(date) $SLOT start limit $LIMIT" >> $V/schedule.log
ING() { (cd $R && node --no-warnings scripts/synthesis/synth.js ingest --ledger $W/v2/ledgers/hi.db --dir $V/batches --lang hi --model "Claude Sonnet (claude-sonnet-5-5, effort medium, claude -p)" --prompt-version v2r5 --model-id claude-sonnet-5-5 --effort medium --method "claude -p") >> $L 2>&1; node --no-warnings driver.js post >> $L 2>&1; }
ING; node --no-warnings driver.js batch >> $L 2>&1
printf '{"session": %s, "weekly": "%s", "pct_per_part": %s, "weekly_per_part": %s}\n' "$LIMIT" "${WEEKLY:-auto}" "${PCT_PER_PART:-0.4}" "${WEEKLY_PER_PART:-0.05}" > $V/limits.json  # live limits: edit this file during a run
STOP_AT_WEEKLY=${WEEKLY:-auto} STOP_AT_USAGE=$LIMIT EFFORT=medium RUN_CWD=$V/cwd node --no-warnings driver.js run ${WORKERS:-8} > $V/run-$SLOT.log 2>&1
ING
rm -f $V/module/commentary_synthesis_hi.db
(cd $R && node --no-warnings scripts/synthesis/build-module.js --lang hi --ledger $W/v2/ledgers/hi.db --english $W/source/commentary_synthesis.db --out $V/module/commentary_synthesis_hi.db && node scripts/modules/validate-module.js $V/module/commentary_synthesis_hi.db && node --no-warnings scripts/synthesis/synth.js manifest --ledger $W/v2/ledgers/hi.db --out $V/manifest --reviews $V/legacy-reviews.jsonl,$V/reviews.jsonl) >> $L 2>&1 && {
  O=/media/sf_Tasks/output/BibleModules/hi; a=$(grep -c iov_iter_revert /var/log/kern.log)
  timeout -s KILL 300 cp $V/module/commentary_synthesis_hi.db $V/module/commentary_synthesis_hi.tokenmap.jsonl.gz $O/ && timeout -s KILL 300 cp $V/manifest/hi/*.json $O/commentary_synthesis_hi.manifest/ && echo "copied, kern $a->$(grep -c iov_iter_revert /var/log/kern.log)" >> $L
}
echo "$(date) $SLOT end: $(grep -E 'stopping|reset|all done' $V/run-$SLOT.log | tr '\n' ' ')" >> $V/schedule.log
if grep -q " ok " $V/run-$SLOT.log; then date > $V/slots/$SLOT.done; else rm -f $V/slots/$SLOT.started; echo "$(date) $SLOT did no work, a retry may run" >> $V/schedule.log; fi
