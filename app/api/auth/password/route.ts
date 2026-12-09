import { NextResponse } from "next/server";
import { currentUser, fail, rateLimited, readJson, sameOrigin, str } from "@/lib/server/http";
import { passwordProblem, setPassword, verifyPassword } from "@/lib/server/users";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const user = await currentUser();
  if (!user) return fail(401, "Your session has ended. Log in again.");
  if (rateLimited(`password:${user.id}`, 5, 15 * 60 * 1000)) return fail(429, "Too many attempts. Try again in 15 minutes.");

  const body = await readJson(req);
  if (!body) return fail(400, "Invalid request.");
  const current = str(body.currentPassword, 201);
  const next = str(body.newPassword, 201);

  if (!(await verifyPassword(user, current))) return fail(401, "Your current password is incorrect.");
  const problem = passwordProblem(next);
  if (problem) return fail(400, problem);
  if (current === next) return fail(400, "Choose a password you have not used here before.");

  await setPassword(user.id, next);
  return NextResponse.json({ ok: true });
}
