import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, createSessionToken, verifySessionToken } from "./session";
import { findById, type StoredUser } from "./users";
import { DataError } from "./data";

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Rejects cross-site POSTs: the browser always sends Origin on them, and it must match this host. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

// shortcut: in-memory limiter, per server process; use a shared store (e.g. Redis) once there are several instances.
const hits = new Map<string, number[]>();
export function rateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > limit;
}

export const clientIp = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";

export async function startSession(res: NextResponse, uid: string): Promise<NextResponse> {
  res.cookies.set(SESSION_COOKIE, await createSessionToken(uid), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

export function endSession(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}

export async function currentUser(): Promise<StoredUser | null> {
  const session = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return (await findById(session.uid)) ?? null;
}

/**
 * Wraps a data route: signed-in user, same-origin writes, a per-user write limit, JSON body,
 * and DataError turned into a status with its message. Anything else is logged and hidden.
 */
export function withUser(
  fn: (ctx: { me: StoredUser; body: Record<string, unknown>; params: Record<string, string> }) => Promise<unknown>,
) {
  return async (req: Request, route: { params: Promise<Record<string, string>> }) => {
    const write = req.method !== "GET";
    if (write && !sameOrigin(req)) return fail(403, "Request blocked.");
    const me = await currentUser();
    if (!me) return fail(401, "Your session has ended. Log in again.");
    if (write && rateLimited(`write:${me.id}`, 120, 60 * 1000)) return fail(429, "Too many changes at once. Wait a moment.");
    const body = write && req.headers.get("content-type")?.includes("application/json") ? await readJson(req) : {};
    if (body === null) return fail(400, "Invalid request.");
    try {
      const out = await fn({ me, body, params: (await route.params) ?? {} });
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof DataError) return fail(e.status, e.message);
      console.error("[expensi] data route failed", e);
      return fail(500, "Something went wrong on our side. Try again.");
    }
  };
}
