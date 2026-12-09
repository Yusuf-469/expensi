import { buildDemoData } from "@/lib/demoData";
import type { User } from "@/types";
import { db } from "./db";

/** Fill a new demo account with the sample flat, trip and lunch group. Sample people are its private contacts. */
export async function seedDemo(me: User): Promise<void> {
  const d = buildDemoData(me);
  // The sample ids are fixed; prefix them so every demo gets its own copies.
  const prefix = me.id.slice(0, 8);
  const rid = (x: string) => (x === me.id ? x : `${prefix}-${x}`);

  await db.tx(async (q) => {
    for (const f of d.friends) {
      await q.query(`INSERT INTO users (id, name, email, default_currency, owner_id, created_at) VALUES ($1,$2,$3,'INR',$4,$5)`, [
        rid(f.friendId),
        f.friend.name,
        f.friend.email,
        me.id,
        f.friend.createdAt,
      ]);
      await q.query(`INSERT INTO friendships (user_id, friend_id, created_at) VALUES ($1,$2,$3)`, [me.id, rid(f.friendId), f.createdAt]);
    }
    for (const g of d.groups) {
      await q.query(`INSERT INTO groups (id, name, type, created_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6)`, [
        rid(g.id),
        g.name,
        g.type,
        rid(g.createdBy),
        g.createdAt,
        g.updatedAt,
      ]);
      for (const m of g.members) {
        await q.query(`INSERT INTO group_members (group_id, user_id, joined_at) VALUES ($1,$2,$3)`, [rid(g.id), rid(m.userId), m.joinedAt]);
      }
    }
    for (const e of d.expenses) {
      await q.query(
        `INSERT INTO expenses (id, description, amount, currency, category, paid_by, split_method, group_id, is_recurring, recurring_frequency, date, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)`,
        [rid(e.id), e.description, e.amount, e.currency, e.category, rid(e.paidBy), e.splitMethod, e.groupId ? rid(e.groupId) : null, e.isRecurring, e.recurringFrequency ?? null, e.date, rid(e.paidBy), e.createdAt],
      );
      for (const s of e.splits) {
        await q.query(`INSERT INTO expense_splits (expense_id, user_id, amount, shares) VALUES ($1,$2,$3,1)`, [rid(e.id), rid(s.userId), s.amount]);
      }
    }
    for (const s of d.settlements) {
      await q.query(
        `INSERT INTO settlements (id, from_user, to_user, amount, currency, method, group_id, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [rid(s.id), rid(s.fromUserId), rid(s.toUserId), s.amount, s.currency, s.method, s.groupId ? rid(s.groupId) : null, rid(s.fromUserId), s.createdAt],
      );
    }
    for (const a of d.activities) {
      // Payments mention people by id so the feed can say "you".
      const description =
        a.type === "settlement" ? a.description.replace(/^paid (.+)$/, (_, who: string) => `paid ${who === "you" ? `{{${me.id}}}` : who}`) : a.description;
      await q.query(
        `INSERT INTO activities (id, actor_id, type, description, expense_id, group_id, amount, currency, audience, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [rid(a.id), rid(a.userId), a.type, description, a.metadata?.expenseId ? rid(a.metadata.expenseId) : null, a.metadata?.groupId ? rid(a.metadata.groupId) : null, a.metadata?.amount ?? null, a.metadata?.currency ?? null, [me.id], a.createdAt],
      );
    }
  });
}
