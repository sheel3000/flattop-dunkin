// The daily email, drawn from public.email_daily_data(): one day, every store, next to the same weekday a week earlier.
// Real numbers only. A number that is not on file reads "Not in yet" with the reason, never a zero or a guess.
// Every comparison says what it is compared with, and counts only stores with a number on both days.
// Store totals only: nothing here is about one employee. No targets, so nothing is called good or bad.
// "Yesterday at the counter" is Oracle's closing read for the same day (email_counter_data), all stores together: it is drawn only
// when the database hands over a closed read for that day (otherwise the email is exactly as before). Its labor share is
// Crunchtime's, the same one as at the top: Oracle's own is not used, because people who never clock out there swell its hours and pay.
import { addDays, card, change, clockNote, esc, FOOT, has, holiday, hrs, INK, int, isDay, list, long, type Mail, md, missing, moved, NO_FILE, note, NOT_IN, num, otNote, p1, page, para, pct, place, plainText, rows, s_, share, short, small, stack, states, T, td, tiles, usd, usd2, weekday, withClock, year } from "./look.ts";

/** The donut note, word for word as on the Donuts page */
export const GAP_NOTE = "The gap is what was thrown out, given away, or rung up under another button (a combo or an offer). It is the most that could have been wasted, not what was.";
/** The same for the split, which counts every button: what is left has no box, combo or offer in it */
export const LEFT_NOTE = "Not accounted for is what was thrown out, given away without being rung up, or went somewhere the register does not see. It is the most that could have been wasted, not what was.";
const stamp = (iso: unknown) => { const t = new Date(String(iso ?? "")); return Number.isNaN(t.getTime()) ? "" : t.toLocaleString("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " Central"; };
const sub = (t: string) => T(`<tr>${td(t, "font-weight:600;padding:14px 0 2px")}</tr>`);
// deno-lint-ignore no-explicit-any
type D = any;

export function dailyEmail(d: D): Mail {
  const day: string | null = isDay(d?.day) ? d.day : null, title = "Dunkin' stores daily report";
  if (!day || !d.on_file) {
    const why = day ? `No sales are on file for ${long(day)}.` : "No complete day of sales is on file in the last 45 days.";
    const html = page({ title, kind: "Daily report", when: day ? short(day) + ", " + year(day) : "", headline: "The daily report is not in yet.", sub: esc(why), body: "", foot: FOOT });
    return { kind: "daily", report_date: day, ready: false, why, subject: day ? `Dunkin' stores: daily report for ${long(day)}` : "Dunkin' stores: daily report", html, text: plainText(html) };
  }
  const prev: string = d.prev, S = d.sales ?? {}, X = d.tx ?? {}, L = d.labor ?? {}, C = d.coverage ?? {}, hol = holiday(day);
  const sb = S.both ?? {}, xb = X.both ?? {}, lb = L.both ?? {}, vs = "vs " + md(prev), wasNot = `${md(prev)}: ${NOT_IN}`;
  const salesChg = sb.stores > 0 ? change(sb.now, sb.was) : null;

  // ---- the first lines
  const headline = `${esc(long(day))}: ${usd(S.net)} in net sales at ${s_(Number(S.stores) || 0, "store")}.`;
  const lead: string[] = [];
  if (salesChg != null) lead.push(`Sales were ${moved(salesChg)} ${esc(short(prev))}, at the ${s_(sb.stores, "store")} with sales on both days.`);
  else lead.push(`${esc(short(prev))} is not on file, so there is no comparison with a week earlier.`);
  if (hol) lead.push(`${hol}: ${s_(Number(S.stores) || 0, "store")} had sales.`);
  else if (!d.complete && has(d.usual)) lead.push(`This day is not complete: ${s_(Number(S.stores) || 0, "store")} have sales in, and a usual day has about ${int(d.usual)}.`);
  // deno-lint-ignore no-explicit-any
  const skipped: string[] = (d.skipped ?? []).map((x: any) => `${short(x.day)} (${int(x.stores)} of about ${int(x.usual)} stores in)`);
  if (skipped.length) lead.push(`Newer days are on file but not complete yet, so they are left for the next report: ${esc(list(skipped))}.`);

  // ---- the big numbers
  const tx = X.stores > 0 ? num(X.tx) : null, check = tx && has(X.net) ? Number(X.net) / tx : null;
  const txChg = xb.stores > 0 ? change(xb.now, xb.was) : null;
  const checkChg = xb.stores > 0 && Number(xb.now) > 0 && Number(xb.was) > 0 ? change(Number(xb.net_now) / Number(xb.now), Number(xb.net_was) / Number(xb.was)) : null;
  const top = tiles([
    { label: "Net sales", value: usd(S.net), under: salesChg != null ? `${pct(salesChg)} ${vs}` : wasNot },
    { label: "Transactions", value: int(tx), under: tx == null ? "" : txChg != null ? `${pct(txChg)} ${vs}` : wasNot },
    { label: "Average check", value: usd2(check), under: check == null ? "" : checkChg != null ? `${pct(checkChg)} ${vs}` : wasNot },
  ]);
  const anyLabor = Number(L.stores) > 0, lShare = anyLabor ? share(L.cost, L.net) : null, lWas = lb.stores > 0;
  const labor = tiles([
    { label: "Labor hours", value: anyLabor ? hrs(L.hours) : NOT_IN, under: !anyLabor ? "" : lWas && change(lb.hours, lb.hours_was) != null ? `${pct(change(lb.hours, lb.hours_was))} ${vs}` : wasNot },
    { label: "Overtime hours", value: !anyLabor ? NOT_IN : has(L.ot) ? hrs(L.ot) : NO_FILE, under: !anyLabor || !has(L.ot) ? "" : lWas && has(lb.ot_was) ? `${hrs(lb.ot_was)} on ${md(prev)}` : wasNot },
    { label: "Labor share of sales", value: p1(lShare), under: lShare == null ? "" : lWas && share(lb.cost_was, lb.net_was) != null ? `${p1(share(lb.cost_was, lb.net_was))} on ${md(prev)}` : wasNot },
  ]);
  const counted: string[] = [];
  if (sb.stores > 0) counted.push(`${int(sb.stores)} for sales`);
  if (xb.stores > 0) counted.push(`${int(xb.stores)} for transactions`);
  if (lb.stores > 0) counted.push(`${int(lb.stores)} for labor`);
  const under: string[] = [];
  if (counted.length) under.push(`Each change is against ${esc(long(prev))}, counting only stores with a number on both days (${list(counted)}).`);
  if (tx == null) under.push("Transactions for this day are not on file."); else if (Number(X.stores) < Number(S.stores)) under.push(`Transactions are on file for ${int(X.stores)} of the ${int(S.stores)} stores with sales. Average check is for those stores.`);
  if (!anyLabor) under.push("Clock-ins for this day are not on file, so labor is not in yet."); else {
    under.push("Labor share is labor cost over net sales, at stores with hours worked and at least $100 in sales. Hours and cost are store totals from clock-ins.");
    const out = Number(L.left_out) || 0; if (out > 0) under.push(`${s_(out, "store")} did not have both that day and ${out === 1 ? "is" : "are"} left out of it.`);
    if (otNote(L.ot_states, L.ot_none)) under.push(otNote(L.ot_states, L.ot_none));
    if (clockNote(L.clock, "that day")) under.push(clockNote(L.clock, "that day"));
  }
  const numbers = top + labor + note(under.join(" "));

  // ---- stores against their own last same weekday
  // deno-lint-ignore no-explicit-any
  const mv = (a: any[]) => rows([{ h: "Store" }, { h: md(day), w: 62 }, { h: md(prev), w: 62 }, { h: "Change", w: 58 }], a.map((r) => [place(r.name, r.city), usd(r.now), usd(r.was), pct(num(r.pct))]));
  const up = d.up ?? [], down = d.down ?? [];
  const movers = card(`Stores furthest from their own last ${weekday(day)}`, `Net sales on ${esc(short(day))} against the same store on ${esc(short(prev))}.` + (Number(d.movers_stores) > 0 ? ` ${s_(Number(d.movers_stores), "store")} had both days.` : ""),
    !(Number(d.movers_stores) > 0) ? missing(`${esc(short(prev))} is not on file, so no store can be set against its own week earlier.`)
      : sub("Furthest above") + (up.length ? mv(up) : para("No store was above its own week earlier.")) + sub("Furthest below") + (down.length ? mv(down) : para("No store was below its own week earlier.")) + note("Stores that sold under $300 a week earlier are left out, since a small day makes a large percent."));

  // ---- overtime
  const ot = d.overtime ?? [], otIn = states(L.ot_states), otGone = states(L.ot_none) ? ` Overtime is not on file for ${states(L.ot_none)}.` : "";
  const overtime = card("Most overtime", `Overtime hours clocked on ${esc(short(day))}. Store totals only.`,
    // deno-lint-ignore no-explicit-any
    !anyLabor ? missing("Clock-ins for this day are not on file.") : !has(L.ot) ? para(otGone.trim()) : ot.length ? rows([{ h: "Store" }, { h: "Overtime hours", w: 100 }, { h: "All hours", w: 70 }], ot.map((r: any) => [place(r.name, withClock(r.city, r.clock)), hrs(r.ot), hrs(r.hours)])) + note(`${int(L.ot_stores)} of ${int(L.ot_base)}${otIn ? " " + otIn : ""} stores had overtime.${otGone}`) : para(`No${otIn ? " " + otIn : ""} store clocked overtime.${otGone}`));

  // ---- voids, comps and cash
  const V = d.voids ?? {}, K = d.discounts ?? {}, H = d.cash ?? {};
  // deno-lint-ignore no-explicit-any
  const voids = sub("Voids") + (Number(V.stores) > 0 ? para(`${usd(V.total)} in ${s_(Number(V.count) || 0, "void")} at ${s_(Number(V.stores), "store")}. The middle store had ${usd2(V.middle)}.`) + rows([{ h: "Largest" }, { h: "Voids", w: 76 }, { h: "Count", w: 56 }], (V.top ?? []).map((r: any) => [place(r.name, r.city), usd2(r.amount), int(r.count)])) : para("No voids are on file for this day."));
  // deno-lint-ignore no-explicit-any
  const comps = sub("Comps and discounts") + ((K.top ?? []).length ? para(`${usd(K.total)} in all, ${p1(share(K.total, K.net))} of net sales. The middle store gave ${p1(K.middle_pct)} of its sales.`) + rows([{ h: "Largest share" }, { h: "Amount", w: 76 }, { h: "Of sales", w: 64 }], K.top.map((r: any) => [place(r.name, r.city), usd2(r.amount), p1(r.pct)])) : para("No comps or discounts are on file for this day."));
  const over = (n: number) => (n < 0 ? usd2(-n) + " short" : usd2(n) + " over");
  const cash = sub("Over or short") + (!(Number(H.with_deposit) > 0) ? missing("No store has a deposit entered for this day. Without a deposit Crunchtime shows the whole day's cash as short, so nothing is shown.")
    : para(`${s_(Number(H.with_deposit), "store")} ${Number(H.with_deposit) === 1 ? "has" : "have"} a deposit entered, and ${int(H.within5)} of them came within $5.` + (Number(H.without) > 0 ? ` The other ${int(H.without)} have no deposit entered, so their over or short is not in yet.` : "")) +
      // deno-lint-ignore no-explicit-any
      ((H.top ?? []).length ? rows([{ h: "Furthest off" }, { h: "Over or short", w: 120 }], H.top.map((r: any) => [place(r.name, r.city), over(Number(r.amount))])) : ""));
  const till = card("Voids, comps and cash", `From each register's totals for ${esc(short(day))}: the five largest of each, next to the middle store.`, voids + comps + cash);

  // ---- donuts and Munchkins
  const N = d.donuts;
  const gap = (a: unknown, b: unknown) => (has(a) && has(b) ? int(Number(a) - Number(b)) + (Number(a) > 0 ? small(p1((100 * (Number(a) - Number(b))) / Number(a)) + " of delivered") : "") : NOT_IN);
  // the split, when the database hands it over (donuts_alone and the rest, from email_daily_data); a database without it: the table as before
  const cut = !!N && ["alone", "offer", "boxes", "combos", "left"].every((x) => has(N["donuts_" + x]) && has(N["munchkins_" + x])), open = cut ? Number(N.combos_open) || 0 : 0;
  // a free one rings up as a single with a discount line that takes its price off, so _offer is inside _alone: it is taken out here and gets its own color
  const parts = (p: string, alone: string, free: string, boxes: string) => { const n = (x: string) => Number(N[p + "_" + x]); return [{ k: "Rung up alone, paid", s: alone, v: n("alone") - n("offer"), color: "#4D98FE" }, { k: "Free on an offer", s: free, v: n("offer"), color: "#FF72AB" }, { k: "In boxes", s: boxes, v: n("boxes"), color: "#1B4F9C" }, ...(n("combos") > 0 ? [{ k: "In combos", v: n("combos"), color: INK }] : []), { k: "Left, not accounted for", v: n("left"), color: "#E0E0E0" }]; };
  const split = () => stack("Donuts", Number(N.donuts_delivered), parts("donuts", "Coffee rolls and fritters too", "Loyalty and other free donuts", "Mostly 6 or 12")) + stack("Munchkins", Number(N.munchkins_delivered), parts("munchkins", "1, 3 or 5 at a time", "Loyalty, 3 at a time", "10, 25 or 50, tins and buckets")) + T(`<tr>${td(LEFT_NOTE, "padding:12px 0 0")}</tr>`)
    + note((open ? `${s_(open, "combo")} rung up ${open === 1 ? "does" : "do"} not say how many pieces ${open === 1 ? "is" : "are"} inside, so ${open === 1 ? "it is" : "they are"} not counted. ` : "") + "A free one rings up on its own with its price taken off, so it is counted once, as free. Meal deals are discounts on items rung up on their own, so they are already counted.");
  const donuts = card("Donuts and Munchkins: delivered next to rung up", N ? `${esc(long(N.day))}${N.day === day ? "" : ", the latest day with both on file"}. ${s_(Number(N.stores), "store")} with the kitchen's delivery and the register's items.` : "",
    !N ? missing("No day in the last two weeks has both the donut kitchen's deliveries and the registers' items on file.")
      : cut ? split() : rows([{ h: "Pieces" }, { h: "Delivered", w: 78 }, { h: "Rung up", w: 70 }, { h: "Gap", w: 96 }], [["<b style=\"font-weight:600\">Donuts</b>", int(N.donuts_delivered), int(N.donuts_rung), gap(N.donuts_delivered, N.donuts_rung)], ["<b style=\"font-weight:600\">Munchkins</b>", int(N.munchkins_delivered), int(N.munchkins_rung), gap(N.munchkins_delivered, N.munchkins_rung)]]) +
        T(`<tr>${td(GAP_NOTE, "padding:10px 0 0")}</tr>`) + note("Counts these buttons: 1, 6 and 12 donuts, specialty donut, and Munchkins 1 to 50."));

  // ---- the counter: Oracle's closing read for the same business day, all stores together. Only when the database hands over a
  // CLOSED read for this very day (d.counter, from email_counter_data). A database without that function, a day whose closing
  // read is not on file, or a read for another day: the block is left out and the email is exactly as it was before
  const O = d.counter && typeof d.counter === "object" && d.counter.closed === true && d.counter.day === day ? d.counter : null, oIn = !!O;
  const oTitle = isDay(d.today) && addDays(d.today, -1) === day ? "Yesterday at the counter" : "At the counter";
  let counter = "";
  if (oIn) {
    const oNet = num(O.net), oTx = num(O.checks), oCheck = oNet != null && oTx ? oNet / oTx : null, gave = has(O.discounts) ? Math.abs(Number(O.discounts)) : null, before = oNet != null && gave != null ? oNet + gave : null;
    // deno-lint-ignore no-explicit-any
    const ty: any[] = (O.types ?? []).filter((x: any) => has(x.net) && Number(x.net) !== 0), tyNet = ty.reduce((t, x) => t + Number(x.net), 0), first = ty.slice(0, 6), rest = ty.slice(6);
    const tyRows = first.map((x) => [`<b style="font-weight:600">${esc(String(x.name ?? "").replace(/:\s*/, ": "))}</b>`, usd(x.net), p1(share(x.net, tyNet)), int(x.checks)]);
    if (rest.length) tyRows.push([`${s_(rest.length, "other way")} of ordering`, usd(rest.reduce((t, x) => t + Number(x.net), 0)), p1(share(rest.reduce((t, x) => t + Number(x.net), 0), tyNet)), int(rest.reduce((t, x) => t + (Number(x.checks) || 0), 0))]);
    // deno-lint-ignore no-explicit-any
    const best: any[] = (O.top ?? []).filter((x: any) => has(x.net));
    const oTop = tiles([{ label: "Net sales", value: usd(oNet) }, { label: "Checks", value: int(oTx) }, { label: "Average check", value: usd2(oCheck) }]);
    const oMore = tiles([{ label: "Labor share of sales", value: p1(lShare), under: lShare == null ? "" : "From Crunchtime, as above" }, { label: "Given away in discounts", value: usd(gave), under: share(gave, before) != null ? `${p1(share(gave, before))} of sales before discounts` : "" }]);
    const said: string[] = [`From Oracle's closing read for the day${stamp(O.read_at) ? ", taken " + stamp(O.read_at) : ""}. All stores together: it is not split by store.`,
      "The labor share is Crunchtime's, the same as at the top of this email. Oracle's own is not used: some people never clock out there, so its hours run high.",
      "Discounts are the dollars given away at the register: meal deals, loyalty rewards and coupons."];
    counter = card(oTitle, `The registers' own day for ${esc(short(day))}: sales and checks, labor, how orders came in, discounts and the top sellers.`,
      oTop + oMore
      + sub("How orders came in") + (tyRows.length ? rows([{ h: "Order type" }, { h: "Net sales", w: 84 }, { h: "Share", w: 56 }, { h: "Checks", w: 64 }], tyRows) : missing("Order types are not in this closing read."))
      + sub("Top sellers") + (best.length ? rows([{ h: "Item" }, { h: "Sold", w: 64 }, { h: "Net sales", w: 84 }], best.map((x) => [`<b style="font-weight:600">${esc(x.name)}</b>${x.family ? small(esc(x.family)) : ""}`, int(x.qty), usd(x.net)])) : missing("What sold is not in this closing read."))
      + note(said.join(" ")));
  }

  // ---- what is and is not in
  const thru = (x: unknown) => (isDay(x) ? short(x) : NOT_IN);
  const src = rows([{ h: "Read for this email" }, { h: "On file through", w: 120 }], [
    ["Sales: Crunchtime day totals", thru(C.sales_to)], ["Transactions: checks, from Oracle", thru(C.tx_to)], ["Labor: Crunchtime clock-ins", thru(C.labor_to)],
    ["Items rung up: Crunchtime", thru(C.items_to)], [`Donut kitchen deliveries: Supplyit, ${s_(Number(C.kitchen_stores) || 0, "store")}`, thru(C.kitchen_to)],
    ...(O ? [["The counter: Oracle's closing read", thru(day)]] : []),
  ]);
  const inNotes: string[] = [`${s_(Number(S.stores) || 0, "store")} of the ${int(d.stores_open)} open stores on Crunchtime's list had sales on ${esc(short(day))}.`];
  if (stamp(C.sales_read)) inNotes.push(`Those sales were last read ${stamp(C.sales_read)}.`);
  inNotes.push(`Not in this email: National DCP and the donut kitchen's bills (they are in the weekly email), ${O ? "" : "anything from Oracle, "}stock counts and schedules. Nothing here is about one employee.`);
  const cover = card("What is and is not in", "", src + note(inNotes.join(" ")));

  const html = page({ title, kind: "Daily report", when: short(day) + ", " + year(day), headline, sub: lead.join(" "), body: `<tr><td style="padding:8px 0 0">${numbers}</td></tr>` + counter + movers + overtime + till + donuts + cover, foot: FOOT });
  return { kind: "daily", report_date: day, ready: true, why: "", subject: `Dunkin' stores: daily report for ${long(day)}`, html, text: plainText(html) };
}
