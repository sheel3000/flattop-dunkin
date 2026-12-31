export const usd = (n: number) => (n < 0 ? "−" : "") + "$" + Math.abs(Math.round(n)).toLocaleString("en-US");
export const k = (n: number) => { const a = Math.abs(n), s = n < 0 ? "−$" : "$"; return a >= 999500 ? s + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M" : a >= 9950 ? s + Math.round(a / 1000) + "K" : a >= 1000 ? s + (a / 1000).toFixed(1) + "K" : s + Math.round(a); };
export const num = (n: number) => Math.round(n).toLocaleString("en-US");
export const pct = (n: number, d = 1) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(d) + "%";
export const p1 = (n: number) => n.toFixed(1) + "%";
export const pts = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(1) + " pts";
export const sk = (n: number) => (n > 0 ? "+" : "") + k(n);
