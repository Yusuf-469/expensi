import { withUser } from "@/lib/server/http";
import { clearActivity } from "@/lib/server/data";

export const POST = withUser(({ me }) => clearActivity(me));
