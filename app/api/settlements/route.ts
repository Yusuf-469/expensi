import { withUser, str } from "@/lib/server/http";
import { addSettlement } from "@/lib/server/data";

export const POST = withUser(({ me, body }) =>
  addSettlement(me, {
    fromUserId: str(body.fromUserId, 64),
    toUserId: str(body.toUserId, 64),
    amount: Number(body.amount),
    currency: str(body.currency, 3),
    method: str(body.method, 10),
    groupId: body.groupId ? str(body.groupId, 64) : null,
    notes: body.notes ? str(body.notes, 200) : null,
  }),
);
