// A reply to start from, picked by stars and topic. Plain and warm, always edited by a person, never sent from here.
// What a draft never does: promise money back or anything free, name anybody, say what happened at the store, or say what we will do about it.
const SORRY: Record<string, string> = {
  people: "I'm sorry you weren't treated better. Everybody who comes in should be met with kindness.",
  order: "I'm sorry your order wasn't right. Getting it right the first time matters to us.",
  wait: "I'm sorry about the wait. You came to us for something quick.",
  food: "I'm sorry your food wasn't what it should be.",
  drink: "I'm sorry your drink wasn't the way you like it.",
  out: "I'm sorry we didn't have what you came for.",
  money: "I'm sorry the visit left you unhappy with what you paid.",
  app: "I'm sorry the app or your offer gave you trouble.",
  clean: "I'm sorry the store wasn't as clean as it should be.",
  hours: "I'm sorry we weren't open for you when you came by.",
};
const GLAD: Record<string, string> = {
  people: "It means a lot to the crew to hear that.", order: "It's good to hear your order was just right.", wait: "It's good to hear we got you on your way quickly.", food: "It's good to hear you enjoyed the food.",
  drink: "It's good to hear you enjoyed your drink.", clean: "It's good to hear the store looked its best.", app: "It's good to hear the app is working well for you.", money: "It's good to hear you felt it was worth it.", out: "It's good to hear you found what you wanted.",
};
const OPEN_LOW = ["Thank you for telling us about this.", "Thank you for taking the time to write.", "Thank you for letting us know."];
const CLOSE_LOW = ["If you'd like to tell us more, please ask for the manager at the store. We hope you'll give us another try.", "We'd like to hear more if you're willing: please ask for the manager next time you're in. We hope to see you again.", "Please ask for the manager at the store if you'd like to talk it over. We'd like your next visit to be a better one."];
const OPEN_HIGH = ["Thank you for the kind words!", "Thank you so much for this!", "Thanks for taking the time to write this!"];
const CLOSE_HIGH = ["See you next time.", "We hope to see you again soon.", "We're glad you stop by."];
/** The same review always gets the same wording, and a run of reviews doesn't read like one letter sent a hundred times */
const pick = <T,>(L: T[], seed: string, salt: number) => { let h = salt * 31; for (let i = 0; i < seed.length; i++) h = (h * 33 + seed.charCodeAt(i)) >>> 0; return L[h % L.length]; };
export function replyDraft(r: { id: string; stars: number; topics: string[]; body?: string | null }): string {
  const words = !!r.body;
  if (r.stars >= 4) return words ? [pick(OPEN_HIGH, r.id, 1), ...r.topics.filter((t) => GLAD[t]).slice(0, 1).map((t) => GLAD[t]), pick(CLOSE_HIGH, r.id, 2)].join(" ") : "Thank you for the " + (r.stars === 5 ? "five" : "four") + " stars! " + pick(CLOSE_HIGH, r.id, 2);
  if (!words) return r.stars === 3 ? "Thank you for the rating. We'd like your next visit to be a better one. If you'd like to tell us more, please ask for the manager at the store." : "Thank you for the rating. I'm sorry the visit wasn't better. If you'd like to tell us what happened, please ask for the manager at the store.";
  const s = r.topics.filter((t) => SORRY[t]).slice(0, 2).map((t, i) => (i ? SORRY[t].replace(/^I'm sorry/, "I'm also sorry").split(". ")[0].replace(/\.?$/, ".") : SORRY[t]));
  return [pick(OPEN_LOW, r.id, 1), ...(s.length ? s : [r.stars === 3 ? "I'm sorry it wasn't a better visit." : "I'm sorry the visit let you down."]), pick(CLOSE_LOW, r.id, 2)].join(" ");
}
