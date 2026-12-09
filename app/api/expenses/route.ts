import { withUser } from "@/lib/server/http";
import { addExpense, type ExpenseInput } from "@/lib/server/data";

export const POST = withUser(async ({ me, body }) => ({ id: await addExpense(me, body as unknown as ExpenseInput) }));
