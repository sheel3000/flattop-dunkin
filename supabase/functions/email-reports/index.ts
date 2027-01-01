// Email reports for Flattop for Dunkin'. Deployed with verify_jwt on. The rules are in core.ts and the emails are drawn in
// daily.ts and weekly.ts; this file only hands them the real database client and the one secret.
// RESEND_API_KEY is read here and nowhere else, and is never printed. Without it nothing can be sent; previews still work.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handle, type Svc } from "./core.ts";

const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve((req) => handle(req, { svc: svc as unknown as Svc, key: () => Deno.env.get("RESEND_API_KEY") || undefined }));
