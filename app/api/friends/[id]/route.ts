import { withUser } from "@/lib/server/http";
import { removeFriend } from "@/lib/server/data";

export const DELETE = withUser(({ me, params }) => removeFriend(me, params.id));
