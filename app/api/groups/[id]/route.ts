import { withUser, str } from "@/lib/server/http";
import { deleteGroup, updateGroup } from "@/lib/server/data";

export const PATCH = withUser(({ me, body, params }) =>
  updateGroup(me, params.id, { name: "name" in body ? str(body.name, 60) : undefined, type: "type" in body ? str(body.type, 10) : undefined }),
);
export const DELETE = withUser(({ me, params }) => deleteGroup(me, params.id));
