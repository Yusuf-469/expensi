import { NextResponse } from "next/server";
import { currentUser, fail, readJson, sameOrigin, startSession, str } from "@/lib/server/http";
import { isValidEmail, passwordProblem, toPublic, upgradeDemoUser } from "@/lib/server/users";

/** Turn the current demo into a real account, keeping everything entered during the demo. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const me = await currentUser();
  if (!me) return fail(401, "Your demo has ended. Start a new one or sign up.");
  if (!me.isDemo) return fail(400, "This is already a full account.");

  const body = await readJson(req);
  if (!body) return fail(400, "Invalid request.");
  const name = str(body.name, 80).trim();
  const email = str(body.email, 120).trim();
  const password = str(body.password, 201);
  if (name.length < 2) return fail(400, "Enter your full name.");
  if (!isValidEmail(email)) return fail(400, "Enter a valid email address.");
  const problem = passwordProblem(password);
  if (problem) return fail(400, problem);

  const result = await upgradeDemoUser(me.id, { name, email, password });
  if (result === "exists") return fail(409, "An account with this email already exists. Log in instead.");
  if (result === "not-demo") return fail(400, "This is already a full account.");
  return startSession(NextResponse.json({ user: toPublic(result) }), result.id);
}
