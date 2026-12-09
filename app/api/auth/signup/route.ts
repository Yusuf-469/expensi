import { NextResponse } from "next/server";
import { clientIp, fail, rateLimited, readJson, sameOrigin, startSession, str } from "@/lib/server/http";
import { createUser, isCurrency, isValidEmail, passwordProblem, toPublic } from "@/lib/server/users";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  if (rateLimited(`signup:${clientIp(req)}`, 5, 60 * 60 * 1000)) return fail(429, "Too many sign-ups from this network. Try again later.");

  const body = await readJson(req);
  if (!body) return fail(400, "Invalid request.");
  const name = str(body.name, 80).trim();
  const email = str(body.email, 120).trim();
  const password = str(body.password, 201);
  const currency = isCurrency(body.currency) ? body.currency : "INR";

  if (name.length < 2) return fail(400, "Enter your full name.");
  if (!isValidEmail(email)) return fail(400, "Enter a valid email address.");
  const pwProblem = passwordProblem(password);
  if (pwProblem) return fail(400, pwProblem);

  const user = await createUser({ name, email, password, currency });
  if (user === "exists") return fail(409, "An account with this email already exists. Log in instead.");

  return startSession(NextResponse.json({ user: toPublic(user) }, { status: 201 }), user.id);
}
