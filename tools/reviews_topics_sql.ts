// Turns app/src/dunkin/reviews/topics.ts into the database function gr_topics, so the rules are written once.
//   node tools/reviews_topics_sql.ts        prints the SQL that belongs in the migration
// JavaScript writes the edge of a word as \b, Postgres as \y. Nothing else differs in the phrases used.
import { TOPICS } from "../app/src/dunkin/reviews/topics.ts";
const q = (s: string) => "'" + s.replace(/\\b/g, "\\y").replace(/'/g, "''") + "'";
const side = (k: string, re: string[]) => "      (" + q(k) + ", " + re.map((x) => "t ~ " + q(x)).join("\n        or ") + ")";
export const topicsSql = () => `create or replace function public.gr_topics(p_body text, p_stars integer)
returns text[]
language sql
immutable
set search_path to ''
as $function$
  with x as (select regexp_replace(translate(lower(p_body), ${"U&'\\2018\\2019\\00B4`'"}, ''''''''''), '\\s+', ' ', 'g') as t)
  select case when p_body is null or p_stars is null then '{}'::text[]
  when p_stars <= 3 then (select coalesce(array_agg(v.k order by v.n), '{}') from x, lateral (values
${TOPICS.filter((t) => t.lowRe.length).map((t, i) => side(t.k, t.lowRe).replace("(", "(" + i + ", ")).join(",\n")}
    ) v(n, k, hit) where v.hit)
  else (select coalesce(array_agg(v.k order by v.n), '{}') from x, lateral (values
${TOPICS.filter((t) => t.highRe.length).map((t, i) => side(t.k, t.highRe).replace("(", "(" + i + ", ")).join(",\n")}
    ) v(n, k, hit) where v.hit)
  end
$function$;`;
if (process.argv[1]?.endsWith("reviews_topics_sql.ts")) console.log(topicsSql());
