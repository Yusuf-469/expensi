'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, Expense, Friend, Group, GroupType, Notification, Settlement, User, UserBalances } from '../types';
import { computeBalances } from '../lib/balances';
import { useAuth } from './AuthContext';
import { useToast } from '../components/expensi/ToastProvider';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export type ExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;

interface State {
  people: User[];
  friends: Friend[];
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
  activities: Activity[];
  notifications: Notification[];
}

interface ExpenseContextType extends State {
  isReady: boolean;
  loadError: string | null;
  balances: UserBalances;
  refresh: () => Promise<void>;

  addExpense: (expense: ExpenseInput) => Promise<Result>;
  updateExpense: (id: string, expense: ExpenseInput) => Promise<Result>;
  deleteExpense: (id: string) => Promise<Result>;

  addFriend: (email: string, name: string) => Promise<Result<{ friend?: User }>>;
  removeFriend: (friendId: string) => Promise<Result>;

  addGroup: (name: string, type: GroupType, memberIds: string[]) => Promise<Result<{ id?: string }>>;
  updateGroup: (id: string, updates: { name?: string; type?: GroupType }) => Promise<Result>;
  deleteGroup: (id: string) => Promise<Result>;
  addGroupMember: (groupId: string, userId: string) => Promise<Result>;
  removeGroupMember: (groupId: string, userId: string) => Promise<Result>;

  addSettlement: (settlement: Omit<Settlement, 'id' | 'createdAt'>) => Promise<Result>;

  markNotificationRead: (id: string) => Promise<Result>;
  markAllNotificationsRead: () => Promise<Result>;
  deleteNotification: (id: string) => Promise<Result>;
  clearActivity: () => Promise<Result>;

  getUserName: (userId: string) => string;
  getFriendExpenses: (friendId: string) => Expense[];
  getGroupExpenses: (groupId: string) => Expense[];
  getFriendBalance: (friendId: string) => number;
  getGroupBalance: (groupId: string) => number;
  getGroupMemberBalances: (groupId: string) => Record<string, number>;
}

const ExpenseContext = createContext<ExpenseContextType | undefined>(undefined);

const EMPTY: State = { people: [], friends: [], groups: [], expenses: [], settlements: [], activities: [], notifications: [] };
const round2 = (n: number) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0
const POLL_MS = 15_000;

async function send<T = object>(url: string, method: string, body?: unknown): Promise<Result<T>> {
  try {
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? 'Something went wrong. Try again.' };
    return { ok: true, ...(data as T) };
  } catch {
    return { ok: false, error: 'Could not reach the server. Check your connection and try again.' };
  }
}

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [state, setState] = useState<State>(EMPTY);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const userId = user?.id ?? null;
  const latest = useRef(0); // ignore responses older than the newest request

  const refresh = useCallback(async () => {
    if (!userId) return;
    const ticket = ++latest.current;
    const res = await send<State>('/api/data', 'GET');
    if (ticket !== latest.current) return;
    if (res.ok) {
      const { ok: _ok, ...data } = res;
      void _ok;
      setState(data as State);
      setLoadedFor(userId);
      setLoadError(null);
    } else {
      setLoadError(res.error);
    }
  }, [userId]);

  // Load on sign-in; clear on sign-out so one person's data never shows for the next.
  useEffect(() => {
    setState(EMPTY);
    setLoadedFor(null);
    if (userId) void refresh();
  }, [userId, refresh]);

  // Stay in sync with other devices and other group members.
  useEffect(() => {
    if (!userId) return;
    const onFocus = () => document.visibilityState === 'visible' && void refresh();
    const timer = window.setInterval(onFocus, POLL_MS);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [userId, refresh]);

  /** Run a change on the server, refresh, and tell the person what happened. */
  const mutate = useCallback(
    async <T,>(url: string, method: string, body: unknown, success?: { title: string; description?: string }): Promise<Result<T>> => {
      const res = await send<T>(url, method, body);
      if (res.ok) {
        await refresh();
        if (success) addToast({ ...success, type: 'success' });
      } else {
        addToast({ title: 'Not saved', description: res.error, type: 'error' });
      }
      return res;
    },
    [refresh, addToast],
  );

  const balances = useMemo(
    () => computeBalances(user?.id ?? '', user?.defaultCurrency ?? 'INR', state.expenses, state.settlements),
    [state.expenses, state.settlements, user],
  );

  const names = useMemo(() => new Map(state.people.map((p) => [p.id, p.name])), [state.people]);
  const getUserName = useCallback(
    (id: string) => (user && id === user.id ? 'You' : names.get(id) ?? 'Former member'),
    [names, user],
  );

  const getFriendExpenses = useCallback(
    (friendId: string) =>
      state.expenses.filter(
        (e) =>
          (e.paidBy === friendId && e.splits.some((s) => s.userId === user?.id)) ||
          (e.paidBy === user?.id && e.splits.some((s) => s.userId === friendId)),
      ),
    [state.expenses, user],
  );
  const getGroupExpenses = useCallback((groupId: string) => state.expenses.filter((e) => e.groupId === groupId), [state.expenses]);
  const getFriendBalance = useCallback((friendId: string) => balances.friendBalances[friendId] ?? 0, [balances]);
  const getGroupBalance = useCallback((groupId: string) => balances.groupBalances[groupId] ?? 0, [balances]);

  /** Each member's net position inside one group: paid for others minus own share, plus payments. */
  const getGroupMemberBalances = useCallback(
    (groupId: string) => {
      const out: Record<string, number> = {};
      const add = (id: string, n: number) => (out[id] = round2((out[id] ?? 0) + n));
      state.groups.find((g) => g.id === groupId)?.members.forEach((m) => (out[m.userId] = 0));
      for (const e of state.expenses) {
        if (e.groupId !== groupId) continue;
        add(e.paidBy, e.amount);
        e.splits.forEach((s) => add(s.userId, -s.amount));
      }
      for (const s of state.settlements) {
        if (s.groupId !== groupId) continue;
        add(s.fromUserId, s.amount);
        add(s.toUserId, -s.amount);
      }
      return out;
    },
    [state.groups, state.expenses, state.settlements],
  );

  const value: ExpenseContextType = {
    ...state,
    isReady: !!userId && loadedFor === userId,
    loadError,
    balances,
    refresh,

    addExpense: (x) => mutate('/api/expenses', 'POST', x, { title: 'Expense added', description: `"${x.description}" saved and split.` }),
    updateExpense: (id, x) => mutate(`/api/expenses/${encodeURIComponent(id)}`, 'PATCH', x, { title: 'Expense updated' }),
    deleteExpense: (id) => mutate(`/api/expenses/${encodeURIComponent(id)}`, 'DELETE', undefined, { title: 'Expense deleted' }),

    addFriend: (email, name) => mutate('/api/friends', 'POST', { email, name }, { title: 'Friend added' }),
    removeFriend: (friendId) => mutate(`/api/friends/${encodeURIComponent(friendId)}`, 'DELETE', undefined, { title: 'Friend removed' }),

    addGroup: (name, type, memberIds) => mutate('/api/groups', 'POST', { name, type, memberIds }, { title: 'Group created', description: `"${name}" is ready.` }),
    updateGroup: (id, updates) => mutate(`/api/groups/${encodeURIComponent(id)}`, 'PATCH', updates, { title: 'Group updated' }),
    deleteGroup: (id) => mutate(`/api/groups/${encodeURIComponent(id)}`, 'DELETE', undefined, { title: 'Group deleted' }),
    addGroupMember: (groupId, userId) => mutate(`/api/groups/${encodeURIComponent(groupId)}/members`, 'POST', { userId }, { title: 'Member added' }),
    removeGroupMember: (groupId, userId) =>
      mutate(`/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`, 'DELETE', undefined, { title: 'Member removed' }),

    addSettlement: (s) => mutate('/api/settlements', 'POST', s, { title: 'Payment recorded' }),

    markNotificationRead: (id) => mutate('/api/notifications', 'POST', { ids: [id] }),
    markAllNotificationsRead: () => mutate('/api/notifications', 'POST', { all: true }),
    deleteNotification: (id) => mutate(`/api/notifications/${encodeURIComponent(id)}`, 'DELETE', undefined),
    clearActivity: () => mutate('/api/activity/clear', 'POST', {}, { title: 'History cleared' }),

    getUserName,
    getFriendExpenses,
    getGroupExpenses,
    getFriendBalance,
    getGroupBalance,
    getGroupMemberBalances,
  };

  return <ExpenseContext.Provider value={value}>{children}</ExpenseContext.Provider>;
}

export function useExpenses() {
  const context = useContext(ExpenseContext);
  if (context === undefined) {
    throw new Error('useExpenses must be used within an ExpenseProvider');
  }
  return context;
}
