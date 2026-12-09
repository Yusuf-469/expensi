import { withUser, str } from "@/lib/server/http";
import { addGroup } from "@/lib/server/data";

export const POST = withUser(async ({ me, body }) => ({
  id: await addGroup(me, str(body.name, 60), str(body.type, 10), Array.isArray(body.memberIds) ? body.memberIds.map(String).slice(0, 50) : []),
}));
