import { NextResponse } from "next/server";
import { currentUser, fail, rateLimited } from "@/lib/server/http";
import { findByEmail, isValidEmail, normaliseEmail, toPublic } from "@/lib/server/users";

/** Find a registered Expensi user by exact email, so they can be added as a friend. */
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return fail(401, "Your session has ended. Log in again.");
  if (rateLimited(`lookup:${me.id}`, 30, 60 * 1000)) return fail(429, "Too many lookups. Wait a minute.");

  const email = normaliseEmail(new URL(req.url).searchParams.get("email") ?? "");
  if (!isValidEmail(email)) return fail(400, "Enter a valid email address.");
  if (email === me.email) return fail(400, "That is your own email.");

  const user = await findByEmail(email);
  if (!user || user.isDemo) return fail(404, "No Expensi account uses that email yet.");
  const { id, name, email: e, defaultCurrency, createdAt } = toPublic(user);
  return NextResponse.json({ user: { id, name, email: e, defaultCurrency, createdAt } });
}
