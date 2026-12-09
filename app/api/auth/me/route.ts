import { NextResponse } from "next/server";
import { currentUser, endSession, fail, readJson, sameOrigin, str } from "@/lib/server/http";
import { deleteUser, isCurrency, toPublic, updateUser } from "@/lib/server/users";

export async function GET() {
  const user = await currentUser();
  if (!user) return endSession(NextResponse.json({ user: null }, { status: 401 }));
  return NextResponse.json({ user: toPublic(user) });
}

/** Update the signed-in user's profile: name, phone, default currency. */
export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const user = await currentUser();
  if (!user) return fail(401, "Your session has ended. Log in again.");
  const body = await readJson(req);
  if (!body) return fail(400, "Invalid request.");

  const changes: { name?: string; phone?: string; defaultCurrency?: typeof user.defaultCurrency } = {};
  if ("name" in body) {
    const name = str(body.name, 80).trim();
    if (name.length < 2) return fail(400, "Enter your full name.");
    changes.name = name;
  }
  if ("phone" in body) {
    const phone = str(body.phone, 20).trim();
    if (phone && !/^\+?[\d\s()-]{6,20}$/.test(phone)) return fail(400, "Enter a valid phone number.");
    changes.phone = phone;
  }
  if ("defaultCurrency" in body) {
    if (!isCurrency(body.defaultCurrency)) return fail(400, "Unknown currency.");
    changes.defaultCurrency = body.defaultCurrency;
  }
  const updated = await updateUser(user.id, changes);
  if (!updated) return fail(404, "Account not found.");
  return NextResponse.json({ user: toPublic(updated) });
}

/** Delete the signed-in account and end the session. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const user = await currentUser();
  if (!user) return fail(401, "Your session has ended. Log in again.");
  await deleteUser(user.id);
  return endSession(NextResponse.json({ ok: true }));
}
