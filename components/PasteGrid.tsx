"use client";

import { useEffect, useRef } from "react";

/**
 * Wraps a grid of inputs marked with data-r / data-c. Pasting a block copied from Excel
 * into any cell spreads it across the cells to the right and below, like Excel does.
 */
export default function PasteGrid({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLInputElement;
      if (!t?.dataset?.r) return;
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!/[\t\n]/.test(text.trim())) return; // single value: normal paste
      e.preventDefault();
      const rows = text.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
      const r0 = Number(t.dataset.r);
      const c0 = Number(t.dataset.c);
      let filled = 0;
      rows.forEach((cells, i) =>
        cells.forEach((v, j) => {
          const inp = el.querySelector<HTMLInputElement>(`input[data-r="${r0 + i}"][data-c="${c0 + j}"]`);
          if (inp) {
            inp.value = v.trim();
            inp.classList.remove("blank");
            filled++;
          }
        }),
      );
      t.dispatchEvent(new CustomEvent("gridpasted", { bubbles: true, detail: filled }));
    };
    el.addEventListener("paste", onPaste);
    return () => el.removeEventListener("paste", onPaste);
  }, []);
  return <div ref={ref}>{children}</div>;
}
