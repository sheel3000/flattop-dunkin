import { Icon } from "@/components/ui/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
const Face = ({ who, s }: { who: string; s: string }) => <span className={cn("flex shrink-0 items-center justify-center rounded-full font-medium uppercase", s)} style={{ background: "var(--fu-blue-soft)", color: "var(--fu-blue-text)" }}>{who[0]}</span>;
/** The name at the bottom of the sidebar, or the circle in the phone header. Opens dark mode and sign out */
export function AccountMenu({ who, role, dark, onDark, onSignOut, small }: { who: string; role: string; dark: boolean; onDark: () => void; onSignOut: () => void; small?: boolean }) {
  return <DropdownMenu><DropdownMenuTrigger asChild>{small ? <button type="button" aria-label="Your account" className="flex size-11 items-center justify-center rounded-full outline-none"><Face who={who} s="size-9 text-[14px]" /></button>
      : <button type="button" aria-label="Your account" className="flex h-12 w-full items-center gap-2.5 rounded-md px-2 text-left outline-none transition-colors hover:bg-fu-selected data-[state=open]:bg-fu-selected"><Face who={who} s="size-8 text-[13px]" /><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium leading-tight text-foreground">{who}</span><span className="block truncate text-[13px] leading-tight text-muted-foreground">{role}</span></span><Icon name="chevron-down" size={16} className="shrink-0 rotate-180 text-fu-faint" /></button>}</DropdownMenuTrigger>
    <DropdownMenuContent align={small ? "end" : "start"} side={small ? "bottom" : "top"} className="w-[224px]"><DropdownMenuLabel className="truncate">{who}</DropdownMenuLabel><DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onDark}><Icon name={dark ? "sun" : "moon"} size={18} />{dark ? "Light mode" : "Dark mode"}</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onSelect={onSignOut}><Icon name="arrow-up-right" size={18} />Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
}
