// A page for whoever builds: the Affect UI Pro parts in this app's colors. `npx vite` then /kit.html, ?dark for the dark theme. Not in the build.
import { createRoot } from "react-dom/client";
import "./index.css";
import { Badge } from "@/components/ui/badge-clean"; import { Button } from "@/components/ui/button-clean"; import { Card, CardContent, CardHeader } from "@/components/ui/card-clean";
import { Checkbox } from "@/components/ui/checkbox-clean"; import { EmptyState } from "@/components/ui/empty-state-clean"; import { NumberInput } from "@/components/ui/number-input-clean";
import { SetupGuide } from "@/components/ui/setup-guide-clean"; import { Skeleton } from "@/components/ui/skeleton-clean"; import { StatCard } from "@/components/ui/stat-card-clean";
import { Switch } from "@/components/ui/switch-clean"; import { TextField } from "@/components/ui/text-field-clean"; import { Toaster, toast } from "@/components/ui/toaster-clean";
import { Look } from "./kit-look"; import { HoverCard } from "@/components/hover"; import { host } from "@/lib/host";
if (location.search.includes("dark")) { document.documentElement.dataset.theme = "dark"; host.dark = () => true; }
function Kit() {
  return <><Look /><div className="mx-auto flex max-w-[420px] flex-col gap-4 bg-background p-4 text-foreground">
    <div className="grid grid-cols-2 gap-2"><StatCard label="Tasks open" value={7} /><StatCard label="Example hours" value="128 h" change={-3.1} lowerIsBetter changeLabel="vs last week" /></div>
    <Card><CardHeader title="Example card" description="Only to see the parts" action={<Badge tone="neutral">Estimated</Badge>} /><CardContent>
      <div className="flex flex-col gap-3"><Checkbox variant="card" label="Do the first thing" description="Why it matters, in one line" /><Checkbox variant="card" label="Already done" defaultChecked /><Switch label="Remind me" description="Off until someone turns it on" /><NumberInput defaultValue={12} aria-label="Count" /><TextField label="Note" placeholder="Say why" />
        <div className="flex gap-2"><Button onClick={() => toast("Marked done")}>Done</Button><Button variant="secondary">Not now</Button></div></div></CardContent></Card>
    <SetupGuide title="Getting started" groups={[{ id: "a", title: "First week", tasks: [{ id: "1", label: "Add your people", done: true }, { id: "2", label: "Draft the week" }] }]} />
    <EmptyState title="Nothing to do" text="New tasks show up here each morning" /><Skeleton height={16} /><Toaster />
  </div><HoverCard /></>;
}
createRoot(document.getElementById("root")!).render(<Kit />);
