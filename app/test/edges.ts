// The spacing check every picture script can run on a page it has open: words too near the edge of their card, words cut off, things past the side of the screen, and
// press targets too small for a thumb. Returns plain lines; an empty list is a pass.
//   import { EDGES } from "./edges.ts";  const bad = await page.evaluate(EDGES, { min: 11, phone: true });
// A table cell, a chart's own words and anything inside a box that scrolls sideways are measured against the card only where they start or end a row.
export const EDGES = ({ min = 11, phone = true }: { min?: number; phone?: boolean }): string[] => {
  const main = document.querySelector("#main") || document.body, out: string[] = [], seen = new Set<string>(), W = innerWidth, say = (k: string, e: Element, why: string) => { const t = (e.textContent || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 44), line = k + ": \"" + t + "\" " + why; if (!seen.has(line)) { seen.add(line); out.push(line); } };
  const shown = (e: Element) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.opacity !== "0" && !e.closest(".sr-only,[aria-hidden=true],[hidden]"); };
  const scrolls = (e: Element | null, stop: Element) => { for (; e && e !== stop; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1) return true; return false; };
  // a card is a box with its own background or edge and round corners
  const cardOf = (e: Element | null) => { for (; e && e !== main; e = e.parentElement) { const s = getComputedStyle(e); const q = e.getBoundingClientRect(); if (parseFloat(s.borderTopLeftRadius) >= 10 && q.width > 150 && q.height > 56 && (e.tagName === "SECTION" || parseFloat(s.borderLeftWidth) > 0)) return e; } return null; };
  const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!(n.nodeValue || "").trim()) continue; const e = n.parentElement!; if (!shown(e) || e.closest("svg")) continue;
    const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (r.width < 2) continue;
    const c = cardOf(e); if (!c || scrolls(e, c)) continue; const b = c.getBoundingClientRect();
    if (r.left - b.left < min) say("touches the left edge", e, Math.round(r.left - b.left) + " px"); if (b.right - r.right < min) say("touches the right edge", e, Math.round(b.right - r.right) + " px");
    if (r.top - b.top < 7) say("touches the top edge", e, Math.round(r.top - b.top) + " px"); if (b.bottom - r.bottom < 7) say("touches the bottom edge", e, Math.round(b.bottom - r.bottom) + " px");
    const s = getComputedStyle(e); if (s.textOverflow !== "ellipsis" && /hidden|clip/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) say("cut off", e, "");
  }
  if (document.documentElement.scrollWidth > W + 1) out.push("the page scrolls sideways: " + document.documentElement.scrollWidth + " in " + W);
  main.querySelectorAll("*").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width > 1 && r.right > W + 1 && shown(e) && !scrolls(e.parentElement, main) && !e.closest("svg")) say("past the side of the screen", e, Math.round(r.right - W) + " px"); });
  // cards in one column keep the same space between them
  main.querySelectorAll("section").forEach((a) => { const b = a.nextElementSibling; if (!b || b.tagName !== "SECTION" || !shown(a) || !shown(b)) return; const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(), gap = y.top - x.bottom; if (Math.abs(x.left - y.left) < 2 && gap > -1 && (gap < 8 || gap > 28)) say("uneven space above", b, Math.round(gap) + " px"); });
  if (phone) main.querySelectorAll("button,a[href],[role=button],select,input:not([type=hidden])").forEach((e) => { const r = e.getBoundingClientRect(); if (shown(e) && !e.closest("svg") && (r.height < 31 || r.width < 24)) say("hard to press", e, Math.round(r.width) + " by " + Math.round(r.height)); });
  return out;
};
