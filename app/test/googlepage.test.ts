// Guests > Reviews > Google page, on made-up stores. Run: npx tsx test/googlepage.test.ts
import { forStore, half, hour, lacking, only, stars, type GP, type Listing } from "../src/dunkin/googlepage";
let n = 0; const is = (a: unknown, b: unknown, m: string) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { console.error(m, "expected", b, "got", a); process.exitCode = 1; } };
const L = (code: string, o: Partial<Listing> = {}): Listing => ({ code, day: "2027-01-02", status: "open", phone: "1", website: "w", own_page: true, order_link: true, rating: 3.5, reviews: 100, last_post: null, near: [["A", 4.9, 50, 0.2], ["Starbucks Coffee Company", 4, 50, 1], ["C", 3, 50, 2]], ...o });
const D: GP = { made_at: "", read_at: "", from: "", to: "", pages: [L("1"), L("2", { website: null, rating: 4.4 }), L("3", { near: [["A", 4.9, 50, 1]] }), L("4", { rating: 3, status: "shut for now" })], shut: [["1", 6, 6, 9.1, 55]], empty: [], unread: ["5"] };
is([hour(6), hour(11), hour(23), hour(12)], ["6 to 7 AM", "11 AM to 12 PM", "11 PM to 12 AM", "12 to 1 PM"], "hours"); is([half([]), half([3, 1, 2]), half([1, 2])], [null, 2, 1.5], "the middle");
is(stars(D).map((s) => [s.code, s.gap, s.above]), [["4", -1, 2], ["1", -0.5, 2], ["2", 0.4, 1]], "furthest behind first, and none without a Starbucks near by");
is(lacking(D), [{ code: "2", what: ["no website link"] }, { code: "4", what: ["shown as shut for now"] }], "missing"); is(forStore(D, "1")[0].s, "Closed from 6 to 7 AM on Google. About 9 visits are rung up then", "one store"); is(forStore(D, "3"), [], "nothing wrong"); is(forStore(D, "5").length, 1, "not read");
is(only(D, new Set(["3"])).shut, [], "only the stores picked"); console.log(n + " checks");
