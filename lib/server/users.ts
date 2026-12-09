import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { CurrencyCode, User } from "@/types";

// shortcut: users live in a JSON file on the server's disk; move to a real database before running
// more than one server instance or on a host without a persistent disk (e.g. serverless).
const DATA_DIR = process.env.EXPENSI_DATA_DIR || path.join(process.cwd(), ".data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LEN = 64;

export interface StoredUser extends User {
  passwordHash: string; // hex
  salt: string; // hex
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

let queue: Promise<unknown> = Promise.resolve();
// Serialise writes so two sign-ups at once cannot overwrite each other.
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

async function readAll(): Promise<StoredUser[]> {
  try {
    return JSON.parse(await fs.readFile(USERS_FILE, "utf8")) as StoredUser[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function writeAll(users: StoredUser[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${USERS_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(users, null, 2), "utf8");
  await fs.rename(tmp, USERS_FILE); // atomic replace: a crash never leaves a half-written file
}

async function hash(password: string, salt: Buffer): Promise<Buffer> {
  return scrypt(password.normalize("NFKC"), salt, KEY_LEN);
}

export function toPublic(u: StoredUser): User {
  const { passwordHash: _h, salt: _s, ...rest } = u;
  void _h;
  void _s;
  return rest;
}

export async function findById(id: string): Promise<StoredUser | undefined> {
  return (await readAll()).find((u) => u.id === id);
}

export async function findByEmail(email: string): Promise<StoredUser | undefined> {
  const e = normaliseEmail(email);
  return (await readAll()).find((u) => u.email === e);
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  currency: CurrencyCode;
}): Promise<StoredUser | "exists"> {
  return withLock(async () => {
    const users = await readAll();
    const email = normaliseEmail(input.email);
    if (users.some((u) => u.email === email)) return "exists";
    const salt = randomBytes(16);
    const user: StoredUser = {
      id: randomUUID(),
      name: input.name.trim(),
      email,
      defaultCurrency: input.currency,
      createdAt: new Date().toISOString(),
      salt: salt.toString("hex"),
      passwordHash: (await hash(input.password, salt)).toString("hex"),
    };
    await writeAll([...users, user]);
    return user;
  });
}

export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;
const DEMO_EMAIL_DOMAIN = "demo.expensi.invalid";

/** A throwaway account for "Try the demo". It has no usable password; demos older than a day are pruned. */
export async function createDemoUser(): Promise<StoredUser> {
  return withLock(async () => {
    const cutoff = Date.now() - DEMO_TTL_MS;
    const users = (await readAll()).filter((u) => !u.isDemo || Date.parse(u.createdAt) > cutoff);
    const id = randomUUID();
    const salt = randomBytes(16);
    const user: StoredUser = {
      id,
      name: "Aanya Rao",
      email: `${id.slice(0, 8)}@${DEMO_EMAIL_DOMAIN}`,
      defaultCurrency: "INR",
      createdAt: new Date().toISOString(),
      isDemo: true,
      salt: salt.toString("hex"),
      passwordHash: randomBytes(KEY_LEN).toString("hex"), // matches no password
    };
    await writeAll([...users, user]);
    return user;
  });
}

/** Turn a demo into a real account in place, so its id (and the data stored under it) carries over. */
export async function upgradeDemoUser(
  id: string,
  input: { name: string; email: string; password: string },
): Promise<StoredUser | "exists" | "not-demo"> {
  return withLock(async () => {
    const users = await readAll();
    const i = users.findIndex((u) => u.id === id);
    if (i === -1 || !users[i].isDemo) return "not-demo";
    const email = normaliseEmail(input.email);
    if (users.some((u) => u.email === email)) return "exists";
    const salt = randomBytes(16);
    const updated: StoredUser = {
      ...users[i],
      name: input.name.trim(),
      email,
      isDemo: false,
      salt: salt.toString("hex"),
      passwordHash: (await hash(input.password, salt)).toString("hex"),
    };
    await writeAll(users.map((u, j) => (j === i ? updated : u)));
    return updated;
  });
}

// A dummy hash keeps login timing the same whether or not the email exists.
const DUMMY_SALT = randomBytes(16);

export async function verifyPassword(user: StoredUser | undefined, password: string): Promise<boolean> {
  const salt = user ? Buffer.from(user.salt, "hex") : DUMMY_SALT;
  const actual = await hash(password, salt);
  if (!user) return false;
  const expected = Buffer.from(user.passwordHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function updateUser(
  id: string,
  changes: Partial<Pick<User, "name" | "phone" | "defaultCurrency">>,
): Promise<StoredUser | undefined> {
  return withLock(async () => {
    const users = await readAll();
    const i = users.findIndex((u) => u.id === id);
    if (i === -1) return undefined;
    const updated = { ...users[i], ...changes };
    await writeAll(users.map((u, j) => (j === i ? updated : u)));
    return updated;
  });
}

export async function setPassword(id: string, password: string): Promise<boolean> {
  return withLock(async () => {
    const users = await readAll();
    const i = users.findIndex((u) => u.id === id);
    if (i === -1) return false;
    const salt = randomBytes(16);
    const updated = { ...users[i], salt: salt.toString("hex"), passwordHash: (await hash(password, salt)).toString("hex") };
    await writeAll(users.map((u, j) => (j === i ? updated : u)));
    return true;
  });
}

export async function deleteUser(id: string): Promise<void> {
  await withLock(async () => writeAll((await readAll()).filter((u) => u.id !== id)));
}
