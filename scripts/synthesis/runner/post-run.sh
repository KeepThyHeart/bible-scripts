#!/bin/bash
# Usage: post-run.sh SLOT   ingest + post, rebuild/validate the module, copy it to output (no model calls)
SLOT=$1
export PATH=$HOME/.nvm/versions/node/v24.14.0/bin:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin HOME="${HOME:?}"
W=$HOME/Documents/Tasks/work/0260-synthesis-translation; V=$W/v6; R=$HOME/Documents/Tasks-worktrees/bible-scripts/0260-synthesis-translation
ING() { (cd $R && node --no-warnings scripts/synthesis/synth.js ingest --ledger $W/v2/ledgers/hi.db --dir $V/batches --lang hi --model "Claude Sonnet (claude-sonnet-5-5, effort medium, claude -p)" --prompt-version v2r5 --model-id claude-sonnet-5-5 --effort medium --method "claude -p") >> $L 2>&1; node --no-warnings driver.js post >> $L 2>&1; }
L=$V/logs-$SLOT.log
ING
rm -f $V/module/commentary_synthesis_hi.db
(cd $R && node --no-warnings scripts/synthesis/build-module.js --lang hi --ledger $W/v2/ledgers/hi.db --english $W/source/commentary_synthesis.db --out $V/module/commentary_synthesis_hi.db && node scripts/modules/validate-module.js $V/module/commentary_synthesis_hi.db && node --no-warnings scripts/synthesis/synth.js manifest --ledger $W/v2/ledgers/hi.db --out $V/manifest --reviews $V/legacy-reviews.jsonl,$V/reviews.jsonl) >> $L 2>&1 && {
  O=/media/sf_Tasks/output/BibleModules/hi; a=$(grep -c iov_iter_revert /var/log/kern.log)
  timeout -s KILL 300 cp $V/module/commentary_synthesis_hi.db $V/module/commentary_synthesis_hi.tokenmap.jsonl.gz $O/ && timeout -s KILL 300 cp $V/manifest/hi/*.json $O/commentary_synthesis_hi.manifest/ && echo "copied, kern $a->$(grep -c iov_iter_revert /var/log/kern.log)" >> $L
}
