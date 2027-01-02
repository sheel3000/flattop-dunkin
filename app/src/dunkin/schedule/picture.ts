// The week as a picture or a PDF, drawn in this browser from the rows on screen. Nothing is sent: it is saved on the device, or handed to the phone's own share sheet by the person holding it.
import { DAYS, h1, sheetDate, weekOf } from "../schedule.ts";

export type PicLine = { n: string; c: string[]; h: number };
const W = 2000, PAD = 48, NAME = 260, HRS = 100, FONT = "Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
/** Words broken to fit a width, at the commas first */
function wrap(x: CanvasRenderingContext2D, t: string, w: number): string[] { const out: string[] = []; for (const part of t.split(/,\s*/)) { let line = ""; for (const word of part.split(" ")) { const next = line ? line + " " + word : word; if (line && x.measureText(next).width > w) { out.push(line); line = word; } else line = next; } if (line) out.push(line); } return out; }
export function drawWeek(store: string, week: string, title: string, lines: PicLine[]): HTMLCanvasElement {
  const cv = document.createElement("canvas"), x = cv.getContext("2d")!, col = (W - PAD * 2 - NAME - HRS) / 7, LH = 32; x.font = "500 26px " + FONT;
  const cells = lines.map((l) => ({ name: wrap(x, l.n, NAME - 32), c: l.c.map((t) => wrap(x, t, col - 20)) })), hs = cells.map((r) => Math.max(60, 26 + LH * Math.max(r.name.length, ...r.c.map((c) => c.length)))), HEAD = 84, TOP = PAD + 84;
  cv.width = W; cv.height = TOP + HEAD + hs.reduce((a, b) => a + b, 0) + PAD;
  x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.textBaseline = "middle"; x.fillStyle = "#111"; x.font = "600 40px " + FONT; x.textAlign = "left"; x.fillText(store, PAD, PAD + 26); x.font = "400 30px " + FONT; x.textAlign = "right"; x.fillText(title, W - PAD, PAD + 26);
  const X = (j: number) => PAD + NAME + col * j; let y = TOP; x.fillStyle = "#f3f3f3"; x.fillRect(PAD, y, W - PAD * 2, HEAD); x.fillStyle = "#111"; x.textAlign = "left"; x.font = "600 26px " + FONT; x.fillText("Name", PAD + 16, y + HEAD / 2); x.textAlign = "center";
  weekOf(week).forEach((d, j) => { x.font = "600 26px " + FONT; x.fillText(DAYS[j], X(j) + col / 2, y + 28); x.font = "400 24px " + FONT; x.fillText(sheetDate(d), X(j) + col / 2, y + 58); }); x.font = "600 26px " + FONT; x.fillText("Hours", X(7) + HRS / 2, y + HEAD / 2); y += HEAD;
  lines.forEach((l, i) => { const h = hs[i], put = (L: string[], cx: number, align: CanvasTextAlign, font: string, ink = "#111") => { x.textAlign = align; x.font = font; x.fillStyle = ink; L.forEach((t, k) => x.fillText(t, cx, y + h / 2 + (k - (L.length - 1) / 2) * LH)); }; if (i % 2) { x.fillStyle = "#fafafa"; x.fillRect(PAD, y, W - PAD * 2, h); } put(cells[i].name, PAD + 16, "left", "600 26px " + FONT); cells[i].c.forEach((c, j) => put(c, X(j) + col / 2, "center", "500 24px " + FONT, /^off$/i.test(l.c[j]) ? "#8a8a8a" : "#111")); put([l.h ? h1(l.h) : ""], X(7) + HRS / 2, "center", "500 26px " + FONT); y += h; });
  x.strokeStyle = "#d4d4d4"; x.lineWidth = 2; x.beginPath(); let yy = TOP; for (const h of [HEAD, ...hs, 0]) { x.moveTo(PAD, yy); x.lineTo(W - PAD, yy); yy += h; } for (const vx of [PAD, ...Array.from({ length: 8 }, (_, j) => X(j)), W - PAD]) { x.moveTo(vx, TOP); x.lineTo(vx, cv.height - PAD); } x.stroke(); return cv;
}
const blobOf = (cv: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), type, q));
/** One page holding one JPEG, which is all a PDF of a picture is. Letter, sideways unless the week is taller than that */
export function pdfOf(jpeg: Uint8Array, w: number, h: number): Uint8Array {
  const wide = w / h > 1, PW = wide ? 792 : 612, PH = wide ? 612 : 792, k = Math.min((PW - 36) / w, (PH - 36) / h), iw = w * k, ih = h * k, enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let n = 0; const put = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc.encode(b) : b; parts.push(u); n += u.length; }, obj = (i: number, s: string) => { at[i] = n; put(i + " 0 obj\n" + s + "\nendobj\n"); };
  const draw = "q " + iw.toFixed(2) + " 0 0 " + ih.toFixed(2) + " " + ((PW - iw) / 2).toFixed(2) + " " + (PH - 18 - ih).toFixed(2) + " cm /P Do Q";
  put("%PDF-1.4\n"); obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>"); obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PW + " " + PH + "] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>");
  at[4] = n; put("4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n"); put(jpeg); put("\nendstream\nendobj\n"); obj(5, "<< /Length " + draw.length + " >>\nstream\n" + draw + "\nendstream");
  const x = n; put("xref\n0 6\n0000000000 65535 f \n" + [1, 2, 3, 4, 5].map((i) => String(at[i]).padStart(10, "0") + " 00000 n \n").join("") + "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + x + "\n%%EOF\n");
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
/** Save it. On a phone that can, the phone's own sheet opens, where it can go to Photos, Files or a message he writes himself. Gives back words when it couldn't */
export async function saveWeek(kind: "picture" | "pdf", store: string, week: string, title: string, lines: PicLine[], touch: boolean): Promise<string> {
  try {
    const cv = drawWeek(store, week, title, lines), name = "Schedule " + week, pic = kind === "picture", blob = pic ? await blobOf(cv, "image/png") : new Blob([pdfOf(new Uint8Array(await (await blobOf(cv, "image/jpeg", 0.92)).arrayBuffer()), cv.width, cv.height) as BlobPart], { type: "application/pdf" }), file = new File([blob], name + (pic ? ".png" : ".pdf"), { type: blob.type });
    if (touch && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name !== "AbortError") throw e; } return ""; }
    const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); return "";
  } catch { return "Couldn't make the " + (kind === "picture" ? "picture" : "PDF") + " here. Print works on any device."; }
}
