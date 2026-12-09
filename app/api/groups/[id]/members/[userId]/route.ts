import { withUser } from "@/lib/server/http";
import { removeGroupMember } from "@/lib/server/data";

export const DELETE = withUser(({ me, params }) => removeGroupMember(me, params.id, params.userId));
