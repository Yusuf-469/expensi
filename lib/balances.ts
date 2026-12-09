import type { Expense, Settlement, UserBalances } from "../types";

const round2 = (n: number) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0

/**
 * Net position between the signed-in user and each other person, from expenses and settlements.
 * Positive: they owe the user. Negative: the user owes them.
 */
export function computeBalances(
  userId: string,
  currency: UserBalances['currency'],
  expenses: Expense[],
  settlements: Settlement[],
): UserBalances {
  const friendBalances: Record<string, number> = {};
  const groupBalances: Record<string, number> = {};
  const add = (map: Record<string, number>, key: string, amount: number) => {
    map[key] = round2((map[key] ?? 0) + amount);
  };

  for (const e of expenses) {
    if (e.paidBy === userId) {
      for (const s of e.splits) {
        if (s.userId === userId) continue;
        add(friendBalances, s.userId, s.amount);
        if (e.groupId) add(groupBalances, e.groupId, s.amount);
      }
    } else {
      const mine = e.splits.find((s) => s.userId === userId);
      if (!mine) continue;
      add(friendBalances, e.paidBy, -mine.amount);
      if (e.groupId) add(groupBalances, e.groupId, -mine.amount);
    }
  }

  for (const s of settlements) {
    if (s.fromUserId === userId) {
      add(friendBalances, s.toUserId, s.amount);
      if (s.groupId) add(groupBalances, s.groupId, s.amount);
    } else if (s.toUserId === userId) {
      add(friendBalances, s.fromUserId, -s.amount);
      if (s.groupId) add(groupBalances, s.groupId, -s.amount);
    }
  }

  const values = Object.values(friendBalances);
  const totalOwed = round2(values.filter((v) => v > 0).reduce((a, b) => a + b, 0));
  const totalOwe = round2(-values.filter((v) => v < 0).reduce((a, b) => a + b, 0));
  return { totalOwed, totalOwe, netBalance: round2(totalOwed - totalOwe), currency, friendBalances, groupBalances };
}

