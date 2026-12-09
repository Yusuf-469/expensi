import { randomUUID } from "node:crypto";
import type { Activity, ActivityType, Category, CurrencyCode, Expense, Friend, Group, GroupType, Notification, Settlement, SplitMethod, User } from "@/types";
import { CATEGORIES, CURRENCIES } from "@/types";
import { db, type Q } from "./db";
import { findByEmail, isValidEmail, normaliseEmail, rowToUser, toPublic, USER_COLUMNS, type StoredUser } from "./users";

/** A failed check the person can act on; route handlers turn it into a 4xx with this message. */
export class DataError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
const fail = (status: number, message: string): never => {
  throw new DataError(status, message);
};

const id = () => randomUUID();
const iso = (v: unknown) => new Date(v as string).toISOString();
const num = (v: unknown) => Number(v);
const paise = (n: number) => Math.round(n * 100);

// ---------------------------------------------------------------- visibility

const MY_GROUPS = `SELECT group_id FROM group_members WHERE user_id = $1`;
const VISIBLE_EXPENSES = `
  SELECT e.id FROM expenses e
  WHERE e.group_id IN (${MY_GROUPS}) OR e.paid_by = $1 OR e.created_by = $1
     OR EXISTS (SELECT 1 FROM expense_splits s WHERE s.expense_id = e.id AND s.user_id = $1)`;

/** People this user may put on a bill or a payment: themselves, their friends, and members of their groups. */
async function reachablePeople(q: Q, me: string): Promise<Set<string>> {
  const rows = await q.query<{ id: string }>(
    `SELECT $1::text AS id
     UNION SELECT friend_id FROM friendships WHERE user_id = $1
     UNION SELECT gm.user_id FROM group_members gm WHERE gm.group_id IN (${MY_GROUPS})`,
    [me],
  );
  return new Set(rows.map((r) => r.id));
}

async function isMember(q: Q, me: string, groupId: string) {
  return (await q.query(`SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, me])).length > 0;
}

async function groupMemberIds(q: Q, groupId: string): Promise<string[]> {
  return (await q.query<{ user_id: string }>(`SELECT user_id FROM group_members WHERE group_id = $1`, [groupId])).map((r) => r.user_id);
}

/** Of these ids, the ones that are real accounts (who can receive a notification). */
async function loginIds(q: Q, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  return (await q.query<{ id: string }>(`SELECT id FROM users WHERE id = ANY($1) AND owner_id IS NULL AND NOT deleted`, [ids])).map((r) => r.id);
}

// ---------------------------------------------------------------- activity and notifications

/** Descriptions may mention people as {{id}}; each reader sees "you" or the name. */
const mention = (userId: string) => `{{${userId}}}`;

async function log(
  q: Q,
  actor: string,
  type: ActivityType,
  description: string,
  audience: string[],
  meta: { expenseId?: string; groupId?: string; friendId?: string; amount?: number; currency?: string } = {},
) {
  await q.query(
    `INSERT INTO activities (id, actor_id, type, description, expense_id, group_id, friend_id, amount, currency, audience)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id(), actor, type, description, meta.expenseId ?? null, meta.groupId ?? null, meta.friendId ?? null, meta.amount ?? null, meta.currency ?? null, [...new Set([actor, ...audience])]],
  );
}

async function notify(q: Q, actor: string, people: string[], title: string, message: string, type: Notification["type"] = "info") {
  for (const uid of await loginIds(q, people.filter((p) => p !== actor))) {
    await q.query(`INSERT INTO notifications (id, user_id, title, message, type) VALUES ($1,$2,$3,$4,$5)`, [id(), uid, title, message, type]);
  }
}

const money = (n: number, c: string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: c }).format(n);

// ---------------------------------------------------------------- reading

export interface AppState {
  people: User[];
  friends: Friend[];
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
  activities: Activity[];
  notifications: Notification[];
}

export async function loadState(me: StoredUser): Promise<AppState> {
  const uid = me.id;
  const [expRows, splitRows, setRows, groupRows, memberRows, friendRows, actRows, notRows] = await Promise.all([
    db.query(
      `SELECT id, description, amount::float8 AS amount, currency, category, paid_by, split_method, group_id, is_recurring,
              recurring_frequency, notes, date, created_at, updated_at
       FROM expenses WHERE id IN (${VISIBLE_EXPENSES}) ORDER BY date DESC, created_at DESC`,
      [uid],
    ),
    db.query(
      `SELECT expense_id, user_id, amount::float8 AS amount, percentage::float8 AS percentage, shares
       FROM expense_splits WHERE expense_id IN (${VISIBLE_EXPENSES})`,
      [uid],
    ),
    db.query(
      `SELECT id, from_user, to_user, amount::float8 AS amount, currency, method, group_id, notes, created_at FROM settlements
       WHERE from_user = $1 OR to_user = $1 OR created_by = $1 OR group_id IN (${MY_GROUPS}) ORDER BY created_at DESC`,
      [uid],
    ),
    db.query(`SELECT id, name, type, created_by, created_at, updated_at FROM groups WHERE id IN (${MY_GROUPS})`, [uid]),
    db.query(`SELECT group_id, user_id, joined_at FROM group_members WHERE group_id IN (${MY_GROUPS})`, [uid]),
    db.query(`SELECT friend_id, created_at FROM friendships WHERE user_id = $1`, [uid]),
    db.query(
      `SELECT id, actor_id, type, description, expense_id, group_id, friend_id, amount::float8 AS amount, currency, created_at
       FROM activities WHERE $1 = ANY(audience) AND created_at > COALESCE((SELECT activity_cleared_at FROM users WHERE id = $1), '-infinity')
       ORDER BY created_at DESC LIMIT 300`,
      [uid],
    ),
    db.query(`SELECT id, title, message, type, read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [uid]),
  ]);

  // Everyone the data mentions, loaded once. Email is shown only for your friends and your own contacts.
  const friendIds = new Set(friendRows.map((r) => r.friend_id as string));
  const ids = new Set<string>([uid, ...friendIds]);
  expRows.forEach((r) => ids.add(r.paid_by as string));
  splitRows.forEach((r) => ids.add(r.user_id as string));
  setRows.forEach((r) => (ids.add(r.from_user as string), ids.add(r.to_user as string)));
  memberRows.forEach((r) => ids.add(r.user_id as string));
  actRows.forEach((r) => ids.add(r.actor_id as string));
  const userRows = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ANY($1)`, [[...ids]]);
  const people = new Map<string, User>();
  for (const r of userRows) {
    const u = toPublic(rowToUser(r));
    const showEmail = u.id === uid || friendIds.has(u.id);
    people.set(u.id, { ...u, email: showEmail && !u.email.endsWith("@invalid") ? u.email : "" });
  }
  const person = (pid: string): User => people.get(pid) ?? { id: pid, name: "Former member", email: "", defaultCurrency: "INR", createdAt: new Date(0).toISOString() };
  const render = (text: string) => text.replace(/\{\{([^}]+)\}\}/g, (_, pid: string) => (pid === uid ? "you" : person(pid).name));

  const splitsBy = new Map<string, Expense["splits"]>();
  for (const s of splitRows) {
    const list = splitsBy.get(s.expense_id as string) ?? [];
    list.push({
      userId: s.user_id as string,
      amount: num(s.amount),
      ...(s.percentage != null ? { percentage: num(s.percentage) } : {}),
      ...(s.shares != null ? { shares: num(s.shares) } : {}),
    });
    splitsBy.set(s.expense_id as string, list);
  }

  return {
    people: [...people.values()],
    friends: friendRows.map((r) => ({
      id: `${uid}:${r.friend_id}`,
      userId: uid,
      friendId: r.friend_id as string,
      friend: person(r.friend_id as string),
      balance: 0,
      status: "accepted" as const,
      createdAt: iso(r.created_at),
    })),
    groups: groupRows.map((g) => ({
      id: g.id as string,
      name: g.name as string,
      type: g.type as GroupType,
      createdBy: g.created_by as string,
      members: memberRows
        .filter((m) => m.group_id === g.id)
        .map((m) => ({ userId: m.user_id as string, user: person(m.user_id as string), balance: 0, joinedAt: iso(m.joined_at) })),
      totalExpenses: expRows.filter((e) => e.group_id === g.id).reduce((s, e) => s + num(e.amount), 0),
      createdAt: iso(g.created_at),
      updatedAt: iso(g.updated_at),
    })),
    expenses: expRows.map((e) => ({
      id: e.id as string,
      description: e.description as string,
      amount: num(e.amount),
      currency: e.currency as CurrencyCode,
      category: e.category as Category,
      paidBy: e.paid_by as string,
      splitMethod: e.split_method as SplitMethod,
      splits: splitsBy.get(e.id as string) ?? [],
      groupId: (e.group_id as string | null) ?? undefined,
      isRecurring: Boolean(e.is_recurring),
      recurringFrequency: (e.recurring_frequency as Expense["recurringFrequency"]) ?? undefined,
      notes: (e.notes as string | null) ?? undefined,
      date: iso(e.date),
      createdAt: iso(e.created_at),
      updatedAt: iso(e.updated_at),
    })),
    settlements: setRows.map((s) => ({
      id: s.id as string,
      fromUserId: s.from_user as string,
      toUserId: s.to_user as string,
      amount: num(s.amount),
      currency: s.currency as CurrencyCode,
      method: s.method as Settlement["method"],
      groupId: (s.group_id as string | null) ?? undefined,
      notes: (s.notes as string | null) ?? undefined,
      createdAt: iso(s.created_at),
    })),
    activities: actRows.map((a) => ({
      id: a.id as string,
      type: a.type as ActivityType,
      userId: a.actor_id as string,
      user: person(a.actor_id as string),
      description: render(a.description as string),
      metadata: {
        expenseId: (a.expense_id as string | null) ?? undefined,
        groupId: (a.group_id as string | null) ?? undefined,
        friendId: (a.friend_id as string | null) ?? undefined,
        amount: a.amount == null ? undefined : num(a.amount),
        currency: (a.currency as CurrencyCode | null) ?? undefined,
      },
      createdAt: iso(a.created_at),
    })),
    notifications: notRows.map((n) => ({
      id: n.id as string,
      userId: uid,
      title: n.title as string,
      message: n.message as string,
      type: n.type as Notification["type"],
      read: Boolean(n.read),
      createdAt: iso(n.created_at),
    })),
  };
}

// ---------------------------------------------------------------- expenses

const CATEGORY_NAMES = CATEGORIES.map((c) => c.name) as string[];
const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as string[];
const METHODS = ["equal", "exact", "percentage", "shares"];
const FREQUENCIES = ["daily", "weekly", "monthly", "yearly"];

export interface ExpenseInput {
  description: string;
  amount: number;
  currency: string;
  category: string;
  paidBy: string;
  splitMethod: string;
  splits: { userId: string; amount: number; percentage?: number; shares?: number }[];
  groupId?: string | null;
  isRecurring?: boolean;
  recurringFrequency?: string | null;
  date: string;
  notes?: string | null;
}

/** Everything about an expense that does not depend on who is asking. */
export function validateExpense(x: ExpenseInput): string | null {
  if (typeof x.description !== "string" || !x.description.trim() || x.description.length > 120) return "Add a description of up to 120 characters.";
  if (!Number.isFinite(x.amount) || x.amount <= 0 || x.amount > 10_000_000) return "Enter an amount above zero.";
  if (!CURRENCY_CODES.includes(x.currency)) return "Unknown currency.";
  if (!CATEGORY_NAMES.includes(x.category)) return "Unknown category.";
  if (!METHODS.includes(x.splitMethod)) return "Unknown split method.";
  if (!Array.isArray(x.splits) || x.splits.length === 0 || x.splits.length > 50) return "Choose who shares this expense.";
  const ids = x.splits.map((s) => s.userId);
  if (new Set(ids).size !== ids.length) return "Each person can appear once in the split.";
  if (x.splits.some((s) => typeof s.userId !== "string" || !Number.isFinite(s.amount) || s.amount < 0)) return "Every share must be zero or more.";
  if (x.splits.reduce((t, s) => t + paise(s.amount), 0) !== paise(x.amount)) return "The shares must add up to the total.";
  if (ids.length === 1 && ids[0] === x.paidBy) return "Add at least one other person, or this is not a shared expense.";
  if (x.isRecurring && !FREQUENCIES.includes(x.recurringFrequency ?? "")) return "Choose how often it repeats.";
  const d = new Date(x.date);
  if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 2 * 86_400_000) return "Pick a date that is not in the future.";
  if (x.notes && x.notes.length > 500) return "Notes can be up to 500 characters.";
  return null;
}

async function checkExpensePeople(q: Q, me: string, x: ExpenseInput) {
  const people = [x.paidBy, ...x.splits.map((s) => s.userId)];
  if (x.groupId) {
    if (!(await isMember(q, me, x.groupId))) fail(403, "You are not in that group.");
    const members = new Set(await groupMemberIds(q, x.groupId));
    if (people.some((p) => !members.has(p))) fail(400, "Everyone on a group expense must be in the group.");
  } else {
    const reachable = await reachablePeople(q, me);
    if (people.some((p) => !reachable.has(p))) fail(400, "You can only split with your friends and group members.");
  }
}

async function writeSplits(q: Q, expenseId: string, x: ExpenseInput) {
  for (const s of x.splits) {
    await q.query(`INSERT INTO expense_splits (expense_id, user_id, amount, percentage, shares) VALUES ($1,$2,$3,$4,$5)`, [
      expenseId,
      s.userId,
      paise(s.amount) / 100,
      x.splitMethod === "percentage" ? s.percentage ?? null : null,
      x.splitMethod === "shares" ? s.shares ?? null : null,
    ]);
  }
}

async function expenseAudience(q: Q, x: { paidBy: string; splits: { userId: string }[]; groupId?: string | null }) {
  const extra = x.groupId ? await groupMemberIds(q, x.groupId) : [];
  return [...new Set([x.paidBy, ...x.splits.map((s) => s.userId), ...extra])];
}

export async function addExpense(me: StoredUser, x: ExpenseInput): Promise<string> {
  const problem = validateExpense(x);
  if (problem) fail(400, problem);
  return db.tx(async (q) => {
    await checkExpensePeople(q, me.id, x);
    const eid = id();
    await q.query(
      `INSERT INTO expenses (id, description, amount, currency, category, paid_by, split_method, group_id, is_recurring, recurring_frequency, notes, date, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [eid, x.description.trim(), paise(x.amount) / 100, x.currency, x.category, x.paidBy, x.splitMethod, x.groupId || null, Boolean(x.isRecurring), x.isRecurring ? x.recurringFrequency : null, x.notes?.trim() || null, new Date(x.date).toISOString(), me.id],
    );
    await writeSplits(q, eid, x);
    const audience = await expenseAudience(q, x);
    await log(q, me.id, "expense_created", `added "${x.description.trim()}"`, audience, { expenseId: eid, groupId: x.groupId ?? undefined, amount: x.amount, currency: x.currency });
    for (const s of x.splits) {
      if (s.userId === me.id || s.userId === x.paidBy) continue;
      await notify(q, me.id, [s.userId], "New expense", `${me.name} added "${x.description.trim()}". Your share is ${money(s.amount, x.currency)}.`);
    }
    if (x.paidBy !== me.id && !x.splits.some((s) => s.userId === x.paidBy)) {
      await notify(q, me.id, [x.paidBy], "New expense", `${me.name} recorded that you paid for "${x.description.trim()}".`);
    }
    return eid;
  });
}

async function loadEditable(q: Q, me: string, expenseId: string) {
  const [e] = await q.query<{ id: string; description: string; paid_by: string; group_id: string | null; created_by: string; amount: number; currency: string }>(
    `SELECT id, description, paid_by, group_id, created_by, amount::float8 AS amount, currency FROM expenses WHERE id = $1 AND id IN (${VISIBLE_EXPENSES.replaceAll("$1", "$2")})`,
    [expenseId, me],
  );
  if (!e) fail(404, "That expense no longer exists.");
  return e!;
}

export async function updateExpense(me: StoredUser, expenseId: string, x: ExpenseInput): Promise<void> {
  const problem = validateExpense(x);
  if (problem) fail(400, problem);
  await db.tx(async (q) => {
    const before = await loadEditable(q, me.id, expenseId);
    await checkExpensePeople(q, me.id, x);
    const oldPeople = (await q.query<{ user_id: string }>(`SELECT user_id FROM expense_splits WHERE expense_id = $1`, [expenseId])).map((r) => r.user_id);
    await q.query(
      `UPDATE expenses SET description=$2, amount=$3, currency=$4, category=$5, paid_by=$6, split_method=$7, group_id=$8,
         is_recurring=$9, recurring_frequency=$10, notes=$11, date=$12, updated_at=now() WHERE id=$1`,
      [expenseId, x.description.trim(), paise(x.amount) / 100, x.currency, x.category, x.paidBy, x.splitMethod, x.groupId || null, Boolean(x.isRecurring), x.isRecurring ? x.recurringFrequency : null, x.notes?.trim() || null, new Date(x.date).toISOString()],
    );
    await q.query(`DELETE FROM expense_splits WHERE expense_id = $1`, [expenseId]);
    await writeSplits(q, expenseId, x);
    const audience = [...new Set([...(await expenseAudience(q, x)), before.paid_by, ...oldPeople])];
    await log(q, me.id, "expense_updated", `edited "${x.description.trim()}"`, audience, { expenseId, groupId: x.groupId ?? undefined, amount: x.amount, currency: x.currency });
    await notify(q, me.id, audience, "Expense edited", `${me.name} edited "${x.description.trim()}".`);
  });
}

export async function deleteExpense(me: StoredUser, expenseId: string): Promise<void> {
  await db.tx(async (q) => {
    const e = await loadEditable(q, me.id, expenseId);
    const people = (await q.query<{ user_id: string }>(`SELECT user_id FROM expense_splits WHERE expense_id = $1`, [expenseId])).map((r) => r.user_id);
    const audience = await expenseAudience(q, { paidBy: e.paid_by, splits: people.map((userId) => ({ userId })), groupId: e.group_id });
    await q.query(`DELETE FROM expenses WHERE id = $1`, [expenseId]);
    await log(q, me.id, "expense_deleted", `deleted "${e.description}"`, audience, { groupId: e.group_id ?? undefined, amount: e.amount, currency: e.currency });
    await notify(q, me.id, audience, "Expense deleted", `${me.name} deleted "${e.description}".`);
  });
}

// ---------------------------------------------------------------- friends

export async function addFriend(me: StoredUser, rawEmail: string, rawName: string): Promise<User> {
  const email = normaliseEmail(rawEmail);
  const name = rawName.trim().slice(0, 80);
  if (!isValidEmail(email)) fail(400, "Enter a valid email address.");
  if (email === normaliseEmail(me.email)) fail(400, "That is your own email.");
  return db.tx(async (q) => {
    const already = await q.query(
      `SELECT 1 FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = $1 AND lower(u.email) = $2`,
      [me.id, email],
    );
    if (already.length) fail(409, "They are already in your friends list.");

    // A demo never links to real accounts, so it cannot message real people.
    const account = me.isDemo ? undefined : await findByEmail(email, q);
    if (account && !account.isDemo) {
      await q.query(`INSERT INTO friendships (user_id, friend_id) VALUES ($1,$2), ($2,$1) ON CONFLICT DO NOTHING`, [me.id, account.id]);
      await log(q, me.id, "friend_added", `added ${mention(account.id)} as a friend`, [account.id], { friendId: account.id });
      await notify(q, me.id, [account.id], "New friend", `${me.name} added you as a friend on Expensi.`, "success");
      return toPublic(account);
    }
    if (name.length < 2) fail(400, "They are not on Expensi yet. Add their name to keep them as a contact.");
    const cid = id();
    await q.query(`INSERT INTO users (id, name, email, default_currency, owner_id) VALUES ($1,$2,$3,$4,$5)`, [cid, name, email, me.defaultCurrency, me.id]);
    await q.query(`INSERT INTO friendships (user_id, friend_id) VALUES ($1,$2)`, [me.id, cid]);
    await log(q, me.id, "friend_added", `added ${mention(cid)} as a contact`, [], { friendId: cid });
    return { id: cid, name, email, defaultCurrency: me.defaultCurrency, createdAt: new Date().toISOString() };
  });
}

export async function removeFriend(me: StoredUser, friendId: string): Promise<void> {
  await db.tx(async (q) => {
    await q.query(`DELETE FROM friendships WHERE user_id = $1 AND friend_id = $2`, [me.id, friendId]);
    // A contact nobody's bills refer to any more can go entirely.
    await q.query(
      `DELETE FROM users u WHERE u.id = $2 AND u.owner_id = $1
         AND NOT EXISTS (SELECT 1 FROM expenses WHERE paid_by = u.id)
         AND NOT EXISTS (SELECT 1 FROM expense_splits WHERE user_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM settlements WHERE from_user = u.id OR to_user = u.id)
         AND NOT EXISTS (SELECT 1 FROM group_members WHERE user_id = u.id)`,
      [me.id, friendId],
    );
  });
}

// ---------------------------------------------------------------- groups

const GROUP_TYPES = ["Trip", "Home", "Event", "Other"];

export async function addGroup(me: StoredUser, rawName: string, type: string, memberIds: string[]): Promise<string> {
  const name = rawName.trim();
  if (name.length < 2 || name.length > 60) fail(400, "Give the group a name of 2 to 60 characters.");
  if (!GROUP_TYPES.includes(type)) fail(400, "Unknown kind of group.");
  if (!Array.isArray(memberIds) || memberIds.length === 0) fail(400, "Add at least one friend to the group.");
  return db.tx(async (q) => {
    const friends = new Set((await q.query<{ friend_id: string }>(`SELECT friend_id FROM friendships WHERE user_id = $1`, [me.id])).map((r) => r.friend_id));
    if (memberIds.some((m) => !friends.has(m))) fail(400, "You can only add your friends to a group.");
    const gid = id();
    await q.query(`INSERT INTO groups (id, name, type, created_by) VALUES ($1,$2,$3,$4)`, [gid, name, type, me.id]);
    for (const m of [me.id, ...new Set(memberIds)]) await q.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2)`, [gid, m]);
    await log(q, me.id, "group_created", `created the group "${name}"`, memberIds, { groupId: gid });
    await notify(q, me.id, memberIds, "Added to a group", `${me.name} added you to "${name}".`, "success");
    return gid;
  });
}

async function requireMember(q: Q, me: string, groupId: string) {
  if (!(await isMember(q, me, groupId))) fail(404, "That group no longer exists, or you are not in it.");
}

export async function updateGroup(me: StoredUser, groupId: string, changes: { name?: string; type?: string }): Promise<void> {
  const name = changes.name?.trim();
  if (name !== undefined && (name.length < 2 || name.length > 60)) fail(400, "Give the group a name of 2 to 60 characters.");
  if (changes.type !== undefined && !GROUP_TYPES.includes(changes.type)) fail(400, "Unknown kind of group.");
  await db.tx(async (q) => {
    await requireMember(q, me.id, groupId);
    await q.query(`UPDATE groups SET name = COALESCE($2, name), type = COALESCE($3, type), updated_at = now() WHERE id = $1`, [groupId, name ?? null, changes.type ?? null]);
  });
}

export async function deleteGroup(me: StoredUser, groupId: string): Promise<void> {
  await db.tx(async (q) => {
    await requireMember(q, me.id, groupId);
    const [g] = await q.query<{ name: string }>(`SELECT name FROM groups WHERE id = $1`, [groupId]);
    const members = await groupMemberIds(q, groupId);
    await q.query(`DELETE FROM groups WHERE id = $1`, [groupId]); // expenses, splits and payments cascade
    await log(q, me.id, "group_created", `deleted the group "${g.name}"`, members);
    await notify(q, me.id, members, "Group deleted", `${me.name} deleted "${g.name}" and its expenses.`, "warning");
  });
}

/** A member's net position in one group, from the database, in paise. */
async function groupBalancePaise(q: Q, groupId: string, userId: string): Promise<number> {
  const [r] = await q.query<{ v: number }>(
    `SELECT (COALESCE((SELECT SUM(amount) FROM expenses WHERE group_id = $1 AND paid_by = $2), 0)
           - COALESCE((SELECT SUM(s.amount) FROM expense_splits s JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = $1 AND s.user_id = $2), 0)
           + COALESCE((SELECT SUM(amount) FROM settlements WHERE group_id = $1 AND from_user = $2), 0)
           - COALESCE((SELECT SUM(amount) FROM settlements WHERE group_id = $1 AND to_user = $2), 0))::float8 AS v`,
    [groupId, userId],
  );
  return paise(num(r.v));
}

export async function addGroupMember(me: StoredUser, groupId: string, userId: string): Promise<void> {
  await db.tx(async (q) => {
    await requireMember(q, me.id, groupId);
    const isFriend = (await q.query(`SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2`, [me.id, userId])).length > 0;
    if (!isFriend) fail(400, "You can only add your friends to a group.");
    await q.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [groupId, userId]);
    const [g] = await q.query<{ name: string }>(`SELECT name FROM groups WHERE id = $1`, [groupId]);
    await log(q, me.id, "group_joined", `added ${mention(userId)} to "${g.name}"`, await groupMemberIds(q, groupId), { groupId });
    await notify(q, me.id, [userId], "Added to a group", `${me.name} added you to "${g.name}".`, "success");
  });
}

export async function removeGroupMember(me: StoredUser, groupId: string, userId: string): Promise<void> {
  await db.tx(async (q) => {
    await requireMember(q, me.id, groupId);
    if ((await groupBalancePaise(q, groupId, userId)) !== 0) fail(400, "They still have an open balance in this group. Settle it first.");
    await q.query(`DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, userId]);
  });
}

// ---------------------------------------------------------------- settlements

const SETTLE_METHODS = ["upi", "cash", "bank", "card", "paypal", "venmo", "stripe"];

export async function addSettlement(
  me: StoredUser,
  x: { fromUserId: string; toUserId: string; amount: number; currency: string; method: string; groupId?: string | null; notes?: string | null },
): Promise<void> {
  if (x.fromUserId === x.toUserId) fail(400, "Choose two different people.");
  if (!Number.isFinite(x.amount) || x.amount <= 0 || x.amount > 10_000_000) fail(400, "Enter an amount above zero.");
  if (!CURRENCY_CODES.includes(x.currency)) fail(400, "Unknown currency.");
  if (!SETTLE_METHODS.includes(x.method)) fail(400, "Unknown payment method.");
  if (x.notes && x.notes.length > 200) fail(400, "Notes can be up to 200 characters.");
  await db.tx(async (q) => {
    if (x.groupId) {
      await requireMember(q, me.id, x.groupId);
      const members = new Set(await groupMemberIds(q, x.groupId));
      if (!members.has(x.fromUserId) || !members.has(x.toUserId)) fail(400, "Both people must be in the group.");
    } else {
      if (x.fromUserId !== me.id && x.toUserId !== me.id) fail(403, "Outside a group you can only record payments you made or received.");
      const reachable = await reachablePeople(q, me.id);
      if (!reachable.has(x.fromUserId) || !reachable.has(x.toUserId)) fail(400, "You can only settle with your friends and group members.");
    }
    await q.query(
      `INSERT INTO settlements (id, from_user, to_user, amount, currency, method, group_id, notes, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id(), x.fromUserId, x.toUserId, paise(x.amount) / 100, x.currency, x.method, x.groupId || null, x.notes?.trim() || null, me.id],
    );
    const audience = [x.fromUserId, x.toUserId, ...(x.groupId ? await groupMemberIds(q, x.groupId) : [])];
    const text = x.fromUserId === me.id ? `paid ${mention(x.toUserId)}` : x.toUserId === me.id ? `recorded a payment from ${mention(x.fromUserId)}` : `recorded that ${mention(x.fromUserId)} paid ${mention(x.toUserId)}`;
    await log(q, me.id, "settlement", text, audience, { groupId: x.groupId ?? undefined, amount: x.amount, currency: x.currency });
    await notify(q, me.id, [x.fromUserId, x.toUserId], "Payment recorded", `${me.name} recorded a ${money(x.amount, x.currency)} payment by ${x.method}.`, "success");
  });
}

// ---------------------------------------------------------------- notifications and activity

export async function markNotificationsRead(me: StoredUser, ids: string[] | "all"): Promise<void> {
  if (ids === "all") await db.query(`UPDATE notifications SET read = TRUE WHERE user_id = $1`, [me.id]);
  else await db.query(`UPDATE notifications SET read = TRUE WHERE user_id = $1 AND id = ANY($2)`, [me.id, ids]);
}

export async function deleteNotification(me: StoredUser, notificationId: string): Promise<void> {
  await db.query(`DELETE FROM notifications WHERE user_id = $1 AND id = $2`, [me.id, notificationId]);
}

/** Hides your history from your own feed; other people's feeds are unaffected. */
export async function clearActivity(me: StoredUser): Promise<void> {
  await db.tx(async (q) => {
    await q.query(`UPDATE users SET activity_cleared_at = now() WHERE id = $1`, [me.id]);
    await q.query(`DELETE FROM notifications WHERE user_id = $1`, [me.id]);
  });
}
