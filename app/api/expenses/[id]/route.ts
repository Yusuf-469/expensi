import { withUser } from "@/lib/server/http";
import { deleteExpense, updateExpense, type ExpenseInput } from "@/lib/server/data";

export const PATCH = withUser(({ me, body, params }) => updateExpense(me, params.id, body as unknown as ExpenseInput));
export const DELETE = withUser(({ me, params }) => deleteExpense(me, params.id));
