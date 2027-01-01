// The weekly email, drawn from public.email_weekly_data(): the last full week, Monday to Sunday, next to the week before.
// A week is only added up when all seven of its days are on file. When the week before is not whole, the numbers it would be
// compared with read "Not in yet" and the email says how many days are missing, instead of comparing seven days with four.
// Food cost is the one number with a line to read it against (the owner's 28 percent), and only for stores whose bills from
// both suppliers are on file. Store totals only. Nothing is called good or bad.
import { card, change, clockNote, esc, FOOT, has, holiday, hrs, int, isDay, list, type Mail, md, missing, moved, NO_FILE, note, NOT_IN, num, otNote, p1, page, para, pct, plainText, rows, s_, share, short, small, span, store, T, td, tiles, usd, usd2, withClock, year } from "./look.ts";

// deno-lint-ignore no-explicit-any
type D = any;
type DayRow = { day: string; stores: number; tx_stores: number; labor_stores: number; /** stores that sold at least $100, and how many of those had hours worked too */ sal_stores: number; both_stores: number };
const sum = <X>(a: X[], f: (x: X) => number) => a.reduce((t, x) => t + f(x), 0);
const n0 = (x: unknown) => Number(x) || 0;
/** "Delivery Fee (Delivery Fee)" is written once */
const feeName = (s: unknown) => { const t = String(s ?? "").trim(), m = /^(.+?)\s*\((.+)\)$/.exec(t); return m && m[1].toLowerCase() === m[2].toLowerCase() ? m[1] : t || "Fee"; };

/** The share of a store's days at $100 or more that need hours worked before its labor share is shown (the middle store on the Labor page goes by the same) */
const ENOUGH = 0.8;
/** Which of a week's seven days are on file. A day is in when at least nine in ten of the busiest day's stores have sales, or it is Thanksgiving or Christmas */
export function whole(days: DayRow[], most: number) {
  const inDay = (x: DayRow) => (most > 0 && n0(x.stores) >= 0.9 * most) || !!holiday(x.day);
  const sales = days.filter(inDay), tx = sales.filter((x) => n0(x.tx_stores) >= 0.9 * n0(x.stores)), labor = sales.filter((x) => n0(x.both_stores) >= 0.9 * n0(x.sal_stores));
  return { sales: sales.length, tx: tx.length, labor: labor.length, all: days.length === 7 && sales.length === 7 && most > 0, allTx: days.length === 7 && tx.length === 7 && most > 0, allLabor: days.length === 7 && labor.length === 7 && most > 0, out: days.filter((x) => !inDay(x)).map((x) => x.day) };
}

export function weeklyEmail(d: D): Mail {
  const title = "Dunkin' stores weekly report", start: string | null = isDay(d?.start) ? d.start : null, end: string | null = isDay(d?.end) ? d.end : null;
  const blank = (why: string): Mail => {
    const html = page({ title, kind: "Weekly report", when: start && end ? span(start, end) + ", " + year(end) : "", headline: "The weekly report is not in yet.", sub: esc(why), body: "", foot: FOOT });
    return { kind: "weekly", report_date: end, ready: false, why, subject: start && end ? `Dunkin' stores: weekly report for ${span(start, end, true)}` : "Dunkin' stores: weekly report", html, text: plainText(html) };
  };
  if (!start || !end) return blank("No week could be read.");
  const ps: string = d.prev_start, pe: string = d.prev_end, wk = span(start, end), bw = span(ps, pe), C = d.coverage ?? {};
  const days: DayRow[] = d.days ?? [], most = Math.max(0, ...days.map((x) => n0(x.stores))), cur = whole(days.filter((x) => x.day >= start), most), bef = whole(days.filter((x) => x.day < start), most);
  if (!d.over) return blank(`The week of ${wk} has not ended yet.`);
  if (!cur.all) return blank(`Sales for the week of ${wk} are on file for ${cur.sales} of its 7 days` + (cur.out.length && cur.out.length < 7 ? ` (missing: ${list(cur.out.map(short))})` : "") + ", so the week is not added up yet.");

  // deno-lint-ignore no-explicit-any
  const ST: any[] = d.stores ?? [], W = d.week ?? {}, ws = W.sales ?? {}, wl = W.labor ?? {};
  // the two weeks side by side, counting only stores with a number in both
  const sp = bef.all ? ST.filter((r) => n0(r.net) > 0 && n0(r.pnet) > 0) : [], salesChg = sp.length ? change(sum(sp, (r) => n0(r.net)), sum(sp, (r) => n0(r.pnet))) : null;
  const txOk = cur.allTx && n0(ws.tx) > 0, tp = txOk && bef.allTx ? ST.filter((r) => n0(r.tx) > 0 && n0(r.ptx) > 0 && r.tx_days === r.days && r.ptx_days === r.pdays) : [];
  const txNow = sum(tp, (r) => n0(r.tx)), txWas = sum(tp, (r) => n0(r.ptx)), txChg = tp.length ? change(txNow, txWas) : null, checkChg = tp.length && txNow > 0 && txWas > 0 ? change(sum(tp, (r) => n0(r.net)) / txNow, sum(tp, (r) => n0(r.pnet)) / txWas) : null;
  const labOk = cur.allLabor && n0(wl.stores) > 0, lp = labOk && bef.allLabor ? ST.filter((r) => n0(r.ldays) > 0 && n0(r.pldays) > 0 && n0(r.lnet) > 0 && n0(r.plnet) > 0) : [];
  const lWas = lp.length ? { share: share(sum(lp, (r) => n0(r.pcost)), sum(lp, (r) => n0(r.plnet))), ot: lp.some((r) => has(r.pot)) ? sum(lp, (r) => n0(r.pot)) : null } : null;

  // ---- the first lines
  const headline = `Week of ${esc(span(start, end, true))}: ${usd(ws.net)} in net sales at ${s_(n0(ws.stores), "store")}.`;
  const lead: string[] = [];
  if (salesChg != null) lead.push(`Sales were ${moved(salesChg)} the week before (${bw}), at the ${s_(sp.length, "store")} with sales in both weeks.`);
  else lead.push(`The week before (${bw}) has sales on file for ${bef.sales} of its 7 days, so the two weeks are not compared yet.`);
  for (const x of days) { const h = holiday(x.day); if (h) lead.push(`${h} fell in ${x.day >= start ? "this week" : "the week before"}: ${s_(n0(x.stores), "store")} had sales that day.`); }

  // ---- the big numbers
  const vs = "vs " + bw, wasNot = `${bw}: ${NOT_IN}`, tx = txOk ? num(ws.tx) : null, check = tx && has(ws.tx_net) ? Number(ws.tx_net) / tx : null, lShare = labOk ? share(wl.cost, wl.net) : null;
  const top = tiles([
    { label: "Net sales", value: usd(ws.net), under: salesChg != null ? `${pct(salesChg)} ${vs}` : wasNot },
    { label: "Transactions", value: int(tx), under: tx == null ? "" : txChg != null ? `${pct(txChg)} ${vs}` : wasNot },
    { label: "Average check", value: usd2(check), under: check == null ? "" : checkChg != null ? `${pct(checkChg)} ${vs}` : wasNot },
  ]);
  const labor = tiles([
    { label: "Labor share of sales", value: p1(lShare), under: lShare == null ? "" : lWas && lWas.share != null ? `${p1(lWas.share)} ${md(ps)} to ${md(pe)}` : wasNot },
    { label: "Overtime hours", value: !labOk ? NOT_IN : has(wl.ot) ? hrs(wl.ot) : NO_FILE, under: !labOk || !has(wl.ot) ? "" : lWas && lWas.ot != null ? `${hrs(lWas.ot)} ${md(ps)} to ${md(pe)}` : wasNot },
    { label: "Labor hours", value: labOk ? hrs(wl.hours) : NOT_IN, under: "" },
  ]);
  const under: string[] = [];
  if (salesChg != null || txChg != null || lWas) under.push(`Each comparison is with ${bw}, counting only stores with a number in both weeks.`);
  if (!txOk) under.push(`Transactions are on file for ${cur.tx} of the week's 7 days, so the week's count and average check are not in yet.`);
  else if (!bef.allTx) under.push(`Transactions for ${bw} are on file for ${bef.tx} of 7 days, so they are not compared yet.`);
  if (!labOk) under.push(`Clock-ins are on file for ${cur.labor} of the week's 7 days, so labor is not in yet.`);
  else if (!bef.allLabor) under.push(`Clock-ins for ${bw} are on file for ${bef.labor} of 7 days, so labor is not compared yet.`);
  if (labOk) {
    const out = n0(wl.left_out);
    under.push("Labor share is labor cost over net sales, store totals from clock-ins. It counts each store's days with hours worked and at least $100 in sales." + (out > 0 ? ` ${s_(out, "store day")} of the week's ${int(wl.store_days)} did not have both and ${out === 1 ? "is" : "are"} left out.` : ""));
    if (otNote(wl.ot_states, wl.ot_none)) under.push(otNote(wl.ot_states, wl.ot_none));
    if (clockNote(wl.clock, "in the week")) under.push(clockNote(wl.clock, "in the week"));
  }
  const numbers = top + labor + note(under.join(" "));

  // ---- by store. A column is only there when the week has it for every day; the gray number under each is the week before
  const showWas = { sales: bef.all, tx: txOk && bef.allTx, labor: labOk && bef.allLabor };
  const cell = (now: string, was: string | null) => `<td align="right">${now}${was != null ? `<br><span class="w">${was}</span>` : ""}</td>`;
  const byRows = ST.map((r) => {
    const lab = n0(r.bdays) >= ENOUGH * n0(r.sdays) ? share(r.cost, r.lnet) : null, plab = n0(r.pbdays) >= ENOUGH * n0(r.psdays) ? share(r.pcost, r.plnet) : null, noOt = r.ot_on_file === false, hadBefore = n0(r.pdays) > 0;
    return `<tr><td class="n"><b style="font-weight:600">${esc(store(r.name))}</b>${r.city || (labOk && r.clock) ? `<br><span class="w">${esc(withClock(r.city, labOk && r.clock))}</span>` : ""}</td>` +
      cell(usd(r.net), showWas.sales ? (hadBefore ? usd(r.pnet) : NOT_IN) : null) +
      (txOk ? cell(r.tx_days === r.days ? int(r.tx) : NOT_IN, showWas.tx ? (hadBefore && r.ptx_days === r.pdays ? int(r.ptx) : NOT_IN) : null) : "") +
      (labOk ? cell(p1(lab), showWas.labor ? p1(plab) : null) + cell(noOt ? NO_FILE : n0(r.ldays) > 0 ? hrs(r.ot) : NOT_IN, showWas.labor && !noOt ? (n0(r.pldays) > 0 ? hrs(r.pot) : NOT_IN) : null) : "") + "</tr>";
  }).join("");
  const byHead = `<tr><th class="n" align="left">Store</th><th align="right">Sales</th>${txOk ? '<th align="right">Trans.</th>' : ""}${labOk ? '<th align="right">Labor</th><th align="right">OT hrs</th>' : ""}</tr>`;
  const anyWas = showWas.sales || showWas.tx || showWas.labor, gone: string[] = [];
  if (!txOk) gone.push("transactions"); if (!labOk) gone.push("labor share and overtime");
  const byStore = card("By store", `Every store with sales in the week, largest first. ${anyWas ? `The top number is ${wk}. The gray number under it is ${bw}.` : `The week before (${bw}) is not in yet, so one week is shown.`}` + (gone.length ? ` Not in yet for this week: ${list(gone)}.` : ""),
    `<table role="presentation" class="by" width="100%" cellpadding="0" cellspacing="0" border="0">${byHead}${byRows}</table>` + note("Labor is labor cost as a share of the store's net sales, on days with both on file. OT hrs is overtime hours clocked. Trans. is transactions."));

  // ---- the donut kitchen's bill
  const K = d.kitchen ?? {}, kw = K.week, kb = K.before;
  let kitchen: string;
  if (!kw) kitchen = card("What the donut kitchen billed", "", missing(`No donut kitchen bill dated ${wk} is on file.` + (isDay(K.latest) ? ` The latest on file is dated ${short(K.latest)}.` : "")));
  else {
    // deno-lint-ignore no-explicit-any
    const fees: any[] = kw.fees ?? [], feeTotal = sum(fees, (f) => n0(f.total)), billChg = kb && n0(kb.stores) === n0(kw.stores) ? change(kw.total, kb.total) : null;
    kitchen = card("What the donut kitchen billed", `Supplyit's weekly bill dated ${esc(short(kw.invoice_date))}` + (isDay(kw.from) && isDay(kw.to) ? `, for orders from ${md(kw.from)} to ${md(kw.to)}` : "") + `, at ${s_(n0(kw.stores), "store")}.`,
      tiles([
        { label: "Billed", value: usd(kw.total), under: billChg != null ? `${pct(billChg)} vs the bill dated ${md(kb.invoice_date)}` : "Bill before: " + NOT_IN },
        { label: "Orders", value: usd(kw.orders), under: share(kw.orders, kw.total) != null ? `${p1(share(kw.orders, kw.total))} of the bill` : "" },
        { label: "Fees", value: usd(feeTotal), under: share(feeTotal, kw.total) != null ? `${p1(share(feeTotal, kw.total))} of the bill` : "" },
      ]) +
      (fees.length ? T(`<tr>${td("&nbsp;", "font-size:1px;line-height:10px")}</tr>`) + rows([{ h: "Fee" }, { h: "Stores", w: 56 }, { h: "Total", w: 76 }], fees.map((f) => [esc(feeName(f.name)), int(f.stores), usd(f.total)])) : para("No fees were on this bill.")) +
      note((kb ? `The bill before it, dated ${short(kb.invoice_date)}: ${usd(kb.total)} at ${s_(n0(kb.stores), "store")} (${usd(kb.orders)} in orders, ${usd(kb.fees_total)} in fees).` + (billChg == null ? " The two bills cover a different number of stores, so they are not compared." : "") + " " : "") +
        `${s_(n0(K.stores_on_login), "store")} ${n0(K.stores_on_login) === 1 ? "is" : "are"} on the Supplyit login that is read. Donut bills for the other stores are not in yet.`));
  }

  // ---- National DCP prices
  const P = d.dcp_prices;
  let prices: string;
  if (!P) prices = card("National DCP price changes", "", missing("No National DCP item history is on file."));
  else if (!isDay(P.was_from) || !(n0(P.up) + n0(P.down) > 0)) prices = card("National DCP price changes", "", missing(`Item history is on file for ${span(P.now_from, P.now_to)}` + (n0(P.stores) === 1 ? ` at one store (${esc(store(P.store))})` : ` at ${s_(n0(P.stores), "store")}`) + ", with no earlier period that shows a different price."));
  else {
    // deno-lint-ignore no-explicit-any
    const mv: any[] = P.moves ?? [];
    prices = card("National DCP price changes", `Average paid per case from ${span(P.now_from, P.now_to)} against ${span(P.was_from, P.was_to)}, from the item history of ${n0(P.stores) === 1 ? `one store (${esc(store(P.store))})` : s_(n0(P.stores), "store")}.`,
      para(`Of ${s_(n0(P.items), "item")} bought, ${int(P.up)} cost more per case and ${int(P.down)} cost less. The ${mv.length === 1 ? "one" : int(mv.length)} that moved the most dollars:`) +
      rows([{ h: "Item" }, { h: "Was", w: 62 }, { h: "Now", w: 62 }, { h: "Cases", w: 48 }], mv.map((m) => [`${esc(m.name)}${m.category ? small(esc(m.category)) : ""}`, usd2(m.was), usd2(m.now), int(m.qty)])) +
      note(`The price is what was billed divided by cases shipped, so a credit or a mixed case size can read as a price change. Item history for the other stores is not in yet (${s_(n0(C.dcp_items_stores), "store")} on file).`));
  }

  // ---- food cost next to the 28% line
  const Fd = d.food ?? {}, line = n0(Fd.line) || 28, fa = Fd.all, fw = isDay(Fd.from) && isDay(Fd.to) ? span(Fd.from, Fd.to) : "";
  const lineT = `${line}%`;
  let food: string;
  const others: string[] = [];
  if (n0(Fd.no_kitchen) > 0) others.push(`${s_(n0(Fd.no_kitchen), "store")} ${n0(Fd.no_kitchen) === 1 ? "is" : "are"} not on the Supplyit login that is read, so ${n0(Fd.no_kitchen) === 1 ? "its" : "their"} donut bills are not on file`);
  if (n0(Fd.no_dcp) > 0) others.push(`${s_(n0(Fd.no_dcp), "store")} ${n0(Fd.no_dcp) === 1 ? "has" : "have"} no National DCP bill on file in the five weeks before`);
  if (n0(Fd.sales_days) < 7) food = card(`Food cost next to the ${lineT} line`, "", missing(`Sales are on file for ${int(Fd.sales_days)} of the 7 days from ${fw}, so food cost cannot be worked out for them.`));
  else if (!Fd.kitchen_invoice) food = card(`Food cost next to the ${lineT} line`, "", missing(`The donut kitchen's bill for ${fw} is not on file` + (isDay(Fd.kitchen_latest) ? ` (the latest is dated ${short(Fd.kitchen_latest)})` : "") + ", so food cost cannot be worked out."));
  else if (!fa || !(n0(fa.net) > 0)) food = card(`Food cost next to the ${lineT} line`, "", missing("No store has bills from both the donut kitchen and National DCP on file for those days." + (others.length ? " " + list(others) + "." : "")));
  else {
    const bought = n0(fa.kitchen) + n0(fa.dcp), fc = share(bought, fa.net)!, overLine = (v: number) => v > line;
    // deno-lint-ignore no-explicit-any
    const fr = (Fd.stores ?? []).map((r: any) => `<tr><td class="n"><b style="font-weight:600">${esc(store(r.name))}</b>${r.city ? `<br><span class="w">${esc(r.city)}</span>` : ""}</td><td align="right">${usd(n0(r.kitchen) + n0(r.dcp))}</td><td align="right">${usd(r.net)}</td><td align="right">${p1(r.pct)}${overLine(n0(r.pct)) ? '<br><span class="w">over the line</span>' : ""}</td></tr>`).join("");
    food = card(`Food cost next to the ${lineT} line`, `What the donut kitchen and National DCP billed from ${fw} (the kitchen's billing week), over net sales for the same days. It is what was bought, not what was used: no stock counts are in it.`,
      tiles([
        { label: "Food cost", value: p1(fc), under: overLine(fc) ? `<b style="font-weight:600;color:#171717">Over the ${lineT} line</b>` : `The line is ${lineT}` },
        { label: "Billed", value: usd(bought), under: `${usd(fa.kitchen)} kitchen, ${usd(fa.dcp)} DCP` },
        { label: "Stores counted", value: int(fa.stores), under: `of ${int(Fd.stores_with_sales)} with sales` },
      ]) +
      T(`<tr>${td("&nbsp;", "font-size:1px;line-height:10px")}</tr>`) +
      `<table role="presentation" class="by" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><th class="n" align="left">Store</th><th align="right">Billed</th><th align="right">Sales</th><th align="right">Food cost</th></tr>${fr}</table>` +
      note("One week of bills swings from store to store with when a truck lands, so a single store's week reads high or low. National DCP credits are taken off, and its healthcare and drop-ship bills are left out.") +
      (others.length ? T(`<tr>${td("&nbsp;", "font-size:1px;line-height:10px")}</tr>`) + missing(`For the other stores food cost cannot be worked out: ${list(others)}.`) : ""));
  }

  // ---- what is and is not in
  const thru = (x: unknown) => (isDay(x) ? short(x) : NOT_IN);
  const src = rows([{ h: "Read for this email" }, { h: "On file through", w: 120 }], [
    ["Sales and transactions: Crunchtime", thru(C.sales_to)], ["Labor: Crunchtime clock-ins", thru(C.labor_to)],
    [`Donut kitchen bills: Supplyit, ${s_(n0(C.kitchen_stores), "store")}`, thru(C.kitchen_invoice_to)], [`National DCP bills: ${s_(n0(C.dcp_stores), "store")}`, thru(C.dcp_invoice_to)],
    [`National DCP item history: ${s_(n0(C.dcp_items_stores), "store")}`, thru(C.dcp_items_to)],
  ]);
  const cover = card("What is and is not in", "", src + note(
    `Days on file, this week and the week before: sales ${cur.sales} and ${bef.sales} of 7, transactions ${cur.tx} and ${bef.tx}, clock-ins ${cur.labor} and ${bef.labor}. ` +
    `${s_(n0(ws.stores), "store")} of the ${int(d.stores_open)} open stores on Crunchtime's list had sales in the week. ` +
    "Not in this email: anything from Oracle, stock counts and schedules. Nothing here is about one employee."));

  const html = page({ title, kind: "Weekly report", when: wk + ", " + year(end), headline, sub: lead.join(" "), body: `<tr><td style="padding:8px 0 0">${numbers}</td></tr>` + byStore + kitchen + prices + food + cover, foot: FOOT });
  return { kind: "weekly", report_date: end, ready: true, why: "", subject: `Dunkin' stores: weekly report for ${span(start, end, true)}`, html, text: plainText(html) };
}
