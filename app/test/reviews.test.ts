// Checks for the topic rules, the reply states, the drafts and the sums of the Reviews pages. Run: node app/test/reviews.test.ts
// Every review in here is made up. Real ones never go in this repo.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { KEYS, TOPICS, topicName, topicsOf } from "../src/dunkin/reviews/topics.ts";
import { replyDraft } from "../src/dunkin/reviews/drafts.ts";
import { next, waiting, type State } from "../src/dunkin/reviews/work.ts";
import { byMonth, byWeek, isClear, linkLine, needs, rating, replySums, rowsFor, spread, together, topicSums, yearApart, type Over } from "../src/dunkin/reviews/model.ts";
import { CAN_POST, googleLink, postReply } from "../src/dunkin/reviews/google.ts";
import { topicsSql } from "../../tools/reviews_topics_sql.ts";
let n = 0; const ok = async (name: string, f: () => void | Promise<void>) => { try { await f(); n++; } catch (e) { console.error("FAILED: " + name); throw e; } };
const low = (t: string, ...k: string[]) => assert.deepEqual(topicsOf(t, 1), KEYS.filter((x) => k.includes(x)), t), high = (t: string, ...k: string[]) => assert.deepEqual(topicsOf(t, 5), KEYS.filter((x) => k.includes(x)), t);

await ok("what went wrong", () => {
  low("The girl at the window was so rude", "people"); low("Zero customer service", "people"); low("The service is absolutely terrible", "people"); low("She rolled her eyes at me", "people");
  low("They got my order wrong again", "order"); low("They never get my order right", "order"); low("My bagel was missing", "order"); low("They always mess up my drink. Messed up my order twice", "order"); low("This is not what I ordered", "order");
  low("Waited 20 minutes", "wait"); low("It takes forever", "wait"); low("so slow every morning", "wait"); low("The line took way too long", "wait");
  low("The donuts were stale", "food"); low("My sandwich was cold", "food"); low("The hash browns were burnt", "food"); low("A day old bagel", "food"); low("hard donuts", "food");
  low("My coffee was watered down", "drink"); low("The latte tasted like water", "drink"); low("My cup was half full of ice", "drink"); low("There was no sugar in it", "drink");
  low("They were out of donuts at 8", "out"); low("They ran out of bagels", "out"); low("They didn't have any croissants", "out"); low("Empty shelves", "out");
  low("They charged me twice", "money"); low("I asked for a refund", "money"); low("Overpriced", "money");
  low("They would not take my coupon", "app"); low("The app said it was ready", "app"); low("My mobile order was not started", "app");
  low("The bathroom was filthy", "clean"); low("tables need to be wiped", "clean"); low("nobody was wearing gloves", "clean");
  low("They closed early again", "hours"); low("The lobby was locked", "hours"); low("They refused to serve me", "hours");
});
await ok("more than one, in a fixed order, with curly quotes, capitals and line breaks", () => { low("RUDE staff.\n\nWaited 15 min and they DIDN\u2019T get my\norder right", "people", "order", "wait"); });
await ok("words that look alike but aren't", () => {
  low("I love the cold brew"); low("She is old and works hard to help"); low("The fast food place next door"); low("I was running out of patience"); low("Get out of here"); low("It is a kind of place I like"); low("The close friend I met"); low("This place is a joke"); low("");
  high("What a kind of place"); high("They have fast food here"); high("Kind people", "people"); high("My order is always right", "order"); high("In and out in a minute, so quick", "wait"); high("Best donuts in town", "food"); high("The coffee is always perfect", "drink"); high("Clean and friendly", "people", "clean");
  assert.deepEqual(topicsOf(null, 1), []); assert.deepEqual(topicsOf("rude", 0), []);
});
await ok("the stars pick the side", () => { assert.deepEqual(topicsOf("fast and friendly", 3), []); assert.deepEqual(topicsOf("fast and friendly", 4), ["people", "wait"]); assert.equal(topicName("wait", 2), "Slow service"); assert.equal(topicName("wait", 5), "Fast service"); });
await ok("the database holds these same rules", () => { const d = path.resolve(import.meta.dirname, "../../supabase/migrations"), t = fs.readdirSync(d).sort().map((f) => fs.readFileSync(path.join(d, f), "utf8")).filter((x) => x.includes("function public.gr_topics(")).pop() || ""; assert.ok(t.includes(topicsSql()), "topics.ts changed: make a new migration with tools/reviews_topics_sql.ts"); });

await ok("states", () => {
  assert.equal(next("new", "save", "Thank you"), "drafted"); assert.equal(next("new", "save", "  "), "new"); assert.equal(next("drafted", "save", ""), "new"); assert.equal(next("drafted", "save", "Hi"), "drafted");
  assert.equal(next("new", "answered", ""), "answered"); assert.equal(next("drafted", "no reply", "Hi"), "no reply"); assert.equal(next("answered", "answered", ""), null);
  assert.equal(next("answered", "reopen", "Hi"), "drafted"); assert.equal(next("no reply", "reopen", ""), "new"); assert.equal(next("new", "reopen", ""), null);
  assert.equal(next("answered", "save", "a note"), "answered"); assert.equal(next("no reply", "save", ""), "no reply");
  for (const s of ["new", "drafted", "answered", "no reply"] as State[]) for (const a of ["save", "answered", "no reply", "reopen"] as const) assert.equal(next(s, a, "Hi", true), null, "Google's own reply wins");
  assert.ok(waiting("new") && waiting("drafted") && !waiting("answered") && !waiting("no reply"));
});
await ok("drafts: never money, never a promise, never a name, never a dash", () => {
  const seen = new Set<string>();
  for (let stars = 1; stars <= 5; stars++) for (const a of ["", ...KEYS]) for (const b of ["", ...KEYS]) for (const id of ["a1", "b22", "c333"]) for (const body of [null, "words"]) {
    const t = replyDraft({ id, stars, topics: [a, b].filter(Boolean), body }); seen.add(t);
    assert.ok(t.length > 40 && t.length < 420, t); assert.doesNotMatch(t, /refund|free\b|coupon|gift|discount|compensat|guarantee|promise|we will|we'll|i will|i'll|make it right|fired|trained|\u2014|\u2013|undefined/i, t); assert.match(t, /[.!]$/); assert.doesNotMatch(t, /\.\.|  /, t);
    if (stars <= 2) assert.match(t, /sorry/); if (stars >= 4) assert.doesNotMatch(t, /sorry/);
  }
  assert.ok(seen.size > 100); assert.equal(replyDraft({ id: "x", stars: 1, topics: ["wait"], body: "w" }), replyDraft({ id: "x", stars: 1, topics: ["wait"], body: "w" }));
});
await ok("Google: nothing can be posted, and only Google's address is opened", async () => { assert.equal(CAN_POST, false); await assert.rejects(postReply("x", "y")); assert.equal(googleLink("https://evil.example/"), null); assert.equal(googleLink("javascript:alert(1)"), null); assert.match(googleLink(null, "abc")!, /^https:\/\/www\.google\.com\//); assert.equal(googleLink("https://www.google.com/maps/reviews/x"), "https://www.google.com/maps/reviews/x"); });

const o: Over = { allowed: true, today: "2027-01-06", from: "2025-07-01", left_out: [], kept: [], kept_from: null, on_file: { reviews: 0, words: 0, first: null, last: null, gone: 0 }, runs: [], timer: false, behind: 0, reply_days: { n: 0, median: null },
  stores: [{ code: "A", rating: 4, count: 300 }, { code: "B", rating: 3, count: 100 }, { code: "C", rating: null, count: null }].map((s) => ({ ...s, read: null, whole: false, since: null, place: "p" + s.code })),
  months: [["A", "2025-07", 0, 0, 0, 0, 10], ["A", "2026-07", 5, 0, 0, 0, 5], ["B", "2026-12", 1, 1, 1, 1, 1]], weeks: [["A", "2027-01-04", 1, 0, 0, 0, 1], ["B", "2026-12-28", 0, 0, 2, 0, 0]],
  spans: [["A", 5, 4, 9, 6, 20, 40, 14, 20, 90, 1], ["B", 1, 0, 2, 1, 9, 27, 3, 30, 90, 9]], topics: [["A", "people", 4, 1, 9, 0, 0, 2], ["A", "order", 4, 0, 5, 1, 1, 1], ["B", "people", 1, 1, 2, 3, 0, 3]], replies: [["A", 1, 40, 1, 7, 0], ["B", 0, 39, 0, 2, 0]] };
const all = new Set(["A", "B", "C"]);
await ok("the sums", () => {
  assert.deepEqual(rating(o, all), { stores: 2, count: 400, avg: 3.75, mid: 3.5 }); assert.equal(rating(o, new Set(["C"])).avg, null); assert.equal(spread(o, all).length, 11); assert.equal(spread(o, all).reduce((t, x) => t + x.n, 0), 2);
  const m = byMonth(o, all); assert.equal(m.length, 19); assert.equal(m[0].s.avg, 5); assert.equal(m[1].s.n, 0); assert.equal(m[1].s.avg, null); assert.ok(m[18].now);
  const w = byWeek(o, all); assert.equal(w.length, 26); assert.equal(w[25].w, "2027-01-04"); assert.equal(w[25].s.low, 1); assert.equal(w[24].s.three, 2);
  const y = yearApart(o, all)!; assert.equal(y.from, "2026-07"); assert.equal(y.to, "2026-12"); /* B has no reviews a year before, so it is on neither side */ assert.equal(y.now.n, 10); assert.equal(y.was.n, 10); assert.equal(y.stores, 1); assert.equal(yearApart({ ...o, from: "2025-08-01" }, all), null);
  const t = topicSums(o, all, "low"); assert.equal(t[0].k, "people"); assert.equal(t[0].now, 5); assert.equal(t[0].stores[0].code, "A"); assert.equal(topicSums(o, all, "high")[0].now, 3);
  assert.deepEqual(replySums(o, all), { all: 1, year: 79, done: 1, low: 9, lowDone: 0, pct: 100 / 79 });
});
await ok("few reviews are never read as a change", () => {
  const [a, b] = rowsFor(o, all); assert.equal(a.chg, 2 - 4.5); assert.ok(a.clear); assert.equal(b.chg, null, "nine reviews are too few"); assert.equal(a.top!.k, "people", "a tie goes to the first topic");
  assert.ok(!isClear(-0.6, 14, 14)); assert.ok(isClear(-1.7, 14, 14)); assert.ok(!isClear(-4, 9, 50));
  const q = needs([a, b], (k) => k); assert.equal(q.length, 1); assert.deepEqual(q[0].why, ["4 low reviews in 30 days", "people, 4 times in 90 days", "New ones fell from 4.5 to 2.0"]);
});
await ok("moving together", () => { const x = Array.from({ length: 30 }, (_, i) => i); assert.equal(together(x, x), 1); assert.equal(together(x, x.map((v) => -v)), -1); assert.equal(together(x.slice(0, 19), x.slice(0, 19)), null, "too few stores"); assert.equal(together(x, x.map(() => 1)), null); assert.ok(linkLine(75) > 0.28 && linkLine(75) < 0.32); });
console.log("reviews: " + n + " checks passed, " + TOPICS.length + " topics");
