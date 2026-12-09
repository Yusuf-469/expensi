// Multi-user permission checks against the real API. Start the app first, then: npm run test:api
// BASE_URL defaults to http://localhost:3000. Exits non-zero if any check fails.
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`; // its own rate-limit bucket
const out = []; const check = (n, ok, x = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '  (' + x + ')' : ''}`);
const run = Date.now().toString(36);
class Client {
  cookie = '';
  async call(path, method = 'GET', body) {
    const res = await fetch(B + path, { method, headers: { Origin: B, 'X-Forwarded-For': ip, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }
  data() { return this.call('/api/data').then((r) => r.data); }
}
const signup = async (name, email) => { const c = new Client(); const r = await c.call('/api/auth/signup', 'POST', { name, email, password: 'test pass 123', currency: 'INR' }); c.me = r.data.user; return c; };
const eq = (amount, ids, payer) => { const p = Math.round(amount * 100), each = Math.floor(p / ids.length); return ids.map((u) => ({ userId: u, amount: (each + (u === payer ? p - each * ids.length : 0)) / 100 })); };
const expense = (desc, amount, payer, ids, groupId) => ({ description: desc, amount, currency: 'INR', category: 'Food', paidBy: payer, splitMethod: 'equal', splits: eq(amount, ids, payer), groupId, isRecurring: false, date: new Date().toISOString() });

const A = await signup('Alice Test', `alice.${run}@example.org`);
const Bo = await signup('Bob Test', `bob.${run}@example.org`);
const D = await signup('Dana Outsider', `dana.${run}@example.org`);
check('three accounts created', A.me && Bo.me && D.me);

let r = await A.call('/api/friends', 'POST', { email: Bo.me.email, name: '' });
check('add a registered friend', r.status === 200, r.data.error);
check('friendship is mutual', (await Bo.data()).friends.some((f) => f.friendId === A.me.id));
r = await A.call('/api/friends', 'POST', { email: `chris.${run}@example.org`, name: 'Chris Contact' });
const chrisId = r.data.friend?.id;
check('add a contact without an account', r.status === 200 && chrisId);
r = await A.call('/api/friends', 'POST', { email: Bo.me.email, name: '' });
check('duplicate friend refused', r.status === 409);

r = await A.call('/api/groups', 'POST', { name: 'Test Flat', type: 'Home', memberIds: [Bo.me.id, chrisId] });
const gid = r.data.id; check('create shared group', r.status === 200 && gid, r.data.error);
r = await A.call('/api/groups', 'POST', { name: 'Sneaky', type: 'Home', memberIds: [D.me.id] });
check('cannot put a stranger in a group', r.status === 400);

r = await A.call('/api/expenses', 'POST', expense('Groceries', 300, A.me.id, [A.me.id, Bo.me.id, chrisId], gid));
const eid = r.data.id; check('add group expense', r.status === 200 && eid, r.data.error);
const bobState = await Bo.data();
check('member sees the shared expense', bobState.expenses.some((e) => e.id === eid));
check('member gets a notification', bobState.notifications.some((n) => /Groceries/.test(n.message)));
check('member sees the group', bobState.groups.some((g) => g.id === gid));

const bad = expense('Bad maths', 100, A.me.id, [A.me.id, Bo.me.id], gid); bad.splits[0].amount = 10;
check('splits that do not add up are refused', (await A.call('/api/expenses', 'POST', bad)).status === 400);
check('outsider cannot be on a group bill', (await Bo.call('/api/expenses', 'POST', expense('X', 50, Bo.me.id, [Bo.me.id, D.me.id], gid))).status === 400);

const danaState = await D.data();
check('outsider sees nothing', !danaState.expenses.length && !danaState.groups.length);
check('outsider cannot delete', (await D.call(`/api/expenses/${eid}`, 'DELETE')).status === 404);
check('outsider cannot edit', (await D.call(`/api/expenses/${eid}`, 'PATCH', expense('Hacked', 1, D.me.id, [D.me.id, A.me.id]))).status === 404);
check('outsider cannot rename the group', (await D.call(`/api/groups/${gid}`, 'PATCH', { name: 'Mine now' })).status === 404);
check('outsider cannot record payments in it', (await D.call('/api/settlements', 'POST', { fromUserId: Bo.me.id, toUserId: A.me.id, amount: 5, currency: 'INR', method: 'upi', groupId: gid })).status === 404);

r = await Bo.call('/api/settlements', 'POST', { fromUserId: Bo.me.id, toUserId: A.me.id, amount: 100, currency: 'INR', method: 'upi', groupId: gid });
check('member records a payment', r.status === 200, r.data.error);
const aliceState = await A.data();
check('payer and receiver both see it', aliceState.settlements.some((s) => s.fromUserId === Bo.me.id && s.amount === 100));
check('feed says "paid you"', aliceState.activities.some((a) => a.description === 'paid you'), JSON.stringify(aliceState.activities.map((a) => a.description).slice(0, 4)));
check('member with open balance cannot be removed', (await A.call(`/api/groups/${gid}/members/${chrisId}`, 'DELETE')).status === 400);

const C = await signup('Chris Real', `chris.${run}@example.org`);
const chrisState = await C.data();
check('contact who signs up inherits the group', chrisState.groups.some((g) => g.id === gid));
check('...and their share of the bill', chrisState.expenses.some((e) => e.id === eid && e.splits.some((s) => s.userId === C.me.id && s.amount === 100)));
check('...and becomes Alice\'s friend', (await A.data()).friends.some((f) => f.friendId === C.me.id));

const demo = new Client(); r = await demo.call('/api/auth/demo', 'POST'); demo.me = r.data.user;
const demoState = await demo.data();
check('demo is seeded in the database', demoState.expenses.length === 29 && demoState.groups.length === 3, `${demoState.expenses.length} expenses`);
r = await demo.call('/api/friends', 'POST', { email: A.me.email, name: 'Alice?' });
check('demo cannot link to a real account', r.status === 200 && r.data.friend.id !== A.me.id);
check('real user is not notified by a demo', !(await A.data()).notifications.some((n) => /friend/i.test(n.title) && /Aanya/.test(n.message)));

r = await A.call('/api/expenses/' + eid, 'DELETE');
check('member deletes the expense', r.status === 200);
check('it disappears for everyone', !(await Bo.data()).expenses.some((e) => e.id === eid));
console.log(out.join('\n'));
if (out.some((l) => !l.startsWith('PASS'))) process.exit(1);
