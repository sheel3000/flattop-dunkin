// What every view of the week is handed: the rows as saved text, what they read as, what is worth a look, the store's usual, the roster, and the ways to change things.
import type { Store } from "@/dunkin/core";
import type { Row, Shift, Week } from "@/dunkin/schedule";
import type { Demand, Labor, Least, Roster, RosterPerson, Warns, Who } from "./model";

/** A shift being edited (k is its place in the day), or one being added (k is null; start is where on the day's timeline it was asked for) */
export type Sel = { i: number; d: number; k: number | null; start?: number };
export type CellRead = { kind: "empty" | "off" | "work" | "bad"; shifts: Shift[]; text: string };
export type Part = "ok" | "wait" | "none" | "no";
export type Ctx = {
  store: Store; code: string; week: string; /** the seven dates, Sunday first */ ds: string[]; today: string;
  rows: Row[]; /** every cell as read, notes with their capitals: cells[line][day] */ cells: CellRead[][];
  /** the week added up, live while a shift is being dragged */ W: Week; warns: Warns; who: Who[]; labor: Labor;
  /** last week's rows, for Saturday night into Sunday and for a person's usual shifts */ before: Row[];
  roster: Roster | null; rosterPart: Part; roles: string[];
  demand: Demand | null; demandPart: Part;
  /** transactions one person handles in an hour: the manager's own number, or the store's usual until he sets one */ per: number | null; perOwn: boolean; setPer: (v: number) => void; perNote: string;
  /** the fewest people on in an open hour, and overnight */ least: Least; setLeast: (k: "least_on" | "least_night", v: number) => void;
  act: (rows: Row[] | null | undefined, t: string, tag?: string, quiet?: boolean) => void;
  /** rows to add up in place of the saved ones while something is being dragged */ preview: (rows: Row[] | null) => void;
  edit: (s: Sel) => void; person: (i: number) => void; toDay: (d: number) => void; toSheet: (i?: number, d?: number) => void; addPeople: () => void; openRoster: () => void;
  name: (i: number) => string; member: (i: number) => RosterPerson | null; color: (i: number) => string;
  usual: (i: number, d: number) => Shift[];
  /** the state the store is in, and whether school is out this week: what the legal lines turn on */ state: string | null; schoolOut: boolean;
};
