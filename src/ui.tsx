import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo, useState, type ReactNode } from "react";
import { isMath } from "./lib/export";

/** Plain text with $formulas$ and **bold**. HTML in the text is never used as HTML. */
export function Rich({ children }: { children: string }) {
  const parts = useMemo(() => children.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*)/g), [children]);
  return <>{parts.map((p, i) => {
    const f = /^\$\$?([^$]+?)\$\$?$/.exec(p)?.[1];
    if (f && isMath(f)) { try { return <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(f, { throwOnError: false, trust: false, output: "html" }) }} />; } catch { return p; } }
    const b = /^\*\*([^*]+)\*\*$/.exec(p)?.[1];
    return b ? <strong key={i}>{b}</strong> : p;
  })}</>;
}
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export function Confirm({ children, sure, onYes, className }: { children: ReactNode; sure: string; onYes(): void; className?: string }) {
  const [ask, setAsk] = useState(false);
  return <button className={ask ? "danger" : className} onClick={() => (ask ? onYes() : setAsk(true))} onBlur={() => setAsk(false)}>{ask ? sure : children}</button>;
}
