"use client";

import { useActionState } from "react";
import { login } from "../actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 14 }}>
      {state?.error && <div className="alert err" style={{ margin: 0 }}>{state.error}</div>}
      <label className="f">
        Password
        <input type="password" name="password" autoFocus required autoComplete="current-password" />
      </label>
      <button className="primary" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
