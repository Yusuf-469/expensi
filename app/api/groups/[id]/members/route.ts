import { withUser, str } from "@/lib/server/http";
import { addGroupMember } from "@/lib/server/data";

export const POST = withUser(({ me, body, params }) => addGroupMember(me, params.id, str(body.userId, 64)));
