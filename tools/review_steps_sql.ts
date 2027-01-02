// Turns the steps in app/src/dunkin/reviews/acts.ts into the database function review_steps(), so they are written once.
//   node tools/review_steps_sql.ts        prints the SQL that belongs in the migration
import { DO, lowOf } from "../app/src/dunkin/reviews/acts.ts";
const q = (s: string) => "'" + s.replace(/'/g, "''") + "'";
export const stepsSql = () => `create or replace function public.review_steps() returns table (topic text, name text, title text, steps text[]) language sql immutable set search_path to '' as $$ values
${Object.entries(DO).map(([k, d]) => "  (" + [k, lowOf(k), d.title].map(q).join(", ") + ", array[" + d.steps.map(q).join(",\n    ") + "])").join(",\n")} $$;`;
if (process.argv[1]?.endsWith("review_steps_sql.ts")) console.log(stepsSql());
