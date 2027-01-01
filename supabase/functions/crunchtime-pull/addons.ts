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
export type Line = { check: string; hour: number | null; way: string; name: string; qty: number; price: number };
export type AddonRow = { location_code: string; day: string; hour: number; way: string; checks: number; drink: number; food: number; donut: number; drink_food: number; drink_donut: number; drink_any: number; items: number; one: number; two: number; three: number; amount: number; amount_drink_only: number; amount_drink_any: number; other: number };
/** One row an hour and way of ordering. food: a check with food that is not a donut; drink_any: a drink with food or a donut. items: pieces bought. one, two, three: checks with that many pieces (three: or more) */
export function addons(code: string, day: string, lines: Line[]): AddonRow[] {
  const C = new Map<string, { hour: number; way: string; n: number; amt: number; k: Set<string> }>();
  for (const l of lines) {
    if (!l.check) continue;
    let c = C.get(l.check); if (!c) C.set(l.check, c = { hour: -1, way: l.way, n: 0, amt: 0, k: new Set() });
    if (c.hour < 0 && l.hour !== null) c.hour = l.hour;
    c.amt += l.price; const k = kindOf(l.name, l.price); if (k) { c.k.add(k); c.n += Math.max(Math.round(l.qty), 1); }
  }
  const R = new Map<string, AddonRow>();
  for (const c of C.values()) {
    if (c.hour < 0 || !c.n) continue;   // nothing bought on it: a check that was voided, or only a discount
    const key = c.hour + "|" + c.way; let r = R.get(key);
    if (!r) R.set(key, r = { location_code: code, day, hour: c.hour, way: c.way, checks: 0, drink: 0, food: 0, donut: 0, drink_food: 0, drink_donut: 0, drink_any: 0, items: 0, one: 0, two: 0, three: 0, amount: 0, amount_drink_only: 0, amount_drink_any: 0, other: 0 });
    const d = c.k.has("drink"), f = c.k.has("food"), o = c.k.has("donut");
    r.checks++; r.items += c.n; r.amount += c.amt; if (c.n === 1) r.one++; else if (c.n === 2) r.two++; else r.three++;
    if (d) r.drink++; if (f) r.food++; if (o) r.donut++; if (c.k.has("other")) r.other++;
    if (d && f) r.drink_food++; if (d && o) r.drink_donut++; if (d && (f || o)) { r.drink_any++; r.amount_drink_any += c.amt; } else if (d && !c.k.has("other")) r.amount_drink_only += c.amt;
  }
  for (const r of R.values()) { r.amount = Math.round(r.amount * 100) / 100; r.amount_drink_only = Math.round(r.amount_drink_only * 100) / 100; r.amount_drink_any = Math.round(r.amount_drink_any * 100) / 100; }
  return [...R.values()];
}
