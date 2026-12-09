import { NextResponse } from "next/server";
import { endSession, fail, sameOrigin } from "@/lib/server/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  return endSession(NextResponse.json({ ok: true }));
}
