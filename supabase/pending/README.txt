NOT APPLIED. NOT DEPLOYED. NOT SWITCHED ON.  Written Jan 1, 2027, waiting for the owner's yes.

What is here: everything the nightly Oracle read needs to run with nobody at a keyboard.
  orc_night.sql              the plan of steps for a business day, the busy lock, the sign-in rule, the stop switch, a status the app can show
  oracle-night/index.ts      a small function: one timer tick = one step (sign in, or one look through site-look, then the tidy step)
  site-look-19/index.ts      site-look with BOTH changes in one file: the busy lock, and the gate (header x-night-gate, asked of night_gate_ok).
                             479 recorded requests behave as on version 18 (tools/site-look-checks/harness19.ts)
  site-look-lock.txt         about the lock: site-look takes the busy lock for every Oracle request, so a hand run and
                             the night can never overlap. This changes every Oracle request, so it needs its own proof before it is deployed.
  orc_waste.sql              Job C, after the night is live: waste by store and item (report 330), its table, and its test plan at the foot
  timer_NOT_ON.sql           the database timer. Do not run it until the owner has seen one night run by hand.

The night, as agreed: ONE read at 6:00 AM Central of the finished day before, and a second pass at 7:00 AM for anything that failed.
  1  net and checks by store        Order Channel report, all stores, the one day             1 request
  2  kitchen times, parked cars     Speed of Service report, all stores, the one day          1 request
  3  the group cards                Daily Operations: order types, tenders, hours by job,     6 requests
                                    day parts with quarter-hours, adjustments, sales figures
  4  what sold                      Sales Mix report, all stores                              1 request
  5  offers                         Discounts report, all stores                              1 request
  6  discounts by store             Operations Analysis report, all stores, the one day:      1 request
                                    net, gross, discounts and checks for every store
  11 requests, 6 looks, one sign-in, about 8 minutes. By-store quarter-hours and by-store order types are NOT in the night (on demand).

Rules built in:
  - One request at a time: the busy lock lives in the database and is taken by site-look itself for every Oracle request.
  - Sign-in: once per night. No look starts later than 11.7 minutes after it. If more is needed the night waits until minute 16 and
    signs in again (Oracle ends the session 14.5 minutes after a real sign-in whatever is done; signing in earlier does nothing).
  - Two sign-in limits that nothing can get around, kept in the database: never a sign-in inside 16 minutes of the last one asked,
    and never a third within 30 minutes (that stops the night). A look that fails or runs out of time never leads to a sign-in.
    (On Jan 1, 2027 the hand worker signed in four times in 14 minutes because a timed-out look reset its clock; it has the same
    two limits now.)
  - Five minutes of quiet after any look that failed or was cut by its time limit: Oracle may still be working on that question, and a
    question asked again on top of it once came back wrong (August 2025 payments, Jan 1, 2027). The failed step waits for the 7:00 pass.
  - Stop at the first sign of trouble. A password, lockout or captcha message is never retried: the night stops, the status says why,
    and it stays stopped until a person clears it (orc_night_clear) after signing in on Kernel by hand.
  - A plain failure (time ran out, an error answer) is tried once more at the 7:00 pass, then the night stops.
  - Nothing is ever written on Oracle: every step is a look through site-look, with its guard.

The secret: the caller sends the header x-night-gate; it is checked by the Crunchtime job's service-only database function
public.night_gate_ok(p_word text) (true or false); anything but true is a 401. The timer calls public.night_call('oracle-night', ...),
which reads the word inside the database (its fixed list holds oracle-night and site-look); oracle-night passes the same header on to
site-look, which checks it again with night_gate_ok. No word is in any source file. The temporary gate word of site-look goes only when the
coordinator says.

Looks by hand, once the old gate word is gone: select orc_night_add(name, body, refresh); then select orc_night_tick(true); once a minute.
They go through the same lock, sign-in limits and stop switch, behind the night's own steps, and nobody needs the word. The hand worker
(tools/oracle-worker) cannot call site-look any more after version 19.
The timer ticks once a minute and calls the function only when there is something to read; with three-minute ticks six looks would not
have fitted in one sign-in. Tests in a local database: tools/oracle-night-tests/.

None of this has been run. The SQL and the function are written from the worker that did tonight's loads by hand
(tools/oracle-worker/queue_driver.py), which is the tested version of the same rules.
