-- What to fix, from reviews: worked out again each morning at 8:26 Central, after the review read (5:05). Our own tables only, nothing leaves.
select cron.schedule('kept-review-acts', '26 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_review_acts() end $$);
