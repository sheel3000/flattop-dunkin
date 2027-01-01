#!/bin/bash
# RETIRED Jan 1, 2027. The Crunchtime functions now ask for the word in the vault, which nobody knows, so this script opens nothing.
# Load by hand through the database's own queue instead, for example:  select public.ct_load('sales', '2026-07-31', '2026-07-01');
# and watch it with:  select public.ct_night_status();   See docs/crunchtime_load.md. Kept only for its history.
#
# Loads Crunchtime history into the dunkin database, gently: one request to Crunchtime at a time, over a second apart.
# It can be stopped at any moment (Ctrl-C) and started again with the same line: it carries on where it stopped.
#
#   tools/ct_history.sh <what> <first-day> <last-day> [minutes]
#
#   what        sales   daily sales and check counts by store        (one request a store a day)
#               labor   hours and pay by store, totals only          (one request a store a day)
#               hours   sales and checks by hour                     (several requests a store a day)
#               items   items sold, plus the hours above             (the same requests as hours)
#               detail  sales by part of the day, payment types, comps and discounts, paid outs (one request a store a day;
#                       asked a month at a time, one store through its days before the next store)
#               orders  orders and bills by store, a month at a time by bill date   (one request a store a month)
#               lines   the same, with every line of every bill: product, pack, quantity, price   (one request a store a month, heavier)
#               counts  stock counts, one Saturday at a time: it walks in steps of 7 days from first-day   (about 4 requests a store a count)
#   first-day   where to start, like 2025-07-01
#   last-day    where to end; may be earlier than first-day to walk backward (2026-12-16 2025-07-01)
#   minutes     stop after this many minutes (default: run to the end)
#
# Examples
#   tools/ct_history.sh sales 2025-07-01 2026-12-16        # 18 months of daily sales, oldest first
#   tools/ct_history.sh labor 2026-12-16 2025-07-01 60     # labor, newest first, for one hour
#
# What it leans on: the function crunchtime-pull notes every store and day it has asked in the table ct_history_log,
# so nothing is asked twice, here or from any other computer. This script also keeps a small progress file of the days
# it has finished (CT_PROGRESS, default ~/.flattop-dunkin-history.tsv) so that finished days are skipped without a request.
# It stops by itself, at once, if Crunchtime says "too many requests" (429) or errors repeat.
#
# How many at once: one copy sends one request at a time. Two copies may run side by side only when they are told apart,
# either by feed (one for labor, one for hours) or by CT_LANE for the same feed on different days, for example
#   CT_LANE=a tools/ct_history.sh sales 2025-07-01 2026-03-31   and   CT_LANE=b tools/ct_history.sh sales 2026-12-16 2026-04-01
# A second copy with the same feed and lane is refused. Keep to the number of copies the owner has agreed (two a job, Jan 1, 2027).
set -u
echo "Retired: use select public.ct_load(...) in the database. See docs/crunchtime_load.md." >&2; exit 5
WHAT="${1:-}"; A="${2:-}"; B="${3:-}"; MINUTES="${4:-0}"
URL="${CT_URL:-https://aivtwfnbawtiprbtsgma.supabase.co/functions/v1/crunchtime-pull}"
GATE="${CT_GATE:-}"
PROGRESS="${CT_PROGRESS:-$HOME/.flattop-dunkin-history.tsv}"
EXTRA="${CT_EXTRA:-}"                          # more JSON fields, for example: "closed":true   or   "stores":["123456"]
CHUNK=0                                        # days after the first in one request: 0 = a day at a time
MONTHLY=0; STEPDAYS=1                          # orders and lines go a month at a time; counts go a week at a time
MORE="${CT_URL_MORE:-https://aivtwfnbawtiprbtsgma.supabase.co/functions/v1/crunchtime-more}"
case "$WHAT" in sales|labor|items) FEED="$WHAT"; ONLY="";; hours) FEED="items"; ONLY=',"only":"hours"';;
  detail) FEED="detail"; ONLY=""; CHUNK=30; URL="$MORE";;
  orders) FEED="orders"; ONLY=""; MONTHLY=1; URL="$MORE";;
  lines) FEED="orders"; ONLY=',"lines":true'; MONTHLY=1; URL="$MORE";;
  counts) FEED="counts"; ONLY=""; STEPDAYS=7; URL="$MORE";;
  *) echo "what must be sales, labor, hours, items, detail, orders, lines or counts"; exit 2;; esac
day_ok() { [[ "$1" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] && date -u -d "$1" +%F >/dev/null 2>&1; }
day_ok "$A" && day_ok "$B" || { echo "days must look like 2025-07-01"; exit 2; }
LANE="${CT_LANE:-1}"; [[ "$LANE" =~ ^[A-Za-z0-9]{1,8}$ ]] || { echo "CT_LANE must be a short name like a or b"; exit 2; }
exec 9>"/tmp/ct_history.$WHAT.$LANE.lock"; flock -n 9 || { echo "another copy is already running for $WHAT, lane $LANE"; exit 2; }
touch "$PROGRESS"
start=$(date +%s); step=1; [[ "$B" < "$A" ]] && step=-1
d="$A"; days=0; calls=0; got=0; empty=0; failed=0
[ $MONTHLY -eq 1 ] && d="${d:0:7}-01"
while :; do
  e="$d"; key="$d"; TO=""; ASK="\"day\":\"$d\""
  [ $MONTHLY -eq 1 ] && { key="${d:0:7}"; ASK="\"month\":\"${d:0:7}\""; }
  if [ $CHUNK -gt 0 ]; then   # up to 31 days in one request, never past the last day
    e=$(date -u -d "$d $((step * CHUNK)) day" +%F)
    if { [ $step -gt 0 ] && [[ "$e" > "$B" ]]; } || { [ $step -lt 0 ] && [[ "$e" < "$B" ]]; }; then e="$B"; fi
    key="$d>$e"; TO=",\"to\":\"$e\""
  fi
  if ! grep -q -x -F "$WHAT	$key	done" "$PROGRESS"; then
    tries=0; prev=-2; stuck=0
    while :; do
      if [ "$MINUTES" != "0" ] && [ $(( $(date +%s) - start )) -ge $(( MINUTES * 60 )) ]; then echo "time is up after $days days, $calls requests to Crunchtime ($got loaded, $empty with nothing there, $failed failed). Start again with the same line to carry on from $d."; exit 0; fi
      r=$(curl -sS -m 170 -X POST "$URL" -H "x-test: $GATE" -H "content-type: application/json" --data "{\"what\":\"$FEED\",$ASK$TO$ONLY${EXTRA:+,$EXTRA}}")
      ok=$(echo "$r" | jq -r '.ok // false' 2>/dev/null); left=$(echo "$r" | jq -r '.left // -1' 2>/dev/null); lim=$(echo "$r" | jq -r '.limited // 0' 2>/dev/null); stop=$(echo "$r" | jq -r '.stopped // ""' 2>/dev/null)
      if [ "$ok" != "true" ]; then tries=$((tries + 1)); echo "$key: no proper answer ($(echo "$r" | head -c 160))"; if [ $tries -ge 3 ]; then echo "stopping after three tries. Start again later with the same line."; exit 1; fi; sleep 20; continue; fi
      calls=$((calls + $(echo "$r" | jq -r '.calls // 0'))); got=$((got + $(echo "$r" | jq -r '.got // 0'))); empty=$((empty + $(echo "$r" | jq -r '.empty // 0'))); failed=$((failed + $(echo "$r" | jq -r '.failed // 0')))
      if [ "$(echo "$r" | jq -r '.failed // 0')" != "0" ]; then echo "$key: some requests failed in this call: $(echo "$r" | jq -c '{failed, statuses, said}')"; fi
      if [ "$lim" != "0" ]; then echo "$key: Crunchtime said too many requests. Stopped. Wait a good while before starting again."; exit 3; fi
      if [ -n "$stop" ] && [ "$stop" != "time" ]; then echo "$key: stopped ($stop): $(echo "$r" | jq -c '{statuses, said}')"; exit 4; fi
      if [ "$left" = "$prev" ]; then stuck=$((stuck + 1)); else stuck=0; fi; prev="$left"
      if [ $stuck -ge 2 ]; then echo "$key: $left store-days keep failing; moving on (they are asked again the next time this is run)"; break; fi
      if [ "$left" = "0" ]; then printf '%s\t%s\tdone\n' "$WHAT" "$key" >> "$PROGRESS"; days=$((days + 1)); echo "$(date -u +%H:%M:%S) $WHAT $key done ($(echo "$r" | jq -r '"\(.stores) stores"'); so far $calls requests, $got loaded, $empty with nothing there, $failed failed)"; break; fi
      sleep 1.1
    done
    sleep 1.1
  fi
  if [ $MONTHLY -eq 1 ]; then [ "${d:0:7}" = "${B:0:7}" ] && break; d=$(date -u -d "$d $step month" +%F); continue; fi
  d="$e"; [ "$d" = "$B" ] && break
  d=$(date -u -d "$d $((step * STEPDAYS)) day" +%F)
  if { [ $step -gt 0 ] && [[ "$d" > "$B" ]]; } || { [ $step -lt 0 ] && [[ "$d" < "$B" ]]; }; then break; fi
done
echo "finished $WHAT $A to $B: $days days, $calls requests to Crunchtime ($got loaded, $empty with nothing there, $failed failed)."
