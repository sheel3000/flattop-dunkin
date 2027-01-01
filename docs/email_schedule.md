# Sending the reports on a schedule: what it will take

Written Dec 31, 2026. Today nothing runs on a timer. There is no cron job, no scheduled task and no webhook. A report goes
out only when an owner presses **Send now** on the Emails page, and a test only when a person presses **Send me a test**.
Every block of SQL on this page is marked **NOT APPLIED**. Nothing on this page has been run.

## What is already in place

- The two reports are drawn on the server by the `email-reports` function from `email_daily_data()` and `email_weekly_data()`.
- "Yesterday at the counter" in the daily (live since Jan 1, 2027: `email_counter_data` applied, `email-reports` version 3, verify_jwt on,
  its five files byte-equal to this repo): Oracle's closing read for the daily's own day, all stores together:
  sales and checks, labor share, how orders came in, discounts given and the top sellers. The function asks `email_counter_data(p_day)`
  after the daily's numbers and draws the block only when the database hands it over; without that function the daily is exactly as
  before (`supabase/migrations/20270101140000_email_counter.sql`: one read-only function, service role only). Its labor share is Oracle's and is never blended with Crunchtime's; the
  block says so. A day whose closing read is not on file gets no block: that day's email is exactly as it was before.
- The switches: the master switch (`email_settings.sending_on`, off), each person's own switch (`email_prefs.reports`, off),
  and the Resend key (not set).
- Nobody gets the same report twice: one "sent" row per person, kind and report date in `email_log` (a unique index holds
  it), checked before sending, and the same words go to Resend as the idempotency key.
- The daily report picks its own day: the latest complete day on file. The weekly report refuses to go until all seven days
  of its week are on file.

## What is missing, in the order it has to be built

### 1. A nightly data pull (does not exist yet)

The reports only read what is on file. Right now every source is read by hand:

| Source | What the reports need from it | How it is read today |
| --- | --- | --- |
| Crunchtime | Yesterday's sales, checks by hour, clock-in totals and items for every store | `crunchtime-pull` and `crunchtime-more`, started by hand |
| Supplyit | Yesterday's donut order lines; on Sunday the weekly bill dated Saturday | The Kernel login `supplyit`, then `select public.sup_refresh()` by hand |
| National DCP | The week's bills; item history for prices | The Kernel login `ndcp`, then `select public.dcp_items_refresh()` by hand. That sign-in cannot be renewed by us |

Until Crunchtime at least is pulled every night, a morning timer would find no new complete day and send nothing, or send
the same old day to anyone newly switched on. So the pull comes first. It needs its own decisions: what time the stores'
day is final in Crunchtime, how many requests at once (the limit today is four in flight, one after a 429), and what to do
when a Kernel sign-in has expired (Oracle's lasts 12 to 20 minutes; National DCP's has to be renewed by Sheel).

### 2. A secret for the timer (does not exist yet)

`email-reports` only answers a signed-in person who is in `members`. A timer is not a person, so it needs its own way in:
one new secret, for example `EMAIL_CRON_TOKEN`, known only to the database's clock and the function. Sheel adds it under
Edge Functions > Secrets in Supabase, next to `RESEND_API_KEY`. It is never typed into chat, a file or this repo. The copy
the database's clock reads goes in Supabase Vault, not in a table.

### 3. A timed path in the function (not written yet)

A new action, for example `tick`, that is only accepted with the timer's secret and does exactly what Send now does:

- Stop unless the Resend key is set and the master switch is on.
- Daily: only if the latest complete day is yesterday (Chicago). If yesterday is not in yet, send nothing and try again at
  the next tick, up to a cut-off (for example 11:00 AM Central). After the cut-off, skip the day. Never send an older day
  on a timer.
- Weekly: on Monday only, for the week that ended the day before, once all seven days are on file.
- Thanksgiving and Christmas: the day counts as complete with however many stores opened, as it does today.
- Everything else is what Send now already does: only members who are switched on, once each, logged by user id.

It needs a test beside the others in `core_test.ts` before it is deployed (no secret: refused; wrong secret: refused;
switch off: nothing sent; yesterday not in: nothing sent; a second tick the same morning: nobody gets it twice).

### 4. The database's clock

`pg_cron` and `pg_net` are not enabled on this project (checked Dec 31, 2026). This is what turning them on would look
like. Times are UTC: 8:30 AM in Chicago is 14:30 UTC in winter and 13:30 UTC in summer, so the job runs every 15 minutes
across both and the function decides by Chicago time.

```sql
-- NOT APPLIED. Do not run until steps 1 to 3 are done and Sheel has said yes.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- NOT APPLIED. The timer's secret is read from Vault (name: email_cron_token). The public key only gets the call past the gateway.
select cron.schedule(
  'email-reports-morning',
  '*/15 13-17 * * *',
  $job$
  select net.http_post(
    url := 'https://aivtwfnbawtiprbtsgma.supabase.co/functions/v1/email-reports',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'project_public_key'),
      'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'email_cron_token')),
    body := jsonb_build_object('action', 'tick'));
  $job$);

-- NOT APPLIED. To stop it again:
-- select cron.unschedule('email-reports-morning');
```

### 5. Turning it on, in order

1. The nightly pull has run by itself for a week and the Data page shows every day in.
2. `RESEND_API_KEY` is set and a test email has arrived.
3. The timer's secret is set in both places (Edge Functions > Secrets, and Vault).
4. The `tick` action is deployed and its tests pass.
5. The people who want the emails are switched on under Emails.
6. Sheel approves the SQL above.
7. An owner turns the master switch on. Turning it off stops everything at once, timer or not.

## Decisions for Sheel before any of this is built

- What time the morning email should land, and the latest it is still worth sending.
- Whether the weekly goes on Monday with the daily, as the switch says now.
- Whether a late or failed pull should send nothing (what this page assumes) or send with a line saying what is missing.
