// Settings > People for Flattop for Dunkin'. Deployed with verify_jwt on. The rules are in core.ts; this file only hands it the real client.
// The service role key is the project's built-in one. It is read here and nowhere else, and never printed.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handle, type Svc } from "./core.ts";

const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve((req) => handle(req, svc as unknown as Svc));
