// The stores in a corner of the sales and labor picture, next to the middle store. Arithmetic only, so app/test/corner.test.ts can read it.
export type Dot = { id: string; n: string; /** sales change, in percent */ x: number; /** labor, share of sales */ y: number; /** sales in dollars */ r: number };
export const mid = (v: number[]) => { const a = v.slice().sort((p, q) => p - q), m = (a.length - 1) / 2; return a.length ? (a[Math.floor(m)] + a[Math.ceil(m)]) / 2 : 0; };
/** The stores in the corner: sales moved less than at the middle store, and labor took more */
export const cornerOf = (pts: Dot[], /** the other corner: sales held up better, and labor took less */ best = false) => { const mx = mid(pts.map((p) => p.x)), my = mid(pts.map((p) => p.y)); return { mx, my, L: pts.filter((p) => (best ? p.x > mx + 1e-9 && p.y < my - 1e-9 : p.x < mx - 1e-9 && p.y > my + 1e-9)) }; };
