import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { HoverCard } from "@/components/hover";
// Netlify adds a frame for its small corner badge when one shows: leave a strip for it only then
let frame: HTMLElement | null = null;
const nb = () => { const f = document.getElementById("nl-badge-frame"); if (f && f !== frame) new MutationObserver(nb).observe(f, { attributes: true, attributeFilter: ["style"] }); frame = f; const shows = !!f && !/M 0 0 Z/i.test(getComputedStyle(f).clipPath); document.documentElement.style.setProperty("--nb", shows ? "58px" : "0px"); };
nb(); new MutationObserver(nb).observe(document.body, { childList: true });
createRoot(document.getElementById("root")!).render(<><App /><HoverCard /></>);
