"use client";

import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/actions";

/** A form bound to a server action that shows the returned ok/error message (and scrolls it into view). */
export default function ActionForm({
  action,
  children,
  className,
  style,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const msg = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state && msg.current) {
      const r = msg.current.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) msg.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [state]);
  return (
    <form action={formAction} className={className} style={style} aria-busy={pending}>
      <div ref={msg}>
        {state?.error && (
          <div className="alert err">
            {state.error}
            {state.details && state.details.length > 0 && <ul>{state.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
          </div>
        )}
        {state?.ok && <div className="alert ok">{state.ok}</div>}
      </div>
      <fieldset disabled={pending} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>{children}</fieldset>
    </form>
  );
}
