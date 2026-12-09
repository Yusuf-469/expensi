'use client';

import React, { createContext, useCallback, useContext, useMemo } from 'react';
import type {
  Activity,
  ActivityType,
  Expense,
  Friend,
  Group,
  GroupMember,
  GroupType,
  Notification,
  Settlement,
  User,
  UserBalances,
} from '../types';
import { useLocalStorage } from '../lib/hooks/useLocalStorage';
import { generateId } from '../lib/utils';
import { computeBalances } from '../lib/balances';
import { useAuth } from './AuthContext';
import { useToast } from '../components/expensi/ToastProvider';

interface ExpenseContextType {
  isReady: boolean;
  expenses: Expense[];
  friends: Friend[];
  groups: Group[];
  activities: Activity[];
  settlements: Settlement[];
  notifications: Notification[];
  balances: UserBalances;

  addExpense: (expense: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateExpense: (id: string, updates: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;

  addFriend: (friend: User) => boolean;
  removeFriend: (friendId: string) => void;

  addGroup: (name: string, type: GroupType, memberIds: string[]) => string | null;
  updateGroup: (id: string, updates: Partial<Pick<Group, 'name' | 'type'>>) => void;
  deleteGroup: (id: string) => void;
  addGroupMember: (groupId: string, user: User) => void;
  removeGroupMember: (groupId: string, userId: string) => void;

  addSettlement: (settlement: Omit<Settlement, 'id' | 'createdAt'>) => void;

  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  clearActivity: () => void;

  getUserName: (userId: string) => string;
  getFriendExpenses: (friendId: string) => Expense[];
  getGroupExpenses: (groupId: string) => Expense[];
  getFriendBalance: (friendId: string) => number;
  getGroupBalance: (groupId: string) => number;
  getGroupMemberBalances: (groupId: string) => Record<string, number>;
}

const ExpenseContext = createContext<ExpenseContextType | undefined>(undefined);

const EMPTY: never[] = [];
const round2 = (n: number) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const ns = user ? `expensi:${user.id}:` : null;
  const k = (name: string) => (ns ? ns + name : null);

  const [expenses, setExpenses, l1] = useLocalStorage<Expense[]>(k('expenses'), EMPTY);
  const [friends, setFriends, l2] = useLocalStorage<Friend[]>(k('friends'), EMPTY);
  const [groups, setGroups, l3] = useLocalStorage<Group[]>(k('groups'), EMPTY);
  const [activities, setActivities, l4] = useLocalStorage<Activity[]>(k('activities'), EMPTY);
  const [settlements, setSettlements, l5] = useLocalStorage<Settlement[]>(k('settlements'), EMPTY);
  const [notifications, setNotifications, l6] = useLocalStorage<Notification[]>(k('notifications'), EMPTY);
  const isReady = !!user && l1 && l2 && l3 && l4 && l5 && l6;

  const balances = useMemo(
    () => computeBalances(user?.id ?? '', user?.defaultCurrency ?? 'INR', expenses, settlements),
    [expenses, settlements, user],
  );

  const people = useMemo(() => {
    const map = new Map<string, string>();
    if (user) map.set(user.id, user.name);
    friends.forEach((f) => map.set(f.friendId, f.friend.name));
    groups.forEach((g) => g.members.forEach((m) => map.set(m.userId, m.user.name)));
    return map;
  }, [user, friends, groups]);

  const getUserName = useCallback(
    (id: string) => (user && id === user.id ? 'You' : people.get(id) ?? 'Former member'),
    [people, user],
  );

  const log = useCallback(
    (type: ActivityType, description: string, metadata?: Activity['metadata']) => {
      if (!user) return;
      setActivities((prev) => [
        { id: generateId(), type, userId: user.id, user, description, metadata, createdAt: new Date().toISOString() },
        ...prev,
      ]);
    },
    [setActivities, user],
  );

  const notify = useCallback(
    (title: string, message: string, type: Notification['type'] = 'info') => {
      if (!user) return;
      setNotifications((prev) => [
        { id: generateId(), userId: user.id, title, message, type, read: false, createdAt: new Date().toISOString() },
        ...prev,
      ]);
    },
    [setNotifications, user],
  );

  const addExpense = useCallback(
    (data: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const expense: Expense = { ...data, id: generateId(), createdAt: now, updatedAt: now };
      setExpenses((prev) => [expense, ...prev]);
      log('expense_created', `added "${data.description}"`, {
        expenseId: expense.id,
        groupId: data.groupId,
        amount: data.amount,
        currency: data.currency,
      });
      addToast({ title: 'Expense added', description: `"${data.description}" saved and split.`, type: 'success' });
    },
    [setExpenses, log, addToast],
  );

  const updateExpense = useCallback(
    (id: string, updates: Partial<Expense>) => {
      const before = expenses.find((e) => e.id === id);
      setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates, id, updatedAt: new Date().toISOString() } : e)));
      if (before) {
        log('expense_updated', `edited "${updates.description ?? before.description}"`, {
          expenseId: id,
          amount: updates.amount ?? before.amount,
          currency: updates.currency ?? before.currency,
        });
      }
      addToast({ title: 'Expense updated', type: 'success' });
    },
    [expenses, setExpenses, log, addToast],
  );

  const deleteExpense = useCallback(
    (id: string) => {
      const before = expenses.find((e) => e.id === id);
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      if (before) {
        log('expense_deleted', `deleted "${before.description}"`, { amount: before.amount, currency: before.currency });
        addToast({ title: 'Expense deleted', description: `"${before.description}" was removed.`, type: 'info' });
      }
    },
    [expenses, setExpenses, log, addToast],
  );

  const addFriend = useCallback(
    (friend: User) => {
      if (!user || friend.id === user.id) return false;
      if (friends.some((f) => f.friendId === friend.id || f.friend.email === friend.email)) return false;
      setFriends((prev) => [
        ...prev,
        {
          id: generateId(),
          userId: user.id,
          friendId: friend.id,
          friend,
          balance: 0,
          status: 'accepted',
          createdAt: new Date().toISOString(),
        },
      ]);
      log('friend_added', `added ${friend.name} as a friend`, { friendId: friend.id });
      addToast({ title: 'Friend added', description: `${friend.name} is in your friends list.`, type: 'success' });
      return true;
    },
    [user, friends, setFriends, log, addToast],
  );

  const removeFriend = useCallback(
    (friendId: string) => {
      const f = friends.find((x) => x.friendId === friendId);
      setFriends((prev) => prev.filter((x) => x.friendId !== friendId));
      if (f) addToast({ title: 'Friend removed', description: `${f.friend.name} was removed.`, type: 'info' });
    },
    [friends, setFriends, addToast],
  );

  const addGroup = useCallback(
    (name: string, type: GroupType, memberIds: string[]) => {
      if (!user) return null;
      const now = new Date().toISOString();
      const members: GroupMember[] = [
        { userId: user.id, user, balance: 0, joinedAt: now },
        ...friends
          .filter((f) => memberIds.includes(f.friendId))
          .map((f) => ({ userId: f.friendId, user: f.friend, balance: 0, joinedAt: now })),
      ];
      const group: Group = { id: generateId(), name, type, createdBy: user.id, members, totalExpenses: 0, createdAt: now, updatedAt: now };
      setGroups((prev) => [...prev, group]);
      log('group_created', `created the group "${name}"`, { groupId: group.id });
      addToast({ title: 'Group created', description: `"${name}" with ${members.length} members.`, type: 'success' });
      return group.id;
    },
    [user, friends, setGroups, log, addToast],
  );

  const updateGroup = useCallback(
    (id: string, updates: Partial<Pick<Group, 'name' | 'type'>>) => {
      setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, ...updates, updatedAt: new Date().toISOString() } : g)));
      addToast({ title: 'Group updated', type: 'success' });
    },
    [setGroups, addToast],
  );

  const deleteGroup = useCallback(
    (id: string) => {
      const g = groups.find((x) => x.id === id);
      setGroups((prev) => prev.filter((x) => x.id !== id));
      // Its expenses and payments go with it, so the balances left behind stay correct.
      setExpenses((prev) => prev.filter((e) => e.groupId !== id));
      setSettlements((prev) => prev.filter((s) => s.groupId !== id));
      if (g) addToast({ title: 'Group deleted', description: `"${g.name}" and its expenses were removed.`, type: 'info' });
    },
    [groups, setGroups, setExpenses, setSettlements, addToast],
  );

  const addGroupMember = useCallback(
    (groupId: string, member: User) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id !== groupId || g.members.some((m) => m.userId === member.id)
            ? g
            : {
                ...g,
                members: [...g.members, { userId: member.id, user: member, balance: 0, joinedAt: new Date().toISOString() }],
                updatedAt: new Date().toISOString(),
              },
        ),
      );
      log('group_joined', `added ${member.name} to a group`, { groupId });
    },
    [setGroups, log],
  );

  const removeGroupMember = useCallback(
    (groupId: string, userId: string) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, members: g.members.filter((m) => m.userId !== userId), updatedAt: new Date().toISOString() } : g,
        ),
      );
    },
    [setGroups],
  );

  const addSettlement = useCallback(
    (data: Omit<Settlement, 'id' | 'createdAt'>) => {
      const settlement: Settlement = { ...data, id: generateId(), createdAt: new Date().toISOString() };
      setSettlements((prev) => [settlement, ...prev]);
      const other = data.fromUserId === user?.id ? data.toUserId : data.fromUserId;
      const direction =
        data.fromUserId === user?.id
          ? `paid ${getUserName(other)}`
          : data.toUserId === user?.id
            ? `recorded a payment from ${getUserName(other)}`
            : `recorded that ${getUserName(data.fromUserId)} paid ${getUserName(data.toUserId)}`;
      log('settlement', direction, { amount: data.amount, currency: data.currency, groupId: data.groupId, friendId: other });
      notify('Payment recorded', `${direction} via ${data.method}.`, 'success');
      addToast({ title: 'Payment recorded', type: 'success' });
    },
    [setSettlements, user, getUserName, log, notify, addToast],
  );

  const markNotificationRead = useCallback(
    (id: string) => setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n))),
    [setNotifications],
  );
  const markAllNotificationsRead = useCallback(
    () => setNotifications((prev) => prev.map((n) => ({ ...n, read: true }))),
    [setNotifications],
  );
  const deleteNotification = useCallback(
    (id: string) => setNotifications((prev) => prev.filter((n) => n.id !== id)),
    [setNotifications],
  );
  const clearActivity = useCallback(() => {
    setActivities([]);
    setNotifications([]);
  }, [setActivities, setNotifications]);

  const getFriendExpenses = useCallback(
    (friendId: string) =>
      expenses.filter(
        (e) =>
          (e.paidBy === friendId && e.splits.some((s) => s.userId === user?.id)) ||
          (e.paidBy === user?.id && e.splits.some((s) => s.userId === friendId)),
      ),
    [expenses, user],
  );
  const getGroupExpenses = useCallback((groupId: string) => expenses.filter((e) => e.groupId === groupId), [expenses]);
  const getFriendBalance = useCallback((friendId: string) => balances.friendBalances[friendId] ?? 0, [balances]);
  const getGroupBalance = useCallback((groupId: string) => balances.groupBalances[groupId] ?? 0, [balances]);

  /** Each member's net position inside one group: paid for others minus own share, plus settlements. */
  const getGroupMemberBalances = useCallback(
    (groupId: string) => {
      const out: Record<string, number> = {};
      const add = (id: string, n: number) => (out[id] = round2((out[id] ?? 0) + n));
      groups.find((g) => g.id === groupId)?.members.forEach((m) => (out[m.userId] = 0));
      for (const e of expenses) {
        if (e.groupId !== groupId) continue;
        add(e.paidBy, e.amount);
        e.splits.forEach((s) => add(s.userId, -s.amount));
      }
      for (const s of settlements) {
        if (s.groupId !== groupId) continue;
        add(s.fromUserId, s.amount);
        add(s.toUserId, -s.amount);
      }
      return out;
    },
    [groups, expenses, settlements],
  );

  return (
    <ExpenseContext.Provider
      value={{
        isReady,
        expenses,
        friends,
        groups,
        activities,
        settlements,
        notifications,
        balances,
        addExpense,
        updateExpense,
        deleteExpense,
        addFriend,
        removeFriend,
        addGroup,
        updateGroup,
        deleteGroup,
        addGroupMember,
        removeGroupMember,
        addSettlement,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearActivity,
        getUserName,
        getFriendExpenses,
        getGroupExpenses,
        getFriendBalance,
        getGroupBalance,
        getGroupMemberBalances,
      }}
    >
      {children}
    </ExpenseContext.Provider>
  );
}

export function useExpenses() {
  const context = useContext(ExpenseContext);
  if (context === undefined) {
    throw new Error('useExpenses must be used within an ExpenseProvider');
  }
  return context;
}
