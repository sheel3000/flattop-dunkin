// How sure each finding is, in one of three words, and why in a line. Judged by hand on January 2, 2027: each finding was worked out again from the tables with separate sums, on other weeks,
// by state, and without 24-hour stores and stores under 78 weeks. Judge a finding again when its rule changes, and change its word here. No imports that run, so app/test/sure.test.ts reads it as it is.
export type Word = "Checked two ways" | "One source" | "Early";
export type Sure = { w: Word; /** what was done, and what to keep in mind before repeating the dollars */ t: string };
export const SURE: Record<string, Sure> = {
  labor: { w: "Checked two ways", t: "Worked out again month by month for 2026, without 24-hour stores and new stores. The stores that close at night were over in all twelve months. A store open 24 hours isn't a fair match here: most of the stores it is held against close." },
  broke: { w: "Checked two ways", t: "Oracle has the same sales, and both stores have been falling behind since spring, far past what other stores swing. The dollars use the latest 91 days. In another quarter they can be lower. It doesn't say why." },
  opened: { w: "Checked two ways", t: "Worked out again with other weeks and other stores to hold them against. Every sister store fell in the ten weeks after the opening. At two of them most of it came back within a year: see \"later\" beside each store." },
  bacon: { w: "Checked two ways", t: "At the stores with the register's own item lines on file it was worked out again from those, and all of them were over. At the rest only Crunchtime's book says so." },
  fees: { w: "One source", t: "Added up from the donut kitchen's own weekly bills. The dollars are two charges together, the temporary surcharge and the newer fuel charge. The surcharge is on the first bill on file, so it may be older than it says." },
  use: { w: "One source", t: "Only Crunchtime's running book says so. Some stores would land on this list by luck: about four dollars in ten. What is left is mostly coffee and espresso beans, iced coffee and cold brew. Start there." },
  cash: { w: "One source", t: "Only what stores keyed into Crunchtime. Bank statements would settle it." },
  visits: { w: "Early", t: "It holds in every two weeks on file, and only November and December are on file by the hour for both years. The yearly dollars assume the whole year is like those weeks. Weekday sales were up in early summer, so don't repeat the yearly figure." },
  hour: { w: "Early", t: "The sales in that hour are measured. What closing saves is not: it assumes one and a half to two people go home an hour sooner, and 55 cents kept of a sales dollar. The dollars count fewer stores than the title, only those that lose even with the smaller crew." },
  orders: { w: "Early", t: "That most of these stores never change an order is on the kitchen's own sheets. The dollars are not proven: nobody has ordered this way yet. A live test runs from January 4 to February 2, 2027." },
  prices: { w: "Early", t: "Most stores have only a week of item sales on file, and Michigan has too few stores to say what is usual. The dollars are the most it could be: they assume nobody buys less at the higher price." },
  munchkins: { w: "Early", t: "It moves from a small loss to a gain depending on the weeks it is held against." },
};
/** Nothing for a finding nobody has judged yet: no badge is better than a wrong one */
export const sureOf = (kind: string): Sure | null => SURE[kind] || null;
