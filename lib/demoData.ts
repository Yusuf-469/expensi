import type { Activity, Category, Expense, Friend, Group, Settlement, User } from "../types";

/** Sample data for a demo account: three groups, five friends, about two months of shared spending in INR. */

const day = 86_400_000;

function person(id: string, name: string, email: string): User {
  return { id, name, email, defaultCurrency: "INR", createdAt: new Date(Date.now() - 120 * day).toISOString() };
}

/** Split `amount` equally in paise; the payer absorbs the leftover paisa so the splits always add up. */
export function equalSplits(amount: number, memberIds: string[], payer: string) {
  const paise = Math.round(amount * 100);
  const each = Math.floor(paise / memberIds.length);
  const leftover = paise - each * memberIds.length;
  return memberIds.map((userId) => ({ userId, amount: (each + (userId === payer ? leftover : 0)) / 100 }));
}

export function buildDemoData(me: User) {
  const rohan = person("demo-rohan", "Rohan Mehta", "rohan.mehta@example.com");
  const priya = person("demo-priya", "Priya Nair", "priya.nair@example.com");
  const kabir = person("demo-kabir", "Kabir Singh", "kabir.singh@example.com");
  const meera = person("demo-meera", "Meera Iyer", "meera.iyer@example.com");
  const dev = person("demo-dev", "Dev Patel", "dev.patel@example.com");
  const people = [rohan, priya, kabir, meera, dev];
  const now = Date.now();
  const iso = (daysAgo: number) => new Date(now - daysAgo * day).toISOString();

  const friends: Friend[] = people.map((p, i) => ({
    id: `demo-friend-${i}`,
    userId: me.id,
    friendId: p.id,
    friend: p,
    balance: 0,
    status: "accepted",
    createdAt: iso(110 - i * 5),
  }));

  const member = (u: User, daysAgo: number) => ({ userId: u.id, user: u, balance: 0, joinedAt: iso(daysAgo) });
  const flat: Group = {
    id: "demo-flat",
    name: "Indiranagar Flat 3A",
    type: "Home",
    createdBy: me.id,
    members: [member(me, 100), member(rohan, 100), member(priya, 96)],
    totalExpenses: 0,
    createdAt: iso(100),
    updatedAt: iso(1),
  };
  const goa: Group = {
    id: "demo-goa",
    name: "Goa, December",
    type: "Trip",
    createdBy: kabir.id,
    members: [member(me, 40), member(kabir, 40), member(meera, 40), member(dev, 39), member(rohan, 39)],
    totalExpenses: 0,
    createdAt: iso(40),
    updatedAt: iso(20),
  };
  const lunch: Group = {
    id: "demo-lunch",
    name: "Office lunch",
    type: "Other",
    createdBy: dev.id,
    members: [member(me, 70), member(dev, 70), member(meera, 68)],
    totalExpenses: 0,
    createdAt: iso(70),
    updatedAt: iso(2),
  };

  // [daysAgo, description, amount, category, payer, group]
  const rows: [number, string, number, Category, User, Group | null][] = [
    [62, "Rent, October", 54000, "Rent", me, flat],
    [60, "Electricity, BESCOM", 2860.5, "Utilities", rohan, flat],
    [58, "Groceries, Namdhari's", 3412.75, "Food", priya, flat],
    [55, "Wi-Fi, ACT Fibernet", 1179, "Utilities", me, flat],
    [52, "Biryani, Meghana Foods", 1386, "Food", dev, lunch],
    [49, "Dosa, Vidyarthi Bhavan", 540, "Food", me, lunch],
    [45, "Cooking gas refill", 905, "Utilities", rohan, flat],
    [42, "Thali, Nagarjuna", 1260, "Food", meera, lunch],
    [38, "Flights BLR to GOI", 31450, "Travel", kabir, goa],
    [37, "Villa in Assagao, 3 nights", 27600, "Rent", kabir, goa],
    [36, "Scooter rental", 4200, "Travel", dev, goa],
    [36, "Dinner, Gunpowder", 6340, "Food", me, goa],
    [35, "Parasailing, Calangute", 7500, "Entertainment", rohan, goa],
    [35, "Fish thali, Ritz Classic", 3890, "Food", kabir, goa],
    [34, "Sunset cruise", 5250, "Entertainment", me, goa],
    [33, "Cab to airport", 1850, "Travel", dev, goa],
    [32, "Rent, November", 54000, "Rent", rohan, flat],
    [30, "Groceries, BigBasket", 2788.4, "Food", rohan, flat],
    [27, "Electricity, BESCOM", 2645, "Utilities", priya, flat],
    [24, "Pizza Friday, Truffles", 1620, "Food", me, lunch],
    [21, "Cleaning supplies", 840, "Shopping", priya, flat],
    [18, "Coffee, Third Wave", 735, "Food", dev, lunch],
    [14, "Movie night, PVR", 1440, "Entertainment", me, null],
    [12, "Groceries, Namdhari's", 3105.6, "Food", me, flat],
    [9, "Wi-Fi, ACT Fibernet", 1179, "Utilities", rohan, flat],
    [7, "Pharmacy run", 465.5, "Health", meera, lunch],
    [4, "Biryani, Meghana Foods", 1512, "Food", me, lunch],
    [2, "Rent, December", 54000, "Rent", priya, flat],
    [1, "Groceries, BigBasket", 2264.3, "Food", priya, flat],
  ];

  const expenses: Expense[] = rows.map(([daysAgo, description, amount, category, payer, group], i) => {
    const ids = group ? group.members.map((m) => m.userId) : [me.id, kabir.id];
    return {
      id: `demo-exp-${i}`,
      description,
      amount,
      currency: "INR",
      category,
      paidBy: payer.id,
      splitMethod: "equal",
      splits: equalSplits(amount, ids, payer.id),
      groupId: group?.id,
      isRecurring: /^Rent|Wi-Fi/.test(description),
      recurringFrequency: /^Rent|Wi-Fi/.test(description) ? "monthly" : undefined,
      date: iso(daysAgo),
      createdAt: iso(daysAgo),
      updatedAt: iso(daysAgo),
    };
  });

  for (const g of [flat, goa, lunch]) {
    g.totalExpenses = expenses.filter((e) => e.groupId === g.id).reduce((s, e) => s + e.amount, 0);
  }

  const settlements: Settlement[] = [
    { id: "demo-set-0", fromUserId: rohan.id, toUserId: me.id, amount: 18000, currency: "INR", method: "upi", groupId: flat.id, createdAt: iso(50) },
    { id: "demo-set-1", fromUserId: priya.id, toUserId: me.id, amount: 18000, currency: "INR", method: "bank", groupId: flat.id, createdAt: iso(48) },
    { id: "demo-set-2", fromUserId: me.id, toUserId: rohan.id, amount: 18000, currency: "INR", method: "upi", groupId: flat.id, createdAt: iso(20) },
    { id: "demo-set-3", fromUserId: me.id, toUserId: kabir.id, amount: 6290, currency: "INR", method: "upi", groupId: goa.id, createdAt: iso(26) },
    { id: "demo-set-4", fromUserId: dev.id, toUserId: me.id, amount: 2000, currency: "INR", method: "cash", groupId: lunch.id, createdAt: iso(10) },
  ];

  const byId = new Map([me, ...people].map((u) => [u.id, u]));
  const activities: Activity[] = [
    ...expenses.map((e) => ({
      id: `demo-act-${e.id}`,
      type: "expense_created" as const,
      userId: e.paidBy,
      user: byId.get(e.paidBy)!,
      description: `added "${e.description}"`,
      metadata: { expenseId: e.id, groupId: e.groupId, amount: e.amount, currency: e.currency },
      createdAt: e.createdAt,
    })),
    ...settlements.map((s) => ({
      id: `demo-act-${s.id}`,
      type: "settlement" as const,
      userId: s.fromUserId,
      user: byId.get(s.fromUserId)!,
      description: `paid ${s.toUserId === me.id ? "you" : byId.get(s.toUserId)!.name}`,
      metadata: { amount: s.amount, currency: s.currency, groupId: s.groupId },
      createdAt: s.createdAt,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { expenses: expenses.reverse(), friends, groups: [flat, goa, lunch], settlements, activities, notifications: [] };
}
