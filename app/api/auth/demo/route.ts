import { NextResponse } from "next/server";
import { clientIp, fail, rateLimited, sameOrigin, startSession } from "@/lib/server/http";
import { createDemoUser, toPublic } from "@/lib/server/users";
import { seedDemo } from "@/lib/server/demoSeed";

/** Start a throwaway demo account so visitors can explore without signing up. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  if (rateLimited(`demo:${clientIp(req)}`, 20, 60 * 60 * 1000)) return fail(429, "Too many demos from this network. Try again later.");
  const user = await createDemoUser();
  await seedDemo(toPublic(user));
  return startSession(NextResponse.json({ user: toPublic(user) }, { status: 201 }), user.id);
}
