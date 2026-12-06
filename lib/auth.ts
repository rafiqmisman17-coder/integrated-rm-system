import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE = "rm_session";
const SESSION_DAYS = 14;

function secret(): string {
  const pw = process.env.APP_PASSWORD ?? "";
  const s = process.env.SESSION_SECRET ?? "";
  if (!pw) throw new Error("APP_PASSWORD is not set");
  // Mixing in the password means changing it logs every browser out.
  return `${s}::${pw}`;
}

function sign(value: string) {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function passwordConfigured() {
  return Boolean(process.env.APP_PASSWORD);
}

export function checkPassword(input: string) {
  const expected = process.env.APP_PASSWORD ?? "";
  if (!expected) return false;
  return safeEqual(input, expected);
}

export function makeToken() {
  const exp = String(Date.now() + SESSION_DAYS * 86400_000);
  return `${exp}.${sign(exp)}`;
}

export function verifyToken(token: string | undefined) {
  if (!token || !passwordConfigured()) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig) return false;
  if (!safeEqual(sig, sign(exp))) return false;
  return Number(exp) > Date.now();
}

export async function isAuthed() {
  const c = await cookies();
  return verifyToken(c.get(SESSION_COOKIE)?.value);
}

/** Call at the top of every page, server action and route handler that touches data. */
export async function requireAuth() {
  if (!(await isAuthed())) redirect("/login");
}

export async function startSession() {
  const c = await cookies();
  c.set(SESSION_COOKIE, makeToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession() {
  const c = await cookies();
  c.delete(SESSION_COOKIE);
}
