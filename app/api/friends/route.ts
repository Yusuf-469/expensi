import { withUser, str, rateLimited } from "@/lib/server/http";
import { addFriend, DataError } from "@/lib/server/data";

/** Add by email: a registered person becomes a friend both ways; anyone else becomes your private contact. */
export const POST = withUser(async ({ me, body }) => {
  // Adding by email reveals whether an account exists, so cap it to stop address scanning.
  if (rateLimited(`friend-add:${me.id}`, 30, 60 * 60 * 1000)) throw new DataError(429, "You have added a lot of friends in the last hour. Try again later.");
  return { friend: await addFriend(me, str(body.email, 120), str(body.name, 80)) };
});
