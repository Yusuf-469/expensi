# expensi

Splitwise-style expense tracker (Next.js). Live at **https://expensi.vercel.app**; every push to `main` deploys there automatically (Vercel + Neon Postgres). The PostgreSQL schema, analytics queries, stored functions and tests live in [`sql/`](sql/README.md).

## Running it

```bash
npm install
npm run dev        # http://localhost:3000  (webpack; Turbopack cannot bundle PGlite)
npm test           # money maths: splits, balances, demo data
npm run test:api   # with the app running: multi-user permission checks against the real API
DATABASE_URL=postgres://... AUTH_SECRET=<32+ random chars> npm run build && npm start
```

- **Accounts** are real: passwords are hashed with scrypt, sessions are signed httpOnly cookies, and `proxy.ts` keeps signed-out visitors out of the app. Production refuses to start a session without `AUTH_SECRET`.
- **Database:** everything (accounts, friends, groups, expenses, payments, activity) lives in PostgreSQL. Set `DATABASE_URL` to any Postgres (Neon, Supabase, RDS, your own); hosted databases use TLS by default (`DATABASE_SSL=false` for a local server). Tables are created on first start (`lib/server/schema.ts`). Without `DATABASE_URL`, development uses an embedded PGlite database in `.data/pg` (git-ignored); production refuses to start without it unless `ALLOW_EMBEDDED_DB=1`.
- **Sharing:** groups, bills and payments are shared between members, and every read and write is checked on the server (`lib/server/data.ts`). Friends without an account are private contacts; when they sign up with that email, their account takes over everything split with them. Open pages refresh every 15 seconds and when the tab regains focus.
- **Demo mode:** "Try the demo" creates a throwaway account with sample data, deleted after 24 hours unless it is turned into a real account.
- Landing photographs are from Wikimedia Commons; credits are on the page and in `public/landing/credits.json`.
