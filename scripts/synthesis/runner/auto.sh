#!/bin/bash
# Cron every 5 min: as soon as the 5-hour window has reset, run the translation to 80% (auto.conf: LIMIT=, or auto.pause to hold).
# Weekly cap waived (99%) only until the one-time reset; stops itself at the deadline or when that reset is seen.
export PATH=$HOME/.nvm/versions/node/v24.14.0/bin:/usr/local/bin:/usr/bin:/bin HOME="${HOME:?}"
cd $HOME/Documents/Tasks/work/0260-synthesis-translation/v6 || exit 1
exec 8>auto.lock; flock -n 8 || exit 0
log() { echo "$(date) auto: $*" >> schedule.log; }
[ -e auto.stop ] || [ -e auto.pause ] && exit 0
[ $(date +%s) -ge $(date -d "2026-12-25 02:59 EST" +%s) ] && { touch auto.stop; log "deadline reached, stopped"; exit 0; }
[ $(date +%s) -lt $(( $(cat auto.next 2>/dev/null || echo 0) + 60 )) ] && exit 0
pgrep -f "driver.js run" >/dev/null && exit 0
usage() { php $HOME/Git/scripts/bin/claude/session-usage.php --all --json 2>/dev/null | node -e 'const j=JSON.parse(require("fs").readFileSync(0));const r=j.five_hour.resets_at;console.log(Math.floor(j.five_hour.utilization_precise), r?Math.floor(Date.parse(r)/1000):0, Math.floor(j.seven_day.utilization_precise))' 2>/dev/null; }
read U R WK <<< "$(usage)"; [ -n "$WK" ] || exit 0
LASTW=$(cat auto.week 2>/dev/null || echo 0)
[ $WK -lt $((LASTW - 20)) ] && { touch auto.stop; log "weekly usage fell $LASTW% -> $WK% (reset claimed), stopped"; exit 0; }
echo $WK > auto.week
LIMIT=80; [ -f auto.conf ] && . ./auto.conf
[ $U -ge $((LIMIT - 5)) ] && { [ $R -gt 0 ] && echo $R > auto.next; exit 0; }
SLOT=auto-$(date +%m%d-%H%M)
WEEKLY=99 ./session-run.sh $LIMIT $SLOT
# remember when this window ends so only one run happens per window (a run that did no work is retried)
if [ -e slots/$SLOT.done ]; then read U R WK <<< "$(usage)"; [ "${R:-0}" -gt 0 ] && echo $R > auto.next || echo $(( $(date +%s) + 1800 )) > auto.next; fi
