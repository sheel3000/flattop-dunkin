// How sure each finding is, in one of three words, and why in a line. Judged by hand on January 2, 2027: each finding was worked out again from the tables with separate sums, on other weeks,
// by state, and without 24-hour stores and stores under 78 weeks. An independent checker went through them again the same night, and the findings were changed to say what held. Judge a finding again when its rule changes, and change its word here. No imports that run, so app/test/sure.test.ts reads it as it is.
export type Word = "Checked two ways" | "One source" | "Early";
export type Sure = { w: Word; /** what was done, and what to keep in mind before repeating the dollars */ t: string };
export const SURE: Record<string, Sure> = {
  labor: { w: "Checked two ways", t: "Worked out again month by month for 2026, and with a second way of drawing the line: the same stores. Stores open 24 hours and stores under 78 weeks are left out, on the list and as comparisons. It doesn't say the hours aren't needed there." },
  broke: { w: "Checked two ways", t: "Oracle has the same sales, and both stores have been falling behind since spring, far past what other stores swing. The dollars start from the smaller of the last two quarters. Why it happened isn't known." },
  opened: { w: "Checked two ways", t: "Worked out again with other weeks and other stores to hold them against. Only sister stores still down half a year later are counted. Two more fell at first and came back to about level. The opening weeks aren't in the percent." },
  bacon: { w: "Checked two ways", t: "At the stores with the register's own item lines on file it was worked out again from those, and all of them were over. At the rest only Crunchtime's book says so." },
  fees: { w: "One source", t: "Added up from the donut kitchen's own weekly bills: two charges, each on its own line. The surcharge is on the first bill on file, so it may be older than the bills can say." },
  use: { w: "One source", t: "Only Crunchtime's running book says so. What chance alone would put on a list like this, about a third of it, is taken off the total. More than half of what is left is coffee, espresso, iced coffee and cold brew. Start there." },
  cash: { w: "One source", t: "Only what stores keyed into Crunchtime. Bank statements would settle it." },
  visits: { w: "Early", t: "It holds in every two weeks on file, and only November and December are on file by the hour for both years. The dollars are for those days only. Weekday sales in the state were up in June and July, so don't make a year of it." },
  hour: { w: "Early", t: "The sales in that hour are measured. What closing saves is not: it assumes one and a half people go home an hour sooner, and 55 cents kept of a sales dollar. Nobody has tried it." },
  orders: { w: "Early", t: "That most of these stores never change an order is on the kitchen's own sheets. What it is worth isn't known: nobody has ordered this way yet. A live test runs from January 4 to February 2 and is read on February 5, 2027. No dollars until then." },
  prices: { w: "Early", t: "Most stores have only a week of item sales on file. The dollars are the most it could be: they assume nobody buys less at the higher price. Michigan isn't judged, because four stores are too few to say what is usual." },
  munchkins: { w: "Early", t: "It moves from a small loss to a gain depending on the weeks it is held against." },
};
/** Nothing for a finding nobody has judged yet: no badge is better than a wrong one */
export const sureOf = (kind: string): Sure | null => SURE[kind] || null;
