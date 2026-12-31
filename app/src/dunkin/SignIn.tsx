import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn, signUp } from "@/dunkin/core";
const Mark = () => <div className="flex items-center gap-2.5"><img src="./favicon.svg" alt="" width="34" height="34" className="rounded-[9px]" /><span><b className="block text-[21px] font-medium leading-tight tracking-[-0.02em] text-foreground">Flattop</b><span className="block text-[14px] leading-tight text-muted-foreground">for Dunkin' stores</span></span></div>;
export function SignIn() {
  const [em, setEm] = React.useState(""), [pw, setPw] = React.useState(""), [err, setErr] = React.useState(""), [msg, setMsg] = React.useState(""), [busy, setBusy] = React.useState("");
  const say = (e: string, m = "") => { setBusy(""); setErr(e); setMsg(m); }, down = () => say("That didn't go through. Check your connection and try again.");
  return <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10"><form noValidate onSubmit={(e) => { e.preventDefault(); say(""); setBusy("in"); signIn(em.trim(), pw).then((m) => say(m), down); }} className="flex w-full max-w-[400px] flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-fu-card sm:p-8"><Mark /><div><h1 className="text-[30px] font-medium tracking-[-0.03em] text-foreground">Sign in</h1><p className="mt-1 text-[15px] text-muted-foreground">Store numbers are only shown to people who have been added.</p></div>
    <div><label htmlFor="em" className="mb-1.5 block text-[15px] text-muted-foreground">Email</label><Input id="em" name="email" type="email" autoComplete="email" value={em} onChange={(e) => setEm(e.target.value)} className="h-12 w-full text-[15px]" /></div>
    <div><label htmlFor="pw" className="mb-1.5 block text-[15px] text-muted-foreground">Password</label><Input id="pw" name="password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="h-12 w-full text-[15px]" /></div>
    {err ? <p role="alert" className="text-[15px] font-medium text-fu-negative-text">{err}</p> : null}{msg ? <p role="status" className="text-[15px] font-medium text-foreground">{msg}</p> : null}
    <Button type="submit" size="lg" disabled={!!busy}>{busy === "in" ? "Signing in" : "Sign in"}</Button>
    <Button type="button" variant="outline" size="lg" disabled={!!busy} onClick={() => { say(""); setBusy("up"); signUp(em.trim(), pw).then((r) => (r.ok ? say("", r.t) : say(r.t)), down); }}>{busy === "up" ? "Creating your sign-in" : "First time here? Create your sign-in"}</Button>
    <p className="text-[14px] text-muted-foreground">A new sign-in needs a password of 10 or more characters.</p></form></main>;
}
/** Waiting, an error, or signed in but not added yet */
export function Splash({ title, err, onOut }: { title?: string; err?: string; onOut?: () => void }) {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-background px-6 text-center"><Mark />{err ? <>{title ? <h1 className="text-[21px] font-medium tracking-[-0.02em] text-foreground">{title}</h1> : null}<p className="max-w-[420px] text-[15px]">{err}</p><div className="flex gap-2"><Button onClick={() => location.reload()}>{title ? "Reload" : "Try again"}</Button>{onOut ? <Button variant="outline" onClick={onOut}>Sign out</Button> : null}</div></> : <p role="status" className="animate-pulse text-[15px] text-muted-foreground">Getting your numbers</p>}</main>;
}
