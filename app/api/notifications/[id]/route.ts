import { withUser } from "@/lib/server/http";
import { deleteNotification } from "@/lib/server/data";

export const DELETE = withUser(({ me, params }) => deleteNotification(me, params.id));
