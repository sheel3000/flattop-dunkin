RETIRED Jan 1, 2027: site-look no longer takes the one-off word this worker used. Looks by hand now go through the database:
select orc_night_add(...); select orc_night_tick(true);  (docs/oracle_my_reports.md, "The nightly read"). Kept for its rules and history.

The one worker through which every Oracle reading goes, so there is only ever one request at a time on Oracle.
It calls site-look through a small call script that holds the gate word (not in this folder; see the head of site-look for what is sent),
reads queue.json before each look, keeps what it read in raw_pulls (orc_storeday, orc_quarters), signs in again when the session is
about 11 minutes old, and stops at the first sign of trouble (an answer that is not 200, signed out right after a sign-in, two
empty looks or two errors in a row). A file named "hold" beside it makes it wait; it writes "holding" when it is waiting.
Queue entries: {"t":"days","dates":[...]} and {"t":"quarters","date":"YYYY-MM-DD","locs":[Oracle location numbers]}.
After a run: select orc_store_day_refresh(); select orc_store_quarter_refresh();
No timer runs this. It is started by hand.
