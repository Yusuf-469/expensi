import { withUser } from "@/lib/server/http";
import { markNotificationsRead } from "@/lib/server/data";

/** Mark notifications read: { all: true } or { ids: [...] }. */
export const POST = withUser(({ me, body }) =>
  markNotificationsRead(me, body.all === true ? "all" : Array.isArray(body.ids) ? body.ids.map(String).slice(0, 100) : []),
);
