// What we do about a review: its state, a note and a draft. The database holds the same rules (dunkin_review_save) and has the last word.
export type State = "new" | "drafted" | "answered" | "no reply";
export const STATES: { k: State; l: string }[] = [{ k: "new", l: "New" }, { k: "drafted", l: "Drafted" }, { k: "answered", l: "Answered" }, { k: "no reply", l: "No reply needed" }];
export const stateName = (s: string) => STATES.find((x) => x.k === s)?.l || "New";
export type Act = "save" | "answered" | "no reply" | "reopen";
/** The state a review moves to, or null when that can't be done. Google's own reply always wins: such a review is answered and stays so */
export function next(now: State, act: Act, draft: string, byGoogle = false): State | null {
  const has = !!draft.trim();
  if (byGoogle) return null;
  if (act === "answered" || act === "no reply") return act === now ? null : act;
  if (act === "reopen") return now === "answered" || now === "no reply" ? (has ? "drafted" : "new") : null;
  return now === "answered" || now === "no reply" ? now : has ? "drafted" : "new";   // saving words doesn't reopen what is done
}
export const waiting = (s: string) => s === "new" || s === "drafted";
/** Why a save was turned away, in words */
export const WHY: Record<string, string> = { changed: "Someone else changed this one first. Here is theirs.", "google has a reply": "Google already shows a reply to this one.", "no draft": "Write a few words first.", "too long": "That's too long. Keep a reply under 4,000 letters and a note under 1,000.", review: "This review isn't on file any more.", state: "That couldn't be saved." };
