import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { CurrencyCode, User } from "@/types";
import { db, type Q } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LEN = 64;

export interface StoredUser extends User {
  passwordHash: string | null;
  salt: string | null;
  ownerId: string | null;
}

const CURRENCY_CODES: CurrencyCode[] = ["USD", "EUR", "GBP", "JPY", "INR"];
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const isCurrency = (v: unknown): v is CurrencyCode => CURRENCY_CODES.includes(v as CurrencyCode);
export const normaliseEmail = (email: string) => email.trim().toLowerCase();
export const isValidEmail = (email: string) => email.length <= 120 && EMAIL_RE.test(email);

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 200) return "Password is too long.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Use at least one letter and one number.";
  return null;
}

export const USER_COLUMNS = `id, name, email, phone, default_currency, password_hash, salt, is_demo, owner_id, created_at`;

export function rowToUser(r: Record<string, unknown>): StoredUser {
  return {
    id: r.id as string,
    name: r.name as string,
    email: r.email as string,
    phone: (r.phone as string | null) ?? undefined,
    defaultCurrency: r.default_currency as CurrencyCode,
    createdAt: new Date(r.created_at as string).toISOString(),
    isDemo: Boolean(r.is_demo),
    passwordHash: (r.password_hash as string | null) ?? null,
    salt: (r.salt as string | null) ?? null,
    ownerId: (r.owner_id as string | null) ?? null,
  };
}

export function toPublic(u: StoredUser): User {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, defaultCurrency: u.defaultCurrency, createdAt: u.createdAt, isDemo: u.isDemo };
}

async function hash(password: string, salt: Buffer): Promise<Buffer> {
  return scrypt(password.normalize("NFKC"), salt, KEY_LEN);
}

export async function findById(id: string): Promise<StoredUser | undefined> {
  const [r] = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1 AND owner_id IS NULL AND NOT deleted`, [id]);
  return r ? rowToUser(r) : undefined;
}

/** A login account by email (contacts and deleted accounts are not logins). */
export async function findByEmail(email: string, q: Q = db): Promise<StoredUser | undefined> {
  const [r] = await q.query(`SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = $1 AND owner_id IS NULL AND NOT deleted`, [normaliseEmail(email)]);
  return r ? rowToUser(r) : undefined;
}

/**
 * Contacts other people created for this email become this account: every bill, payment, group
 * and friendship that pointed at a contact now points at the real person. Demo contacts are skipped.
 */
async function absorbContacts(q: Q, userId: string, email: string) {
  const contacts = await q.query<{ id: string; owner_id: string }>(
    `SELECT c.id, c.owner_id FROM users c JOIN users o ON o.id = c.owner_id
     WHERE c.owner_id IS NOT NULL AND lower(c.email) = $1 AND NOT o.is_demo`,
    [normaliseEmail(email)],
  );
  for (const c of contacts) {
    await q.query(`UPDATE expenses SET paid_by = $1 WHERE paid_by = $2`, [userId, c.id]);
    // If the person already has a split on the same expense, keep theirs and drop the contact's.
    await q.query(`DELETE FROM expense_splits s WHERE s.user_id = $2 AND EXISTS (SELECT 1 FROM expense_splits t WHERE t.expense_id = s.expense_id AND t.user_id = $1)`, [userId, c.id]);
    await q.query(`UPDATE expense_splits SET user_id = $1 WHERE user_id = $2`, [userId, c.id]);
    await q.query(`UPDATE settlements SET from_user = $1 WHERE from_user = $2`, [userId, c.id]);
    await q.query(`UPDATE settlements SET to_user = $1 WHERE to_user = $2`, [userId, c.id]);
    await q.query(`INSERT INTO group_members (group_id, user_id, joined_at) SELECT group_id, $1, joined_at FROM group_members WHERE user_id = $2 ON CONFLICT DO NOTHING`, [userId, c.id]);
    await q.query(`DELETE FROM group_members WHERE user_id = $1`, [c.id]);
    // The person who added the contact and the new account become friends both ways.
    await q.query(`INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING`, [c.owner_id, userId]);
    await q.query(`UPDATE activities SET audience = array_replace(audience, $2, $1), friend_id = CASE WHEN friend_id = $2 THEN $1 ELSE friend_id END WHERE $2 = ANY(audience) OR friend_id = $2`, [userId, c.id]);
    await q.query(`DELETE FROM users WHERE id = $1`, [c.id]);
  }
}

export async function createUser(input: { name: string; email: string; password: string; currency: CurrencyCode }): Promise<StoredUser | "exists"> {
  const salt = randomBytes(16);
  const passwordHash = (await hash(input.password, salt)).toString("hex");
  return db.tx(async (q) => {
    if (await findByEmail(input.email, q)) return "exists" as const;
    const [r] = await q.query(
      `INSERT INTO users (id, name, email, default_currency, password_hash, salt) VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${USER_COLUMNS}`,
      [randomUUID(), input.name.trim(), normaliseEmail(input.email), input.currency, passwordHash, salt.toString("hex")],
    );
    await absorbContacts(q, r.id as string, input.email);
    return rowToUser(r);
  });
}

// A dummy hash keeps login timing the same whether or not the email exists.
const DUMMY_SALT = randomBytes(16);

export async function verifyPassword(user: StoredUser | undefined, password: string): Promise<boolean> {
  const salt = user?.salt ? Buffer.from(user.salt, "hex") : DUMMY_SALT;
  const actual = await hash(password, salt);
  if (!user?.passwordHash) return false;
  const expected = Buffer.from(user.passwordHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function updateUser(id: string, changes: Partial<Pick<User, "name" | "phone" | "defaultCurrency">>): Promise<StoredUser | undefined> {
  const [r] = await db.query(
    `UPDATE users SET name = COALESCE($2, name), phone = CASE WHEN $3::boolean THEN $4 ELSE phone END,
       default_currency = COALESCE($5, default_currency)
     WHERE id = $1 AND owner_id IS NULL AND NOT deleted RETURNING ${USER_COLUMNS}`,
    [id, changes.name ?? null, "phone" in changes, changes.phone || null, changes.defaultCurrency ?? null],
  );
  return r ? rowToUser(r) : undefined;
}

export async function setPassword(id: string, password: string): Promise<boolean> {
  const salt = randomBytes(16);
  const rows = await db.query(`UPDATE users SET password_hash = $2, salt = $3 WHERE id = $1 AND owner_id IS NULL RETURNING id`, [
    id,
    (await hash(password, salt)).toString("hex"),
    salt.toString("hex"),
  ]);
  return rows.length === 1;
}

/**
 * Close an account. Bills and payments shared with other people stay in their history, so the row is
 * kept but anonymised: no login, no email, the name replaced. The person's private contacts go.
 */
export async function deleteUser(id: string): Promise<void> {
  await db.tx(async (q) => {
    const [u] = await q.query<{ is_demo: boolean }>(`SELECT is_demo FROM users WHERE id = $1`, [id]);
    if (u?.is_demo) return purgeDemo(q, id);
    await q.query(`DELETE FROM friendships WHERE user_id = $1 OR friend_id = $1`, [id]);
    await q.query(`DELETE FROM notifications WHERE user_id = $1`, [id]);
    await q.query(
      `UPDATE users SET name = 'Deleted user', email = 'deleted-' || id || '@invalid', phone = NULL,
         password_hash = NULL, salt = NULL, deleted = TRUE WHERE id = $1`,
      [id],
    );
  });
}

export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;

/** Remove a demo account and everything in it. Demo data never touches real accounts, so this is safe. */
async function purgeDemo(q: Q, demoId: string) {
  const people = `SELECT id FROM users WHERE id = $1 OR owner_id = $1`;
  await q.query(`DELETE FROM expenses WHERE created_by IN (${people}) OR paid_by IN (${people})`, [demoId]);
  await q.query(`DELETE FROM settlements WHERE from_user IN (${people}) OR to_user IN (${people})`, [demoId]);
  await q.query(`DELETE FROM groups WHERE created_by IN (${people})`, [demoId]);
  await q.query(`DELETE FROM activities WHERE actor_id IN (${people})`, [demoId]);
  await q.query(`DELETE FROM users WHERE owner_id = $1`, [demoId]);
  await q.query(`DELETE FROM users WHERE id = $1`, [demoId]);
}

export async function pruneDemos(): Promise<void> {
  const old = await db.query<{ id: string }>(`SELECT id FROM users WHERE is_demo AND created_at < now() - interval '24 hours'`);
  for (const { id } of old) await db.tx((q) => purgeDemo(q, id));
}

export async function createDemoUser(): Promise<StoredUser> {
  await pruneDemos();
  const id = randomUUID();
  const [r] = await db.query(
    `INSERT INTO users (id, name, email, default_currency, is_demo, password_hash, salt)
     VALUES ($1, 'Aanya Rao', $2, 'INR', TRUE, NULL, NULL) RETURNING ${USER_COLUMNS}`,
    [id, `${id.slice(0, 8)}@demo.expensi.invalid`],
  );
  return rowToUser(r);
}

/** Turn a demo into a real account in place, so its id and everything under it carries over. */
export async function upgradeDemoUser(id: string, input: { name: string; email: string; password: string }): Promise<StoredUser | "exists" | "not-demo"> {
  const salt = randomBytes(16);
  const passwordHash = (await hash(input.password, salt)).toString("hex");
  return db.tx(async (q) => {
    const [u] = await q.query<{ is_demo: boolean }>(`SELECT is_demo FROM users WHERE id = $1 AND owner_id IS NULL`, [id]);
    if (!u?.is_demo) return "not-demo" as const;
    if (await findByEmail(input.email, q)) return "exists" as const;
    const [r] = await q.query(
      `UPDATE users SET name = $2, email = $3, is_demo = FALSE, password_hash = $4, salt = $5 WHERE id = $1 RETURNING ${USER_COLUMNS}`,
      [id, input.name.trim(), normaliseEmail(input.email), passwordHash, salt.toString("hex")],
    );
    await absorbContacts(q, id, input.email);
    return rowToUser(r);
  });
}
