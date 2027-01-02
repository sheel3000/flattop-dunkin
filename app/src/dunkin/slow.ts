// Some things take weeks or months to show: what guests write, food quality, food cost, vendor prices. One day of them is luck. When one day is picked at the top,
// these screens show a longer stretch ending on that day, and a bar under the top bar says so and lets the reader change it. Arithmetic only, so app/test/slow.test.ts can read it.
import { addDays, type Period } from "./period.ts";

export type Slow = { /** days shown to start with */ start: number; /** a single day still means something here, so it stays one of the choices */ day?: true; /** why, in one short line */ why: string };
export const LENGTHS: [number, string][] = [[28, "4 weeks"], [91, "3 months"], [364, "12 months"]];
const GUESTS = "Too few reviews in a day to mean anything", QUALITY = "Food trouble takes weeks to show", BILLS = "Food is bought in lumps, so one day swings";
const AT: Record<string, Slow> = {
  "reviews/": { start: 91, why: GUESTS }, "reviews/topics": { start: 91, why: GUESTS }, "reviews/stores": { start: 91, why: GUESTS },
  "delivery/quality": { start: 91, why: QUALITY },
  "home/food": { start: 28, why: BILLS }, "stock/": { start: 28, why: BILLS },
  "orders/": { start: 28, day: true, why: BILLS }, "dcp/": { start: 28, day: true, why: BILLS }, "dcp/bought": { start: 91, why: BILLS },
  "prices/": { start: 91, why: "Prices move a few times a year" },
  "items/addons": { start: 28, why: "One day of add-ons is mostly luck" },
  "items/offers": { start: 28, day: true, why: "Free days and deals swing one day" }, "delivery/keeps": { start: 28, day: true, why: "Free days and deals swing one day" },
  "donuts/rung": { start: 28, day: true, why: "What is left swings day to day" }, "donuts/earn": { start: 28, day: true, why: "What is left swings day to day" }, "donuts/back": { start: 28, day: true, why: "What is left swings day to day" },
};
/** The screens about one store's reviews follow the same rule. To answer and What to fix have their own dates */
export const slowAt = (page: string, sub: string): Slow | null => AT[page + "/" + sub] || (page === "reviews" && /^\d{5,}$/.test(sub) ? AT["reviews/"] : null);
/** The stretch to show for a day: n days ending on it, never from before the first day on file. One day stays one day */
export const stretchOf = (day: string, n: number, first: string): Period => (n <= 1 ? { k: "day", from: day, to: day } : { k: "range", from: addDays(day, 1 - n) < first ? first : addDays(day, 1 - n), to: day });
