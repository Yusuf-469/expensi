import { withUser } from "@/lib/server/http";
import { loadState } from "@/lib/server/data";

/** Everything the signed-in person may see: their groups, the bills they share, payments, feed. */
export const GET = withUser(({ me }) => loadState(me));
