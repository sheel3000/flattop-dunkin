// The math and the words of Questions to ask, on made-up stores. Run: node app/test/questions.test.ts
import assert from "node:assert/strict";
import { evidence, lent, order, paidAnswer, plain, typedOnly, type Q, type Sign } from "../src/dunkin/questions.ts";
const q = (o: Partial<Q>): Q => ({ id: 1, kind: "labor", stores: ["900001"], question: "Is a manager here?", why: null, number: null, usd: null, who: null, state: "answered", answer: null, hours: null, hours_kind: null, away: false, added: "", asked: null, answered: "2031-01-02T10:00:00Z", by: "you", updated: "", log: [], ...o });
const f = { days: 92, cost: 800, hours: 50, net: 4000, over: 200 };
// nothing told: nothing changes
assert.equal(lent("900001", [q({ answer: "No" })], f), null);
for (const o of [{ state: "open" }, { state: "asked" }, { away: true }, { stores: ["900002"] }, { stores: [] }, { kind: "cash" }] as Partial<Q>[]) assert.equal(lent("900001", [q({ hours: 35, hours_kind: "manager", ...o })], f), null, JSON.stringify(o));
// 35 hours a week at $16 an hour is $80 a day
const a = lent("900001", [q({ hours: 35, hours_kind: "manager" })], f)!;
assert.equal(a.pay, 16); assert.equal(a.day, 80); assert.equal(a.after, 720); assert.equal(a.left, 120); assert.equal(a.all, false); assert.equal(a.pct, 20); assert.equal(a.pctAfter, 18);
// two answers add up, and the newest one is named
const b = lent("900001", [q({ hours: 35, hours_kind: "manager" }), q({ id: 2, hours: 70, hours_kind: "trainer", answered: "2031-02-01T10:00:00Z", by: "Owner" })], f)!;
assert.equal(b.hours, 105); assert.equal(b.day, 240); assert.equal(b.left, 0); assert.equal(b.all, true); assert.equal(b.by, "Owner"); assert.deepEqual(b.kinds, ["manager", "trainer"]);
// never more than the store has on file, and no gap to explain when it isn't on the list
assert.equal(lent("900001", [q({ hours: 400, hours_kind: "other" })], f)!.after, 0);
const c = lent("900001", [q({ hours: 35, hours_kind: "other" })], { ...f, over: null })!; assert.equal(c.left, null); assert.equal(c.all, false);
assert.equal(lent("900001", [q({ hours: 35, hours_kind: "other" })], undefined), null);
// the list to send: open ones only, the same question once, numbers under their store
const L = [q({ id: 1, state: "open", usd: 5, number: "Small" }), q({ id: 2, state: "open", usd: 9, number: "Big", stores: ["900002"] }), q({ id: 3, state: "answered", question: "Done already?" }), q({ id: 4, state: "open", away: true, question: "Put away?" }), q({ id: 5, state: "open", kind: "food", stores: [], question: "Paper too?", who: "The office" })], t = plain(L, (x) => "Store " + x, "Jan 2");
assert.equal(t.match(/Is a manager here\?/g)!.length, 1); assert.ok(t.indexOf("Store 900002") < t.indexOf("Store 900001")); assert.ok(!t.includes("Done already") && !t.includes("Put away")); assert.ok(t.includes("2. Paper too?") && t.includes("Who could answer: The office")); assert.ok(!/[\u2013\u2014]|undefined|null/.test(t));
assert.deepEqual(L.slice().sort(order).map((x) => x.id), [2, 1, 4, 5, 3]);
// signs: what is not there is left out
const s: Sign = { code: "900001", group: "IL", days: 92, hours: 60, usual_hours: 40, by_day: [20, 21, 19, 20, 22, 18, 20], people: 7, usual_people: 5, pay: 15, pay_mid: 14.9, ot: 5, ot_mid: 6, open: 15, open_mid: 15, shut: 0, shut_last: null, full: 1, near: 0, near_over: null, looks: "crew" }, e = evidence(s).map((x) => x[0]);
assert.deepEqual(e, ["Hours a day", "Extra by weekday", "Pay an hour, before overtime", "People a day", "Overtime"]);
assert.equal(evidence({ ...s, full: 12, shut: 3, near: 2, near_over: -150 }).length, 8); assert.ok(evidence({ ...s, near: 2, near_over: -150 }).pop()![1].endsWith("$150 a day under usual together"));
// the payroll question: words for the choices made, and an old set of them never outlives a new choice
const A = paidAnswer("", { "900001": "Paid", "900002": "Not paid", "900003": "Don't know" }, (c) => "Store " + c);
assert.deepEqual(A, { answer: "Paid at Store 900001. Not paid at Store 900002", paid: { "900001": "paid", "900002": "not_paid" } });
assert.equal(paidAnswer(A.answer, { "900001": "Not paid" }, (c) => c).answer, "Not paid at 900001"); assert.equal(paidAnswer("Ask again in May", { "900001": "Paid" }, (c) => c).answer, "Ask again in May"); assert.equal(typedOnly(A.answer), ""); assert.deepEqual(paidAnswer("No idea", { "900001": "Don't know" }, (c) => c).paid, {});
console.log("questions: all checks passed");
