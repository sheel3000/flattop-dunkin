# Delivery app payout files

What the apps keep (commission, fees, ads, promotions, chargebacks) is in none of the systems we read. It is only in the apps' own payout files. `#/delivery/keeps` takes them: the browser adds a file up by store and payout (`app/src/dunkin/payouts.ts`), `dunkin_delivery_add` keeps the totals in `delivery_statements`. No order, guest or comment is sent or kept. Owners only.

| App | File | Where | Layout read from |
| --- | --- | --- | --- |
| DoorDash | Payouts (Report Builder), or `PAYOUT_SUMMARY` from the reporting feed | Merchant Portal, Reports, Create report; one time or recurring; up to two years back; the file stays there 7 days | merchants.doordash.com "How to Understand Your DoorDash Payout and Monthly Statement", help.doordash.com "Marketing Reconciliation Updates", developer.doordash.com "Marketplace Merchant Pick Reports" (read Jan 1, 2027) |
| Uber Eats | Payment Details | Uber Eats Manager, Reports, Request reports; 31 days at a time; several stores in one file | help.uber.com "Download comprehensive Payment Details Reports", United States terms (read Jan 1, 2027) |
| Grubhub | Deposits CSV | Grubhub for Restaurants, Financials, Reports | Column names not published where we could read them. Not read yet: add it from one real file |

Notes
- A payout is matched to a store only by its six-digit store number, in the store ID or the store name. Anything else is listed and left out, never guessed.
- DoorDash's published example for the payout summary does not add up with any one set of signs, so each cost column's own total decides which way it points, and what the lines don't explain is kept as `unexplained` and said on the page. Check the first real file by hand.
- Uber Eats has no column called chargeback in its United States terms: an order's refund is its own row, and its whole `Total payout` is counted as a chargeback. `Other payments` (ads, ad credits, one-off charges) is counted as ads.
- Uber Eats orders are added up by `Payout reference ID`. Ask for whole weeks. A file that cuts a payout in half never replaces the whole one.
- DoorDash files for dates before April 11, 2025 name the marketing columns differently and are not supported.
- Automatic: DoorDash has a reporting feed a merchant can apply for (a form on its help page, approved by DoorDash). Reports can also be set to repeat in the portal and arrive by email. Uber Eats and Grubhub: nothing self-serve was found.
