import { redirect } from "next/navigation";
import { isAuthed, passwordConfigured } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (passwordConfigured() && (await isAuthed())) redirect("/");
  return (
    <div className="loginwrap">
      <div className="loginbox">
        <h1>Integrated R&amp;M Management System</h1>
        <p className="muted" style={{ marginBottom: 20 }}>Sign in to continue</p>
        {!passwordConfigured() && (
          <div className="alert info">
            Setup needed: add <b>APP_PASSWORD</b>, <b>SESSION_SECRET</b> and <b>DATABASE_URL</b> in Vercel → Settings →
            Environment Variables, then redeploy.
          </div>
        )}
        <LoginForm />
      </div>
    </div>
  );
}
