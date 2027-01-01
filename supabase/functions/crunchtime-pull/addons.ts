// Add-on rates: what was on a check together, kept as totals by store, day, hour and way of ordering. Nothing about one check or one person leaves this file.
// It works on the pages of checks the items read already has in hand, so Crunchtime is asked nothing more. A fault here is the caller's to ignore: the hours and items never wait for it.
//
// What an item is, from its name on the register. A line counts as something bought when it has a price above zero and is not a change to another item
// (a syrup, a milk, a shot, extra bacon), a discount or a bag fee. New names fall to "other" and show up in `other`, so a growing share there is noticed.
export type Kind = "drink" | "food" | "donut" | "other" | null;
const CHANGE = /^M-|^Mod-|^Top-|^DEL |^999|^"?(add|extra)\b|extras\)|^no |^butter\b|upcharge|^delivery\b|\bdefault( name)?\b|^half .*mixology|\b(base|topping|drizzle|carrier|charge)\b|(swirl|shot|syrup|powder)$|added to a bev|base (refresher|energy)|cold foam( refreshers)?( \(priced\))?$|^cup\b|\bbag (fee|charge|tax)\b|\bcup water\b|\bdeposit\b|\btip\b|donation|gift ?card|\bfee\b/i;
const DONUT = /\bdonuts?\b|munchkins?\b|^"?[DF][- ]?variety|^"?F[- ]|coffee roll|apple fritter|\bfritter\b|long john|\bcruller\b|\beclair\b/i;
// beans and mugs, and the Baskin-Robbins side of a shared store (cakes, scoops, quarts): bought, but neither a drink nor food to go with one
const GOODS = /\b\d+ ?lbs?\b|k-?cups?|packaged|fresh pack|tumbler|\bmug\b(?! root)|merch|sleeve|keychain|ornament|koozie|sipper|\bbucket\b.*empty|straw buddy|plush|squishy|charm|candle|gift bag|cooler$|play-doh tin|\b(round|sheet|roll|dome|ice cream|crazy|nut|cookie|snowman|log|photo|football|custom|crunch|cone|dough) cake\b|cake (in a box|cone|roll|chocolate)|specialty cake|polar pizza|\bpie\b(?!.*(chiller|latte|coffee))|\bppq|scoop|sundae|sheet$|9 round|brownie cubes|ice cream/i;
const FOOD = /bagel|croissant|muffin|\bwrap\b|\bwuw\b|sandwich|\bsand\b|hash ?brown|bacon|sausage|\begg|toast|\bminis\b|stuffer|grilled cheese|cookie\b(?! butter)|brownie|biscuit|burrito|pretzel|\bpizza|\bmelt\b|\bcake\b|scone|danish|pastry|\bbites?\b|avocado|cheese|\bham\b|turkey|chicken|cinnamon bun|sourdough|oatmeal|chips|\bsnack|\bbread\b|\bloaf\b|tots\b/i;
const DRINK = /1\/2 original 1\/2|cappy blast|\bshake (small|medium|large)|ccino|cortado|rockstar|celsius|aquafina|smartwater|simply (orange|cranberry)|powerade|cranberry|root beer|ginger|mello yello|nesquick|fountain bev|dairy cooler|colada|mangonada|^freeze |coffee|latte|dunkalatte|macchiato|cappuccino|espresso|americano|cold brew|refresher|energy|\bteas?\b|\bchai\b|matcha|chocolate (small|medium|large|xl)|hot chocolate|coolatta|chiller|frozen|\bjuice\b|\bwater\b|\bmilk\b|lemonade|\bpepsi|\bcoke|\bsoda|\bsprite|dunkin zero|\bzero\b|cocoa|\bdrink\b|smoothie|\bbox o|gatorade|dr\.? ?pepper|mountain dew|starry|red ?bull|snapple|\bmidnight\b/i;
export function kindOf(name: string, price: number): Kind {
  if (!(price > 0) || CHANGE.test(name)) return null;
  if (GOODS.test(name)) return "other";
  if (DONUT.test(name)) return "donut";
  // a drink named after a food (Banana Bread Latte, Cookie Butter Cold Brew) is a drink; a food named after a drink (Coffee Cake Muffin) is a food
  if (/muffin|\bcake\b(?!.*(latte|coffee (small|medium|large)))/i.test(name) && !/latte|cold brew|macchiato|iced|frozen/i.test(name)) return "food";
  if (DRINK.test(name)) return "drink";
  if (FOOD.test(name)) return "food";
  return "other";
}
export type AddonRow = { location_code: string; day: string; hour: number; way: string; checks: number; drink: number; food: number; donut: number; drink_food: number; drink_donut: number; drink_any: number; other: number; items: number; one: number; two: number; three: number; cup_s: number; cup_m: number; cup_l: number; cup_xl: number; amount: number; amount_drink_only: number; amount_drink_any: number };
const clock = (v: unknown): number => { const m = typeof v === "string" ? v.match(/(\d{1,2}):\d{2}(?::\d{2})?\s*([AaPp][Mm])?/) : null; if (!m) return -1; let h = Number(m[1]); if (m[2]) { const pm = /p/i.test(m[2]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; } return h < 24 ? h : -1; };
const cup = (name: string) => /\b(xl|xlarge|x-?large|extra large)\b/i.test(name) ? "cup_xl" : /\blarge\b/i.test(name) ? "cup_l" : /\bmedium\b/i.test(name) ? "cup_m" : /\bsmall\b/i.test(name) ? "cup_s" : null;
const known = new Map<string, { k: Kind; c: ReturnType<typeof cup> }>();   // a name is looked at once: a day has thousands of lines and a few hundred names
const n0 = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
/** The pages of one store's day, as Crunchtime gives them: a group is one check with its items (seen Jan 1, 2027; checkNumber says the same).
 *  One row an hour and way of ordering. way: the register's own revenue center code; which code is the counter, the drive-thru or the app is not known yet.
 *  drink, food (not donuts), donut, other: checks with at least one. drink_any: a drink with food or a donut. items: pieces bought.
 *  one, two, three: checks with that many pieces (three: or more). cup_*: drinks by cup. amount: what the lines of those checks come to, discounts taken off. */
export function addons(code: string, day: string, rows: any[]): AddonRow[] {
  const R = new Map<string, AddonRow>();
  for (const d of rows) for (const g of (d?.checkMenuMixGroupDetails ?? [])) {
    const C = new Map<string, { hour: number; way: string; n: number; amt: number; k: Set<string>; s: Record<string, number> }>();
    const at = (x: any) => { const id = String(x?.checkNumber ?? ""); let c = C.get(id); if (!c) C.set(id, c = { hour: -1, way: "", n: 0, amt: 0, k: new Set(), s: {} }); return c; };
    for (const x of (g?.checkMenuMixCheckDetails ?? [])) { const c = at(x), h = clock(x?.timeOfSale ?? x?.checkOpenTime); if (h >= 0) c.hour = h; }
    for (const x of (g?.checkMenuMixItemDetails ?? [])) {
      const c = at(x), name = String(x?.recipeName || ("PLU " + x?.pluNumber)).trim().slice(0, 120), price = n0(x?.posValue), qty = n0(x?.posQuantity);
      if (c.hour < 0) c.hour = clock(x?.timeOfSale); if (!c.way && x?.revenueCenter != null) c.way = String(x.revenueCenter).trim().slice(0, 12);
      c.amt += price; if (!(price > 0)) continue;
      let w = known.get(name); if (!w) known.set(name, w = { k: kindOf(name, 1), c: cup(name) });
      if (!w.k) continue; const q = Math.max(Math.round(qty), 1); c.k.add(w.k); c.n += q; if (w.k === "drink" && w.c) c.s[w.c] = (c.s[w.c] || 0) + q;
    }
    for (const c of C.values()) {
      if (c.hour < 0 || !c.n) continue;   // nothing bought on it: a check that was voided, or only a discount
      const way = c.way || "none", key = c.hour + "|" + way; let r = R.get(key);
      if (!r) R.set(key, r = { location_code: code, day, hour: c.hour, way, checks: 0, drink: 0, food: 0, donut: 0, drink_food: 0, drink_donut: 0, drink_any: 0, other: 0, items: 0, one: 0, two: 0, three: 0, cup_s: 0, cup_m: 0, cup_l: 0, cup_xl: 0, amount: 0, amount_drink_only: 0, amount_drink_any: 0 });
      const a = c.k.has("drink"), f = c.k.has("food"), o = c.k.has("donut");
      r.checks++; r.items += c.n; r.amount += c.amt; if (c.n === 1) r.one++; else if (c.n === 2) r.two++; else r.three++;
      if (a) r.drink++; if (f) r.food++; if (o) r.donut++; if (c.k.has("other")) r.other++; if (a && f) r.drink_food++; if (a && o) r.drink_donut++;
      if (a && (f || o)) { r.drink_any++; r.amount_drink_any += c.amt; } else if (a && !c.k.has("other")) r.amount_drink_only += c.amt;
      for (const s of Object.keys(c.s)) (r as any)[s] += c.s[s];
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return [...R.values()].map((r) => ({ ...r, amount: r2(r.amount), amount_drink_only: r2(r.amount_drink_only), amount_drink_any: r2(r.amount_drink_any) }));
}

// Donuts, fancies and Munchkins by hour: the same lines donut_register_refresh takes from a day's items, under the register's own names, so that the day's
// pieces come out the same. One row a store-day: { "1 Donut": { "6": [pieces rung, dollars], .. }, "D-Variety, Glazed": { .. } }. What a button holds and which flavor
// it is, the database works out (register_pieces, donut_flavor; see donut_hours). "x" is a line with no time on it.
const SWEET = /donut|munchkin|^"?x?[DF][- ]/i;
export type DonutRow = { location_code: string; day: string; lines: Record<string, Record<string, [number, number]>> };
export function donutHours(code: string, day: string, rows: any[]): DonutRow {
  const lines: DonutRow["lines"] = {}, r2 = (n: number) => Math.round(n * 100) / 100;
  for (const d of rows) for (const g of (d?.checkMenuMixGroupDetails ?? [])) for (const x of (g?.checkMenuMixItemDetails ?? [])) {
    const name = String(x?.recipeName || ("PLU " + x?.pluNumber)).trim().slice(0, 120); if (!SWEET.test(name)) continue;
    const h = clock(x?.timeOfSale), k = h < 0 ? "x" : String(h), o = lines[name] ??= {}, v = o[k] ??= [0, 0]; v[0] = r2(v[0] + n0(x?.posQuantity)); v[1] = r2(v[1] + n0(x?.posValue));
  }
  return { location_code: code, day, lines };
}
