import { NextResponse } from "next/server";
import { clientIp, fail, rateLimited, readJson, sameOrigin, startSession, str } from "@/lib/server/http";
import { findByEmail, normaliseEmail, toPublic, verifyPassword } from "@/lib/server/users";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const body = await readJson(req);
  if (!body) return fail(400, "Invalid request.");
  const email = normaliseEmail(str(body.email, 120));
  const password = str(body.password, 201);

  // 10 tries per email and 30 per network every 15 minutes slows password guessing.
  const window = 15 * 60 * 1000;
  if (rateLimited(`login:${email}`, 10, window) || rateLimited(`login-ip:${clientIp(req)}`, 30, window)) {
    return fail(429, "Too many attempts. Wait 15 minutes and try again.");
  }
  if (!email || !password) return fail(400, "Enter your email and password.");

  const user = await findByEmail(email);
  if (!(await verifyPassword(user, password)) || !user) return fail(401, "Email or password is incorrect.");

  return startSession(NextResponse.json({ user: toPublic(user) }), user.id);
}
