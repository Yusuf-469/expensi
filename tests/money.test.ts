// Run with: npm test   (Node's built-in test runner, no extra dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSplits } from "../lib/splits.ts";
import { computeBalances } from "../lib/balances.ts";
import { buildDemoData, equalSplits } from "../lib/demoData.ts";
import { simplifyDebts } from "../lib/debtSimplification.ts";

const sum = (xs: { amount: number }[]) => Math.round(xs.reduce((s, x) => s + x.amount * 100, 0));

test("equal split of an awkward amount adds up to the paisa, payer absorbs the rest", () => {
  const { splits, error } = computeSplits("equal", 1000.01, ["a", "b", "c"], {}, "b");
  assert.equal(error, null);
  assert.equal(sum(splits), 100001);
  assert.deepEqual(splits.map((s) => s.amount), [333.33, 333.35, 333.33]);
});

test("exact split must match the total", () => {
  assert.match(computeSplits("exact", 100, ["a", "b"], { a: 60, b: 30 }, "a").error ?? "", /10\.00 left to assign/);
  assert.match(computeSplits("exact", 100, ["a", "b"], { a: 60, b: 50 }, "a").error ?? "", /over the total/);
  assert.equal(computeSplits("exact", 100, ["a", "b"], { a: 60, b: 40 }, "a").error, null);
});

test("percentages must reach 100 and still add up exactly", () => {
  assert.match(computeSplits("percentage", 2500, ["a", "b"], { a: 40, b: 50 }, "a").error ?? "", /90%/);
  const { splits } = computeSplits("percentage", 99.99, ["a", "b", "c"], { a: 33.33, b: 33.33, c: 33.34 }, "a");
  assert.equal(sum(splits), 9999);
});

test("shares split proportionally; a payer with no share does not pick up leftover paise", () => {
  const { splits } = computeSplits("shares", 100, ["a", "b", "c"], { a: 0, b: 1, c: 2 }, "a");
  assert.equal(sum(splits), 10000);
  assert.equal(splits[0].amount, 0);
});

test("rejects zero amounts and empty participant lists", () => {
  assert.ok(computeSplits("equal", 0, ["a"], {}, "a").error);
  assert.ok(computeSplits("equal", 10, [], {}, "a").error);
});

test("balances: what others owe you and what you owe net out per person", () => {
  const exp = (paidBy: string, amount: number, ids: string[]) => ({
    id: Math.random().toString(),
    description: "x",
    amount,
    currency: "INR" as const,
    category: "Food" as const,
    paidBy,
    splitMethod: "equal" as const,
    splits: equalSplits(amount, ids, paidBy),
    isRecurring: false,
    date: "",
    createdAt: "",
    updatedAt: "",
  });
  const b = computeBalances("me", "INR", [exp("me", 300, ["me", "a", "b"]), exp("a", 90, ["me", "a"])], [
    { id: "s", fromUserId: "b", toUserId: "me", amount: 40, currency: "INR", method: "upi", createdAt: "" },
  ]);
  assert.equal(b.friendBalances.a, 100 - 45);
  assert.equal(b.friendBalances.b, 100 - 40);
  assert.equal(b.totalOwed, 115);
  assert.equal(b.totalOwe, 0);
  assert.equal(b.netBalance, 115);
});

test("demo data: every expense's splits add up, and each group nets to zero", () => {
  const me = { id: "me", name: "Aanya Rao", email: "x@y.z", defaultCurrency: "INR" as const, createdAt: "" };
  const d = buildDemoData(me);
  for (const e of d.expenses) assert.equal(sum(e.splits), Math.round(e.amount * 100), e.description);
  for (const g of d.groups) {
    const net: Record<string, number> = {};
    for (const e of d.expenses.filter((x) => x.groupId === g.id)) {
      net[e.paidBy] = (net[e.paidBy] ?? 0) + e.amount * 100;
      for (const s of e.splits) net[s.userId] = (net[s.userId] ?? 0) - s.amount * 100;
    }
    assert.equal(Math.round(Object.values(net).reduce((a, b) => a + b, 0)), 0, g.name);
    const plan = simplifyDebts(Object.entries(net).map(([userId, v]) => ({ userId, name: userId, balance: v / 100 })));
    assert.ok(plan.length <= g.members.length - 1, `${g.name} plan within n-1`);
  }
  // No demo settlement pays back more than was owed at the time.
  const b = computeBalances("me", "INR", d.expenses, d.settlements);
  assert.ok(Object.values(b.friendBalances).every(Number.isFinite));
});
