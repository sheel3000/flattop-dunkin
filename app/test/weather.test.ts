// The words for a day: node app/test/weather.test.ts. Made-up days only.
import assert from "node:assert/strict";
import { bigDays, cardWords, dayWords, iconOf, names, sky, span, type WDay } from "../src/dunkin/weather.ts";
let n = 0; const ok = (name: string, f: () => void) => { f(); n++; console.log("ok " + name); };
const all = (d: Partial<WDay>): WDay => ({ day: "2026-01-25", n: 100, hi: 40, lo: 28, ...d }), one = (d: Partial<WDay>): WDay => all({ n: 1, ...d });

ok("an ordinary day has no words", () => { assert.equal(sky(all({})), null); assert.equal(dayWords(all({})), ""); assert.equal(dayWords(undefined), ""); });
ok("snow at some stores, at every store, and at one", () => { assert.equal(sky(all({ snow: [31, 4, 4] }))!.t, "Snow, 4 in., at 31 stores"); assert.equal(sky(all({ snow: [31, 0.7, 6] }))!.t, "Snow, 0.7 to 6 in., at 31 stores"); assert.equal(sky(all({ snow: [100, 1.7, 9.1] }))!.t, "Snow, 1.7 to 9.1 in., at every store"); assert.equal(sky(one({ snow: [1, 4, 4] }))!.t, "Snow, 4 in."); assert.equal(sky(all({ snow: [1, 2, 2] }))!.t, "Snow, 2 in., at 1 store"); });
ok("snow comes before cold and rain, and the day after before cold", () => { assert.match(sky(all({ snow: [5, 1, 2], cold: 90, rain: [3, 1, 1], lo: -4 }))!.t, /^Snow/); assert.equal(sky(all({ after: 49, cold: 100, lo: -7 }))!.t, "Day after heavy snow, at 49 stores"); });
ok("cold, rain and heat", () => { assert.equal(sky(all({ cold: 12, lo: -3 }))!.t, "Low of \u22123\u00B0, at 12 stores"); assert.equal(sky(one({ rain: [1, 1.24, 1.24] }))!.t, "Rain, 1.2 in."); assert.equal(sky(all({ hot: 40, hi: 94 }))!.t, "High of 94\u00B0, at 40 stores"); });
ok("a forecast with no amount yet gives its chance, from 50%", () => { assert.equal(sky(all({ ahead: true, chance: 83, sky: "rain", sky_n: 100 }))!.t, "Rain likely, 83%"); assert.equal(sky(all({ ahead: true, chance: 70, sky: "snow" }))!.t, "Snow likely, 70%"); assert.equal(sky(all({ ahead: true, chance: 49, sky: "rain" })), null); });
ok("a day that has been is never called likely", () => assert.equal(sky(all({ chance: 90, sky: "rain" })), null));
ok("no weather on file says nothing about it, and the holiday still shows", () => { const d: WDay = { day: "2026-12-30", holiday: "New Year's Eve" }; assert.equal(sky(d), null); assert.equal(dayWords(d), "New Year's Eve"); });
ok("names, then weather", () => { const d = all({ holiday: "Black Friday", brand: "Free iced coffee", snow: [31, 4, 4] }); assert.deepEqual(names(d), ["Black Friday", "Free iced coffee"]); assert.equal(dayWords(d), "Black Friday. Free iced coffee. Snow, 4 in., at 31 stores"); assert.equal(cardWords(d), "Black Friday. Snow, 4 in., at 31 stores"); assert.equal(iconOf(d), "calendar"); });
ok("degrees across the day", () => { assert.equal(span(all({ lo: -3, hi: 20 })), "\u22123\u00B0 to 20\u00B0"); assert.equal(span(all({ lo: undefined, hi: 43 })), "High 43\u00B0"); });
ok("holidays that moved by 5% or more, biggest drop first", () => { const h = (name: string, visits: number) => ({ name, part: "day", day: "2026-01-01", visits, sales: 0, v_lo: 0, v_hi: 0, stores: 100, shut: 0 }); assert.deepEqual(bigDays([h("a", 2), h("b", 12), h("c", -38), h("d", -5)], "visits").map((x) => x.name), ["c", "d", "b"]); });
ok("no word claims a cause", () => { for (const d of [all({ snow: [3, 1, 2] }), all({ after: 3 }), all({ cold: 3, lo: 2 })]) assert.ok(!/because|due to|caused|hurt|cost/i.test(dayWords(d))); });
console.log(n + " passed");
