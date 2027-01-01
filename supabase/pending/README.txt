What is written and NOT applied.
  orc_waste.sql   Waste by store and item from Oracle (report 330). Not applied because there is nothing to load: on Jan 1, 2027 report 330,
                  asked for all stores and all of December 2026, said "No information is available for the selected range", as report 335
                  had for the year. Ask the one December-style question again if stores ever start keying waste (test plan at its foot).
The nightly Oracle read that used to wait here is live: see "The nightly read" in docs/oracle_my_reports.md.
  supplyit_daily_timer.sql   Turns on the Supplyit morning read. Waits for its tests in the database and one full hand run.
